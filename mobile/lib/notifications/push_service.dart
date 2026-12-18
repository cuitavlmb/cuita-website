import 'dart:async';
import 'dart:io';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../api/api_client.dart';
import '../api/staff_client.dart';

/// Called by Firebase when a message arrives while the app is closed. The phone shows messages that carry a
/// title and text by itself, so nothing needs to be done here (it only has to exist).
@pragma('vm:entry-point')
Future<void> firebaseBackgroundHandler(RemoteMessage message) async {}

/// Push notifications: asks for permission, registers this phone with the school server after login and shows
/// messages that arrive while the app is open.
///
/// Two separate parts, so one failing never stops the other:
///  - Firebase (registering the phone so messages reach it even when the app is closed) - the important part;
///  - the local banner plugin (only used to show a message while the app is open).
class PushService {
  PushService._();
  static final PushService instance = PushService._();

  static const _channel = AndroidNotificationChannel(
    'school_updates',
    'School updates',
    description: 'Attendance, marks, events, fee payments, leaves and messages from the school',
    importance: Importance.high,
  );

  final _local = FlutterLocalNotificationsPlugin();
  bool _firebaseReady = false;
  bool _localReady = false;
  String? _token;

  // ---- for the Notifications check screen ----
  /// Firebase started on this phone (false: Google Play services missing or too old).
  bool get firebaseReady => _firebaseReady;
  /// This phone's push token (null until registered).
  String? get currentToken => _token ?? _staffToken;
  /// Why the last registration failed, in words for the person (null when it worked).
  String? lastError;
  /// The phone, sent with the token so the school can see which phones can be reached.
  Map<String, Object> _device = const {};

  Future<Map<String, Object>> _deviceInfo() async {
    if (_device.isNotEmpty) return _device;
    try {
      final a = await DeviceInfoPlugin().androidInfo;
      _device = {'sdk': a.version.sdkInt, 'model': '${a.manufacturer} ${a.model}'.trim()};
    } catch (_) {}
    return _device;
  }

  /// "xiaomi", "vivo" ... (for the Autostart steps), "" when unknown.
  Future<String> manufacturer() async {
    try {
      return (await DeviceInfoPlugin().androidInfo).manufacturer.toLowerCase();
    } catch (_) {
      return '';
    }
  }

  /// The Android version as its SDK number (24 = Android 7.0), 0 when unknown.
  Future<int> sdk() async => ((await _deviceInfo())['sdk'] as int?) ?? 0;

  /// Gets the push token, keeping the reason when it fails (no Google Play services, no internet ...).
  Future<String?> _getToken(FirebaseMessaging fm) async {
    try {
      // ignore: deprecated_member_use
      final t = await fm.getToken();
      lastError = t == null ? 'This phone did not get a notification code from Google.' : null;
      return t;
    } catch (e) {
      final m = '$e'.toLowerCase();
      lastError = m.contains('service_not_available') || m.contains('play services') || m.contains('missing_instanceid')
          ? 'Google Play services is missing or too old on this phone. Update it from the Play Store.'
          : m.contains('network') || m.contains('timeout')
              ? 'No internet connection while registering. It will try again.'
              : 'Could not register for notifications: $e';
      return null;
    }
  }
  StreamSubscription<String>? _refreshSub;

  /// Set by the app: opens the notifications list (when a notification is tapped).
  void Function(Map<String, dynamic> data)? onOpen;

  /// Goes up every time a message arrives while the app is open, so the bell can refresh at once.
  final ValueNotifier<int> incoming = ValueNotifier(0);

  Future<void> init() async {
    if (!Platform.isAndroid) return;

    // 1) Firebase: everything needed to receive pushes with the app closed
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(firebaseBackgroundHandler);
      FirebaseMessaging.onMessage.listen(_onForegroundMessage);
      // tapped while the app was in the background / closed
      FirebaseMessaging.onMessageOpenedApp.listen((m) => onOpen?.call(Map<String, dynamic>.from(m.data)));
      final first = await FirebaseMessaging.instance.getInitialMessage();
      if (first != null) Future.delayed(const Duration(seconds: 2), () => onOpen?.call(Map<String, dynamic>.from(first.data)));
      _firebaseReady = true;
    } catch (e) {
      debugPrint('Firebase is not available: $e');
    }

    // 2) the notification channel: the push messages ask for it, so create it even if the rest of this part fails
    try {
      await _local
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.createNotificationChannel(_channel);
    } catch (e) {
      debugPrint('Could not create the notification channel: $e');
    }

    // 3) the local banner plugin (shows a message while the app is open)
    try {
      await _local.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('ic_stat_school')),
        onDidReceiveNotificationResponse: (_) => onOpen?.call(const {}),
      );
      _localReady = true;
    } catch (e) {
      debugPrint('Local notifications are not available: $e');
    }
  }

  // app is open: Android does not show push messages by itself, so show them here
  Future<void> _onForegroundMessage(RemoteMessage m) async {
    final n = m.notification;
    incoming.value++;
    if (n == null || !_localReady) return;
    try {
      await _local.show(
        id: m.hashCode & 0x7fffffff,
        title: n.title,
        body: n.body,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(_channel.id, _channel.name,
              channelDescription: _channel.description,
              importance: Importance.high,
              priority: Priority.high,
              icon: 'ic_stat_school'),
        ),
      );
    } catch (e) {
      debugPrint('Could not show the message: $e');
    }
  }

  /// Are notifications switched on for this app in the phone's settings? (true when it cannot be found out)
  Future<bool> alertsEnabled() async {
    try {
      final on = await _local
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.areNotificationsEnabled();
      return on ?? true;
    } catch (_) {
      return true;
    }
  }

  /// After login (or when the app starts logged in): ask permission and tell the server this phone's token.
  Future<void> register(ApiClient api) async {
    if (!_firebaseReady) {
      lastError = 'Google Play services is missing or too old on this phone. Update it from the Play Store.';
      return;
    }
    try {
      final fm = FirebaseMessaging.instance;
      await fm.requestPermission(alert: true, badge: true, sound: true);
      try {
        await _local
            .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
            ?.requestNotificationsPermission();
      } catch (_) {}
      // getToken() is marked deprecated in favour of an installation-id API, but the server sends through the classic
      // FCM registration token (HTTP v1), which is what getToken() returns.
      _token = await _getToken(fm);
      if (_token == null) {
        // older phones are often slow to reach Google right after start: try once more a minute later
        Future.delayed(const Duration(minutes: 1), () async {
          if (_token != null) return;
          _token = await _getToken(fm);
          if (_token != null) await _send(api);
        });
      }
      if (_token != null) await _send(api);
      await _refreshSub?.cancel();
      // ignore: deprecated_member_use
      _refreshSub = fm.onTokenRefresh.listen((t) {
        _token = t;
        _send(api);
      });
    } catch (e) {
      debugPrint('Could not register for push: $e');
    }
  }

  Future<void> _send(ApiClient api) async {
    final t = _token;
    if (t == null || api.token == null) return;
    try {
      await api.post('/api/mobile/devices', {'token': t, 'platform': 'android', ...await _deviceInfo()});
    } catch (_) {
      // offline: it is sent again the next time the app starts
    }
  }

  /// Before logging out: this phone stops getting this parent's messages.
  Future<void> unregister(ApiClient api) async {
    final t = _token;
    await _refreshSub?.cancel();
    _refreshSub = null;
    if (t == null || api.token == null) return;
    try {
      await api.delete('/api/mobile/devices', {'token': t});
    } catch (_) {}
  }

  // ---- super admin / accountant phones: expense reminder alerts --------------------------------------------

  /// After a super admin / admin login: this phone also receives the expense reminders (even with the app closed).
  Future<void> registerStaff(StaffApi api) async {
    if (!_firebaseReady) {
      lastError = 'Google Play services is missing or too old on this phone. Update it from the Play Store.';
      return;
    }
    try {
      final fm = FirebaseMessaging.instance;
      await fm.requestPermission(alert: true, badge: true, sound: true);
      try {
        await _local.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.requestNotificationsPermission();
      } catch (_) {}
      final t = await _getToken(fm);
      if (t == null) return;
      _staffToken = t;
      await _sendStaff(api);
      await _staffRefreshSub?.cancel();
      // ignore: deprecated_member_use
      _staffRefreshSub = fm.onTokenRefresh.listen((n) {
        _staffToken = n;
        _sendStaff(api);
      });
    } catch (e) {
      debugPrint('Could not register the staff phone for push: $e');
    }
  }

  String? _staffToken;
  StreamSubscription<String>? _staffRefreshSub;

  Future<void> _sendStaff(StaffApi api) async {
    final t = _staffToken;
    if (t == null || api.token == null) return;
    try {
      await api.post('/api/staff-devices', {'token': t, 'platform': 'android', ...await _deviceInfo()});
    } catch (_) {
      // offline: sent again the next time the app starts
    }
  }

  /// Before a staff logout: this phone stops getting the reminders.
  Future<void> unregisterStaff(StaffApi api) async {
    final t = _staffToken;
    await _staffRefreshSub?.cancel();
    _staffRefreshSub = null;
    if (t == null || api.token == null) return;
    try {
      await api.delete('/api/staff-devices', {'token': t});
    } catch (_) {}
  }
}
