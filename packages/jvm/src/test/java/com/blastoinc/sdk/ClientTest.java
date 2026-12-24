package com.blastoinc.sdk;

import org.junit.jupiter.api.Test;

class ClientTest {
    private final ClientChecks checks = new ClientChecks();

    @Test void contract() { checks.contract(); }
    @Test void redaction() { checks.redaction(); }
    @Test void failOpen() { checks.failOpen(); }
}
