import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';

/// Same cut-offs as the web ParentAcademics.
String gradeFor(double pct) {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  return 'D';
}

String _fmtNum(num n) => n == n.roundToDouble() ? n.toInt().toString() : n.toString();

class AcademicsSection extends StatefulWidget {
  final Child child;
  const AcademicsSection({super.key, required this.child});
  @override
  State<AcademicsSection> createState() => _AcademicsSectionState();
}

class _AcademicsSectionState extends State<AcademicsSection> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<Academics>(
      loadingText: 'Loading academics…',
      load: () async => Academics.fromJson(await api.get('/api/mobile/children/${widget.child.id}/academics')),
      builder: (context, a, _) => Column(children: [
        SegmentTabs(labels: const ['Marks', 'Attendance'], index: _tab, onChanged: (i) => setState(() => _tab = i)),
        const SizedBox(height: 16),
        if (_tab == 0) _Marks(exams: a.exams) else _Attendance(a: a),
      ]),
    );
  }
}

class _Marks extends StatelessWidget {
  final List<Exam> exams;
  const _Marks({required this.exams});

  @override
  Widget build(BuildContext context) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('Exam Marks'),
          if (exams.isEmpty)
            const Text('No exam marks available yet.', style: TextStyle(color: AppColors.gray500, fontSize: 14))
          else
            for (final e in exams) _ExamCard(exam: e),
        ]),
      );
}

class _ExamCard extends StatelessWidget {
  final Exam exam;
  const _ExamCard({required this.exam});

  @override
  Widget build(BuildContext context) {
    final numeric = exam.subjects.where((s) => !s.isGradeSubject);
    final obtained = numeric.fold<num>(0, (s, m) => s + m.obtainedMarks);
    final max = numeric.fold<num>(0, (s, m) => s + m.maxMarks);
    final pct = max > 0 ? obtained / max * 100 : 0.0;
    final grade = gradeFor(double.parse(pct.toStringAsFixed(2)));

    Widget cell(String t, {bool right = false, Color color = AppColors.gray700, FontWeight w = FontWeight.w400}) =>
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Text(t, textAlign: right ? TextAlign.right : TextAlign.left,
              style: TextStyle(color: color, fontWeight: w, fontSize: 13)),
        );

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(border: Border.all(color: AppColors.gray200), borderRadius: BorderRadius.circular(12)),
      child: Column(children: [
        Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(exam.examType, style: kHeading),
              Text(exam.academicYear, style: kLabel),
            ]),
          ),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text('${pct.toStringAsFixed(2)}%',
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: AppColors.teal600)),
            Text('Grade: $grade', style: const TextStyle(color: AppColors.gray600, fontSize: 13)),
          ]),
        ]),
        const SizedBox(height: 10),
        Table(
          columnWidths: const {0: FlexColumnWidth(2.4), 1: FlexColumnWidth(1.2), 2: FlexColumnWidth(1), 3: FlexColumnWidth(1)},
          children: [
            TableRow(
              decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.gray200))),
              children: [
                cell('Subject', color: AppColors.gray600, w: FontWeight.w600),
                cell('Obtained', right: true, color: AppColors.gray600, w: FontWeight.w600),
                cell('Max', right: true, color: AppColors.gray600, w: FontWeight.w600),
                cell('Grade', right: true, color: AppColors.gray600, w: FontWeight.w600),
              ],
            ),
            for (final s in exam.subjects)
              TableRow(
                decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.gray100))),
                children: [
                  cell(s.subject),
                  cell(s.isGradeSubject ? '—' : s.absent ? 'Ab' : _fmtNum(s.obtainedMarks), right: true, color: AppColors.gray800, w: FontWeight.w600),
                  cell(s.isGradeSubject ? '—' : _fmtNum(s.maxMarks), right: true, color: AppColors.gray600),
                  cell(
                    s.isGradeSubject
                        ? (s.grade ?? '—')
                        : s.absent
                        ? '—'
                        : gradeFor(s.maxMarks > 0 ? (s.obtainedMarks / s.maxMarks * 100).toDouble() : 0),
                    right: true,
                    color: AppColors.teal600,
                    w: FontWeight.w600,
                  ),
                ],
              ),
            TableRow(
              decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.gray300, width: 2))),
              children: [
                cell('TOTAL', color: AppColors.gray800, w: FontWeight.w900),
                cell(_fmtNum(obtained), right: true, color: AppColors.gray800, w: FontWeight.w900),
                cell(_fmtNum(max), right: true, color: AppColors.gray600, w: FontWeight.w600),
                cell(grade, right: true, color: AppColors.teal600, w: FontWeight.w900),
              ],
            ),
          ],
        ),
      ]),
    );
  }
}

class _Attendance extends StatelessWidget {
  final Academics a;
  const _Attendance({required this.a});

  @override
  Widget build(BuildContext context) {
    Widget stat(String value, String label, Color bg, Color fg) => Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
            child: Column(children: [
              FittedBox(child: Text(value, style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: fg))),
              Text(label, style: const TextStyle(color: AppColors.gray600, fontSize: 13)),
            ]),
          ),
        );
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const CardTitle('Attendance Record'),
        Row(children: [
          stat('${a.percentage}%', 'Overall', AppColors.emerald50, AppColors.emerald600),
          const SizedBox(width: 8),
          stat('${a.present}', 'Present', AppColors.blue50, AppColors.blue600),
          const SizedBox(width: 8),
          stat('${a.absent}', 'Absent', AppColors.rose50, AppColors.rose600),
        ]),
        const SizedBox(height: 18),
        const Divider(color: AppColors.gray200),
        const SizedBox(height: 8),
        const Text('Recent Attendance', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700)),
        const SizedBox(height: 10),
        if (a.recent.isEmpty) const EmptyNote('No attendance records yet.'),
        for (final r in a.recent)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(10)),
            child: Row(children: [
              Expanded(child: Text(r.date, style: const TextStyle(color: AppColors.gray700, fontSize: 14))),
              r.status == 'Present'
                  ? Pill(r.status, bg: AppColors.emerald100, fg: AppColors.emerald700)
                  : r.status == 'Absent'
                      ? Pill(r.status, bg: AppColors.rose100, fg: AppColors.rose700)
                      : Pill(r.status, bg: AppColors.amber100, fg: AppColors.amber700),
            ]),
          ),
      ]),
    );
  }
}
