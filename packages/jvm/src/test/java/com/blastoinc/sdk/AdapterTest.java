package com.blastoinc.sdk;
import java.util.concurrent.*;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.ws.rs.container.ContainerResponseContext;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AdapterTest {
    final BlockingQueue<String> bodies = new LinkedBlockingQueue<>();
    final BlastoClient client = new BlastoClient(new BlastoConfig("https://tenant","intake"),
        (req,json)->{ bodies.add(json); return 204; });
    <T> T response(Class<T> type) {
        return type.cast(java.lang.reflect.Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type},
            (obj, method, args) -> 503));
    }
    @Test void spring() throws Exception {
        new com.blastoinc.sdk.spring.BlastoFilter(client).doFilter(null,response(HttpServletResponse.class),(q,r)->{});
        assertTrue(bodies.poll(2, TimeUnit.SECONDS).contains("503"));
        Exception failure = new Exception("broken");
        assertSame(failure,assertThrows(Exception.class, () ->
            new com.blastoinc.sdk.spring.BlastoExceptionHandler(client).capture(failure)));
        assertTrue(bodies.poll(2, TimeUnit.SECONDS).contains("broken"));
    }
    @Test void quarkus() throws Exception {
        new com.blastoinc.sdk.quarkus.BlastoFilter(client).filter(null,response(ContainerResponseContext.class));
        assertTrue(bodies.poll(2, TimeUnit.SECONDS).contains("503"));
        assertEquals(500,new com.blastoinc.sdk.quarkus.BlastoExceptionMapper(client).toResponse(new Exception("broken")).getStatus());
        assertTrue(bodies.poll(2, TimeUnit.SECONDS).contains("broken"));
    }
}
