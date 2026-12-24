package com.blastoinc.sdk
import com.blastoinc.sdk.ktor.BlastoKtorPlugin
import io.ktor.client.request.get
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.*
import io.ktor.server.response.respond
import io.ktor.server.routing.*
import io.ktor.server.testing.testApplication
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.Assertions.assertTrue

class KtorTest {
    @Test fun serverError() = testApplication {
        val sent = LinkedBlockingQueue<String>()
        application {
            install(BlastoKtorPlugin) {
                this.client = BlastoClient(BlastoConfig("https://tenant","intake")) { _, json ->
                    sent.add(json)
                    202
                }
            }
            routing { get("/") { call.respond(HttpStatusCode.BadGateway) } }
        }
        client.get("/")
        assertTrue(sent.poll(2, TimeUnit.SECONDS)?.contains("502") == true)
    }
}
