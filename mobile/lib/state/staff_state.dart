import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../api/api_client.dart' show ApiException;
import '../api/staff_client.dart';
import '../config/school_config.dart';
import '../notifications/push_service.dart';

enum StaffRole { teacher, admin, superAdmin, content }

extension StaffRoleInfo on StaffRole {
  String get title => switch (this) {
        StaffRole.teacher => 'Teacher',
        StaffRole.admin => 'Admin',
        StaffRole.superAdmin => 'Super Admin',
        StaffRole.content => 'Content Manager',
      };
  String get subtitle => switch (this) {
        StaffRole.teacher => 'Classes, attendance, homework and marks',
        StaffRole.admin => 'Students, fees and school office work',
        StaffRole.superAdmin => 'Full access to the school',
        StaffRole.content => 'Website and app content',
      };
  String get loginPath => switch (this) {
        StaffRole.teacher => '/api/teacher/login',
        StaffRole.admin => '/api/super-admin/admin-login',
        StaffRole.superAdmin => '/api/super-admin/login',
        StaffRole.content => '/api/content/login',
      };
  String get usernameHint => switch (this) {
        StaffRole.teacher => 'Teacher ID',
        StaffRole.admin => 'Admin username',
        StaffRole.superAdmin => 'Username',
        StaffRole.content => 'Username',
      };
  IconData get icon => switch (this) {
        StaffRole.teacher => LucideIcons.graduationCap,
        StaffRole.admin => LucideIcons.briefcase,
        StaffRole.superAdmin => LucideIcons.shieldCheck,
        StaffRole.content => LucideIcons.pencil,
      };
}

/// Login of the four school-staff roles. The parent login stays in AppState.
class StaffState extends ChangeNotifier {
  static const _kRole = 'staff_role';
  static const _kToken = 'staff_token';
  static const _kName = 'staff_name';
  static const _kInfo = 'staff_info';

  final _secure = const FlutterSecureStorage();
  final StaffApi api;

  bool initialized = false;
  StaffRole? role;
  String name = '';
  Map<String, dynamic> info = {};
  int epoch = 0;

  bool get isLoggedIn => role != null && api.token != null;

  /// [api] can be replaced in tests with a fake that answers from fixtures.
  StaffState({StaffApi? api}) : api = api ?? StaffApi() {
    this.api.onUnauthorized = () => _clear();
  }

  Future<void> init() async {
    // the school's values: refreshed in the background, never waited for (the remembered ones are already applied)
    unawaited(() async {
      try {
        await SchoolConfig.update(Map<String, dynamic>.from(await api.get('/api/mobile/config') as Map));
      } catch (_) {}
    }());
    try {
      final r = await _secure.read(key: _kRole);
      final t = await _secure.read(key: _kToken);
      if (r != null && t != null) {
        role = StaffRole.values.where((e) => e.name == r).firstOrNull;
        api.token = t;
        name = await _secure.read(key: _kName) ?? '';
        final i = await _secure.read(key: _kInfo);
        if (i != null) info = (jsonDecode(i) as Map).cast<String, dynamic>();
        if (role == null) {
          api.token = null;
        } else {
          // the stored login opens the portal at once; the server is asked in the background (a 401 sends the user to the login)
          unawaited(() async {
            try {
              await api.get('/api/auth/me');
            } on ApiException catch (e) {
              if (e.isUnauthorized) await _clear(); // the 8 hour login ended; offline keeps the session
            } catch (_) {}
          }());
        }
      }
    } catch (_) {
      role = null;
      api.token = null;
    }
    initialized = true;
    notifyListeners();
    if (isLoggedIn) _registerPush();
  }

  Future<void> login(StaffRole r, String username, String password) async {
    final res = await api.login(r.loginPath, username.trim(), password);
    role = r;
    api.token = res.token;
    info = res.body;
    final n = res.body['name'];
    name = (n is String && n.trim().isNotEmpty) ? n : r.title;
    await _secure.write(key: _kRole, value: r.name);
    await _secure.write(key: _kToken, value: res.token);
    await _secure.write(key: _kName, value: name);
    await _secure.write(key: _kInfo, value: jsonEncode(res.body));
    epoch++;
    notifyListeners();
    _registerPush();
  }

  /// Admin / super admin phones get the expense reminders as push messages. Never blocks or fails the login.
  void _registerPush() {
    if (role == StaffRole.admin || role == StaffRole.superAdmin || role == StaffRole.teacher) {
      PushService.instance.registerStaff(api).catchError((_) {});
    }
  }

  Future<void> logout() async {
    if (role == StaffRole.admin || role == StaffRole.superAdmin || role == StaffRole.teacher) {
      try {
        await PushService.instance.unregisterStaff(api);
      } catch (_) {}
    }
    try {
      await api.post('/api/auth/logout');
    } catch (_) {/* offline: the cookie expires on its own */}
    await _clear();
  }

  Future<void> _clear({bool notify = true}) async {
    role = null;
    api.token = null;
    name = '';
    info = {};
    for (final k in [_kRole, _kToken, _kName, _kInfo]) {
      await _secure.delete(key: k);
    }
    epoch++;
    if (notify) notifyListeners();
  }
}
