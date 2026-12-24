package com.blastoinc.sdk.spring;

import com.blastoinc.sdk.*;
import jakarta.servlet.*;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;

public final class BlastoFilter implements Filter {
    private final BlastoClient client;
    public BlastoFilter(BlastoClient client) { this.client = client; }
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        try {
            chain.doFilter(request, response);
        } catch (IOException | ServletException | RuntimeException failure) {
            client.captureError(failure);
            throw failure;
        }
        try {
            int status = ((HttpServletResponse)response).getStatus();
            if (status >= 500 && status < 600) client.capture(new IntakeEvent("HTTP " + status));
        } catch (Throwable ignored) { }
    }
}
