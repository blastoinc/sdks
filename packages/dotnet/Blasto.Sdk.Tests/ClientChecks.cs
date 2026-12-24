using System.Net;
using Microsoft.AspNetCore.Http;
using Blasto.Sdk.AspNetCore;

namespace Blasto.Sdk.Tests;

internal static class ClientChecks
{
    private static void Check(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException(detail);
    }

    private class Sink(HttpStatusCode code = HttpStatusCode.Accepted) : HttpMessageHandler
    {
        public readonly TaskCompletionSource<(string Path, string Auth, string Json)> Received = new();
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Check(request.Method == HttpMethod.Post, "Method");
            if (code == HttpStatusCode.RequestTimeout) await Task.Delay(TimeSpan.FromSeconds(1), token);
            if ((int)code == 0) throw new HttpRequestException();
            Received.TrySetResult((request.RequestUri!.AbsolutePath, request.Headers.Authorization!.ToString(),
                await request.Content!.ReadAsStringAsync(token)));
            return new HttpResponseMessage(code);
        }
    }

    private static BlastoClient Client(Sink sink) => new(new BlastoOptions
        { Endpoint = "https://tenant/", IntakeToken = "intake" }, new HttpClient(sink));

    public static async Task Contract(string path)
    {
        var sink = new Sink();
        var client = Client(sink);
        Check(await (path switch
        {
            "telemetry" => client.CaptureAsync(new("event", new { nested = new[] { new { password = "leak" } } })),
            "bugs" => client.SubmitBugAsync(new("title", "leak@abc.org")),
            _ => client.SubmitFeatureRequestAsync(new("title","Bearer leak"))
        }), "Request failed");
        var (url, auth, json) = await sink.Received.Task;
        Check(url == "/api/intake/" + path, "Unexpected path");
        Check(auth == "Bearer intake", "Authorization missing");
        Check(!json.Contains("leak"), "Sensitive data");
        Check(json.Contains("[REDACTED]"), "Missing redaction");
    }

    public static async Task FailOpen()
    {
        foreach (var code in new[] { (HttpStatusCode)0, HttpStatusCode.BadRequest, HttpStatusCode.BadGateway })
            Check(!await Client(new(code)).CaptureErrorAsync(new Exception()), "HTTP failure");
        var slow = new BlastoClient(new BlastoOptions {
            Endpoint = "https://tenant", IntakeToken = "intake", Timeout = TimeSpan.FromMilliseconds(20)
        }, new HttpClient(new Sink(HttpStatusCode.RequestTimeout)));
        Check(!await slow.CaptureAsync(new("slow")), "Timeout");
        var cycle = new List<object>();
        cycle.Add(cycle);
        Check(!await Client(new()).CaptureAsync(new("bad", cycle)), "Serialization failure");
        var invalid = new BlastoClient(new BlastoOptions
            { Endpoint = "https://tenant", IntakeToken = "sk-invalid" }, new HttpClient(new Sink()));
        Check(!await invalid.CaptureAsync(new("test")), "Rejected credential");
    }

    public static async Task Middleware(bool throws)
    {
        var sink = new Sink();
        var middleware = new BlastoIntakeMiddleware(ctx =>
        {
            if (throws) throw new InvalidOperationException("fault");
            ctx.Response.StatusCode = 503;
            return Task.CompletedTask;
        }, Client(sink));
        var ctx = new DefaultHttpContext();
        bool forwarded = false;
        try { await middleware.InvokeAsync(ctx); }
        catch (InvalidOperationException error) when (error.Message == "fault") { forwarded = true; }
        Check(forwarded == throws, "Host exception handling changed");
        Check((await sink.Received.Task.WaitAsync(TimeSpan.FromSeconds(3))).Json.Contains(throws ? "fault" : "503"), "Missing report");
    }

    public static void RedactsText()
    {
        foreach (var value in new[] { "111-22-3333", "4111 1111 1111 1111", "ghp_fake", "sk-example", "xai-example", "AKIAEXAMPLE", "eyJabc.de.fg" })
            Check(PiiRedactor.RedactString(value) == "[REDACTED]", "Redaction failed");
    }
}
