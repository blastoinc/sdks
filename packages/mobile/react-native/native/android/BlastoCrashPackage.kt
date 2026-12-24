package com.blastoinc.reactnative

import com.blastoinc.android.BlastoClient
import com.blastoinc.android.BlastoCrashHandler
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager

/** Register this package with a native client in MainApplication. */
class BlastoCrashPackage(client: BlastoClient) : ReactPackage {
    private val handler = BlastoCrashHandler(client)

    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
        listOf(BlastoCrashModule(context, handler))

    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}

class BlastoCrashModule(
    context: ReactApplicationContext,
    private val handler: BlastoCrashHandler
) : ReactContextBaseJavaModule(context) {
    override fun getName() = "BlastoCrash"

    @ReactMethod fun install(promise: Promise) {
        runCatching { promise.resolve(handler.install()) }
    }

    @ReactMethod fun uninstall(promise: Promise) {
        runCatching { promise.resolve(handler.uninstall()) }
    }

    override fun invalidate() {
        handler.uninstall()
        super.invalidate()
    }
}
