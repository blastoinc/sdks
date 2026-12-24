// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "BlastoSDK",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [.library(name: "BlastoSDK", targets: ["BlastoSDK"])],
    targets: [
        .target(name: "BlastoSDK"),
        .testTarget(name: "BlastoSDKTests", dependencies: ["BlastoSDK"])
    ]
)
