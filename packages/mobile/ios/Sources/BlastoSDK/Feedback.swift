#if canImport(SwiftUI)
import SwiftUI

/// Pass a capture closure for a reviewed view. It runs only on explicit consent.
@MainActor public struct BlastoFeedbackView: View {
    private let client: BlastoClient
    private let capture: (() throws -> Data?)?
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var details = ""
    @State private var feature = false
    @State private var attach = false
    @State private var busy = false
    @State private var failed = false

    public init(client: BlastoClient, capture: (() throws -> Data?)? = nil) {
        self.client = client
        self.capture = capture
    }

    public var body: some View {
        Form {
            TextField("Title", text: $title)
            TextEditor(text: $details).frame(minHeight: 80).accessibilityLabel("Details")
            Toggle("Feature request", isOn: $feature)
            if capture != nil { Toggle("Include screenshot", isOn: $attach) }
            if failed { Text("Could not send. Try again.").foregroundColor(.red) }
            Button("Send", action: send)
                .disabled(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            Button("Cancel") { dismiss() }
        }
        .padding()
        .disabled(busy)
    }

    private func send() {
        busy = true
        failed = false
        let png: Data? = attach ? (try? capture?()) : nil
        Task {
            let ok: Bool
            if feature {
                ok = await client.submitFeatureRequest(title: title, description: details, png: png)
            } else {
                ok = await client.submitBug(title: title, description: details, png: png)
            }
            busy = false
            failed = !ok
            if ok { dismiss() }
        }
    }
}

#if canImport(UIKit)
import UIKit

@MainActor public enum BlastoScreenshot {
    public static func png(of view: UIView) -> Data? {
        let bounds = view.bounds
        guard !bounds.isEmpty, bounds.width.isFinite, bounds.height.isFinite else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = min(1, 1280 / max(bounds.width, bounds.height))
        return UIGraphicsImageRenderer(bounds: bounds, format: format).pngData { context in
            view.layer.render(in: context.cgContext)
        }
    }
}

@MainActor public final class BlastoFeedbackViewController: UIHostingController<BlastoFeedbackView> {
    public init(client: BlastoClient, screenshotView: UIView? = nil) {
        let capture: (() throws -> Data?)?
        if let view = screenshotView {
            capture = { [weak view] in
                guard let view else { return nil }
                return BlastoScreenshot.png(of: view)
            }
        } else {
            capture = nil
        }
        super.init(rootView: BlastoFeedbackView(client: client, capture: capture))
        modalPresentationStyle = .pageSheet
    }

    @available(*, unavailable)
    required public init?(coder: NSCoder) { return nil }
}
#elseif canImport(AppKit)
import AppKit

@MainActor public enum BlastoScreenshot {
    public static func png(of view: NSView) -> Data? {
        let bounds = view.bounds
        guard !bounds.isEmpty, max(bounds.width, bounds.height) <= 2048,
              let bitmap = view.bitmapImageRepForCachingDisplay(in: bounds) else { return nil }
        view.cacheDisplay(in: bounds, to: bitmap)
        return bitmap.representation(using: .png, properties: [:])
    }
}
#endif
#endif
