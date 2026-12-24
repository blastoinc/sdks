package com.blastoinc.sdk;

import java.util.Map;
public final class IntakeEvent {
    public final String message;
    public final Map<String, ?> context;
    public IntakeEvent(String message) {
        this(message, Map.of());
    }
    public IntakeEvent(String message, Map<String, ?> context) {
        this.message = message;
        this.context = context;
    }
    Map<String, ?> fields() {
        return Map.of("message", message, "context", context);
    }
}
