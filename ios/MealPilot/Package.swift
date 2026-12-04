// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "MealPilot",
    platforms: [
        .iOS(.v17),
    ],
    products: [
        // An xtool project should contain exactly one library product,
        // representing the main app.
        .library(
            name: "MealPilot",
            targets: ["MealPilot"]
        ),
    ],
    targets: [
        .target(
            name: "MealPilot"
        ),
    ]
)
