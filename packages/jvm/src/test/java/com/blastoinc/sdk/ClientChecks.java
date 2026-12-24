package com.blastoinc.sdk;
import java.util.*;

public class ClientChecks {
    private static void assertEquals(Object expected, Object actual) {
        if (!Objects.equals(expected, actual)) throw new AssertionError("Unexpected contract value");
    }
    private static void assertTrue(boolean actual) { assertEquals(true, actual); }
    private static void assertFalse(boolean actual) { assertEquals(false, actual); }

    public static void main(String[] args) {
        ClientChecks checks = new ClientChecks();
        checks.contract();
        checks.redaction();
        checks.failOpen();
        System.out.println("Java client contracts passed");
    }

    final BlastoConfig config = new BlastoConfig("https://tenant/", "intake");
    void contract() {
        List<String> paths = new ArrayList<>();
        BlastoClient c = new BlastoClient(config, (req,json) -> {
            assertEquals("Bearer intake", req.headers().firstValue("Authorization").orElseThrow());
            assertEquals("POST", req.method());
            assertFalse(json.contains("leak"));
            assertTrue(json.contains("[REDACTED]"));
            paths.add(req.uri().getPath());
            return 202;
        });
        assertTrue(c.capture(new IntakeEvent("event", Map.of("nested", List.of(Map.of("cookie","leak"))))).join());
        assertTrue(c.submitBug(new BugReport("title","leak@test.org")).join());
        assertTrue(c.submitFeatureRequest(new FeatureRequest("title","Bearer leak")).join());
        assertEquals(List.of("/api/intake/telemetry","/api/intake/bugs","/api/intake/feature-requests"), paths);
    }
    void redaction() {
        for (String sample : List.of("111-22-3333","4111 1111 1111 1111","ghp_fake","AKIAEXAMPLE","sk-example","xai-example","eyJabc.ab.cd"))
            assertEquals("[REDACTED]", PiiRedactor.redactString(sample));
        for (String key : "password|passwd|secret|token|api_key|apikey|authorization|cookie|set-cookie|credit_card|ssn".split("\\|"))
            assertFalse(PiiRedactor.redactHeaders(Map.of(key, "private")).toString().contains("private"));
    }
    void failOpen() {
        assertFalse(new BlastoClient(config, (req,json) -> {throw new Exception();}).captureError(new Exception()).join());
        BlastoConfig bad = new BlastoConfig("https://tenant", "xai-invalid");
        assertFalse(new BlastoClient(bad, (req,json)->200).captureError(new Exception()).join());
        BlastoConfig shortTimeout = new BlastoConfig("https://tenant", "intake", java.time.Duration.ofMillis(25));
        assertFalse(new BlastoClient(shortTimeout, (req,json)->{
            Thread.sleep(200);
            return 200;
        }).captureError(new Exception()).join());
        for (int status : new int[]{302,400,503})
            assertFalse(new BlastoClient(config,(req,json)->status).capture(new IntakeEvent("err")).join());
        assertFalse(new BlastoClient(config, (req,json)->200).capture(new IntakeEvent("err",Map.of("x",new Object()))).join());
    }
}
