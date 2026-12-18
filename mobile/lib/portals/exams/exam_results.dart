import 'package:flutter/material.dart';
import '../../config/school_config.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../admin/student_profile.dart' show webGrade;
import '../pdf_tools.dart';
import '../portal_kit.dart';
import '../teacher/teacher_screens.dart';

bool _flag(dynamic v) => v == true || v == 1 || v == '1';
String _date(dynamic v) => '${v ?? ''}'.split('T').first;
String _trim(num n) => n % 1 == 0 ? '${n.toInt()}' : n.toStringAsFixed(1);

class ExamResults extends StatefulWidget {
  const ExamResults({super.key});
  @override
  State<ExamResults> createState() => _ExamResultsState();
}

class _ExamResultsState extends State<ExamResults> {
  TeacherInfo? _info;
  List<Json> _tts = [];
  String _year = SchoolConfig.academicYearLabel();
  Object? _error;
  String? _cls;
  String? _section;
  int? _ttId;
  String _show = 'all'; // 3 | 5 | 10 | all
  List<Json> _students = [];
  List<Json> _marks = [];
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final api = apiOf(context);
      final teacher = context.read<StaffState>().role == StaffRole.teacher;
      final r = await Future.wait([
        teacher ? loadTeacherInfo(context) : loadAdminInfo(context),
        api.get('/api/super-admin/exam-timetables'),
        api.get('/api/super-admin/system-settings'),
      ]);
      final info = r[0] as TeacherInfo;
      if (!mounted) return;
      setState(() {
        _info = info;
        _tts = listOf(r[1], 'timetables').where((t) => _flag(t['is_completed'])).toList();
        _year = '${(((r[2] as Map)['settings']) as Map?)?['academic_year'] ?? SchoolConfig.academicYearLabel()}';
        _cls = info.classIds.isEmpty ? null : info.classIds.first;
        _section = _cls == null ? null : info.sectionsOf(_cls!).firstOrNull;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  List<Json> get _relevant => _tts.where((t) {
        if ('${t['scope']}' == 'school') return true;
        final p = '${t['class_num']}'.split('-');
        if (p.first != _cls) return false;
        return p.length < 2 || p[1].isEmpty || p[1] == _section;
      }).toList();

  Json? get _tt => _tts.where((t) => t['id'] == _ttId).firstOrNull;

  Future<void> _load() async {
    if (_cls == null || _section == null || _tt == null) return;
    setState(() => _loading = true);
    try {
      final both = await Future.wait([
        context.read<StaffState>().role == StaffRole.teacher ? teacherStudents(context, cls: _cls, section: _section) : adminStudents(context, _cls!, _section!),
        apiOf(context).get('/api/super-admin/exam-marks?class=${Uri.encodeComponent(_cls!)}&section=${Uri.encodeComponent(_section!)}'),
      ]);
      final students = both[0] as List<Json>;
      final marks = listOf(both[1], 'examMarks');
      if (mounted) {
        setState(() {
          _students = students;
          _marks = marks.where((m) => m['exam_type'] == _tt!['exam_name'] && m['academic_year'] == _year).toList();
        });
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(child: ErrorRetry(error: _error!, onRetry: () {
        setState(() => _error = null);
        _init();
      }));
    }
    final info = _info;
    if (info == null) return const Center(child: LoadingView('Loading…'));
    final rows = <({Json s, double got, double max, double pct, String grade, List<Map> subs})>[];
    for (final s in _students) {
      final m = _marks.where((x) => '${x['student_id']}' == '${s['id']}').firstOrNull;
      if (m == null) continue;
      final subs = ((m['subject_marks'] as List?) ?? []).whereType<Map>().toList();
      var got = 0.0, max = 0.0;
      for (final sm in subs) {
        if (_flag(sm['isGradeSubject']) || sm['grade'] != null) continue;
        got += (sm['obtainedMarks'] as num?)?.toDouble() ?? 0;
        max += (sm['maxMarks'] as num?)?.toDouble() ?? 0;
      }
      final pct = max > 0 ? got / max * 100 : 0.0;
      rows.add((s: s, got: got, max: max, pct: pct, grade: webGrade(pct), subs: subs));
    }
    rows.sort((a, b) => b.pct.compareTo(a.pct));
    final limit = _show == 'all' ? rows.length : int.parse(_show);
    final shown = rows.take(limit).toList();
    final dl = shown.length;
    final tt = _tt;
    return pageList([
      ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) {
        setState(() {
          _cls = c;
          _section = s ?? (c == null ? null : info.sectionsOf(c).firstOrNull);
          _ttId = null;
          _students = [];
          _marks = [];
        });
      }),
      const FieldLabel('Exam'),
      DropdownField(
        value: _ttId == null ? null : '$_ttId',
        hint: '— Select completed exam —',
        items: [for (final t in _relevant) ('${t['id']}', '${t['exam_name']} — ${formatDateIn(_date(t['start_date']))}')],
        onChanged: (v) {
          setState(() {
            _ttId = v == null ? null : int.parse(v);
            _students = [];
            _marks = [];
          });
          _load();
        },
      ),
      const SizedBox(height: 10),
      if (rows.isNotEmpty) ...[
        const Text('Show / Download:', style: TextStyle(color: AppColors.gray500, fontSize: 12)),
        Wrap(spacing: 6, children: [
          for (final v in ['3', '5', '10', 'all'])
            ChoiceChip(label: Text(v == 'all' ? 'All (${rows.length})' : 'Top $v', style: const TextStyle(fontSize: 12)), selected: _show == v, onSelected: (_) => setState(() => _show = v)),
        ]),
        ElevatedButton.icon(
          onPressed: () => downloadPdf(context, '/api/pdf/results?timetableId=${tt!['id']}&classId=${Uri.encodeQueryComponent(_cls!)}&section=${Uri.encodeQueryComponent(_section!)}&count=$_show',
              'results_${safeName(info.className(_cls!))}_Sec${safeName(_section!)}_${safeName('${tt['exam_name']}')}_${_show == 'all' ? 'all' : 'top$_show'}.pdf'),
          icon: const Icon(Icons.download, size: 16),
          label: Text('Download PDF · ${dl}p'),
        ),
        const SizedBox(height: 10),
      ],
      if (_loading) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (!_loading && tt == null) const EmptyNote('Select a completed exam to view results'),
      if (!_loading && tt != null && rows.isEmpty) EmptyNote('No marks entered for ${tt['exam_name']}'),
      if (rows.isNotEmpty) ...[
        AppCard(
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Wrap(spacing: 14, runSpacing: 4, children: [
              _stat('Students', '${_students.length}', AppColors.teal700),
              _stat('Entered', '${rows.length}', const Color(0xFF4F46E5)),
              _stat('Avg', '${(rows.fold<double>(0, (a, r) => a + r.pct) / rows.length).toStringAsFixed(1)}%', AppColors.emerald600),
              _stat('Highest', '${rows.first.pct.toStringAsFixed(1)}%', AppColors.amber800),
            ]),
            const SizedBox(height: 4),
            Text('${info.className(_cls ?? '')} / Sec $_section · ${tt?['exam_name']}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
          ]),
        ),
        const SizedBox(height: 8),
        Row(children: [
          Text(_show == 'all' || limit >= rows.length ? 'All Students' : 'Top ${shown.length} Students', style: const TextStyle(fontWeight: FontWeight.w800)),
          const Spacer(),
          Text('${shown.length} of ${rows.length}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        ]),
        const SizedBox(height: 6),
        for (var i = 0; i < shown.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                SizedBox(width: 34, child: Text(i == 0 ? '🥇' : (i == 1 ? '🥈' : (i == 2 ? '🥉' : '${i + 1}')), style: TextStyle(fontSize: i < 3 ? 20 : 14, fontWeight: FontWeight.w900, color: AppColors.gray500))),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${shown[i].s['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('Roll ${pick(shown[i].s, ['roll_no'], '—')}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                  ]),
                ),
                Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Text('${_trim(shown[i].got)}/${_trim(shown[i].max)}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
                  Text('${shown[i].pct.toStringAsFixed(1)}%', style: const TextStyle(fontWeight: FontWeight.w900)),
                ]),
                const SizedBox(width: 8),
                miniPill(shown[i].grade),
              ]),
            ),
          ),
      ],
    ]);
  }

  Widget _stat(String label, String val, Color c) => Row(mainAxisSize: MainAxisSize.min, children: [
        Text('$label ', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        Text(val, style: TextStyle(fontWeight: FontWeight.w900, color: c)),
      ]);
}
