package com.blastoinc.sdk;

import java.net.URI;
import java.net.http.*;
import java.util.concurrent.*;
import java.util.function.Supplier;

public final class BlastoClient {
    private final BlastoConfig config;
    private final Transport transport;
    private static final ThreadPoolExecutor POOL = new ThreadPoolExecutor(
        0, 8, 10, TimeUnit.SECONDS, new SynchronousQueue<>(), task -> {
            Thread thread = new Thread(task, "blasto-intake");
            thread.setDaemon(true);
            return thread;
        });
    private static final class DefaultHttp {
        static final HttpClient HTTP = HttpClient.newHttpClient();
    }
    public BlastoClient(BlastoConfig config) {
        this(config, (request, json) -> DefaultHttp.HTTP.send(request, HttpResponse.BodyHandlers.discarding()).statusCode());
    }
    public BlastoClient(BlastoConfig config, Transport transport) {
        this.config = config;
        this.transport = transport;
    }
    public CompletableFuture<Boolean> captureError(Throwable error) {
        return send("telemetry", () -> new IntakeEvent(error.toString()).fields());
    }
    public CompletableFuture<Boolean> capture(IntakeEvent event) {
        return send("telemetry", () -> event.fields());
    }
    public CompletableFuture<Boolean> submitBug(BugReport report) {
        return send("bugs", () -> report.fields());
    }
    public CompletableFuture<Boolean> submitFeatureRequest(FeatureRequest request) {
        return send("feature-requests", () -> request.fields());
    }
    private CompletableFuture<Boolean> send(String path, Supplier<?> payload) {
        try {
            if (config.intakeToken.isEmpty()) return CompletableFuture.completedFuture(false);
            return CompletableFuture.supplyAsync(() -> {
                try {
                    URI uri = URI.create(config.endpoint + "/api/intake/" + path);
                    if (uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null) return false;
                    String json = PiiRedactor.json(PiiRedactor.redactValue(payload.get()));
                    HttpRequest request = HttpRequest.newBuilder(uri)
                        .timeout(config.timeout)
                        .header("Authorization", "Bearer " + config.intakeToken)
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(json)).build();
                    int status = transport.post(request, json);
                    return status >= 200 && status < 300;
                } catch (Throwable ignored) { return false; }
            }, POOL).completeOnTimeout(false, config.timeout.toMillis(), TimeUnit.MILLISECONDS)
                    .exceptionally(failure -> false);
        } catch (Throwable ignored) { return CompletableFuture.completedFuture(false); }
    }
}
