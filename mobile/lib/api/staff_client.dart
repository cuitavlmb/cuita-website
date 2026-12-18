import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

import '../config.dart';
import 'api_client.dart' show ApiException;

/// Client for the web-portal APIs (teacher, admin, super admin, content manager).
/// Those routes use a login cookie: the app keeps the token the login returned and sends it as the `sid` cookie.
class StaffApi {
  String? _token;
  String? get token => _token;
  // a different login (or a logout) must never see the lists the previous one loaded
  set token(String? v) {
    if (v != _token) clearCache();
    _token = v;
  }

  void Function()? onUnauthorized;

  static const _timeout = Duration(seconds: 25);

  // ONE client for every request of this object: the connection to the server stays open (keep-alive), so a screen that asks for
  // several things does not pay a new connection set-up for each of them.
  final http.Client _client = http.Client();


  Uri _uri(String path) => Uri.parse('${AppConfig.apiBaseUrl}$path');

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (token != null) 'Cookie': 'sid=$token',
      };

  /// The login only (for playing / downloading a video and for media uploads, see lib/media/media_net.dart).
  Map<String, String> get authHeaders => {if (token != null) 'Cookie': 'sid=$token'};

  // Lists that rarely change are kept for a few minutes, and the big students/collections list for 20 seconds; every save, edit or
  // delete empties the cache, so nobody sees stale data after changing something.
  static const _longLived = {
    '/api/super-admin/classes', '/api/super-admin/system-settings', '/api/super-admin/villages', '/api/super-admin/routes',
    '/api/super-admin/fee-structure', '/api/super-admin/payment-modes', '/api/super-admin/subjects', '/api/super-admin/exam-types',
    '/api/super-admin/expenditure-categories', '/api/super-admin/staff-roles',
  };
  final Map<String, ({DateTime at, dynamic body})> _cache = {};
  final Map<String, Future<dynamic>> _inFlight = {};

  void clearCache() {
    _cache.clear();
    _inFlight.clear();
  }

  Future<dynamic> get(String path) {
    final ttl = _longLived.contains(path) ? const Duration(minutes: 5) : (path == '/api/super-admin/dashboard-stats' ? const Duration(seconds: 20) : null);
    if (ttl == null) return _send(() => _client.get(_uri(path), headers: _headers), retry: true);
    final hit = _cache[path];
    if (hit != null && DateTime.now().difference(hit.at) < ttl) return Future.value(hit.body);
    // two screens asking for the same list at the same moment share one request
    return _inFlight[path] ??= _send(() => _client.get(_uri(path), headers: _headers), retry: true).then((body) {
      _cache[path] = (at: DateTime.now(), body: body);
      return body;
    }).whenComplete(() {
      // a block body on purpose: returning the removed Future from here would make this request wait for itself forever
      _inFlight.remove(path);
    });
  }
  Future<dynamic> post(String path, [Object? body]) {
    clearCache();
    return _post(path, body);
  }

  Future<dynamic> _post(String path, Object? body) =>
      _send(() => _client.post(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));
  Future<dynamic> put(String path, Object? body) {
    clearCache();
    return _put(path, body);
  }

  Future<dynamic> _put(String path, Object? body) =>
      _send(() => _client.put(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));
  Future<dynamic> patch(String path, Object? body) {
    clearCache();
    return _patch(path, body);
  }

  Future<dynamic> _patch(String path, Object? body) =>
      _send(() => _client.patch(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));
  Future<dynamic> delete(String path, [Object? body]) {
    clearCache();
    return _delete(path, body);
  }

  Future<dynamic> _delete(String path, Object? body) =>
      _send(() => _client.delete(_uri(path), headers: _headers, body: body == null ? null : jsonEncode(body)));

  /// Sends a picture as multipart form data under the field `file`; returns the decoded response.
  Future<dynamic> upload(String path, List<int> bytes, String filename, String mimeType) {
    clearCache();
    final parts = mimeType.split('/');
    return _send(() async {
      final req = http.MultipartRequest('POST', _uri(path));
      if (token != null) req.headers['Cookie'] = 'sid=$token';
      req.files.add(http.MultipartFile.fromBytes('file', bytes,
          filename: filename, contentType: MediaType(parts.first, parts.length > 1 ? parts[1] : 'octet-stream')));
      return http.Response.fromStream(await _client.send(req));
    });
  }

  /// Downloads a file (a PDF made by the server) and returns its bytes.
  Future<Uint8List> getBytes(String path) async {
    late http.Response res;
    try {
      res = await _client.get(_uri(path), headers: {if (token != null) 'Cookie': 'sid=$token'}).timeout(const Duration(seconds: 90));
    } on SocketException {
      throw ApiException('Cannot reach the school server. Check your internet connection.');
    } on TimeoutException {
      throw ApiException('The server is taking too long to make the PDF. Please try again.');
    } on http.ClientException {
      throw ApiException('Cannot reach the school server. Check your internet connection.');
    }
    if (res.statusCode == 200) return res.bodyBytes;
    if (res.statusCode == 401 && token != null) onUnauthorized?.call();
    final body = _decode(res);
    throw ApiException((body is Map ? body['error'] as String? : null) ?? 'Could not get the PDF (${res.statusCode})', res.statusCode);
  }

  /// Logs in and returns the response body together with the login token from the Set-Cookie header.
  Future<({Map<String, dynamic> body, String token})> login(String path, String username, String password) async {
    late http.Response res;
    try {
      res = await http
          .post(_uri(path),
              headers: {'Content-Type': 'application/json'}, body: jsonEncode({'username': username, 'password': password}))
          .timeout(_timeout);
    } on SocketException {
      throw ApiException('Cannot reach the school server. Check your internet connection.');
    } on TimeoutException {
      throw ApiException('The server is taking too long to respond. Please try again.');
    } on http.ClientException {
      throw ApiException('Cannot reach the school server. Check your internet connection.');
    }
    final body = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException((body is Map ? body['error'] as String? : null) ?? 'Login failed (${res.statusCode})', res.statusCode);
    }
    final m = RegExp(r'sid(?:_[a-z]+)?=([^;,\s]+)').firstMatch(res.headers['set-cookie'] ?? '');
    if (m == null) throw ApiException('Login failed: the server did not start a session.');
    return (body: body is Map<String, dynamic> ? body : <String, dynamic>{}, token: m.group(1)!);
  }

  /// Closes the connection (after a logout).
  void close() {
    clearCache();
    _client.close();
  }

  dynamic _decode(http.Response res) {
    try {
      return jsonDecode(utf8.decode(res.bodyBytes));
    } catch (_) {
      return null;
    }
  }

  Future<dynamic> _send(Future<http.Response> Function() request, {bool retry = false}) async {
    http.Response res;
    try {
      try {
        res = await request().timeout(_timeout);
      } on SocketException {
        if (!retry) rethrow;
        await Future<void>.delayed(const Duration(milliseconds: 300));   // a reading request gets one more try
        res = await request().timeout(_timeout);
      } on http.ClientException {
        if (!retry) rethrow;
        await Future<void>.delayed(const Duration(milliseconds: 300));
        res = await request().timeout(_timeout);
      }
    } on SocketException {
      throw ApiException('Cannot reach the school server. Check your internet connection.');
    } on TimeoutException {
      throw ApiException('The server is taking too long to respond. Please try again.');
    } on http.ClientException {
      throw ApiException('Cannot reach the school server. Check your internet connection.');
    }
    final body = _decode(res);
    if (res.statusCode >= 200 && res.statusCode < 300) return body ?? <String, dynamic>{};
    if (res.statusCode == 401 && token != null) onUnauthorized?.call();
    throw ApiException((body is Map ? body['error'] as String? : null) ?? 'Request failed (${res.statusCode})', res.statusCode);
  }
}
