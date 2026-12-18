import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../screens/dashboard/section_loader.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'push_service.dart';
import 'notification_check.dart';

class AppNotification {
  final int id;
  final String type;
  final String title;
  final String body;
  final DateTime? createdAt;
  final bool read;
  const AppNotification(this.id, this.type, this.title, this.body, this.createdAt, this.read);

  factory AppNotification.fromJson(Map<String, dynamic> j) {
    // the server stores UTC like "2026-11-05 10:30:00"
    final raw = (j['createdAt'] as String?)?.replaceFirst(' ', 'T');
    final t = raw == null ? null : DateTime.tryParse(raw.endsWith('Z') ? raw : '${raw}Z')?.toLocal();
    return AppNotification(
      (j['id'] as num).toInt(),
      (j['type'] as String?) ?? '',
      (j['title'] as String?) ?? '',
      (j['body'] as String?) ?? '',
      t,
      j['read'] == true,
    );
  }
}

class _NotifData {
  final int unread;
  final List<AppNotification> items;
  const _NotifData(this.unread, this.items);
}

Future<_NotifData> _fetch(ApiClient api) async {
  final j = await api.get('/api/mobile/notifications');
  return _NotifData(
    (j['unreadCount'] as num?)?.toInt() ?? 0,
    ((j['notifications'] as List?) ?? [])
        .map((e) => AppNotification.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList(),
  );
}

const _icons = <String, (IconData, Color)>{
  'attendance': (LucideIcons.clipboardCheck, AppColors.blue600),
  'marks': (LucideIcons.bookOpen, AppColors.teal600),
  'event': (LucideIcons.image, AppColors.rose600),
  'fee': (LucideIcons.wallet, AppColors.emerald600),
  'leave': (LucideIcons.calendarOff, AppColors.orange600),
  'reply': (LucideIcons.messageSquare, AppColors.teal600),
  'remark': (LucideIcons.messageSquare, AppColors.blue600),
  'homework': (LucideIcons.notebookPen, AppColors.emerald600),
};

/// The list opened from the bell: newest first, unread ones marked, "Mark all read".
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  bool _alertsOn = true;

  @override
  void initState() {
    super.initState();
    PushService.instance.alertsEnabled().then((on) {
      if (mounted) setState(() => _alertsOn = on);
    });
  }

  Future<void> _clearAll(ApiClient api, Future<void> Function() reload) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Clear all notifications?'),
        content: const Text('Every notification in this list will be removed.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Clear all')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await api.post('/api/mobile/notifications/clear');
    } catch (e) {
      if (mounted) showSnack(context, 'Could not clear. Please try again.', error: true);
    }
    await reload();
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications'), actions: [
        IconButton(
          tooltip: 'Notifications check',
          icon: const Icon(LucideIcons.stethoscope),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => NotificationCheckScreen(api: parentCheckApi(api)))),
        ),
      ]),
      body: SectionLoader<_NotifData>(
        loadingText: 'Loading notifications…',
        load: () => _fetch(api),
        builder: (context, data, reload) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (!_alertsOn)
            Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppColors.amber50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.amber200)),
              child: const Text(
                'Phone alerts are off. To get a pop-up like WhatsApp, open Settings > Apps > CUITA School > Notifications and turn them on.',
                style: TextStyle(color: AppColors.amber800, fontSize: 13, height: 1.4),
              ),
            ),
          if (data.items.isNotEmpty)
            Wrap(alignment: WrapAlignment.end, children: [
              if (data.unread > 0)
                TextButton.icon(
                  onPressed: () async {
                    try {
                      await api.post('/api/mobile/notifications/read');
                    } catch (_) {}
                    await reload();
                  },
                  icon: const Icon(LucideIcons.checkCheck, size: 16),
                  label: const Text('Mark all as read'),
                ),
              TextButton.icon(
                onPressed: () => _clearAll(api, reload),
                icon: const Icon(LucideIcons.trash2, size: 16),
                label: const Text('Clear all'),
                style: TextButton.styleFrom(foregroundColor: AppColors.rose600),
              ),
            ]),
          if (data.items.isEmpty)
            const AppCard(padding: EdgeInsets.all(40), child: EmptyNote('No notifications yet'))
          else
            for (final n in data.items)
              Dismissible(
                key: ValueKey('notif-${n.id}'),
                direction: DismissDirection.endToStart,
                background: Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  alignment: Alignment.centerRight,
                  padding: const EdgeInsets.only(right: 20),
                  decoration: BoxDecoration(color: AppColors.rose600, borderRadius: BorderRadius.circular(14)),
                  child: const Icon(LucideIcons.trash2, color: Colors.white),
                ),
                onDismissed: (_) async {
                  try {
                    await api.post('/api/mobile/notifications/clear', {'id': n.id});
                  } catch (_) {}
                  await reload();
                },
                child: _Tile(n, onTap: () async {
                  if (!n.read) {
                    try {
                      await api.post('/api/mobile/notifications/read', {'id': n.id});
                    } catch (_) {}
                    await reload();
                  }
                }),
              ),
        ]),
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  final AppNotification n;
  final VoidCallback onTap;
  const _Tile(this.n, {required this.onTap});

  @override
  Widget build(BuildContext context) {
    final style = _icons[n.type] ?? (LucideIcons.bell, AppColors.gray600);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: AppCard(
          color: n.read ? Colors.white : AppColors.teal50,
          borderColor: n.read ? AppColors.gray200 : AppColors.teal100,
          padding: const EdgeInsets.all(14),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(color: style.$2.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
              child: Icon(style.$1, size: 19, color: style.$2),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(
                    child: Text(n.title,
                        style: TextStyle(fontWeight: n.read ? FontWeight.w600 : FontWeight.w800, color: AppColors.gray800)),
                  ),
                  if (!n.read)
                    Container(width: 9, height: 9, decoration: const BoxDecoration(color: AppColors.rose600, shape: BoxShape.circle)),
                ]),
                const SizedBox(height: 3),
                Text(n.body, style: const TextStyle(color: AppColors.gray600, fontSize: 13.5, height: 1.4)),
                if (n.createdAt != null) ...[
                  const SizedBox(height: 6),
                  Text(DateFormat('dd MMM, hh:mm a').format(n.createdAt!),
                      style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                ],
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

/// The bell in the dashboard's top bar: a red number shows how many are unread.
class NotificationBell extends StatefulWidget {
  const NotificationBell({super.key});
  @override
  State<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends State<NotificationBell> with WidgetsBindingObserver {
  int _unread = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    PushService.instance.incoming.addListener(_refresh);
    _refresh();
    _timer = Timer.periodic(const Duration(seconds: 30), (_) => _refresh());
  }

  @override
  void dispose() {
    _timer?.cancel();
    PushService.instance.incoming.removeListener(_refresh);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh();
  }

  Future<void> _refresh() async {
    if (!mounted) return;
    try {
      final d = await _fetch(context.read<AppState>().api);
      if (mounted && d.unread != _unread) setState(() => _unread = d.unread);
    } catch (_) {
      // offline: keep the last number
    }
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: 'Notifications',
        onPressed: () async {
          await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen()));
          _refresh();
        },
        icon: Stack(clipBehavior: Clip.none, children: [
          const Icon(LucideIcons.bell, size: 22, color: AppColors.gray700),
          if (_unread > 0)
            Positioned(
              right: -6,
              top: -6,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                constraints: const BoxConstraints(minWidth: 16),
                decoration: BoxDecoration(color: AppColors.rose600, borderRadius: BorderRadius.circular(99)),
                child: Text(_unread > 99 ? '99+' : '$_unread',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w800)),
              ),
            ),
        ]),
      );
}

/// The Notifications check through the parent app's login (/api/mobile/devices).
NotificationCheckApi parentCheckApi(ApiClient api) => NotificationCheckApi(
      isRegistered: (t) async => (await api.get('/api/mobile/devices?token=${Uri.encodeQueryComponent(t)}'))['registered'] == true,
      sendTest: () async => api.post('/api/mobile/devices/test'),
    );
