import 'dart:async';
import 'dart:ui';
import 'package:flutter/foundation.dart';
import 'client.dart';

/// Install once after binding initialization. Call the returned function on teardown.
VoidCallback installBlastoHandlers(BlastoClient client) {
  final dispatcher = PlatformDispatcher.instance;
  final previousFlutter = FlutterError.onError;
  final previousPlatform = dispatcher.onError;
  void framework(FlutterErrorDetails details) {
    unawaited(client.captureError(details.exception, stack: details.stack));
    try {
      previousFlutter?.call(details);
    } catch (_) {}
  }

  bool platform(Object error, StackTrace stack) {
    unawaited(client.captureError(error, stack: stack));
    try {
      return previousPlatform?.call(error, stack) ?? false;
    } catch (_) {
      return false;
    }
  }

  FlutterError.onError = framework;
  dispatcher.onError = platform;
  return () {
    if (FlutterError.onError == framework)
      FlutterError.onError = previousFlutter;
    if (dispatcher.onError == platform) dispatcher.onError = previousPlatform;
  };
}

/// Initialize bindings and runApp inside the same zone.
void runBlastoGuarded(BlastoClient client, void Function() start,
    {void Function(Object, StackTrace)? onError}) {
  runZonedGuarded(start, (Object error, StackTrace stack) {
    unawaited(client.captureError(error, stack: stack));
    try {
      onError?.call(error, stack);
    } catch (_) {}
  });
}
