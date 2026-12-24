package com.blastoinc.sdk.quarkus;

import com.blastoinc.sdk.BlastoClient;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.*;
import jakarta.inject.Inject;

@Provider
public final class BlastoExceptionMapper implements ExceptionMapper<Exception> {
    private final BlastoClient client;
    @Inject public BlastoExceptionMapper(BlastoClient client) { this.client = client; }
    public Response toResponse(Exception failure) {
        client.captureError(failure);
        if (failure instanceof WebApplicationException) return ((WebApplicationException)failure).getResponse();
        return Response.serverError().build();
    }
}
