import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import '../api/api_client.dart' show ApiException;
import '../config.dart';

/// Photos, videos and voice notes (the website's src/lib/media.ts): limits, upload with progress, download.
/// The server checks everything again (type, size, length, who may upload or delete).
class MediaLimits {
  static const videoBytes = 60 * 1024 * 1024;
  static const videoSeconds = 10 * 60;
  static const audioBytes = 10 * 1024 * 1024;
  static const audioSeconds = 5 * 60;
  static const photoBytes = 10 * 1024 * 1024;
}

String fmtBytes(num b) => b >= 1024 * 1024 * 1024 ? '${(b / 1024 / 1024 / 1024).toStringAsFixed(2)} GB' : '${(b / 1024 / 1024).toStringAsFixed(1)} MB';
String fmtSeconds(num? s) => s == null ? '' : '${s ~/ 60}:${(s % 60).round().toString().padLeft(2, '0')}';

/// One media file as the server sends it ({id, kind, size, seconds, name, url, downloadUrl, uploadedBy, removeOn}).
class MediaItem {
  final int id;
  final String kind, name, url, downloadUrl, uploadedBy;
  final int size;
  final double? seconds;
  final String? removeOn;
  const MediaItem({required this.id, required this.kind, required this.name, required this.url, required this.downloadUrl, required this.uploadedBy, required this.size, this.seconds, this.removeOn});

  static MediaItem? fromJson(dynamic j) {
    if (j is! Map) return null;
    final id = (j['id'] as num?)?.toInt();
    if (id == null) return null;
    return MediaItem(
      id: id,
      kind: '${j['kind'] ?? 'video'}',
      name: '${j['name'] ?? 'file'}',
      url: '${j['url'] ?? '/api/media/$id'}',
      downloadUrl: '${j['downloadUrl'] ?? '/api/media/$id?download=1'}',
      uploadedBy: '${j['uploadedBy'] ?? ''}',
      size: (j['size'] as num?)?.toInt() ?? 0,
      seconds: (j['seconds'] as num?)?.toDouble(),
      removeOn: j['removeOn'] as String?,
    );
  }

  String get fullUrl => '${AppConfig.apiBaseUrl}$url';
  String get label => kind == 'audio' ? 'Voice note' : (kind == 'video' ? 'Video' : 'Photo');
}

String mimeFor(String path, String kind) {
  final p = path.toLowerCase();
  if (p.endsWith('.mov')) return 'video/quicktime';
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.jpg') || p.endsWith('.jpeg')) return 'image/jpeg';
  if (p.endsWith('.mp3')) return 'audio/mpeg';
  if (p.endsWith('.m4a') || p.endsWith('.aac')) return 'audio/mp4';
  return kind == 'audio' ? 'audio/mp4' : 'video/mp4';
}

/// Sends a file as the raw body to /api/media/upload (streamed, with progress 0..1); returns the new media.
Future<MediaItem> uploadMediaFile({
  required File file,
  required String owner,
  required String kind,
  required Map<String, String> auth,
  int? albumId,
  double? seconds,
  void Function(double)? onProgress,
}) async {
  final length = await file.length();
  final q = <String, String>{'owner': owner, 'kind': kind, 'name': file.uri.pathSegments.last};
  if (albumId != null) q['albumId'] = '$albumId';
  if (seconds != null) q['seconds'] = seconds.toStringAsFixed(1);
  final uri = Uri.parse('${AppConfig.apiBaseUrl}/api/media/upload').replace(queryParameters: q);
  final req = http.StreamedRequest('POST', uri)
    ..headers.addAll(auth)
    ..headers['Content-Type'] = mimeFor(file.path, kind)
    ..contentLength = length;
  var sent = 0;
  file.openRead().listen(
    (chunk) {
      sent += chunk.length;
      req.sink.add(chunk);
      onProgress?.call(length == 0 ? 1 : sent / length);
    },
    onDone: () => req.sink.close(),
    onError: (Object e) => req.sink.addError(e),
    cancelOnError: true,
  );
  late http.Response res;
  try {
    res = await http.Response.fromStream(await req.send()).timeout(const Duration(minutes: 10));
  } on SocketException {
    throw ApiException('Cannot reach the school server. Check your internet connection.');
  } on TimeoutException {
    throw ApiException('The upload took too long. Please try again on a better connection.');
  }
  dynamic body;
  try { body = jsonDecode(res.body); } catch (_) {}
  if (res.statusCode >= 200 && res.statusCode < 300 && body is Map && body['media'] != null) return MediaItem.fromJson(body['media'])!;
  throw ApiException((body is Map ? body['error'] as String? : null) ?? 'Upload failed (${res.statusCode})', res.statusCode);
}

/// Downloads a media file (with the login) and returns its bytes, for saving to the phone.
Future<Uint8List> downloadMediaBytes(MediaItem m, Map<String, String> auth) async {
  final res = await http.get(Uri.parse('${AppConfig.apiBaseUrl}${m.downloadUrl}'), headers: auth).timeout(const Duration(minutes: 5));
  if (res.statusCode == 200) return res.bodyBytes;
  throw ApiException('Could not download it (${res.statusCode}).', res.statusCode);
}
