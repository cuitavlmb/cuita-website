import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../api/api.dart';
import '../config.dart';

@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {}

/// Push notifications (chat messages, price alerts, post expiry, admin messages) and Google sign-in.
/// Works without Firebase set up: then nothing is pushed, the app still shows badges by asking the server.
class PushService {
  PushService._();
  static final PushService instance = PushService._();

  static const _channel = AndroidNotificationChannel('market_updates', 'Messages and prices', description: 'Chat messages, price alerts and post reminders', importance: Importance.high);
  final _local = FlutterLocalNotificationsPlugin();
  bool _ready = false;
  String? token;
  /// Called when a notification is tapped (data: type, chatId / postId / itemId).
  void Function(Map<String, dynamic> data)? onOpen;

  Future<void> init() async {
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);
      _ready = true;
    } catch (e) {
      debugPrint('[push] Firebase not set up: $e');
    }
    try {
      await _local.initialize(settings: const InitializationSettings(android: AndroidInitializationSettings('@drawable/ic_stat_notify')),
          onDidReceiveNotificationResponse: (r) { if (r.payload != null) onOpen?.call(Uri.splitQueryString(r.payload!)); });
      await _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.createNotificationChannel(_channel);
    } catch (_) {}
    if (!_ready) return;
    FirebaseMessaging.onMessage.listen((m) {
      final n = m.notification;
      if (n == null) return;
      _local.show(id: m.hashCode, title: n.title, body: n.body,
          notificationDetails: NotificationDetails(android: AndroidNotificationDetails(_channel.id, _channel.name, importance: Importance.high, priority: Priority.high)),
          payload: Uri(queryParameters: m.data.map((k, v) => MapEntry(k, '$v'))).query);
    });
    FirebaseMessaging.onMessageOpenedApp.listen((m) => onOpen?.call(m.data));
    final first = await FirebaseMessaging.instance.getInitialMessage();
    if (first != null) Timer(const Duration(seconds: 1), () => onOpen?.call(first.data));
  }

  /// After login: ask permission and send this phone's token to the server.
  Future<void> register() async {
    if (!_ready) return;
    try {
      await FirebaseMessaging.instance.requestPermission();
      token = await FirebaseMessaging.instance.getToken();
      if (token != null) await Api.instance.post('/api/devices', {'token': token, 'platform': 'android'});
      FirebaseMessaging.instance.onTokenRefresh.listen((t) { token = t; Api.instance.post('/api/devices', {'token': t, 'platform': 'android'}).catchError((_) => <String, dynamic>{}); });
    } catch (e) { debugPrint('[push] register failed: $e'); }
  }

  // ---- Google sign-in ----
  bool _googleInit = false;

  /// Returns (idToken, name) or null when the person cancelled. Throws a readable message on failure.
  Future<(String, String?)?> googleSignIn() async {
    if (AppConfig.googleServerClientId.isEmpty) throw Exception('Google sign-in is not set up in this app build.');
    final g = GoogleSignIn.instance;
    if (!_googleInit) { await g.initialize(serverClientId: AppConfig.googleServerClientId); _googleInit = true; }
    try {
      final account = await g.authenticate();
      final idToken = account.authentication.idToken;
      if (idToken == null) throw Exception('Google did not give a sign-in token.');
      return (idToken, account.displayName);
    } on GoogleSignInException catch (e) {
      // Android reports a wrong Google Cloud setup (package / SHA-1 / test users) as "cancelled", the same as the
      // person closing the window, so never stay silent: say what happened and how to continue.
      final why = '${e.code.name}${e.description != null ? ': ${e.description}' : ''}';
      if (e.code == GoogleSignInExceptionCode.canceled) {
        throw Exception('Google sign-in did not finish ($why). If you did not close it yourself, please use mobile number + password.');
      }
      throw Exception('Google sign-in failed ($why). Please use mobile number + password.');
    }
  }

  Future<void> signOutGoogle() async {
    if (!_googleInit) return;
    try { await GoogleSignIn.instance.signOut(); } catch (_) {}
  }
}
