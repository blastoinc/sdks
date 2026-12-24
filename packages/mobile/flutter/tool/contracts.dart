import 'dart:async';
import 'dart:convert';
import '../lib/src/client.dart';

void check(bool ok, String label) {
  if (!ok) throw StateError(label);
}

Future<void> main() async {
  final routes = <String>[];
  final reports = <Map>[];
  BlastoClient fixture(Transport send, {String token = 'intake'}) =>
      BlastoClient(
          endpoint: 'https://tenant/',
          intakeToken: token,
          timeout: const Duration(milliseconds: 100),
          transport: send);
  final client = fixture((url, headers, body) async {
    check(headers['Authorization'] == 'Bearer intake', 'auth');
    check(
        !body.contains('leak') && body.contains('[REDACTED]'), 'sanitization');
    routes.add(url.path);
    reports.add(jsonDecode(body) as Map);
    return 202;
  });
  check(
      await client.captureError('leak@test.org', context: {
        'items': [
          {'cookie': 'leak'}
        ]
      }),
      'capture');
  check(await client.submitBug('title', 'Bearer leak'), 'bug');
  check(
      await client.submitFeatureRequest('title', 'ghp_leak',
          png: base64Decode('iVBORw0KGgoAAA==')),
      'feature');
  check(
      routes.join(',') ==
          '/api/intake/telemetry,/api/intake/bugs,/api/intake/feature-requests',
      'routes');
  check(
      !reports[1].containsKey('attachments') &&
          reports[2]['attachments'][0]['dataBase64'] == 'iVBORw0KGgoAAA==',
      'attachment');
  for (final value in [
    '111-22-3333',
    '4111 1111 1111 1111',
    'eyJabc.de.fg',
    'sk-example',
    'AKIAEXAMPLE',
    'xai-example'
  ]) {
    check(PiiRedactor.redactString(value) == PiiRedactor.mask, 'text');
  }
  for (final key
      in 'password passwd secret token api_key apikey authorization cookie set-cookie credit_card ssn'
          .split(' ')) {
    check(PiiRedactor.redactHeaders({key: 'bad'})[key] == PiiRedactor.mask,
        'headers');
  }
  for (final send in <Transport>[
    (u, h, b) => throw StateError('offline'),
    (u, h, b) => Completer<int>().future,
    for (final code in [302, 400, 503]) (u, h, b) async => code,
  ]) {
    check(!await fixture(send).captureError('error'), 'failure');
  }
  final ok = fixture((u, h, b) async => 200);
  check(!await ok.captureError('bad', context: {'value': Object()}),
      'serialization');
  check(
      !await fixture((u, h, b) async => 200, token: 'sk-invalid')
          .captureError('bad'),
      'credential');
  print('Dart client contracts passed');
}
