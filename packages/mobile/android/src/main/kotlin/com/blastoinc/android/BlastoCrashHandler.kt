package com.blastoinc.android

import java.util.concurrent.TimeUnit

class BlastoCrashHandler(private val client: BlastoClient) : Thread.UncaughtExceptionHandler {
    private var previous: Thread.UncaughtExceptionHandler? = null

    @Synchronized fun install() = runCatching {
        if (Thread.getDefaultUncaughtExceptionHandler() !== this) {
            previous = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler(this)
        }
        true
    }.getOrDefault(false)

    @Synchronized fun uninstall() = runCatching {
        if (Thread.getDefaultUncaughtExceptionHandler() === this)
            Thread.setDefaultUncaughtExceptionHandler(previous)
        true
    }.getOrDefault(false)

    override fun uncaughtException(thread: Thread, error: Throwable) {
        runCatching { client.captureError(error).get(200, TimeUnit.MILLISECONDS) }
        runCatching { previous?.uncaughtException(thread, error) }
    }
}

