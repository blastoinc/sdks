import 'dart:convert';
import 'dart:ui';
import 'package:blasto_flutter/blasto_flutter.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import '../tool/contracts.dart' as contracts;

void main() {
  test('transport, redaction and failure handling', contracts.main);
  final sent = <Map>[];
  final client = BlastoClient(
      endpoint: 'https://tenant',
      intakeToken: 'intake',
      transport: (uri, headers, body) async {
        sent.add(jsonDecode(body) as Map);
        return 202;
      });
  setUp(sent.clear);
  test('hooks chain, capture and restore', () async {
    final dispatcher = PlatformDispatcher.instance;
    final old = dispatcher.onError;
    final framework = FlutterError.onError;
    dispatcher.onError = (e, s) => true;
    FlutterError.onError = (details) => throw StateError('handler');
    final uninstall = installBlastoHandlers(client);
    try {
      FlutterError.onError!(FlutterErrorDetails(exception: 'framework'));
      expect(dispatcher.onError!('platform', StackTrace.current), isTrue);
      runBlastoGuarded(client, () => throw 'zone');
      await Future<void>.delayed(Duration.zero);
      expect(sent.map((m) => m['message']), ['framework', 'platform', 'zone']);
      uninstall();
      expect(dispatcher.onError!('previous', StackTrace.current), isTrue);
    } finally {
      dispatcher.onError = old;
      FlutterError.onError = framework;
    }
  });
  testWidgets('sheet sends feedback without automatic capture', (tester) async {
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: Builder(
                builder: (context) => TextButton(
                    onPressed: () => showModalBottomSheet<bool>(
                        context: context,
                        isScrollControlled: true,
                        builder: (_) => BlastoFeedbackSheet(
                            client: client, screenshotKey: GlobalKey())),
                    child: const Text('Feedback'))))));
    await tester.tap(find.text('Feedback'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'test@example.com');
    await tester.pump();
    await tester.tap(find.text('Send'));
    await tester.pumpAndSettle();
    expect(sent.single['title'], '[REDACTED]');
    expect(sent.single.containsKey('attachments'), isFalse);
  });
}
