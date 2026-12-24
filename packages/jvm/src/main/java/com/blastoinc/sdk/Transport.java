package com.blastoinc.sdk;

import java.net.http.HttpRequest;
@FunctionalInterface
public interface Transport {
    int post(HttpRequest request, String json) throws Exception;
}
