package com.blastoinc.sdk.quarkus;

import com.blastoinc.sdk.*;
import jakarta.ws.rs.container.*;
import jakarta.ws.rs.ext.Provider;
import jakarta.inject.Inject;

@Provider
public final class BlastoFilter implements ContainerResponseFilter {
    private final BlastoClient client;
    @Inject public BlastoFilter(BlastoClient client) { this.client = client; }
    public void filter(ContainerRequestContext request, ContainerResponseContext response) {
        try {
            int status = response.getStatus();
            if (status >= 500 && status < 600) client.capture(new IntakeEvent("HTTP " + status));
        } catch (Throwable ignored) { }
    }
}
