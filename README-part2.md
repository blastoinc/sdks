# Blasto SDKs, Part 2

Send sanitized errors, bugs and feature requests to your tenant's Blasto Core Intake Gateway.
Start with [configuration and delivery](docs/setup/part2-index.md) and choose your host below.
Each core uses the language or platform runtime. Framework adapters use your app's existing framework.

## Backend languages

| Package | Walkthrough |
| --- | --- |
| [Go](packages/go/) | [net/http, Gin, Echo, Fiber and Chi](docs/setup/go.md) |
| [Rust](packages/rust/) | [Transport, Axum, Actix Web and Rocket](docs/setup/rust.md) |
| [Java and Kotlin](packages/jvm/) | [JVM, Spring Boot, Ktor and Quarkus](docs/setup/jvm.md) |
| [C#](packages/dotnet/) | [.NET 8 and ASP.NET Core](docs/setup/dotnet.md) |
| [Ruby](packages/ruby/) | [Rack, Rails and Sinatra](docs/setup/ruby.md) |

## Mobile platforms

| Package | Walkthrough |
| --- | --- |
| [Android](packages/mobile/android/) | [Kotlin, Java, crash and ANR capture](docs/setup/android.md) |
| [iOS and macOS](packages/mobile/ios/) | [Swift Package, SwiftUI and UIKit](docs/setup/ios.md) |
| [React Native](packages/mobile/react-native/) | [JavaScript, Expo and native crash bridges](docs/setup/react-native.md) |
| [Flutter](packages/mobile/flutter/) | [Dart, error hooks and feedback](docs/setup/flutter.md) |

## Desktop platforms

| Package | Walkthrough |
| --- | --- |
| [Electron](packages/desktop/electron/) | [Main, preload, renderer and feedback](docs/setup/electron.md) |
| [Tauri](packages/desktop/tauri/) | [Rust plugin and JavaScript guest](docs/setup/tauri.md) |

## Local checks

Run `node scripts/verify-part2.mjs` and `python3 scripts/blastospec_coverage.py` at the repository root.
The [Part 2 contract](spec/sdks-part2.blastospec) lists all three POST routes.
Each walkthrough includes package tests and the framework or device checks to run in your app.

## Reporting issues

Use [github.com/blastoinc/bugs](https://github.com/blastoinc/bugs) for bug reports and feature requests.
Include the SDK and runtime versions and a sanitized reproduction. Leave out credentials and customer data.
