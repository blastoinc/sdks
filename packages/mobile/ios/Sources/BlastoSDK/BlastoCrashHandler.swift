import Foundation

public final class BlastoCrashHandler {
    private let client: BlastoClient
    public init(client: BlastoClient) { self.client = client }

    public func capture(_ error: Error) {
        Task { _ = await client.captureError(error) }
    }

    #if canImport(ObjectiveC)
    private static let lock = NSLock()
    private static var active: BlastoCrashHandler?
    private static var previous: NSUncaughtExceptionHandler?

    private static func handle(_ exception: NSException) {
        guard lock.try() else { return }
        let handler = active
        let forward = previous
        lock.unlock()
        if let handler {
            let message = exception.reason ?? exception.name.rawValue
            Task { _ = await handler.client.capture(message) }
        }
        forward?(exception)
    }
    #endif

    /// Install once at startup. Objective-C exceptions are best effort on Apple platforms.
    @discardableResult public func install() -> Bool {
        #if canImport(ObjectiveC)
        Self.lock.lock()
        defer { Self.lock.unlock() }
        guard Self.active == nil else { return Self.active === self }
        Self.previous = NSGetUncaughtExceptionHandler()
        Self.active = self
        NSSetUncaughtExceptionHandler { exception in BlastoCrashHandler.handle(exception) }
        return true
        #else
        return false
        #endif
    }

    public func uninstall() {
        #if canImport(ObjectiveC)
        Self.lock.lock()
        defer { Self.lock.unlock() }
        guard Self.active === self else { return }
        NSSetUncaughtExceptionHandler(Self.previous)
        Self.active = nil
        Self.previous = nil
        #endif
    }
}
