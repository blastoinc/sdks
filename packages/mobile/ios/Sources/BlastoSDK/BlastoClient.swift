import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Custom senders receive a sanitized request and complete with an HTTP status.
public typealias BlastoTransport = (URLRequest, @escaping (Int) -> Void) throws -> Void

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

// A timeout, a thrown transport error and a late completion can race.
private final class Delivery {
    private let lock = NSLock()
    private var callback: ((Bool) -> Void)?

    init(_ callback: @escaping (Bool) -> Void) { self.callback = callback }

    func finish(_ ok: Bool) {
        lock.lock()
        let action = callback
        callback = nil
        lock.unlock()
        action?(ok)
    }
}

public final class BlastoClient {
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        return URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }()
    private let base: URL?
    private let token: String?
    private let timeout: TimeInterval
    private let transport: BlastoTransport
    private let slots = DispatchSemaphore(value: 8)

    public init(endpoint: String, intakeToken: String, timeout: TimeInterval = 2,
                transport: BlastoTransport? = nil) {
        let parts = URLComponents(string: endpoint)
        if let parts, let scheme = parts.scheme, ["https", "http"].contains(scheme),
           parts.host?.isEmpty == false, parts.user == nil, parts.password == nil,
           parts.query == nil, parts.fragment == nil {
            base = parts.url
        } else {
            base = nil
        }
        let allowed = #"(?i)\A(?!sk-|ghp_|akia|xai-)[a-z0-9._~+/=-]+\z"#
        token = intakeToken.range(of: allowed, options: .regularExpression) == nil ? nil : intakeToken
        self.timeout = timeout.isFinite && timeout > 0 ? min(timeout, 60) : 2
        self.transport = transport ?? { request, complete in
            Self.session.dataTask(with: request) { _, response, error in
                complete(error == nil ? (response as? HTTPURLResponse)?.statusCode ?? 0 : 0)
            }.resume()
        }
    }

    public func captureError(_ error: Error, context: [String: Any] = [:]) async -> Bool {
        await capture(String(describing: error), context: context)
    }

    public func capture(_ message: String, context: [String: Any] = [:]) async -> Bool {
        await post("telemetry", ["message": message, "context": context])
    }

    public func submitBug(title: String, description: String, png: Data? = nil) async -> Bool {
        await post("bugs", ["title": title, "description": description], png: png)
    }

    public func submitFeatureRequest(title: String, description: String, png: Data? = nil) async -> Bool {
        await post("feature-requests", ["title": title, "description": description], png: png)
    }

    private func post(_ route: String, _ fields: [String: Any], png: Data? = nil) async -> Bool {
        guard let base, let token, slots.wait(timeout: .now()) == .success else { return false }
        defer { slots.signal() }
        guard var event = PiiRedactor.redactValue(fields) as? [String: Any] else { return false }
        if let png, png.count <= 2_097_152, png.starts(with: [137,80,78,71,13,10,26,10]) {
            event["attachments"] = [["filename": "screenshot.png", "contentType": "image/png",
                                     "dataBase64": png.base64EncodedString()]]
        }
        guard JSONSerialization.isValidJSONObject(event),
              let body = try? JSONSerialization.data(withJSONObject: event) else { return false }
        var request = URLRequest(url: base.appendingPathComponent("api/intake/" + route),
                                 timeoutInterval: timeout)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        request.httpBody = body
        return await deliver(request)
    }

    private func deliver(_ request: URLRequest) async -> Bool {
        await withCheckedContinuation { continuation in
            let delivery = Delivery { continuation.resume(returning: $0) }
            DispatchQueue.global().asyncAfter(deadline: .now() + timeout) { delivery.finish(false) }
            DispatchQueue.global(qos: .utility).async { [transport] in
                do {
                    try transport(request) { delivery.finish((200..<300).contains($0)) }
                } catch {
                    delivery.finish(false)
                }
            }
        }
    }
}
