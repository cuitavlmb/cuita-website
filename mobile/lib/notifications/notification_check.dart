import 'package:app_settings/app_settings.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'push_service.dart';

/// What the check needs from the app: is this phone's token registered with the school, and send one test notification.
/// (The parent app and the staff app use different routes; see [NotificationCheckScreen] callers.)
class NotificationCheckApi {
  const NotificationCheckApi({required this.isRegistered, required this.sendTest});
  final Future<bool> Function(String token) isRegistered;
  final Future<void> Function() sendTest;
}

/// What the check reads from this phone (replaced in tests, where the phone-only calls do not answer).
class NotificationProbe {
  const NotificationProbe({this.alertsEnabled, this.token, this.manufacturer, this.firebaseReady, this.lastError});
  final Future<bool> Function()? alertsEnabled;
  final String? Function()? token;
  final Future<String> Function()? manufacturer;
  final bool Function()? firebaseReady;
  final String? Function()? lastError;
}

/// One line of the check: a tick or a cross, what it means, and a button to fix it.
class _Item {
  const _Item(this.ok, this.title, this.detail, [this.action, this.onAction]);
  final bool ok;
  final String title, detail;
  final String? action;
  final VoidCallback? onAction;
}

/// "Notifications check": why notifications may not arrive on this phone, with a fix for each, and a test.
///  - notifications allowed for the app
///  - registered with the school (Google Play services working)
///  - battery saver / Autostart (older Xiaomi, Vivo, Oppo, Realme phones stop apps in the background)
class NotificationCheckScreen extends StatefulWidget {
  const NotificationCheckScreen({super.key, required this.api, this.probe = const NotificationProbe()});
  final NotificationCheckApi api;
  final NotificationProbe probe; // replaced in tests
  @override
  State<NotificationCheckScreen> createState() => _NotificationCheckScreenState();
}

/// Short steps to let the app run in the background, by phone brand (these phones block it after it is swiped away).
String? autostartSteps(String maker) {
  final m = maker.toLowerCase();
  if (m.contains('xiaomi') || m.contains('redmi') || m.contains('poco')) {
    return 'Settings > Apps > Manage apps > CUITA > Autostart: ON, and Battery saver: No restrictions.';
  }
  if (m.contains('vivo') || m.contains('iqoo')) {
    return 'Settings > Battery > Background power consumption > CUITA: Allow. Also i Manager > App manager > Autostart: ON.';
  }
  if (m.contains('oppo') || m.contains('realme') || m.contains('oneplus')) {
    return 'Settings > Apps > CUITA > Battery usage: allow background activity, and Auto launch: ON.';
  }
  if (m.contains('huawei') || m.contains('honor')) {
    return 'Settings > Battery > App launch > CUITA: Manage manually, with Auto-launch and Run in background ON.';
  }
  if (m.contains('samsung')) {
    return 'Settings > Apps > CUITA > Battery: Unrestricted (or remove it from "Sleeping apps").';
  }
  return null;
}

class _NotificationCheckScreenState extends State<NotificationCheckScreen> {
  PushService get _push => PushService.instance;
  NotificationProbe get _p => widget.probe;
  List<_Item>? _items;
  bool _sending = false;
  String? _result;

  @override
  void initState() {
    super.initState();
    _run();
  }

  Future<void> _run() async {
    setState(() => _items = null);
    final allowed = await (_p.alertsEnabled ?? _push.alertsEnabled)();
    final token = (_p.token ?? () => _push.currentToken)();
    var registered = false;
    if (token != null) {
      try {
        registered = await widget.api.isRegistered(token);
      } catch (_) {}
    }
    final maker = await (_p.manufacturer ?? _push.manufacturer)();
    final lastError = (_p.lastError ?? () => _push.lastError)();
    final firebaseReady = (_p.firebaseReady ?? () => _push.firebaseReady)();
    final steps = autostartSteps(maker);
    final items = <_Item>[
      _Item(allowed, 'Notifications allowed', allowed ? 'The app may show notifications on this phone.' : 'Notifications are switched off for this app.',
          allowed ? null : 'Turn on', () => AppSettings.openAppSettings(type: AppSettingsType.notification)),
      _Item(registered, 'Registered with the school',
          registered
              ? 'The school can send notifications to this phone.'
              : (lastError ?? (firebaseReady ? 'Not registered yet. Close the app, open it again and log in.' : 'Google Play services is missing or too old on this phone.')),
          registered ? null : 'Update Google Play services',
          () => launchUrl(Uri.parse('https://play.google.com/store/apps/details?id=com.google.android.gms'), mode: LaunchMode.externalApplication)),
      _Item(steps == null, 'Battery saver',
          steps == null
              ? 'If notifications come late, open Battery settings and set this app to "Unrestricted" / "Don\'t optimise".'
              : 'This phone stops apps in the background. $steps',
          'Battery settings', () => AppSettings.openAppSettings(type: AppSettingsType.batteryOptimization)),
    ];
    if (mounted) setState(() => _items = items);
  }

  Future<void> _test() async {
    setState(() {
      _sending = true;
      _result = null;
    });
    try {
      await widget.api.sendTest();
      _result = 'Sent. A "Test notification" should appear in a few seconds. Try again with the app closed.';
    } catch (e) {
      _result = '$e';
    }
    if (mounted) setState(() => _sending = false);
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications check')),
      body: items == null
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _run,
              child: ListView(padding: const EdgeInsets.all(16), children: [
                const Text('If school notifications do not reach this phone, fix the items marked ✗, then send a test.',
                    style: TextStyle(color: AppColors.gray500, fontSize: 13)),
                const SizedBox(height: 12),
                for (final it in items)
                  Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Icon(it.ok ? LucideIcons.circleCheck : LucideIcons.circleX, color: it.ok ? AppColors.emerald600 : AppColors.rose600),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(it.title, style: const TextStyle(fontWeight: FontWeight.w800)),
                            const SizedBox(height: 2),
                            Text(it.detail, style: const TextStyle(color: AppColors.gray600, fontSize: 13)),
                            if (it.action != null)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: OutlinedButton(onPressed: it.onAction, child: Text(it.action!)),
                              ),
                          ]),
                        ),
                      ]),
                    ),
                  ),
                const SizedBox(height: 6),
                ElevatedButton.icon(
                  onPressed: _sending ? null : _test,
                  icon: const Icon(LucideIcons.bellRing, size: 16),
                  label: Text(_sending ? 'Sending…' : 'Send a test notification'),
                ),
                if (_result != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_result!, style: const TextStyle(fontSize: 13))),
                const SizedBox(height: 8),
                TextButton.icon(onPressed: _run, icon: const Icon(LucideIcons.refreshCw, size: 16), label: const Text('Check again')),
                const SizedBox(height: 4),
                const EmptyNote('Needs Android 7.0 or newer. Older phones can see the same notifications on the parent website (bell icon).'),
              ]),
            ),
    );
  }
}
