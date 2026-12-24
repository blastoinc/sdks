import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

abstract final class PiiRedactor {
  static const mask = '[REDACTED]';
  static final _key = RegExp(
    r'password|passwd|secret|token|api[-_]?key|authorization|cookie|credit[-_]?card|ssn',
    caseSensitive: false,
  );
  static final _text = RegExp(
    r'bearer\s+[a-z0-9._~+/=-]+|(?:sk-|ghp_|akia|xai-)[a-z0-9_-]+|eyj[a-z0-9_-]*\.[a-z0-9_-]+\.[a-z0-9_-]+|[a-z0-9._%+-]{1,254}@[a-z0-9.-]+\.[a-z]{2,}|\d{3}[- ]\d{2}[- ]\d{4}|(?:\d[ -]?){12,18}\d|\d{9}',
    caseSensitive: false,
  );

  static String redactString(String text) => text.replaceAll(_text, mask);

  static Object? redactValue(Object? value, [int depth = 0]) {
    if (depth > 24) return mask;
    if (value is String) return redactString(value);
    if (value is Map) {
      final out = <String, Object?>{};
      for (final entry in value.entries) {
        final key = entry.key as String;
        out[redactString(key)] =
            _key.hasMatch(key) ? mask : redactValue(entry.value, depth + 1);
      }
      return out;
    }
    if (value is List) {
      return value.map((item) => redactValue(item, depth + 1)).toList();
    }
    if (value is num) return value.abs() >= 100000000 ? mask : value;
    if (value == null || value is bool) return value;
    throw const FormatException('Expected JSON data');
  }

  static Map<String, Object?> redactHeaders(Map<String, Object?> headers) =>
      redactValue(headers) as Map<String, Object?>;
}

typedef Transport = Future<int> Function(
    Uri url, Map<String, String> headers, String body);

class BlastoClient {
  final String endpoint;
  final String? _token;
  final Duration timeout;
  final Transport? _transport;
  int _pending = 0;

  BlastoClient({
    required this.endpoint,
    required String intakeToken,
    this.timeout = const Duration(seconds: 2),
    Transport? transport,
  })  : _transport = transport,
        _token = RegExp(r'^(?!sk-|xai-|ghp_|akia)[a-z0-9._~+/=-]+$',
                    caseSensitive: false)
                .hasMatch(intakeToken)
            ? intakeToken
            : null;

  Future<bool> captureError(Object error,
          {StackTrace? stack, Map<String, Object?>? context}) =>
      _post(
          'telemetry',
          () => {
                'message': error.toString(),
                if (stack != null) 'stack': stack.toString(),
                if (context != null) 'context': context,
              });

  Future<bool> submitBug(String title, String description, {Uint8List? png}) =>
      _post('bugs', () => {'title': title, 'description': description}, png);

  Future<bool> submitFeatureRequest(String title, String description,
          {Uint8List? png}) =>
      _post('feature-requests',
          () => {'title': title, 'description': description}, png);

  Future<bool> _post(String route, Map<String, Object?> Function() build,
      [Uint8List? png]) async {
    if (_token == null || _pending >= 8 || timeout <= Duration.zero)
      return false;
    _pending++;
    HttpClient? client;
    try {
      final base = Uri.parse(endpoint);
      if (!['http', 'https'].contains(base.scheme) ||
          base.host.isEmpty ||
          base.hasQuery ||
          base.hasFragment ||
          base.userInfo.isNotEmpty) return false;
      final url = Uri.parse(
          endpoint.replaceFirst(RegExp(r'/+$'), '') + '/api/intake/$route');
      final headers = {
        'Authorization': 'Bearer $_token',
        'Content-Type': 'application/json'
      };
      final event = PiiRedactor.redactHeaders(build());
      if (png != null &&
          png.length >= 8 &&
          png.length <= 2097152 &&
          base64Encode(png.sublist(0, 8)) == 'iVBORw0KGgo=') {
        event['attachments'] = [
          {
            'filename': 'screenshot.png',
            'contentType': 'image/png',
            'dataBase64': base64Encode(png)
          }
        ];
      }
      final body = jsonEncode(event);
      Future<int> send() async {
        final transport = _transport;
        if (transport != null) return transport(url, headers, body);
        final http = HttpClient()..connectionTimeout = timeout;
        client = http;
        final request = await http.postUrl(url);
        request.followRedirects = false;
        headers.forEach(request.headers.set);
        request.add(utf8.encode(body));
        final response = await request.close();
        return response.statusCode;
      }

      final status = await send().timeout(timeout);
      return status >= 200 && status < 300;
    } catch (_) {
      return false;
    } finally {
      _pending--;
      try {
        client?.close(force: true);
      } catch (_) {}
    }
  }
}
