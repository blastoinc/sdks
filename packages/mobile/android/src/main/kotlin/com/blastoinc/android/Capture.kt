package com.blastoinc.android

import android.os.Handler
import android.os.Looper
import java.util.concurrent.atomic.AtomicBoolean

class AnrWatchdog @JvmOverloads constructor(
    private val client: BlastoClient, private val thresholdMs: Long = 5000
) : AutoCloseable {
    private var worker: Thread? = null

    @Synchronized fun start() = runCatching {
        if (worker?.isAlive != true) {
            val main = Handler(Looper.getMainLooper())
            worker = Thread({
                runCatching {
                    val pending = AtomicBoolean(false)
                    while (!Thread.currentThread().isInterrupted) {
                        if (pending.compareAndSet(false, true)) {
                            if (!main.post { pending.set(false) }) break
                            Thread.sleep(thresholdMs.coerceAtLeast(500))
                            if (pending.get()) client.captureError(IllegalStateException("Main thread unresponsive"))
                        } else Thread.sleep(250)
                    }
                }
            }, "blasto-watchdog").apply { isDaemon = true; start() }
        }
        true
    }.getOrDefault(false)

    @Synchronized override fun close() {
        runCatching { worker?.interrupt() }
        worker = null
    }
}
