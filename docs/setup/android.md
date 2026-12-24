# Android

[Setup and privacy](part2-index.md) · [Library](../../packages/mobile/android/)

## 1. Add the library

Use a JDK 17 build, Android compile SDK 35, min SDK 24 or newer and a Gradle version compatible
with Android Gradle Plugin 8.7.3. The project uses Kotlin 2.0.21.
To build the checkout separately, run `gradle assembleRelease` in `packages/mobile/android`.
Copy `build/outputs/aar/blasto-android-release.aar` to your application's `app/libs` and reference it in `app/build.gradle.kts`.

~~~kotlin
dependencies {
    implementation(files("libs/blasto-android-release.aar"))
}
~~~

Use the AAR produced by your build if the project name differs. The library manifest includes `INTERNET`.
A local AAR does not carry dependency metadata. A Java-only host also needs the Kotlin standard runtime, matching the library compiler.
You can instead include the source as a library module with your project's Android and Kotlin plugin versions aligned.

## 2. Configure application capture

Obtain a tenant URL and a token approved for distributed apps. The variables `endpoint` and `intakeToken` below
represent values from that configuration. Keep one client for the process.

~~~kotlin
import com.blastoinc.android.*

val intake = BlastoClient(endpoint, intakeToken)
val crashes = BlastoCrashHandler(intake)
val watchdog = AnrWatchdog(intake, 5000L)
crashes.install()
watchdog.start()
~~~

Run installation from `Application.onCreate` and keep the two handles.
The crash handler briefly attempts delivery and forwards to the previous uncaught exception handler.
The watchdog posts a heartbeat to the main looper. A missed heartbeat beyond the threshold produces one report
until the looper responds. Pause it with `watchdog.close()` during debugging to avoid breakpoint noise.
Call `crashes.uninstall()` when removing capture. Avoid installing two crash handlers for the same SDK.

## 3. Send reports or show the sheet

~~~kotlin
intake.captureError(IllegalStateException("Preview failed"), mapOf("step" to "render"))
intake.submitBug("Blank preview", "Open a draft")
intake.submitFeatureRequest("Preview", "Add zoom")
BlastoFeedbackSheet(intake).show(activity)
~~~

Use the last line from a foreground Activity's main thread after a user action. The dialog can submit a bug or feature.
The unchecked screenshot option captures the Activity's decor view, downscaled to at most 1280 pixels on its longest side.
It skips secure windows. Offer it only when the underlying screen is safe to capture.
You can also pass a reviewed PNG byte array as the third argument to either feedback call.

Java callers can use the generated overloads. Each client call returns a `CompletableFuture<Boolean>`.
Do not wait on the UI thread. Post UI changes back to the Activity thread.

~~~java
BlastoClient intake = new BlastoClient(endpoint, intakeToken);
intake.captureError(new IllegalStateException("Preview failed"));
new BlastoFeedbackSheet(intake).show(activity);
~~~

## 4. Test

Run `gradle testDebugUnitTest` with the Android SDK and cached Gradle artifacts.
For the portable suite, run from `packages/mobile/android` with Kotlin 1.9.25+ and a JDK.

~~~sh
src=com/blastoinc/android
kotlinc src/main/kotlin/$src/BlastoClient.kt src/main/kotlin/$src/BlastoCrashHandler.kt \
  src/test/kotlin/$src/ClientChecks.kt -include-runtime -d /tmp/blasto-checks.jar
java -cp /tmp/blasto-checks.jar com.blastoinc.android.ClientChecks
~~~

On a test device open the dialog twice, first without a screenshot and then on a safe screen with consent.
Check a synthetic 503 using a custom `Transport` and confirm the UI stays responsive.
A rejected URL, invalid token, sender saturation or timeout resolves to false.
