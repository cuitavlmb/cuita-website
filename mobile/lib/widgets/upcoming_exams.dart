import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/app_theme.dart';
import 'common.dart';

/// One upcoming exam (as /api/.../upcoming-exams sends it): name, class, dates, Upcoming / Ongoing and the subject list.
/// Shared by the parent app and the teacher's "Upcoming Exams".
class UpcomingExamCard extends StatelessWidget {
  const UpcomingExamCard(this.exam, {super.key, this.showClass = false});
  final Map<String, dynamic> exam;
  final bool showClass;

  String get _when {
    if (exam['status'] == 'Ongoing') return 'Ongoing now';
    final d = (exam['daysToGo'] as num?)?.toInt() ?? 0;
    return d == 0 ? 'Starts today' : d == 1 ? 'Starts tomorrow' : 'In $d days';
  }

  @override
  Widget build(BuildContext context) {
    final ongoing = exam['status'] == 'Ongoing';
    final oral = exam['examMode'] == 'oral_written';
    final start = '${exam['startDate'] ?? ''}', end = '${exam['endDate'] ?? ''}';
    final entries = ((exam['entries'] as List?) ?? []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: AppCard(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(LucideIcons.bookOpenCheck, size: 20, color: AppColors.teal600),
            const SizedBox(width: 8),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${exam['examName'] ?? ''}${showClass ? ' · ${exam['className'] ?? ''}' : ''}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15)),
                Text(end.isEmpty || end == start ? formatDateIn(start) : '${formatDateIn(start)} – ${formatDateIn(end)}', style: const TextStyle(color: AppColors.gray500, fontSize: 12.5)),
              ]),
            ),
            Pill(_when, bg: ongoing ? AppColors.amber100 : AppColors.teal50, fg: ongoing ? AppColors.amber800 : AppColors.teal700),
          ]),
          const SizedBox(height: 8),
          if (entries.isEmpty) const Text('The subject timetable has not been added yet.', style: TextStyle(color: AppColors.gray400, fontSize: 12.5)),
          for (final s in entries)
            Container(
              padding: const EdgeInsets.symmetric(vertical: 7),
              decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.gray100))),
              child: Row(children: [
                SizedBox(width: 92, child: Text(formatDateIn('${s['date'] ?? ''}'), style: const TextStyle(color: AppColors.gray600, fontSize: 12.5))),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${s['subject'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${formatTime12('${s['startTime'] ?? ''}')} – ${formatTime12('${s['endTime'] ?? ''}')}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                    if (oral && '${s['oralStartTime'] ?? ''}'.isNotEmpty)
                      Text('Oral: ${formatTime12('${s['oralStartTime']}')} – ${formatTime12('${s['oralEndTime'] ?? ''}')}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                  ]),
                ),
                Text((s['maxMarks'] as num?) != null && (s['maxMarks'] as num) > 0 ? '${s['maxMarks']} marks' : 'Grade',
                    style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.gray700, fontSize: 12.5)),
              ]),
            ),
        ]),
      ),
    );
  }
}
