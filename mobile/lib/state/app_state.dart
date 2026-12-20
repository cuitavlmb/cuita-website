import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../services/cache.dart';
import '../services/push.dart';

/// Who is logged in, which language, the district list, and unread badges.
class AppState extends ChangeNotifier {
  final _secure = const FlutterSecureStorage();
  final api = Api.instance;

  bool ready = false;
  User? user;
  String lang = 'kn';
  String? chosenRole;              // picked on the first screen before login
  List<District> districts = [];
  String? helpline;
  bool googleSignIn = false;
  int unreadChats = 0, unreadNotifications = 0;
  Timer? _badgeTimer;

  bool get kannada => lang == 'kn';
  bool get loggedIn => user != null;

  District? district(String? key) {
    for (final d in districts) { if (d.key == key) return d; }
    return null;
  }
  String districtName(String? key) { final d = district(key); return d == null ? (key ?? '') : (kannada ? d.kn : d.en); }

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    lang = prefs.getString('lang') ?? 'kn';
    chosenRole = prefs.getString('role');
    api.onUnauthorized = () { _clear(); };
    await loadMeta();
    final token = await _secure.read(key: 'token');
    if (token != null) {
      api.token = token;
      try {
        user = User.fromJson((await api.get('/api/me'))['user']);
        _afterLogin();
      } on ApiException catch (e) {
        if (!e.offline) { await _clear(notify: false); }
        else {
          // offline at start: use the last known profile so the app still opens
          final cached = await Cache.read('me');
          if (cached != null) user = User.fromJson(Map<String, dynamic>.from(cached));
        }
      }
    }
    ready = true;
    notifyListeners();
  }

  /// Districts, helpline, Google sign-in on/off. Asked again by the district picker when the first try failed.
  Future<bool> loadMeta() async {
    Map<String, dynamic>? m;
    try { m = await api.get('/api/meta'); await Cache.write('meta', m); } catch (_) { final c = await Cache.read('meta'); if (c != null) m = Map<String, dynamic>.from(c); }
    if (m == null) return false;
    districts = ((m['districts'] as List?) ?? []).map((e) => District.fromJson(Map<String, dynamic>.from(e))).toList()
      ..sort((a, b) => a.en.compareTo(b.en));
    helpline = m['helpline'];
    googleSignIn = m['googleSignIn'] == true;
    notifyListeners();
    return districts.isNotEmpty;
  }

  Future<void> setLang(String l) async {
    lang = l;
    (await SharedPreferences.getInstance()).setString('lang', l);
    notifyListeners();
    if (user != null) { try { await api.patch('/api/me', {'lang': l}); } catch (_) {} }
  }

  Future<void> clearRole() async {
    chosenRole = null;
    (await SharedPreferences.getInstance()).remove('role');
    notifyListeners();
  }

  Future<void> chooseRole(String role) async {
    chosenRole = role;
    (await SharedPreferences.getInstance()).setString('role', role);
    notifyListeners();
  }

  Future<void> _saveLogin(Map<String, dynamic> r) async {
    api.token = r['token'];
    await _secure.write(key: 'token', value: r['token']);
    user = User.fromJson(r['user']);
    _afterLogin();
    notifyListeners();
  }

  Future<void> login(String phone, String password) async => _saveLogin(await api.post('/api/auth/login', {'phone': phone, 'password': password}));

  Future<void> signup(Map<String, dynamic> fields) async =>
      _saveLogin(await api.post('/api/auth/signup', {...fields, 'role': chosenRole, 'lang': lang}));

  Future<void> loginWithGoogle(String idToken, String? name) async =>
      _saveLogin(await api.post('/api/auth/google', {'idToken': idToken, 'role': chosenRole, 'name': name, 'lang': lang}));

  Future<void> updateProfile(Map<String, dynamic> fields) async {
    user = User.fromJson((await api.patch('/api/me', fields))['user']);
    await Cache.write('me', _userJson());
    notifyListeners();
  }

  Future<void> refreshUser() async {
    try { user = User.fromJson((await api.get('/api/me'))['user']); await Cache.write('me', _userJson()); notifyListeners(); } catch (_) {}
  }

  Map<String, dynamic> _userJson() => {
        'id': user!.id, 'role': user!.role, 'name': user!.name, 'lang': user!.lang, 'phone': user!.phone, 'email': user!.email,
        'village': user!.village, 'taluk': user!.taluk, 'district': user!.district, 'lat': user!.lat, 'lng': user!.lng,
        'verified': user!.verified, 'has_password': user!.hasPassword, 'google_linked': user!.googleLinked,
      };

  void _afterLogin() {
    Cache.write('me', _userJson());
    if (user!.lang != lang) { lang = user!.lang; SharedPreferences.getInstance().then((p) => p.setString('lang', lang)); }
    PushService.instance.register();
    _badgeTimer?.cancel();
    refreshBadges();
    _badgeTimer = Timer.periodic(const Duration(seconds: 45), (_) => refreshBadges());
  }

  Future<void> refreshBadges() async {
    if (user == null) return;
    try {
      final r = await api.get('/api/notifications');
      final c = (r['unreadChats'] as num?)?.toInt() ?? 0, n = (r['unread'] as num?)?.toInt() ?? 0;
      if (c != unreadChats || n != unreadNotifications) { unreadChats = c; unreadNotifications = n; notifyListeners(); }
    } catch (_) {}
  }

  Future<void> logout() async {
    try { await api.post('/api/auth/logout', {'deviceToken': PushService.instance.token}); } catch (_) {}
    await PushService.instance.signOutGoogle();
    await _clear();
  }

  Future<void> _clear({bool notify = true}) async {
    _badgeTimer?.cancel();
    api.token = null;
    user = null;
    unreadChats = 0; unreadNotifications = 0;
    await _secure.delete(key: 'token');
    await Cache.clear();
    if (notify) notifyListeners();
  }
}
