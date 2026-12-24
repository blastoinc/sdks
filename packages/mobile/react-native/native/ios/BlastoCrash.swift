import BlastoSDK
import React
import Foundation

@objc(BlastoCrash)
final class BlastoCrash: NSObject {
    // Set during native startup, before the JS bundle runs.
    static var handler: BlastoCrashHandler?

    @objc static func requiresMainQueueSetup() -> Bool { false }

    @objc(install:rejecter:)
    func install(_ resolve: RCTPromiseResolveBlock, rejecter: RCTPromiseRejectBlock) {
        resolve(Self.handler?.install() ?? false)
    }

    @objc(uninstall:rejecter:)
    func uninstall(_ resolve: RCTPromiseResolveBlock, rejecter: RCTPromiseRejectBlock) {
        Self.handler?.uninstall()
        resolve(Self.handler != nil)
    }
}
