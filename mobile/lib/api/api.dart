import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

import '../config.dart';

class ApiException implements Exception {
  final String message;
  final int? status;
  final String? code;
  ApiException(this.message, [this.status, this.code]);
  bool get offline => status == null;
  @override
  String toString() => message;
}

/// JSON client for the server. Adds the login token; on 401 calls [onUnauthorized] so the app goes back to login.
class Api {
  Api._();
  static final Api instance = Api._();

  String? token;
  void Function()? onUnauthorized;
  final http.Client _client = http.Client();
  static const _timeout = Duration(seconds: 20);

  Uri _uri(String path, [Map<String, dynamic>? query]) {
    final u = Uri.parse('${AppConfig.apiBaseUrl}$path');
    if (query == null) return u;
    final q = <String, String>{};
    query.forEach((k, v) { if (v != null && '$v'.isNotEmpty) q[k] = '$v'; });
    return u.replace(queryParameters: q);
  }

  Map<String, String> get _headers => {'Content-Type': 'application/json', 'X-Client': 'app', if (token != null) 'Authorization': 'Bearer $token'};

  Future<Map<String, dynamic>> get(String path, [Map<String, dynamic>? query]) => _send(() => _client.get(_uri(path, query), headers: _headers), retry: true);
  Future<Map<String, dynamic>> post(String path, [Map<String, dynamic>? body]) => _send(() => _client.post(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));
  Future<Map<String, dynamic>> patch(String path, [Map<String, dynamic>? body]) => _send(() => _client.patch(_uri(path), headers: _headers, body: jsonEncode(body ?? {})));
  Future<Map<String, dynamic>> delete(String path) => _send(() => _client.delete(_uri(path), headers: _headers));

  /// Upload one file (photo / video / voice note). Retries twice on a broken connection (slow village networks).
  /// [asAudio]: a voice recording (its MP4 container must not be taken for a video by the server).
  Future<Map<String, dynamic>> upload(File file, {bool asAudio = false}) async {
    ApiException? last;
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        final req = http.MultipartRequest('POST', _uri('/api/uploads', asAudio ? {'as': 'audio'} : null));
        if (token != null) req.headers['Authorization'] = 'Bearer $token';
        req.headers['X-Client'] = 'app';
        final name = file.path.split(Platform.pathSeparator).last;
        req.files.add(await http.MultipartFile.fromPath('file', file.path, filename: name, contentType: MediaType('application', 'octet-stream')));
        return await _send(() async => http.Response.fromStream(await _client.send(req)), timeout: const Duration(minutes: 5));
      } on ApiException catch (e) {
        if (!e.offline) rethrow;
        last = e;
        await Future<void>.delayed(Duration(seconds: 2 * (attempt + 1)));
      }
    }
    throw last!;
  }

  Future<Map<String, dynamic>> _send(Future<http.Response> Function() request, {bool retry = false, Duration timeout = _timeout}) async {
    http.Response res;
    try {
      try {
        res = await request().timeout(timeout);
      } on SocketException {
        if (!retry) rethrow;
        await Future<void>.delayed(const Duration(milliseconds: 600));
        res = await request().timeout(timeout);
      } on http.ClientException {
        if (!retry) rethrow;
        await Future<void>.delayed(const Duration(milliseconds: 600));
        res = await request().timeout(timeout);
      }
    } on SocketException {
      throw ApiException('No internet. Please check your connection.');
    } on TimeoutException {
      throw ApiException('Network is slow. Please try again.');
    } on http.ClientException {
      throw ApiException('No internet. Please check your connection.');
    }
    Map<String, dynamic> body = {};
    try {
      final d = jsonDecode(utf8.decode(res.bodyBytes));
      if (d is Map<String, dynamic>) body = d;
    } catch (_) {}
    if (res.statusCode >= 200 && res.statusCode < 300) return body;
    final code = body['code'] as String?;
    if (res.statusCode == 401 && code == 'login' && token != null) onUnauthorized?.call();
    throw ApiException((body['error'] as String?) ?? 'Something went wrong (${res.statusCode}).', res.statusCode, code);
  }
}
