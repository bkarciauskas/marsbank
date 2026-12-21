// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "MarsBankCore",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
    ],
    products: [
        .library(
            name: "MarsBankCore",
            targets: ["MarsBankCore"]
        ),
    ],
    targets: [
        .target(
            name: "MarsBankCore"
        ),
        .testTarget(
            name: "MarsBankCoreTests",
            dependencies: ["MarsBankCore"]
        ),
    ]
)
