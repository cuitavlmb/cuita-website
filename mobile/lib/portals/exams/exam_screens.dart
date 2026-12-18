import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../widgets/common.dart';
import 'exam_cards.dart';
import 'exam_manage.dart';
import 'exam_marks.dart';
import 'exam_results.dart';
import 'exam_timetables.dart';

/// Exams: the website's tabs in the website's order. Teachers do not get "Manage Exams".
class ExamsScreen extends StatefulWidget {
  const ExamsScreen({super.key});
  @override
  State<ExamsScreen> createState() => _ExamsScreenState();
}

class _ExamsScreenState extends State<ExamsScreen> {
  int _tab = 0;
  @override
  Widget build(BuildContext context) {
    final teacher = context.read<StaffState>().role == StaffRole.teacher;
    final labels = teacher ? const ['Timetables', 'Marks Entry', 'Results', 'Grades'] : const ['Manage Exams', 'Timetables', 'Marks Entry', 'Results', 'Hall Tickets', 'Report Cards'];
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
        child: SegmentTabs(labels: labels, index: _tab, onChanged: (i) => setState(() => _tab = i)),
      ),
      Expanded(
        child: switch (labels[_tab]) {
          'Manage Exams' => const ExamTypes(),
          'Timetables' => ExamTimetables(canManage: !teacher),
          'Marks Entry' => const ExamMarks(),
          'Results' => const ExamResults(),
          'Hall Tickets' => const ExamHallTickets(),
          'Grades' => const ExamReportCards(gradesOnly: true),
          _ => const ExamReportCards(),
        },
      ),
    ]);
  }
}
