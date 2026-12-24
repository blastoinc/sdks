package com.blastoinc.sdk;

import java.time.Duration;
public final class BlastoConfig {
    final String endpoint, intakeToken;
    final Duration timeout;
    public BlastoConfig(String endpoint, String intakeToken) {
        this(endpoint, intakeToken, Duration.ofSeconds(2));
    }
    public BlastoConfig(String endpoint, String intakeToken, Duration timeout) {
        this.endpoint = endpoint == null ? "" : endpoint.replaceAll("/+$", "");
        this.intakeToken = intakeToken != null && intakeToken.matches("(?i)(?!sk-|ghp_|akia|xai-)[a-z0-9._~+/=-]+") ? intakeToken : "";
        this.timeout = timeout == null || timeout.isZero() || timeout.isNegative() ? Duration.ofSeconds(2) : timeout;
    }
}
