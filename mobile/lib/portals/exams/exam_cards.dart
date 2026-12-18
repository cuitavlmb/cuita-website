import 'dart:typed_data';
import '../../config/school_config.dart';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:printing/printing.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../pdf_tools.dart';
import '../portal_kit.dart';
import '../teacher/teacher_screens.dart';

bool _isTeacher(BuildContext c) => c.read<StaffState>().role == StaffRole.teacher;
Future<TeacherInfo> _info(BuildContext c) => _isTeacher(c) ? loadTeacherInfo(c) : loadAdminInfo(c);
Future<List<Json>> _classStudents(BuildContext c, String cls, String section) => _isTeacher(c) ? teacherStudents(c, cls: cls, section: section) : adminStudents(c, cls, section);
bool _flag(dynamic v) => v == true || v == 1 || v == '1';
String _date(dynamic v) => '${v ?? ''}'.split('T').first;
String _time(dynamic v) => '${v ?? ''}'.isEmpty ? '—' : formatTime12('$v');
int _byRoll(Json a, Json b) {
  final x = '${a['roll_no'] ?? ''}', y = '${b['roll_no'] ?? ''}';
  final nx = int.tryParse(x), ny = int.tryParse(y);
  return nx != null && ny != null ? nx.compareTo(ny) : x.compareTo(y);
}

const _gradeOptions = ['A+', 'A', 'B+', 'B', 'C+', 'C'];
// PE and Cursive: from Marks Entry when they are in the timetable, otherwise chosen here (like the five above)
const _markFields = [('pe', 'PE'), ('cursive', 'Cursive')];
const _extraFields = [
  ('coCurricular', 'Co-curricular'),
  ('cultural', 'Cultural'),
  ('valuesMorals', 'Values & Morals'),
  ('communication', 'Communication'),
  ('discipline', 'Discipline'),
];
const _kinds = [('sem1', 'Semester 1'), ('sem2', 'Semester 2'), ('annual', 'Annual')];

// ---------------------------------------------------------------------------------------------------------
// Report cards
// ---------------------------------------------------------------------------------------------------------

class ExamReportCards extends StatefulWidget {
  final bool gradesOnly; // a teacher only enters the five yearly grades (no cards, no summary)
  const ExamReportCards({super.key, this.gradesOnly = false});
  @override
  State<ExamReportCards> createState() => _ExamReportCardsState();
}

class _ExamReportCardsState extends State<ExamReportCards> {
  TeacherInfo? _info0;
  Object? _error;
  String _year = '';
  String? _cls;
  String? _section;
  List<Json> _students = [];
  Map<String, Json> _summary = {}; // studentId -> {sem1, sem2, attendance, pe, cursive}
  final Map<String, Map<String, String>> _sheet = {};
  bool _loading = false, _saving = false, _dirty = false;
  ({String text, bool error})? _message;
  String? _busyKind; // class PDF being prepared

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final api = apiOf(context);
      final both = await Future.wait([_info(context), api.get('/api/super-admin/system-settings')]);
      final info = both[0] as TeacherInfo;
      final settings = ((both[1] as Map)['settings'] as Map?) ?? {};
      if (!mounted) return;
      setState(() {
        _info0 = info;
        _year = '${settings['academic_year'] ?? SchoolConfig.academicYearLabel()}';
        _cls = info.classIds.isEmpty ? null : info.classIds.first;
        _section = _cls == null ? null : info.sectionsOf(_cls!).firstOrNull;
      });
      _load();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _load() async {
    if (_cls == null || _section == null) return;
    setState(() {
      _loading = true;
      _message = null;
    });
    try {
      final api = apiOf(context);
      final staff = context.read<StaffState>();
      final students = await _classStudents(context, _cls!, _section!);
      students.sort(_byRoll);
      final tq = _isTeacher(context) ? '&teacherId=${staff.info['teacherDbId']}' : '';
      var extras = <Json>[];
      try {
        extras = listOf(await api.get('/api/super-admin/report-extras?year=$_year&class=${Uri.encodeComponent(_cls!)}$tq'), 'extras');
      } catch (_) {
        if (mounted) setState(() => _message = (text: 'Could not load saved grades', error: true));
      }
      var summary = <String, Json>{};
      {   // also for the Grades view: it says whether PE / Cursive come from Marks Entry
        try {
          final r = await api.get('/api/pdf/report-card-summary?class=${Uri.encodeQueryComponent(_cls!)}&section=${Uri.encodeQueryComponent(_section!)}');
          summary = {for (final x in listOf(r, 'rows')) '${x['studentId']}': x};
        } catch (_) {}
      }
      _sheet.clear();
      for (final s in students) {
        final e = extras.where((x) => '${x['studentId']}' == '${s['id']}').firstOrNull;
        _sheet['${s['id']}'] = {for (final f in [..._extraFields, ..._markFields]) f.$1: '${e?[f.$1] ?? ''}'};
      }
      if (mounted) {
        setState(() {
          _students = students;
          _summary = summary;
          _dirty = false;
        });
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      final staff = context.read<StaffState>();
      await apiOf(context).post('/api/super-admin/report-extras', {
        'academicYear': _year,
        'classId': _cls,
        if (_isTeacher(context)) 'teacherId': staff.info['teacherDbId'],
        'updatedBy': staff.name,
        'rows': [for (final s in _students) {'studentId': s['id'], ...?_sheet['${s['id']}']}],
      });
      if (mounted) {
        setState(() {
          _dirty = false;
          _message = (text: 'Grades saved', error: false);
        });
        _load();
      }
    } catch (e) {
      if (mounted) setState(() => _message = (text: friendly(e), error: true));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  String _label(Json s) => safeName('${s['name']}');

  Future<void> _downloadClass(String kind) async {
    if (_students.isEmpty || _busyKind != null) return;
    setState(() => _busyKind = kind);
    try {
      await downloadPdf(context, '/api/pdf/report-card?kind=$kind&class=${Uri.encodeQueryComponent(_cls!)}&section=${Uri.encodeQueryComponent(_section!)}', 'ReportCards_${kind}_Class${safeName(_info0!.className(_cls!))}_$_section.pdf');
    } finally {
      if (mounted) setState(() => _busyKind = null);
    }
  }

  Future<void> _preview(Json s) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ReportCardPreview(student: s)));
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(child: ErrorRetry(error: _error!, onRetry: () {
        setState(() => _error = null);
        _init();
      }));
    }
    final info = _info0;
    if (info == null) return const Center(child: LoadingView('Loading…'));
    return pageList([
      Text(widget.gradesOnly ? 'Grades' : 'Report Cards', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
      Text(widget.gradesOnly ? 'Enter the five common grades once for the year (${_year.isEmpty ? '—' : _year})' : 'Marks, attendance and subjects fill in automatically; enter the five common grades once for the year (${_year.isEmpty ? '—' : _year})', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
      ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) {
        setState(() {
          _cls = c;
          _section = s ?? (c == null ? null : info.sectionsOf(c).firstOrNull);
          _students = [];
        });
        _load();
      }),
      const SizedBox(height: 10),
      if (!widget.gradesOnly)
      Wrap(spacing: 8, runSpacing: 6, children: [
        for (final k in _kinds)
          OutlinedButton.icon(
            onPressed: _students.isEmpty || _busyKind != null ? null : () => _downloadClass(k.$1),
            icon: _busyKind == k.$1 ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(LucideIcons.download, size: 14),
            label: Text(_busyKind == k.$1 ? 'Preparing ${_students.length}…' : 'Class · ${k.$2}', style: const TextStyle(fontSize: 12)),
          ),
      ]),
      const SizedBox(height: 10),
      if (_loading) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (!_loading && _students.isEmpty) const EmptyNote('No students in this class and section.'),
      if (!_loading)
        for (final s in _students) _studentCard(s),
      if (!_loading && _students.isNotEmpty) ...[
        const SizedBox(height: 4),
        ElevatedButton.icon(onPressed: (_saving || _students.isEmpty || !_dirty) ? null : _save, icon: const Icon(LucideIcons.save, size: 16), label: Text(_saving ? 'Saving…' : 'Save grades')),
        if (_message != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_message!.text, style: TextStyle(fontWeight: FontWeight.w700, color: _message!.error ? AppColors.rose600 : AppColors.emerald600))),
        if (_dirty && _message == null) const Padding(padding: EdgeInsets.only(top: 8), child: Text('Unsaved changes', style: TextStyle(color: AppColors.amber800, fontSize: 12))),
      ],
    ]);
  }

  Widget _studentCard(Json s) {
    final sm = _summary['${s['id']}'] ?? {};
    String v(String k) => '${sm[k] ?? ''}'.isEmpty || '${sm[k]}' == 'null' ? '—' : '${sm[k]}';
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: AppCard(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${pick(s, ['roll_no'], '—')}  ·  ${s['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          if (!widget.gradesOnly)
          Wrap(spacing: 12, runSpacing: 2, children: [
            Text('Sem 1 % ${v('sem1')}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
            Text('Sem 2 % ${v('sem2')}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
            Text('Attend. ${v('attendance')}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
            for (final f in _markFields)
              if (sm['${f.$1}FromMarks'] == true) Text('${f.$2} ${v(f.$1)} (from marks)', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
          ]),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final f in [..._extraFields, ..._markFields.where((m) => sm['${m.$1}FromMarks'] != true)])
              SizedBox(
                width: 140,
                child: DropdownButtonFormField<String>(
                  initialValue: _gradeOptions.contains(_sheet['${s['id']}']?[f.$1]) ? _sheet['${s['id']}']![f.$1] : null,
                  isExpanded: true,
                  decoration: InputDecoration(labelText: f.$2, isDense: true),
                  items: [const DropdownMenuItem(value: '', child: Text('—')), for (final g in _gradeOptions) DropdownMenuItem(value: g, child: Text(g))],
                  onChanged: (x) => setState(() {
                    _sheet['${s['id']}']![f.$1] = x ?? '';
                    _dirty = true;
                    _message = null;
                  }),
                ),
              ),
          ]),
          if (!widget.gradesOnly)
          Wrap(children: [
            TextButton.icon(onPressed: () => _preview(s), icon: const Icon(LucideIcons.eye, size: 14), label: const Text('Preview')),
            TextButton.icon(onPressed: () => downloadPdf(context, '/api/pdf/report-card?kind=annual&studentId=${s['id']}', 'ReportCard_annual_${_label(s)}.pdf'), icon: const Icon(LucideIcons.download, size: 14), label: const Text('PDF')),
          ]),
        ]),
      ),
    );
  }
}

/// The website's report-card preview: the card on screen with Semester 1 / Semester 2 / Annual tabs and Download.
class ReportCardPreview extends StatefulWidget {
  final Json student;
  const ReportCardPreview({super.key, required this.student});
  @override
  State<ReportCardPreview> createState() => _ReportCardPreviewState();
}

class _ReportCardPreviewState extends State<ReportCardPreview> {
  String _kind = 'annual';
  Future<Uint8List>? _bytes;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => setState(_fetch));
  }

  void _fetch() => _bytes = apiOf(context).getBytes('/api/pdf/report-card?kind=$_kind&studentId=${widget.student['id']}');

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text('${widget.student['name']}'), actions: const []),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: SegmentTabs(labels: [for (final k in _kinds) k.$2], index: _kinds.indexWhere((k) => k.$1 == _kind), onChanged: (i) => setState(() {
                  _kind = _kinds[i].$1;
                  _fetch();
                })),
          ),
          Expanded(
            child: FutureBuilder<Uint8List>(
              future: _bytes,
              builder: (context, snap) {
                if (snap.hasError) return Center(child: ErrorRetry(error: snap.error!, onRetry: () => setState(_fetch)));
                if (!snap.hasData) return const Center(child: CircularProgressIndicator());
                return PdfPreview(
                  key: ValueKey(_kind),
                  build: (_) async => snap.data!,
                  pdfFileName: 'ReportCard_${_kind}_${safeName('${widget.student['name']}')}.pdf',
                  allowPrinting: true,
                  allowSharing: true,
                  canChangeOrientation: false,
                  canChangePageFormat: false,
                  canDebug: false,
                  maxPageWidth: 700,
                );
              },
            ),
          ),
        ]),
      );
}

// ---------------------------------------------------------------------------------------------------------
// Hall tickets
// ---------------------------------------------------------------------------------------------------------

class ExamHallTickets extends StatefulWidget {
  const ExamHallTickets({super.key});
  @override
  State<ExamHallTickets> createState() => _ExamHallTicketsState();
}

class _ExamHallTicketsState extends State<ExamHallTickets> {
  TeacherInfo? _info0;
  Object? _error;
  List<Json> _tts = [];
  String? _cls;
  String? _section;
  int? _ttId;
  List<Json> _students = [];
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      final api = apiOf(context);
      final both = await Future.wait([_info(context), api.get('/api/super-admin/exam-timetables')]);
      final info = both[0] as TeacherInfo;
      final tts = listOf(both[1], 'timetables');
      if (!mounted) return;
      setState(() {
        _info0 = info;
        _tts = tts;
        _cls = info.classIds.isEmpty ? null : info.classIds.first;
        _section = _cls == null ? null : info.sectionsOf(_cls!).firstOrNull;
      });
      _loadStudents();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  // every timetable that covers the class (hall tickets are issued before the exam, so completed ones are not required)
  List<Json> get _relevant => _tts.where((t) {
        if ('${t['scope']}' == 'school') return true;
        if ('${t['scope']}' == 'class') return '${t['class_num']}'.split('-').first == _cls;
        return false;
      }).toList();

  Json? get _tt => _tts.where((t) => t['id'] == _ttId).firstOrNull;

  Future<void> _loadStudents() async {
    if (_cls == null || _section == null) return;
    setState(() => _loading = true);
    try {
      final s = await _classStudents(context, _cls!, _section!);
      s.sort(_byRoll);
      if (mounted) setState(() => _students = s);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String get _file => 'AdmitCard_${safeName('${_tt?['exam_name'] ?? ''}')}_${safeName(_info0!.className(_cls!))}_$_section';

  String _path({Json? one}) => one != null
      ? '/api/pdf/hall-ticket?timetableId=$_ttId&studentId=${one['id']}'
      : '/api/pdf/hall-ticket?timetableId=$_ttId&class=${Uri.encodeQueryComponent(_cls!)}&section=${Uri.encodeQueryComponent(_section!)}';

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(child: ErrorRetry(error: _error!, onRetry: () {
        setState(() => _error = null);
        _init();
      }));
    }
    final info = _info0;
    if (info == null) return const Center(child: LoadingView('Loading…'));
    final rel = _relevant;
    final tt = _tt;
    final entries = ((tt?['entries'] as List?) ?? []).whereType<Map>().toList()..sort((a, b) => '${a['date']}'.compareTo('${b['date']}'));
    final subjects = entries.map((e) => '${e['subject']}').toSet().length;
    final className = info.className(_cls ?? '');
    return pageList([
      const Text('Hall Ticket Generator — select exam + class → download PDF', style: TextStyle(fontWeight: FontWeight.w900)),
      ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) {
        setState(() {
          _cls = c;
          _section = s ?? (c == null ? null : info.sectionsOf(c).firstOrNull);
          _ttId = null;
          _students = [];
        });
        _loadStudents();
      }),
      const FieldLabel('Exam / Timetable'),
      DropdownField(value: _ttId == null ? null : '$_ttId', hint: '— Select exam —', items: [for (final t in rel) ('${t['id']}', '${t['exam_name']}${_flag(t['is_completed']) ? ' ✓' : ''}')], onChanged: (v) => setState(() => _ttId = v == null ? null : int.parse(v))),
      if (rel.isEmpty) infoBanner('No timetables found for this class. Create a timetable in the Timetables tab first.', bg: AppColors.amber50, fg: AppColors.amber800),
      const SizedBox(height: 12),
      if (_loading) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (tt == null && rel.isNotEmpty) const EmptyNote('Select an exam above to preview and download hall tickets'),
      if (tt != null) ...[
        AppCard(
          color: AppColors.teal50,
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${tt['exam_name']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15)),
            Text('$className / Section $_section · ${formatDateIn(_date(tt['start_date']))} – ${formatDateIn(_date(tt['end_date']))}', style: const TextStyle(color: AppColors.gray600, fontSize: 12)),
            const SizedBox(height: 6),
            Text('${_students.length} students · $subjects subjects', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
            const SizedBox(height: 8),
            ElevatedButton.icon(
              onPressed: _students.isEmpty ? null : () => downloadPdf(context, _path(), '$_file.pdf'),
              icon: const Icon(LucideIcons.fileDown, size: 16),
              label: const Text('Download PDF'),
            ),
          ]),
        ),
        const SizedBox(height: 10),
        const Text('EXAM SCHEDULE (PRINTED ON EACH TICKET)', style: TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w800, fontSize: 11.5)),
        const SizedBox(height: 4),
        for (var i = 0; i < entries.length; i++)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 10),
            color: i.isEven ? Colors.white : AppColors.gray50,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(width: 24, child: Text('${i + 1}', style: const TextStyle(color: AppColors.gray400, fontSize: 12))),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${entries[i]['subject']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text(
                    '${formatDateIn(_date(entries[i]['date']))} · Written ${_time(entries[i]['startTime'])} – ${_time(entries[i]['endTime'])}'
                    ' · Oral ${'${entries[i]['oralStartTime'] ?? ''}'.isNotEmpty && '${entries[i]['oralEndTime'] ?? ''}'.isNotEmpty ? '${_time(entries[i]['oralStartTime'])} – ${_time(entries[i]['oralEndTime'])}' : '—'}',
                    style: const TextStyle(color: AppColors.gray600, fontSize: 12),
                  ),
                ]),
              ),
            ]),
          ),
        const SizedBox(height: 12),
        if (_students.isEmpty && !_loading)
          AppCard(
            color: AppColors.rose50,
            child: Column(children: [
              Text('No students found for $className / Section $_section', style: const TextStyle(color: AppColors.rose700, fontWeight: FontWeight.w700)),
              const Text('Add students to this class first', style: TextStyle(color: AppColors.rose600, fontSize: 12)),
            ]),
          ),
        if (_students.isNotEmpty) ...[
          Text('STUDENTS — ${_students.length} HALL TICKET${_students.length != 1 ? 'S' : ''} WILL BE GENERATED', style: const TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w800, fontSize: 11.5)),
          const SizedBox(height: 6),
          for (final s in _students)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: AppCard(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text('${pick(s, ['roll_no'], '—')}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                    ]),
                  ),
                  TextButton.icon(onPressed: () => previewPdf(context, _path(one: s), 'AdmitCard_${safeName('${s['name']}')}.pdf', title: '${s['name']} — Hall Ticket'), icon: const Icon(LucideIcons.eye, size: 14), label: const Text('Preview')),
                  TextButton.icon(onPressed: () => downloadPdf(context, _path(one: s), 'AdmitCard_${safeName('${s['name']}')}.pdf'), icon: const Icon(LucideIcons.fileDown, size: 14), label: const Text('PDF')),
                ]),
              ),
            ),
          Text('The class PDF will have ${_students.length} page${_students.length != 1 ? 's' : ''} (1 admit card per page).', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        ],
      ],
    ]);
  }
}
