// swift-tools-version: 5.9
// What the app and its widgets share: the prayer engine, the rules the
// widgets follow, and the data the app hands them through the App Group.
// RafeeqWidgetUI holds the widgets' views, apart from the extension that
// serves them, so `swift test` can draw them on a Mac without a simulator.
import PackageDescription

let package = Package(
    name: "RafeeqCore",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [
        .library(name: "RafeeqCore", targets: ["RafeeqCore"]),
        .library(name: "RafeeqWidgetUI", targets: ["RafeeqWidgetUI"]),
    ],
    dependencies: [
        // The Swift sibling of the adhan libraries Android and the web code use.
        .package(url: "https://github.com/batoulapps/adhan-swift", exact: "1.5.0"),
    ],
    targets: [
        .target(name: "RafeeqCore", dependencies: [.product(name: "Adhan", package: "adhan-swift")]),
        .target(name: "RafeeqWidgetUI", dependencies: ["RafeeqCore"]),
        .testTarget(name: "RafeeqCoreTests", dependencies: ["RafeeqCore", "RafeeqWidgetUI"]),
    ]
)
