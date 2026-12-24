package com.blastoinc.android

import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.*

object PiiRedactor {
    private val key = Regex("(?i)password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn")
    private val text = Regex("""(?i)bearer\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|[0-9]{3}[- ][0-9]{2}[- ][0-9]{4}|(?:[0-9][ -]?){12,18}[0-9]|[0-9]{9}""")
    @JvmStatic fun redactString(value: String) = text.replace(value, "[REDACTED]")
    @JvmStatic fun redactHeaders(headers: Map<String, String>) = headers.entries.associate {
        redactString(it.key) to if (key.containsMatchIn(it.key)) "[REDACTED]" else redactString(it.value)
    }
}

fun interface Transport {
    fun post(url: URL, intakeToken: String, body: String): Int
}

private object HttpTransport : Transport {
    override fun post(url: URL, intakeToken: String, body: String): Int {
        val http = url.openConnection() as HttpURLConnection
        try {
            http.requestMethod = "POST"
            http.instanceFollowRedirects = false
            http.doOutput = true
            http.connectTimeout = 1500
            http.readTimeout = 1500
            http.setRequestProperty("Authorization", "Bearer $intakeToken")
            http.setRequestProperty("Content-Type", "application/json")
            http.outputStream.use { it.write(body.toByteArray()) }
            return http.responseCode
        } finally {
            http.disconnect()
        }
    }
}

class BlastoClient @JvmOverloads constructor(
    private val endpoint: String, intakeToken: String, private val transport: Transport = HttpTransport
) {
    private val token = intakeToken.takeIf { it.matches(Regex("(?i)(?!sk-|xai-|ghp_|akia)[a-z0-9._~+/=-]+")) }
    private companion object {
        val factory = ThreadFactory { task -> Thread(task, "blasto-intake").apply { isDaemon = true } }
        val sender = ThreadPoolExecutor(0, 4, 10, TimeUnit.SECONDS, SynchronousQueue(), factory)
        val timer = Executors.newSingleThreadScheduledExecutor(factory)
    }

    @JvmOverloads fun captureError(error: Throwable, context: Map<String, String> = emptyMap()) =
        send("telemetry") {
            val fields = PiiRedactor.redactHeaders(context).entries.joinToString(",") {
                quote(it.key) + ":" + quote(it.value)
            }
            val message = quote(PiiRedactor.redactString(error.toString()))
            """{"message":$message,"context":{$fields}}"""
        }

    @JvmOverloads fun submitBug(title: String, description: String, png: ByteArray? = null) =
        feedback("bugs", title, description, png)

    @JvmOverloads fun submitFeatureRequest(title: String, description: String, png: ByteArray? = null) =
        feedback("feature-requests", title, description, png)

    @OptIn(ExperimentalEncodingApi::class)
    private fun feedback(path: String, title: String, description: String, png: ByteArray?) = send(path) {
        val summary = quote(PiiRedactor.redactString(title))
        val details = quote(PiiRedactor.redactString(description))
        val attachment = if (png != null && png.size in 8..2097152 &&
                png.take(8) == listOf<Byte>(-119, 80, 78, 71, 13, 10, 26, 10)) {
            val data = Base64.encode(png)
            ""","attachments":[{"filename":"screenshot.png","contentType":"image/png","dataBase64":"$data"}]"""
        } else ""
        """{"title":$summary,"description":$details$attachment}"""
    }

    // Only string values enter the fixed JSON envelopes above.
    private fun quote(value: String) = buildString {
        append('"')
        for (c in value) when {
            c == '"' || c == '\\' -> append('\\').append(c)
            c.code < 32 || c.isSurrogate() -> append("\\u").append(c.code.toString(16).padStart(4, '0'))
            else -> append(c)
        }
        append('"')
    }

    private fun send(path: String, body: () -> String): CompletableFuture<Boolean> {
        val result = CompletableFuture<Boolean>()
        runCatching {
            val auth = token ?: return CompletableFuture.completedFuture(false)
            val deadline = timer.schedule({ result.complete(false) }, 2, TimeUnit.SECONDS)
            result.whenComplete { _, _ -> deadline.cancel(false) }
            sender.execute {
                result.complete(runCatching {
                    val url = URL(endpoint.trimEnd('/') + "/api/intake/" + path)
                    require(url.protocol in listOf("http", "https") && url.host.isNotEmpty() && url.userInfo == null && url.query == null && url.ref == null)
                    transport.post(url, auth, body()) in 200..299
                }.getOrDefault(false))
            }
        }.onFailure { result.complete(false) }
        return result
    }
}
