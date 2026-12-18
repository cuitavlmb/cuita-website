import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../config.dart';

class ApiException implements Exception {
  final String message;
  final int? status;
  ApiException(this.message, [this.status]);
  bool get isUnauthorized => status == 401;
  @override
  String toString() => message;
}

/// Thin JSON client for /api/mobile/*. Adds the Bearer token and calls
/// [onUnauthorized] when the server rejects it, so the app returns to login.
class ApiClient {
  String? token;
  void Function()? onUnauthorized;

  static const _timeout = Duration(seconds: 12);

  // ONE client for every request of this object: the connection to the server stays open (keep-alive), so a screen that asks for
  // several things does not pay a new connection set-up for each of them.
  final http.Client _client = http.Client();


  Uri _uri(String path) => Uri.parse('${AppConfig.apiBaseUrl}$path');

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  /// The login only (for playing / downloading a video through /api/mobile/media, see lib/media/media_net.dart).
  Map<String, String> get authHeaders => {if (token != null) 'Authorization': 'Bearer $token'};

  Future<Map<String, dynamic>> get(String path) =>
      _send(() => _client.get(_uri(path), headers: _headers), retry: true);

  Future<Map<String, dynamic>> post(String path, [Map<String, dynamic>? body]) =>
      _send(() => _client.post(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));

  Future<Map<String, dynamic>> patch(String path, [Map<String, dynamic>? body]) =>
      _send(() => _client.patch(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));

  Future<Map<String, dynamic>> delete(String path, [Map<String, dynamic>? body]) =>
      _send(() => _client.delete(_uri(path), headers: _headers, body: body == null ? null : jsonEncode(body)));

  Future<Map<String, dynamic>> _send(Future<http.Response> Function() request, {bool retry = false}) async {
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

    Map<String, dynamic> body = {};
    try {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is Map<String, dynamic>) body = decoded;
    } catch (_) {}

    if (res.statusCode >= 200 && res.statusCode < 300) return body;
    if (res.statusCode == 401 && token != null) onUnauthorized?.call();
    throw ApiException(
      (body['error'] as String?) ?? 'Request failed (${res.statusCode})',
      res.statusCode,
    );
  }
}
