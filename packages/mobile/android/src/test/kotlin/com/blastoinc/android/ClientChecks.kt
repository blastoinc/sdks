package com.blastoinc.android

object ClientChecks {
    fun contracts() {
        val paths = mutableListOf<String>()
        val bodies = mutableListOf<String>()
        val client = BlastoClient("https://tenant/", "intake") { url, auth, body ->
            check(auth == "intake" && !body.contains("leak") && body.contains("[REDACTED]"))
            paths.add(url.path)
            bodies.add(body)
            202
        }
        check(client.captureError(Exception("leak@test.org"), mapOf("Cookie" to "leak")).get())
        check(client.submitBug("title\n\"", "Bearer leak").get())
        val png = byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10)
        check(client.submitFeatureRequest("title", "ghp_leak", png).get())
        check(paths == listOf("telemetry", "bugs", "feature-requests").map { "/api/intake/$it" })
        check(bodies[1] == """{"title":"title\u000a\"","description":"[REDACTED]"}""")
        check(bodies[2].contains("iVBORw0KGgo="))
    }

    fun failures() {
        for (status in listOf(0, 302, 400, 500)) {
            val client = BlastoClient("https://tenant", "intake") { _, _, _ ->
                if (status == 0) error("offline")
                status
            }
            check(!client.captureError(Exception()).get())
        }
        val invalid = BlastoClient("https://tenant", "sk-invalid") { _, _, _ -> 202 }
        check(!invalid.submitBug("title", "invalid").get())
        for (sample in listOf("4111 1111 1111 1111", "123-45-6789", "eyJab.de.fg", "AKIAEXAMPLE", "xai-example"))
            check(PiiRedactor.redactString(sample) == "[REDACTED]")
    }

    fun crashHook() {
        var forwarded = false
        val original = Thread.getDefaultUncaughtExceptionHandler()
        try {
            Thread.setDefaultUncaughtExceptionHandler { _, _ -> forwarded = true }
            val hook = BlastoCrashHandler(BlastoClient("https://tenant", "intake") { _, _, _ -> error("offline") })
            check(hook.install())
            hook.uncaughtException(Thread.currentThread(), Exception("test"))
            check(forwarded && hook.uninstall())
        } finally {
            Thread.setDefaultUncaughtExceptionHandler(original)
        }
    }

    @JvmStatic fun main(args: Array<String>) {
        contracts()
        failures()
        crashHook()
        println("Android client contracts passed")
    }
}
