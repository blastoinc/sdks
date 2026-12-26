# iOS and macOS

[Setup and privacy](part2-index.md) · [Swift package](../../packages/mobile/ios/)

## 1. Add BlastoSDK

Use Swift 5.9+, iOS 15+ or macOS 12+. In Xcode, add the local package `packages/mobile/ios` from this checkout and link the `BlastoSDK` product to your app target. The [remote mirror](https://github.com/blastoinc/sdk-swift) is intended for simpler installation, but keep this local path until the mirror contains `Package.swift` and a release tag.

For Swift Package Manager only, use these two entries in your package dependencies and target dependencies respectively.

~~~swift
.package(path: "../sdks/packages/mobile/ios")
// In the target's dependencies array
.product(name: "BlastoSDK", package: "ios")
~~~

The only SDK setup values needed are your tenant's Intake Gateway URL (`endpoint`) and a scoped intake key (`intakeToken`). Use your application's existing configuration. Distribute only an intake token approved for public clients; no model keys or tuning are needed.
The URLSession client sends JSON with a two-second default deadline. It rejects redirects and disables cookie storage.

## 2. Capture errors

~~~swift
import BlastoSDK

let intake = BlastoClient(endpoint: endpoint, intakeToken: intakeToken)
let crashes = BlastoCrashHandler(client: intake)
crashes.install()

Task {
    _ = await intake.capture("Preview failed", context: ["step": "render"])
    _ = await intake.submitBug(title: "Blank preview", description: "Open a draft")
    _ = await intake.submitFeatureRequest(title: "Preview", description: "Add zoom")
}
~~~

Retain the client and handler at app scope. Call `crashes.capture(error)` in a Swift `catch`,
or `await intake.captureError(error)` if you need the result. The automatic handler chains the previous
uncaught Objective-C exception handler on Apple platforms. Swift traps, signals, forced termination and delivery
during shutdown are outside its guarantees. Install once and call `crashes.uninstall()` to restore the previous handler.

## 3. Present feedback

For SwiftUI put this modifier on a view with a Boolean `@State` called `showFeedback`.
A sheet with no capture closure offers text-only feedback.

~~~swift
.sheet(isPresented: $showFeedback) {
    BlastoFeedbackView(client: intake)
}
~~~

To enable screenshots, supply a closure for a reviewed `UIView` or `NSView` owned by the host.
The closure runs on the main actor only after the user selects the checkbox and sends.
Choose a safe subtree, exclude private fields and avoid capturing the feedback form itself.

~~~swift
BlastoFeedbackView(client: intake) { [weak previewView] in
    guard let previewView else { return nil }
    return BlastoScreenshot.png(of: previewView)
}
~~~

In UIKit present the hosting controller from your current view controller. Omit `screenshotView` to disable attachment capture.

~~~swift
let form = BlastoFeedbackViewController(client: intake, screenshotView: previewView)
present(form, animated: true)
~~~

Both flows send the PNG inline on the selected feedback route. The client omits non-PNG or oversized data.
For an existing form, pass a reviewed `Data` value using the `png:` parameter.

## 4. Test

Run `cd packages/mobile/ios && swift test`. Linux builds use FoundationNetworking and exclude SwiftUI, AppKit,
UIKit and the Objective-C exception hook. The XCTest suite injects a `BlastoTransport` closure to inspect requests,
exercise timeouts and simulate HTTP failures without contacting a tenant. A custom sender calls its completion with an HTTP status.

In an Apple simulator or test app verify presentation, cancellation, opt-in capture and failure recovery.
For a missing screenshot check the supplied view's lifetime and bounds. For a failed send check HTTPS and token scope
before changing any platform network settings.
