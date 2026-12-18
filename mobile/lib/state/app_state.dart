import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../config/school_config.dart';
import '../notifications/push_service.dart';

/// Login session, the parent's children, the selected child and the cached
/// school content. Persists the token securely so the parent stays logged in.
class AppState extends ChangeNotifier {
  final ApiClient api = ApiClient();
  final _secure = const FlutterSecureStorage();

  static const _kToken = 'token';
  static const _kParent = 'parent';
  static const _kChild = 'selectedChildId';
  static const _kSeenIntro = 'seenGetStarted';
  static const _kSeenBuiltBy = 'seenBuiltBy';

  bool initialized = false;
  bool seenGetStarted = false;
  bool seenBuiltBy = false;
  Parent? parent;
  List<Child> children = [];
  int? selectedChildId;
  SchoolContent? school;

  bool get isLoggedIn => api.token != null && parent != null;
  Child? get selectedChild {
    for (final c in children) {
      if (c.id == selectedChildId) return c;
    }
    return null;
  }

  /// Bumped on logout / 401 so the UI can return to the login screen.
  int sessionEpoch = 0;

  AppState() {
    api.onUnauthorized = () => _clearSession();
  }

  static const _kChildrenCache = 'children_cache_v1';

  List<Child> _childrenFrom(dynamic raw) => ((raw as List?) ?? []).map((c) => Child.fromJson(Map<String, dynamic>.from(c as Map))).toList();

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    seenGetStarted = prefs.getBool(_kSeenIntro) ?? false;
    seenBuiltBy = prefs.getBool(_kSeenBuiltBy) ?? false;
    selectedChildId = prefs.getInt(_kChild);
    try {
      api.token = await _secure.read(key: _kToken);
      final p = await _secure.read(key: _kParent);
      if (p != null) parent = Parent.fromJson(jsonDecode(p) as Map<String, dynamic>);
    } catch (_) {
      api.token = null;
      parent = null;
    }
    var openedFromStored = false;
    if (isLoggedIn) {
      // open the dashboard at once from what was stored last time; the server's answer only refreshes it in the background
      try {
        final cached = prefs.getString(_kChildrenCache);
        if (cached != null) {
          children = _childrenFrom(jsonDecode(cached));
          openedFromStored = children.isNotEmpty;
        }
      } catch (_) {}
      Future<void> refresh() async {
        try {
          await refreshChildren();
        } on ApiException catch (e) {
          // Offline: keep the session; a 401 has already cleared it.
          if (e.isUnauthorized) await _clearSession();
        } catch (_) {}
      }
      if (openedFromStored) {
        unawaited(refresh());
      } else {
        await refresh();   // first start after an update: nothing stored yet
      }
    }
    initialized = true;
    notifyListeners();
    if (isLoggedIn) PushService.instance.register(api);
  }

  Future<void> markBuiltBySeen() async {
    seenBuiltBy = true;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_kSeenBuiltBy, true);
    notifyListeners();
  }

  Future<void> markGetStartedSeen() async {
    seenGetStarted = true;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_kSeenIntro, true);
    notifyListeners();
  }

  Future<SchoolContent> loadSchool({bool force = false}) async {
    if (school != null && !force) return school!;
    // the school's values: refreshed in the background, never waited for (the remembered ones are already applied)
    unawaited(() async {
      try {
        await SchoolConfig.update(Map<String, dynamic>.from(await api.get('/api/mobile/config') as Map));
      } catch (_) {}
    }());
    final j = await api.get('/api/mobile/school');
    school = SchoolContent(Map<String, dynamic>.from((j['content'] as Map?) ?? {}));
    notifyListeners();
    return school!;
  }

  Future<void> login(String phone, String password) async {
    final j = await api.post('/api/mobile/login', {'username': phone.trim(), 'password': password});
    api.token = j['token'] as String;
    parent = Parent.fromJson(Map<String, dynamic>.from(j['parent'] as Map));
    children = _childrenFrom(j['children']);
    try {
      await (await SharedPreferences.getInstance()).setString(_kChildrenCache, jsonEncode(j['children'] ?? []));
    } catch (_) {}
    await _secure.write(key: _kToken, value: api.token);
    await _secure.write(key: _kParent, value: jsonEncode(parent!.toJson()));
    // Single child → auto-select, like the web; siblings → child picker.
    await selectChild(children.length == 1 ? children.first.id : null);
    PushService.instance.register(api); // notifications; never blocks or fails the login
  }

  Future<void> refreshChildren() async {
    final j = await api.get('/api/mobile/me');
    parent = Parent.fromJson(Map<String, dynamic>.from(j['parent'] as Map));
    children = _childrenFrom(j['children']);
    if (selectedChild == null) selectedChildId = children.length == 1 ? children.first.id : null;
    try {
      await (await SharedPreferences.getInstance()).setString(_kChildrenCache, jsonEncode(j['children'] ?? []));
    } catch (_) {}
    notifyListeners();
  }

  Future<void> selectChild(int? id) async {
    selectedChildId = id;
    final prefs = await SharedPreferences.getInstance();
    if (id == null) {
      await prefs.remove(_kChild);
    } else {
      await prefs.setInt(_kChild, id);
    }
    notifyListeners();
  }

  Future<void> changePassword(String current, String next) async {
    await api.post('/api/mobile/change-password', {'currentPassword': current, 'newPassword': next});
  }

  Future<void> logout() async {
    await PushService.instance.unregister(api);
    try {
      await api.post('/api/mobile/logout');
    } catch (_) {}
    await _clearSession();
  }

  Future<void> _clearSession({bool notify = true}) async {
    api.token = null;
    parent = null;
    children = [];
    selectedChildId = null;
    sessionEpoch++;
    try {
      await _secure.delete(key: _kToken);
      await _secure.delete(key: _kParent);
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_kChild);
    } catch (_) {}
    if (notify) notifyListeners();
  }
}
