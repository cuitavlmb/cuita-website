import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Last good answers saved on the phone, so screens still show something without internet (slow village networks).
class Cache {
  static Future<void> write(String key, Object? value) async {
    try { (await SharedPreferences.getInstance()).setString('cache:$key', jsonEncode(value)); } catch (_) {}
  }

  static Future<dynamic> read(String key) async {
    final s = (await SharedPreferences.getInstance()).getString('cache:$key');
    if (s == null) return null;
    try { return jsonDecode(s); } catch (_) { return null; }
  }

  static Future<void> clear() async {
    final p = await SharedPreferences.getInstance();
    for (final k in p.getKeys().where((k) => k.startsWith('cache:') && k != 'cache:meta').toList()) { await p.remove(k); }
  }
}
