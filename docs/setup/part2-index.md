# Part 2 setup

## Backend languages

- [Go](go.md) covers net/http, Gin, Echo, Fiber and Chi.
- [Rust](rust.md) covers the standard HTTP transport, HTTPS integration, Axum, Actix Web and Rocket.
- [JVM](jvm.md) covers Java 11+, Kotlin, Spring Boot, Ktor and Quarkus.
- [.NET](dotnet.md) covers C# and ASP.NET Core on .NET 8.
- [Ruby](ruby.md) covers Rack, Rails and Sinatra.

## Mobile platforms

- [Android](android.md) covers Java and Kotlin, exceptions, ANR detection and feedback.
- [iOS and macOS](ios.md) covers Swift Package Manager, SwiftUI and UIKit.
- [React Native and Expo](react-native.md) covers global hooks, native bridges and screenshot feedback.
- [Flutter](flutter.md) covers Flutter errors, guarded zones and a feedback sheet.

## Desktop platforms

- [Electron](electron.md) separates the main process, preload and renderer.
- [Tauri](tauri.md) connects a Rust plugin to a JavaScript guest.

## 1. Choose the destination

Use a checkout of this repository. The guides use local paths so you can build and test the exact revision you reviewed.
Examples with `../sdks` assume a sibling checkout. Adapt the paths to your project.

Ask your tenant administrator for the HTTPS base URL of the Blasto Core Intake Gateway and an intake-only token.
Use `BLASTO_CORE_URL` and `BLASTO_INTAKE_KEY` as runtime settings on servers.
Keep the base URL free of credentials, query strings, fragments and the intake route.
A base path such as `https://tenant.example/app` is allowed. Use plain HTTP only for a loopback test with a synthetic token.

Distributed apps cannot protect a server credential. Use a narrowly scoped intake token explicitly approved for those clients.
Keep it out of source, logs, crash payloads, renderer messages and screenshots. Never supply model provider credentials.
If a token is exposed, revoke it and replace the runtime setting.

## 2. Check the [Part 2 contract](../../spec/sdks-part2.blastospec)

Each request uses `Content-Type: application/json` and `Authorization: Bearer <intakeToken>`.
The SDK appends exactly one route to your endpoint.

| Method and path | JSON fields | Use |
| --- | --- | --- |
| `POST /api/intake/telemetry` | `message`, optional `context` or `stack` | A handled exception or an observed failure |
| `POST /api/intake/bugs` | `title`, `description` | A reproducible problem |
| `POST /api/intake/feature-requests` | `title`, `description` | A proposed improvement |

Additional context and attachments depend on the SDK. A completed submission returns success for HTTP 2xx.
Hook registration and background queue admission do not acknowledge receipt. Reports may be lost on exit, network failure, saturation or timeout.
Keep the app's normal recovery and shutdown logic. Avoid automatic retry loops and repeated installation of global handlers.

## 3. Limit what you send

Prefer a route template, a release name and a short step label. Exclude raw requests, account identifiers,
private URLs, access tokens and free-form form values. The SDKs mask common email, SSN, card, bearer, JWT and API key patterns.
Sensitive field names such as `password`, `api_key`, `Authorization` and `Set-Cookie` trigger masking of their values.
Remove any domain-specific identifiers before passing data to a client.

Only offer screenshots on screens you have reviewed. Hide sensitive content before capture and ask the user to opt in each time.
Text redaction cannot inspect pixels. Screenshot helpers use a PNG in `attachments` with `filename`, `contentType` and `dataBase64`.
Keep images under 2 MiB. A missing or invalid image may be omitted or cause a failed submission depending on the SDK.

## 4. Verify without production traffic

1. Run the local suite in the selected guide. The fixtures use injected senders or loopback and synthetic credentials.
2. Exercise all three calls with a test sender. Check method, URL, auth presence and a masked `test@example.org` in the body.
3. Return 401, 500 and a timeout. Ensure the host still handles its original response or exception.
4. For a staging check, send one synthetic event to an authorized test tenant. A 401 or 403 calls for checking the intake token and scope. For 404, check the base path for a repeated `/api/intake`. For 413, omit the attachment. Avoid printing the request headers.
