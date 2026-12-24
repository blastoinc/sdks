package com.blastoinc.sdk.spring;

import com.blastoinc.sdk.BlastoClient;
import org.springframework.web.bind.annotation.*;

@ControllerAdvice
public final class BlastoExceptionHandler {
    private final BlastoClient client;
    public BlastoExceptionHandler(BlastoClient client) { this.client = client; }
    @ExceptionHandler(Exception.class)
    public void capture(Exception failure) throws Exception {
        client.captureError(failure);
        throw failure;
    }
}
