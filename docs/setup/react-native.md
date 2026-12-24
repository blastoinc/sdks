# React Native and Expo

[Setup and privacy](part2-index.md) · [Package](../../packages/mobile/react-native/)

## 1. Add the JavaScript package

From the app directory run `npm install ../sdks/packages/mobile/react-native`.
The package includes TypeScript declarations. It uses the host's `fetch` and optional `AbortController`.
Supply a tenant HTTPS endpoint and an intake token suitable for a distributed app.

~~~ts
import {
  createClient, installGlobalHandlers, submitFeedbackWithScreenshot,
} from "@blastoinc/react-native-sdk";

const client = createClient({ endpoint, intakeToken, timeoutMs: 2000 });
const uninstall = installGlobalHandlers(client);
void client.captureError(new Error("Preview failed"), { step: "render" });
void client.submitBug("Blank preview", "Open a draft");
void client.submitFeatureRequest("Preview", "Add zoom");
~~~

Register once near the JS entry point. The handler chains the previous `ErrorUtils` handler.
Rejection capture uses `unhandledrejection` events or `onunhandledrejection` where the runtime supplies them.
Handle application promises explicitly in runtimes without rejection events.
Call `uninstall()` on teardown or before reinstallation during fast refresh.

## 2. Expo shortcut

~~~ts
import { installExpo } from "@blastoinc/react-native-sdk";

const { client, uninstall } = installExpo({ endpoint, intakeToken });
~~~

Use this in place of the separate setup calls. In Expo Go the JS hooks work according to the runtime's available APIs.
Custom native modules require a development or production build of your app.

## 3. Optional native crash bridge

The files under [native](../../packages/mobile/react-native/native/) are host integration sources.
They target the React Native native-module bridge. Include only the platform sources you use.

1. On Android link the [Android SDK](android.md), copy `native/android/BlastoCrashPackage.kt` into the application source tree,
   then add `BlastoCrashPackage(intake)` to `MainApplication.getPackages()` using a native `BlastoClient`.
2. On iOS link [BlastoSDK](ios.md), add both `native/ios/BlastoCrash.swift` and `BlastoCrash.m` to the app target,
   and set `BlastoCrash.handler = BlastoCrashHandler(client: intake)` during startup before JS loads.
3. Rebuild the native app. Register the JS handlers with the bridge once. The module exposes only installation and removal.
   Leave the native credentials in the native client.

~~~ts
import { NativeModules } from "react-native";
import { NativeCrashBridge, installGlobalHandlers } from "@blastoinc/react-native-sdk";

const bridge = new NativeCrashBridge(NativeModules.BlastoCrash);
const stop = installGlobalHandlers(client, globalThis, bridge);
~~~

For Expo pass the same bridge as the third argument to `installExpo` with `globalThis` second.
Missing native modules return false from `bridge.install()`. Confirm the module name and rebuild after native changes.

## 4. Submit feedback

Use your host's screenshot facility. Supply a function returning a Promise of raw base64 PNG data without a data URL prefix.
The example assumes a user-controlled `includeScreenshot` checkbox and a method `captureSafePreview` that excludes private content.

~~~ts
const sent = await submitFeedbackWithScreenshot(client, {
  kind: "bug", title: "Blank preview", description: "Open a draft", includeScreenshot,
}, () => captureSafePreview());
~~~

Use `kind: "feature"` for an idea. Capture is skipped by default. A thrown or timed-out capture can fall back to text.
A malformed image can return false. Keep the draft editable on failure.

## 5. Test

Run `cd packages/mobile/react-native && node --test` using Node 22.
The tests use synthetic globals, a bridge stub and injected fetch. On a device verify hook cleanup, a rejected promise,
and one consented screenshot. Avoid crashing a production app to verify native wiring.
