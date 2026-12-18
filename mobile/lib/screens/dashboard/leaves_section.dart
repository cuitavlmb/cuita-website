import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../api/models.dart';
import '../../config/staff_attendance.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';

/// Apply Leave (one day, Casual Leave; full day or half day session 1 / 2) + "Your Leave Requests" with Withdraw.
class LeavesSection extends StatefulWidget {
  final Child child;
  const LeavesSection({super.key, required this.child});
  @override
  State<LeavesSection> createState() => _LeavesSectionState();
}

class _LeavesSectionState extends State<LeavesSection> {
  DateTime? _date;
  String _session = 'Full Day';
  final _reason = TextEditingController();
  bool _sending = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _date ?? now,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 1, 12, 31),
    );
    if (d != null) setState(() => _date = d);
  }

  Future<void> _submit(Future<void> Function() reload) async {
    if (_date == null || _reason.text.trim().isEmpty) {
      showSnack(context, 'Please choose a leave date and enter a reason', error: true);
      return;
    }
    setState(() => _sending = true);
    try {
      await context.read<AppState>().api.post('/api/mobile/children/${widget.child.id}/leaves', {
        'date': DateFormat('yyyy-MM-dd').format(_date!),
        'reason': _reason.text.trim(),
        'session': _session,
      });
      setState(() {
        _date = null;
        _session = 'Full Day';
      });
      _reason.clear();
      await reload();
      if (mounted) showSnack(context, 'Leave request submitted');
    } on ApiException catch (e) {
      if (mounted) showSnack(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _withdraw(LeaveRequest l, Future<void> Function() reload) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        content: const Text('Withdraw this leave application?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
          TextButton(
              onPressed: () => Navigator.pop(d, true),
              child: const Text('Withdraw', style: TextStyle(color: AppColors.red600))),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await context.read<AppState>().api.delete('/api/mobile/leaves/${l.id}');
      await reload();
    } on ApiException catch (e) {
      if (mounted) showSnack(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<List<LeaveRequest>>(
      loadingText: 'Loading leaves…',
      load: () async {
        final j = await api.get('/api/mobile/children/${widget.child.id}/leaves');
        return ((j['leaves'] as List?) ?? []).map((l) => LeaveRequest.fromJson(Map<String, dynamic>.from(l as Map))).toList();
      },
      builder: (context, leaves, reload) => Column(children: [
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const CardTitle('Apply Leave', icon: LucideIcons.calendarOff),
            if (!widget.child.hasClassTeacher)
              const NoticeBox('Class teacher is not assigned for the class.')
            else ...[
              const Text('Leave Date', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
              const SizedBox(height: 8),
              InkWell(
                onTap: _pickDate,
                borderRadius: BorderRadius.circular(12),
                child: InputDecorator(
                  decoration: const InputDecoration(suffixIcon: Icon(LucideIcons.calendar, size: 18)),
                  child: Text(
                    _date == null ? 'Select date' : DateFormat('dd MMM yyyy').format(_date!),
                    style: TextStyle(color: _date == null ? AppColors.gray400 : AppColors.gray800, fontSize: 15),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              const Text('Full day or half day', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
              const SizedBox(height: 8),
              LeaveSessionPicker(value: _session, onChanged: (v) => setState(() => _session = v)),
              const SizedBox(height: 14),
              const Text('Leave Reason', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
              const SizedBox(height: 8),
              TextField(
                controller: _reason,
                maxLines: 4,
                maxLength: 500,
                decoration: const InputDecoration(hintText: 'Reason for leave…'),
              ),
              const SizedBox(height: 8),
              ElevatedButton.icon(
                onPressed: _sending ? null : () => _submit(reload),
                icon: const Icon(LucideIcons.send, size: 18),
                label: Text(_sending ? 'Submitting…' : 'Submit'),
              ),
            ],
          ]),
        ),
        const SizedBox(height: 16),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const CardTitle('Your Leave Requests'),
            if (leaves.isEmpty) const EmptyNote('No leave requests yet'),
            for (final l in leaves)
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(border: Border.all(color: AppColors.gray200), borderRadius: BorderRadius.circular(10)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text('${l.fromDate} · ${leaveSessionLabel(l.session)}', style: kValue)),
                    Pill.leaveStatus(l.status),
                  ]),
                  const SizedBox(height: 4),
                  Text(formatDateIn(l.appliedAt), style: kLabel),
                  const SizedBox(height: 6),
                  Text(l.reason, style: const TextStyle(color: AppColors.gray600, fontSize: 14)),
                  if (l.status == 'Pending')
                    Align(
                      alignment: Alignment.centerRight,
                      child: OutlinedButton(
                        onPressed: () => _withdraw(l, reload),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.red600,
                          side: const BorderSide(color: AppColors.red200),
                          visualDensity: VisualDensity.compact,
                        ),
                        child: const Text('Withdraw', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                      ),
                    ),
                ]),
              ),
          ]),
        ),
      ]),
    );
  }
}
