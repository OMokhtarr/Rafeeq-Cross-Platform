// swift-tools-version: 5.9
// What the app and its widgets share: the prayer engine, the rules the
// widgets follow, and the data the app hands them through the App Group.
// RafeeqWidgetUI holds the widgets' views, apart from the extension that
// serves them, so `swift test` can draw them on a Mac without a simulator.
// RafeeqRecite is recite mode's listener, for the app only: it brings a 25 MB
// model with it.
import PackageDescription

let package = Package(
    name: "RafeeqCore",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [
        .library(name: "RafeeqCore", targets: ["RafeeqCore"]),
        .library(name: "RafeeqWidgetUI", targets: ["RafeeqWidgetUI"]),
        .library(name: "RafeeqRecite", targets: ["RafeeqRecite"]),
    ],
    dependencies: [
        // The Swift sibling of the adhan libraries Android and the web code use.
        .package(url: "https://github.com/batoulapps/adhan-swift", exact: "1.5.0"),
        // Keep to the version in android/app/build.gradle, so both phones judge alike.
        .package(url: "https://github.com/Golden-Quran/tasmee-engine", exact: "0.4.9"),
    ],
    targets: [
        .target(name: "RafeeqCore", dependencies: [.product(name: "Adhan", package: "adhan-swift")]),
        .target(name: "RafeeqWidgetUI", dependencies: ["RafeeqCore"]),
        .target(name: "RafeeqRecite", dependencies: [.product(name: "TasmeeEngine", package: "tasmee-engine")]),
        .testTarget(name: "RafeeqCoreTests", dependencies: ["RafeeqCore", "RafeeqWidgetUI"]),
        .testTarget(
            name: "RafeeqReciteTests",
            dependencies: ["RafeeqRecite", .product(name: "TasmeeEngine", package: "tasmee-engine")]),
    ]
)
