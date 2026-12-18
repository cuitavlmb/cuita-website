import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../portal_kit.dart';

/// Trigger Notification (super admin and accountant; the website's menu of the same name): the notifications the office can
/// send now. The first screen lists the events; each opens its own screen. Today: Pending Fee Reminder.
const _events = [
  ('pending-fee', 'Pending Fee Reminder', 'Remind parents of the fee still due. Only parents of students with a pending fee are notified.'),
];

class TriggerNotificationScreen extends StatefulWidget {
  const TriggerNotificationScreen({super.key});
  @override
  State<TriggerNotificationScreen> createState() => _TriggerNotificationScreenState();
}

class _TriggerNotificationScreenState extends State<TriggerNotificationScreen> {
  String? _open;

  @override
  Widget build(BuildContext context) {
    if (_open == 'pending-fee') return PendingFeeReminderScreen(onBack: () => setState(() => _open = null));
    return pageList([
      const Text('Trigger Notification', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
      const Text('Send a notification to parents now. Pick an event.', style: TextStyle(color: AppColors.gray500, fontSize: 12.5)),
      const SizedBox(height: 12),
      const Text('EVENTS', style: TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w800, fontSize: 12)),
      const SizedBox(height: 6),
      for (final e in _events)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: InkWell(
            onTap: () => setState(() => _open = e.$1),
            borderRadius: BorderRadius.circular(16),
            child: AppCard(
              padding: const EdgeInsets.all(14),
              child: Row(children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(color: AppColors.amber100, borderRadius: BorderRadius.circular(12)),
                  child: const Icon(LucideIcons.wallet, color: AppColors.amber700, size: 20),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(e.$2, style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text(e.$3, style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                  ]),
                ),
                const Icon(LucideIcons.chevronRight, color: AppColors.gray400, size: 18),
              ]),
            ),
          ),
        ),
    ]);
  }
}

/// Every student's pending fee for All / one class / one class-section, and "Trigger Reminder" for the shown scope.
class PendingFeeReminderScreen extends StatefulWidget {
  const PendingFeeReminderScreen({super.key, required this.onBack});
  final VoidCallback onBack;
  @override
  State<PendingFeeReminderScreen> createState() => _PendingFeeReminderScreenState();
}

class _PendingFeeReminderScreenState extends State<PendingFeeReminderScreen> {
  String _cls = 'all', _section = 'all';
  List<Json> _classes = [];
  List<Json>? _rows;
  Json? _last;
  String? _error, _done;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _loadClasses();
    _load();
  }

  Future<void> _loadClasses() async {
    try {
      final c = listOf(await apiOf(context).get('/api/super-admin/classes'), 'classes');
      if (mounted) setState(() => _classes = c);
    } catch (_) {/* the filter then only offers All */}
  }

  Future<void> _load() async {
    setState(() {
      _rows = null;
      _error = null;
    });
    try {
      final d = await apiOf(context).get('/api/super-admin/notification-triggers/pending-fees?class=${Uri.encodeQueryComponent(_cls)}&section=${Uri.encodeQueryComponent(_section)}');
      if (!mounted) return;
      setState(() {
        _rows = listOf(d, 'rows');
        _last = (d is Map && d['lastSent'] is Map) ? (d['lastSent'] as Map).cast<String, dynamic>() : null;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _rows = [];
          _error = friendly(e);
        });
      }
    }
  }

  String _className(String id) => '${_classes.firstWhere((c) => '${c['id']}' == id, orElse: () => {'name': id})['name']}';
  String get _scope => _cls == 'all' ? 'All classes' : '${_className(_cls)}${_section == 'all' ? ' (all sections)' : ' $_section'}';
  num _n(dynamic v) => v is num ? v : num.tryParse('$v') ?? 0;

  Future<void> _trigger(int reach, num total) async {
    if (!await confirmDialog(context, 'Send a fee reminder to the parents of $reach student${reach == 1 ? '' : 's'} with a pending fee?\n\n$_scope · total pending ${formatInr(total)}\nStudents with no pending fee are not notified.', yes: 'Send')) return;
    if (!mounted) return;
    setState(() {
      _sending = true;
      _done = null;
      _error = null;
    });
    try {
      final d = await apiOf(context).post('/api/super-admin/notification-triggers/pending-fees', {'class': _cls, 'section': _section}) as Map;
      if (!mounted) return;
      final sent = _n(d['sent']).toInt();
      setState(() {
        _done = 'Reminder sent to the parents of $sent student${sent == 1 ? '' : 's'}. ${d['skippedNoDues']} had no pending fee.';
        if (d['lastSent'] is Map) _last = (d['lastSent'] as Map).cast<String, dynamic>();
      });
    } catch (e) {
      if (mounted) setState(() => _error = friendly(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows;
    final due = (rows ?? []).where((r) => _n(r['pending']) > 0).toList();
    final reach = due.where((r) => r['hasParentPhone'] != false).length;
    final total = due.fold<num>(0, (a, r) => a + _n(r['pending']));
    final sections = ((_classes.firstWhere((c) => '${c['id']}' == _cls, orElse: () => {})['sections'] as List?) ?? []).map((s) => '$s').toList();
    return pageList([
      Row(children: [
        IconButton(onPressed: widget.onBack, tooltip: 'Back to events', icon: const Icon(LucideIcons.arrowLeft)),
        const Expanded(child: Text('Pending Fee Reminder', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
      ]),
      const Text('Only parents of students with a pending fee get the reminder.', style: TextStyle(color: AppColors.gray500, fontSize: 12.5)),
      const SizedBox(height: 10),
      const FieldLabel('Class'),
      DropdownField(
        value: _cls,
        items: [('all', 'All classes'), for (final c in _classes) ('${c['id']}', '${c['name']}')],
        onChanged: (v) {
          setState(() {
            _cls = v ?? 'all';
            _section = 'all';
            _done = null;
          });
          _load();
        },
      ),
      if (_cls != 'all') ...[
        const FieldLabel('Section'),
        DropdownField(
          value: _section,
          items: [('all', 'All sections'), for (final s in sections) (s, 'Section $s')],
          onChanged: (v) {
            setState(() {
              _section = v ?? 'all';
              _done = null;
            });
            _load();
          },
        ),
      ],
      const SizedBox(height: 10),
      Wrap(spacing: 8, runSpacing: 6, children: [
        Pill('Students: ${rows?.length ?? '…'}', bg: AppColors.gray100, fg: AppColors.gray700),
        Pill('With pending fee: ${due.length}', bg: AppColors.amber100, fg: AppColors.amber800),
        Pill('Total pending: ${formatInr(total)}', bg: AppColors.rose50, fg: AppColors.rose700),
      ]),
      const SizedBox(height: 10),
      ElevatedButton.icon(
        onPressed: _sending || rows == null || reach == 0 ? null : () => _trigger(reach, total),
        icon: const Icon(LucideIcons.send, size: 16),
        label: Text(_sending ? 'Sending…' : 'Trigger Reminder ($reach parent${reach == 1 ? '' : 's'})'),
      ),
      if (_done != null) infoBanner(_done!, bg: AppColors.emerald50, fg: AppColors.emerald700),
      if (_error != null) infoBanner(_error!, bg: AppColors.rose50, fg: AppColors.rose700),
      if (_last != null)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text(
              'Last sent: ${formatDateIn('${_last!['sent_at']}'.split('T').first)} by ${_last!['sent_by']} · ${_last!['class_id'] == null ? 'All classes' : '${_className('${_last!['class_id']}')}${_last!['section'] == null ? '' : ' ${_last!['section']}'}'} · ${_last!['sent_count']} students',
              style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
        ),
      const SizedBox(height: 10),
      if (rows == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (rows != null && rows.isEmpty) EmptyNote('No students in $_scope.'),
      for (final r in rows ?? <Json>[])
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: AppCard(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${r['name']}', style: TextStyle(fontWeight: FontWeight.w800, color: _n(r['pending']) > 0 ? AppColors.gray800 : AppColors.gray400)),
                  Text('${r['studentId']} · ${r['className']} ${r['section']} · Paid ${formatInr(_n(r['paid']))} of ${formatInr(_n(r['totalFee']))}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                ]),
              ),
              _n(r['pending']) > 0
                  ? Text(formatInr(_n(r['pending'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose700))
                  : const Text('No dues', style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.emerald700, fontSize: 12)),
            ]),
          ),
        ),
    ]);
  }
}
