package com.blastoinc.sdk.ktor

import com.blastoinc.sdk.BlastoClient
import com.blastoinc.sdk.IntakeEvent
import io.ktor.server.application.createApplicationPlugin
import io.ktor.server.application.hooks.CallFailed
import io.ktor.server.application.hooks.ResponseSent

class BlastoKtorConfig {
    var client: BlastoClient? = null
}

val BlastoKtorPlugin = createApplicationPlugin("BlastoKtorPlugin", ::BlastoKtorConfig) {
    val client = pluginConfig.client
    on(CallFailed) { _, failure ->
        runCatching { client?.captureError(failure) }
        throw failure
    }
    on(ResponseSent) { call ->
        runCatching {
            val code = call.response.status()?.value ?: 200
            if (code in 500..599) client?.capture(IntakeEvent("HTTP $code"))
        }
    }
}
