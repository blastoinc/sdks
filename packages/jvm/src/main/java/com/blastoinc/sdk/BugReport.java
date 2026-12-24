package com.blastoinc.sdk;

import java.util.Map;
public final class BugReport {
    public final String title, description;
    public final Map<String, ?> context;
    public BugReport(String title, String description) {
        this(title, description, Map.of());
    }
    public BugReport(String title, String description, Map<String, ?> context) {
        this.title = title;
        this.description = description;
        this.context = context;
    }
    Map<String, ?> fields() {
        return Map.of("title", title, "description", description, "context", context);
    }
}
