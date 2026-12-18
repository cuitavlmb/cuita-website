import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// Teacher / staff attendance statuses (the website's src/lib/staffAttendance.ts). Students keep their own list.
///   Present          -> P
///   Absent           -> FA, full day absent
///   Half Day Absent  -> HA, half day absent (half a day's salary)
const kHalfDayAbsent = 'Half Day Absent';

String staffAttShort(String? s) => s == 'Present' ? 'P' : s == 'Absent' ? 'FA' : s == kHalfDayAbsent ? 'HA' : (s ?? '');

String staffAttLabel(String? s) => s == 'Absent' ? 'Full day absent (FA)' : s == kHalfDayAbsent ? 'Half day absent (HA)' : (s ?? '');

Color staffAttColor(String? s) => s == 'Present' ? AppColors.emerald700 : s == kHalfDayAbsent ? AppColors.amber700 : AppColors.rose700;

/// Asks "full day or half day?" after Absent is chosen: 'Absent', 'Half Day Absent', or null (cancelled).
Future<String?> askAbsentKind(BuildContext context, String who) => showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Absent: full day or half day?'),
        content: Text('For $who. A half day takes only half a day\'s salary.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(c, 'Absent'), child: const Text('Full day (FA)', style: TextStyle(color: AppColors.rose700, fontWeight: FontWeight.w800))),
          TextButton(onPressed: () => Navigator.pop(c, kHalfDayAbsent), child: const Text('Half day (HA)', style: TextStyle(color: AppColors.amber700, fontWeight: FontWeight.w800))),
        ],
      ),
    );

/// Leave requests: full day, or half day in session 1 / session 2 (the website's src/lib/leaveSession.ts).
const kLeaveSessions = ['Full Day', 'Session 1', 'Session 2'];
const kLeaveSessionOptions = {'Full Day': 'Full day leave', 'Session 1': 'Half day leave (Session 1)', 'Session 2': 'Half day leave (Session 2)'};

String leaveSessionLabel(String? s) => (s == 'Session 1' || s == 'Session 2') ? 'Half day ($s)' : 'Full day';

/// Full day leave / Half day leave (Session 1) / Half day leave (Session 2), for the apply forms.
class LeaveSessionPicker extends StatelessWidget {
  const LeaveSessionPicker({super.key, required this.value, required this.onChanged});
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => Wrap(spacing: 8, runSpacing: 6, children: [
        for (final s in kLeaveSessions)
          ChoiceChip(
            key: ValueKey('leave-session-$s'),
            label: Text(kLeaveSessionOptions[s]!),
            selected: value == s,
            onSelected: (_) => onChanged(s),
          ),
      ]);
}
