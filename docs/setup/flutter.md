# Flutter

[Setup and privacy](part2-index.md) · [Package](../../packages/mobile/flutter/)

## 1. Add the local dependency

Use Dart 3.3+ and Flutter 3.19+ for native apps. The built-in sender uses `dart:io`.
Add the following to your app's `pubspec.yaml`, then run `flutter pub get`.
On Android check that the release manifest includes `android.permission.INTERNET`.
On sandboxed macOS enable outgoing network connections.

~~~yaml
dependencies:
  flutter:
    sdk: flutter
  blasto_flutter:
    path: ../sdks/packages/mobile/flutter
~~~

## 2. Install error capture at startup

Use the tenant base URL and a token scoped to distributed clients. In the example,
`endpoint` and `intakeToken` come from your app configuration and `MyApp` is the root widget.

~~~dart
import 'package:blasto_flutter/blasto_flutter.dart';
import 'package:flutter/material.dart';

final intake = BlastoClient(endpoint: endpoint, intakeToken: intakeToken);
late final VoidCallback uninstall;

void main() {
  runBlastoGuarded(intake, () {
    WidgetsFlutterBinding.ensureInitialized();
    uninstall = installBlastoHandlers(intake);
    runApp(const MyApp());
  });
}
~~~

Keep binding initialization and `runApp` in the same zone. `installBlastoHandlers` chains
`FlutterError.onError` and `PlatformDispatcher.instance.onError` and preserves the earlier dispatcher result.
Call `uninstall()` before replacing the handlers in tests. Pass `onError:` to `runBlastoGuarded` to keep your own
uncaught zone error policy. Register independently in any additional isolate that needs reporting.

## 3. Handle errors and feedback

~~~dart
await intake.captureError(StateError('Preview failed'), context: {'step': 'render'});
await intake.submitBug('Blank preview', 'Open a draft');
await intake.submitFeatureRequest('Preview', 'Add zoom');
~~~

For caught exceptions pass `stack: stackTrace` if the stack is safe to share.
Each method returns a `Future<bool>`. The HTTP sender closes the connection on a timeout or failure.

Create a `GlobalKey` in your widget's State. Wrap only the safe preview in a `RepaintBoundary`.

~~~dart
final previewKey = GlobalKey();

// In build
RepaintBoundary(key: previewKey, child: const Text('Public preview'))
~~~

Open the sheet from a button callback. Leave out `screenshotKey` for a text-only form.

~~~dart
final sent = await showModalBottomSheet<bool>(
  context: context,
  isScrollControlled: true,
  builder: (_) => BlastoFeedbackSheet(client: intake, screenshotKey: previewKey),
);
~~~

A checked screenshot option captures the selected boundary on send. A missing or unpainted boundary can yield text-only feedback.
On success the route returns true. Dismissal can return null. A network failure leaves the form open for retry.

## 4. Verify

From `packages/mobile/flutter` run `flutter pub get --offline` with the Flutter SDK test artifacts cached,
then `flutter test --no-pub`. For the transport and privacy checks alone run `dart tool/contracts.dart`.
The tests use an injected `transport: (url, headers, body) async => 202`.
On a test device try a failed request with connectivity disabled, then retry after reconnecting. Check that the consent
option starts unchecked and never captures outside your chosen boundary.
