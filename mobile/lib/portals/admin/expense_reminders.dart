import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../notifications/notification_check.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../forms.dart';
import '../portal_kit.dart';
import '../validators.dart';

num _n(dynamic v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _s(dynamic v) => '${v ?? ''}';

/// The text shown before a reminder is marked Paid.
const reminderPaidWarning = 'Please make sure you added this in expenditure and mark it as paid.';

/// "HH:MM" (24 h) -> "10:00 AM" for display.
String reminderTimeLabel(String hhmm) => formatTime12(hhmm);

/// Expenditure → Expense Reminder (super admin and accountant): the Reminder Date is the due date; notifications start the
/// chosen number of days before it and come every day at the set time until that date. Mark it paid (after adding it in the
/// expenditure) or delete it.
class ExpenseReminders extends StatefulWidget {
  const ExpenseReminders({super.key});
  @override
  State<ExpenseReminders> createState() => _ExpenseRemindersState();
}

class _ExpenseRemindersState extends State<ExpenseReminders> {
  int _tick = 0;

  Future<void> _add() async {
    final saved = await showFormSheet(
      context,
      title: 'New Expense Reminder',
      // the same boxes, limits and messages (in the same order) as the website's Expense Reminder form
      fields: [
        FieldDef('remindDate', 'Reminder Date', type: FieldType.date, required: true, minDate: todayIso()),
        FieldDef('amount', 'Amount (₹)', required: true, hint: '10,000', filter: digitsMax(9)),
        const FieldDef('description', 'Description', required: true, hint: 'Enter description...', maxLength: 500),
        FieldDef('daysBefore', 'No. of days before the notification trigger from', required: true, hint: '3', filter: digitsMax(3), helper: 'Notifications start this many days before the Reminder Date and come daily until that date (0 = only on the date).'),
        const FieldDef('remindTime', 'Reminder Time Daily', type: FieldType.time, required: true, hint: 'Choose the time'),
      ],
      initial: {'remindDate': todayIso(), 'daysBefore': '3'},
      saveLabel: 'Submit',
      validate: (v) {
        if (_s(v['remindDate']).isEmpty) return 'Reminder date is required.';
        if (_n(v['amount']) <= 0) return 'Enter an amount greater than zero.';
        if (_s(v['description']).trim().isEmpty) return 'Description is required.';
        final days = _s(v['daysBefore']);
        final n = int.tryParse(days);
        if (days.isEmpty || n == null || n < 0 || n > 365) return 'Enter how many days before the reminder date the notifications should start (0 to 365).';
        if (_s(v['remindTime']).isEmpty) return 'Choose the daily reminder time.';
        return null;
      },
      confirmBuilder: (v) {
        final before = int.parse(_s(v['daysBefore']));
        final amount = _n(v['amount']);
        return 'Set a reminder for ${formatInr(amount)} — "${_s(v['description']).trim()}"?\n\nNotifications start ${before == 0 ? 'on the reminder date' : '$before day(s) before it'} and come every day at ${reminderTimeLabel(_s(v['remindTime']))} until ${_s(v['remindDate'])}.';
      },
      onSave: (v) async {
        await apiOf(context).post('/api/super-admin/expense-reminders', {
          'remindDate': v['remindDate'],
          'amount': _n(v['amount']),
          'description': _s(v['description']).trim(),
          'daysBefore': _n(v['daysBefore']).toInt(),
          'remindTime': _s(v['remindTime']).trim(),
        });
      },
    );
    if (saved && mounted) {
      showSnack(context, 'Reminder set');
      setState(() => _tick++);
    }
  }

  Future<void> _markPaid(Json r) async {
    final api = apiOf(context);
    if (!await confirmDialog(context, '$reminderPaidWarning\n\nMark "${r['description']}" as paid?', yes: 'Mark as Paid')) return;
    try {
      await api.patch('/api/super-admin/expense-reminders/${r['id']}', {'markPaid': true});
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  Future<void> _delete(Json r) async {
    final api = apiOf(context);
    if (!await confirmDialog(context, 'Delete the reminder "${r['description']}"?', yes: 'Delete', danger: true)) return;
    try {
      await api.delete('/api/super-admin/expense-reminders/${r['id']}');
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Loader<List<Json>>(
      key: ValueKey(_tick),
      load: () async => listOf(await apiOf(context).get('/api/super-admin/expense-reminders'), 'reminders'),
      builder: (context, list, reload) {
        return pageList([
          Row(children: [
            const Expanded(child: Text('Expense Reminder', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
            // the theme makes buttons full-width; inside a Row that would squeeze the title to one letter per line
            ElevatedButton.icon(
                onPressed: _add,
                style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14)),
                icon: const Icon(LucideIcons.plus, size: 16),
                label: const Text('Add Reminder')),
          ]),
          const Text('You are alerted every day at the chosen time, starting the set number of days before the Reminder Date, until you mark it paid or delete it.', style: TextStyle(color: AppColors.gray400, fontSize: 12.5)),
          const SizedBox(height: 10),
          if (list.isEmpty) const EmptyNote('No reminders yet.'),
          for (final r in list) _card(r),
        ]);
      },
    );
  }

  Widget _card(Json r) {
    final active = r['status'] == 'Active';
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: AppCard(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(_s(r['description']), style: const TextStyle(fontWeight: FontWeight.w800))),
            Pill(active ? 'Active' : 'Paid', bg: active ? AppColors.amber100 : AppColors.emerald100, fg: active ? AppColors.amber700 : AppColors.emerald700),
          ]),
          const SizedBox(height: 4),
          Text(formatInr(_n(r['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.teal700, fontSize: 16)),
          Text('Due ${formatDateIn(_s(r['remind_date']))} · alerts ${_n(r['days_before']) == 0 ? 'on the date' : '${_s(r['days_before'])} day(s) before'}, daily at ${reminderTimeLabel(_s(r['remind_time']))}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [
            if (active) MiniAction('Mark as Paid', LucideIcons.check, () => _markPaid(r)),
            MiniAction('Delete', LucideIcons.trash2, () => _delete(r)),
          ]),
        ]),
      ),
    );
  }
}

/// The bell in the super admin / admin app bar: unread reminder alerts (checked every minute).
class ReminderBell extends StatefulWidget {
  const ReminderBell({super.key});
  @override
  State<ReminderBell> createState() => _ReminderBellState();
}

class _ReminderBellState extends State<ReminderBell> with WidgetsBindingObserver {
  int _unread = 0;
  Timer? _timer, _first;
  // Ids of due reminders the user closed. Memory only: reopening the app (resume or restart) shows them again.
  final Set<int> _dismissed = {};
  ScaffoldMessengerState? _messenger;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _first = Timer(const Duration(seconds: 4), () {
      if (mounted) _check();   // after the first screen has loaded
    });
    _timer = Timer.periodic(const Duration(seconds: 60), (_) => _check());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _messenger = ScaffoldMessenger.maybeOf(context);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _dismissed.clear();
      _check();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _first?.cancel();
    _messenger?.clearMaterialBanners();
    super.dispose();
  }

  Future<void> _check() async {
    try {
      final api = apiOf(context);
      // the expense-reminder banner is only for the office (a teacher has no expense reminders); both calls go out together
      final office = context.read<StaffState>().role != StaffRole.teacher;
      final res = await Future.wait([api.get('/api/staff-notifications'), if (office) api.get('/api/super-admin/expense-reminders/due')]);
      final n = ((res[0] as Map)['unread'] as num?)?.toInt() ?? 0;
      if (mounted && n != _unread) setState(() => _unread = n);
      if (office && mounted) _showDue(listOf(res[1], 'reminders'));
    } catch (_) {
      // offline or logged out: the bell just keeps its number
    }
  }

  /// One top banner listing every due, unpaid reminder (overdue included) that has not been closed.
  void _showDue(List<Json> due) {
    final m = _messenger;
    if (m == null) return;
    final open = due.where((r) => !_dismissed.contains(_n(r['id']).toInt())).toList();
    m.clearMaterialBanners();
    if (open.isEmpty) return;
    m.showMaterialBanner(MaterialBanner(
      backgroundColor: const Color(0xFFFFFBEB),
      leading: const Icon(LucideIcons.bell, color: Color(0xFF92400E)),
      content: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Expense reminder', style: TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF78350F))),
        for (final r in open) Text(_s(r['body']), style: const TextStyle(color: Color(0xFF78350F))),
      ]),
      actions: [
        IconButton(
          tooltip: 'Close',
          icon: const Icon(LucideIcons.x),
          onPressed: () {
            _dismissed.addAll(open.map((r) => _n(r['id']).toInt()));
            m.clearMaterialBanners();
          },
        ),
      ],
    ));
  }

  Future<void> _open() async {
    final api = apiOf(context);
    List<Json> items = [];
    try {
      items = listOf(await api.get('/api/staff-notifications'), 'notifications');
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
      return;
    }
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(sheet).size.height * 0.7),
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const Expanded(child: Text('Notifications', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
                TextButton.icon(
                  onPressed: () {
                    Navigator.pop(sheet);
                    Navigator.of(context).push(MaterialPageRoute(builder: (_) => NotificationCheckScreen(api: staffCheckApi(api))));
                  },
                  icon: const Icon(LucideIcons.stethoscope, size: 16),
                  label: const Text('Check'),
                ),
              ]),
              const SizedBox(height: 8),
              if (items.isEmpty) const EmptyNote('No notifications yet.'),
              Flexible(
                child: ListView(shrinkWrap: true, children: [
                  for (final n in items)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(LucideIcons.bell, color: n['is_read'] == 1 ? AppColors.gray400 : AppColors.rose600),
                      title: Text(_s(n['title']).isEmpty || _s(n['title']) == 'Expense reminder' ? _s(n['body']) : _s(n['title']), style: TextStyle(fontWeight: n['is_read'] == 1 ? FontWeight.w500 : FontWeight.w800, fontSize: 14)),
                      subtitle: Text(_s(n['title']).isEmpty || _s(n['title']) == 'Expense reminder' ? formatDateIn(_s(n['fire_date'])) : '${_s(n['body'])}\n${formatDateIn(_s(n['fire_date']))}', style: const TextStyle(fontSize: 12)),
                      isThreeLine: !(_s(n['title']).isEmpty || _s(n['title']) == 'Expense reminder'),
                      onTap: _s(n['link']).isEmpty ? null : () {
                        Navigator.pop(sheet);
                        portalGoto.value = _s(n['link']);   // opens that section of the menu
                      },
                    ),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
    try {
      await api.post('/api/staff-notifications', {'markRead': true});
    } catch (_) {}
    if (mounted) setState(() => _unread = 0);
  }

  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: 'Notifications',
        onPressed: _open,
        icon: Badge(
          isLabelVisible: _unread > 0,
          label: Text('$_unread'),
          child: const Icon(LucideIcons.bell),
        ),
      );
}

/// The Notifications check through the staff login (/api/staff-devices).
NotificationCheckApi staffCheckApi(dynamic api) => NotificationCheckApi(
      isRegistered: (t) async => (await api.get('/api/staff-devices?token=${Uri.encodeQueryComponent(t)}'))['registered'] == true,
      sendTest: () async => api.post('/api/staff-devices/test'),
    );
