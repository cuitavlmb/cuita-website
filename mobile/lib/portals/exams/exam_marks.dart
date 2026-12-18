import 'package:flutter/material.dart';
import '../../config/school_config.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../admin/student_profile.dart' show webGrade;
import '../portal_kit.dart';
import '../teacher/teacher_screens.dart';

bool _flag(dynamic v) => v == true || v == 1 || v == '1';
String _date(dynamic v) => '${v ?? ''}'.split('T').first;

/// The website's per-subject grade for a marks subject.
String subjectGrade(num pct) => pct >= 90 ? 'A+' : (pct >= 70 ? 'A' : (pct >= 50 ? 'B+' : (pct >= 30 ? 'B' : 'C')));
const subjectGrades = ['A+', 'A', 'B+', 'B', 'C+', 'C'];

/// A subject's grade from its marks (the website's subjectGradeForMarks): a 25-mark (FA) paper on the school's scale
/// 23-25 A+, 20-22 A, 17-19 B+, 14-16 B, 11-13 C+, 0-10 C; anything else on the percentage scale.
String subjectGradeFor(num marks, num max) {
  if (max == 25) return marks >= 23 ? 'A+' : marks >= 20 ? 'A' : marks >= 17 ? 'B+' : marks >= 14 ? 'B' : marks >= 11 ? 'C+' : 'C';
  return max > 0 ? subjectGrade(marks / max * 100) : '';
}

/// "Ab": the student was absent for the subject (shown as Ab, counted as 0 marks).
const kAbsent = 'Ab';
bool isAbsentMark(String? v) => (v ?? '').trim().toLowerCase() == 'ab';

/// What may be typed in a marks box: digits with one decimal point (capped at the maximum), or "Ab" ("a" / "ab" in any case).
String cleanMark(String val, num max) {
  if (RegExp(r'^\s*ab?\s*$', caseSensitive: false).hasMatch(val)) return kAbsent;
  var v = val.replaceAll(RegExp(r'[^0-9.]'), '');
  final dot = v.indexOf('.');
  if (dot >= 0) {
    final rest = v.substring(dot + 1).replaceAll('.', '');
    v = '${v.substring(0, dot + 1)}${rest.length > 2 ? rest.substring(0, 2) : rest}';
  }
  if (v.isNotEmpty && v != '.' && (double.tryParse(v) ?? 0) > max) v = '${max % 1 == 0 ? max.toInt() : max}';
  return v == '.' ? '' : v;
}

String _trim(num n) => n % 1 == 0 ? '${n.toInt()}' : n.toStringAsFixed(1);
int _byRoll(Json a, Json b) {
  final x = '${a['roll_no'] ?? ''}', y = '${b['roll_no'] ?? ''}';
  final nx = int.tryParse(x), ny = int.tryParse(y);
  return nx != null && ny != null ? nx.compareTo(ny) : x.compareTo(y);
}

class ExamMarks extends StatefulWidget {
  const ExamMarks({super.key});
  @override
  State<ExamMarks> createState() => _ExamMarksState();
}

class _ExamMarksState extends State<ExamMarks> {
  TeacherInfo? _info;
  List<Json> _tts = [];
  List<Json> _subjects = [];
  String _year = SchoolConfig.academicYearLabel();
  Object? _error;
  String? _cls;
  String? _section;
  int? _ttId;
  List<Json> _students = [];
  final Map<String, TextEditingController> _c = {}; // "<studentId>|<subject>|<m|o|w>"
  final Map<String, String> _grades = {}; // "<studentId>|<subject>" -> A+..C
  final Set<String> _hadMarks = {}; // students who already had marks for this exam (an emptied sheet must still be saved)
  bool _busy = false, _loadingSheet = false, _saved = false, _dirty = false;
  int _unsent = 0; // saved marks of this sheet not yet sent to the parents (new or edited since the last send)
  String? _validation;

  @override
  void initState() {
    super.initState();
    _hBody.addListener(_syncHead);
    _init();
  }

  @override
  void dispose() {
    _hBody.removeListener(_syncHead);
    _hBody.dispose();
    _hHead.dispose();
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _init() async {
    try {
      final api = apiOf(context);
      final teacher = context.read<StaffState>().role == StaffRole.teacher;
      final r = await Future.wait([
        teacher ? loadTeacherInfo(context) : loadAdminInfo(context),
        api.get('/api/super-admin/exam-timetables'),
        api.get('/api/super-admin/subjects'),
        api.get('/api/super-admin/system-settings'),
      ]);
      final info = r[0] as TeacherInfo;
      if (!mounted) return;
      setState(() {
        _info = info;
        _tts = listOf(r[1], 'timetables').where((t) => _flag(t['is_completed'])).toList();
        _subjects = listOf(r[2], 'subjects');
        _year = '${(((r[3] as Map)['settings']) as Map?)?['academic_year'] ?? SchoolConfig.academicYearLabel()}';
        // like the website, open on the first class and its first section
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
  List<Map> get _entries => (_tt?['entries'] as List? ?? []).whereType<Map>().toList();
  Set<String> get _gradeSubjects => _subjects.where((s) => '${s['class_id']}' == _cls && _flag(s['is_grade_subject'])).map((s) => '${s['subject_name']}').toSet();
  bool _isGrade(String subj) => _gradeSubjects.contains(subj);
  bool _isOral(Map e) => '${_tt?['exam_mode']}' == 'oral_written' && !_isGrade('${e['subject']}') && e['maxOral'] != null && e['maxWritten'] != null;
  num _maxOf(Map e) => (e['maxMarks'] as num?) ?? 100;

  void _resetSheet() {
    for (final c in _c.values) {
      c.dispose();
    }
    _c.clear();
    _grades.clear();
    _dirty = false;
    _validation = null;
  }

  Future<void> _loadSheet() async {
    final tt = _tt;
    if (_cls == null || _section == null || tt == null) return;
    setState(() => _loadingSheet = true);
    try {
      // students and their saved marks are asked for at the same time
      final both = await Future.wait([
        context.read<StaffState>().role == StaffRole.teacher ? teacherStudents(context, cls: _cls, section: _section) : adminStudents(context, _cls!, _section!),
        apiOf(context).get('/api/super-admin/exam-marks?class=${Uri.encodeComponent(_cls!)}&section=${Uri.encodeComponent(_section!)}'),
      ]);
      final students = both[0] as List<Json>;
      students.sort(_byRoll);
      final marks = listOf(both[1], 'examMarks');
      _unsent = marks.where((x) => x['exam_type'] == tt['exam_name'] && x['academic_year'] == _year && _flag(x['unsent'])).length;
      _resetSheet();
      _hadMarks.clear();
      for (final s in students) {
        final m = marks.where((x) => '${x['student_id']}' == '${s['id']}' && x['exam_type'] == tt['exam_name'] && x['academic_year'] == _year).firstOrNull;
        final id = '${s['id']}';
        if (m != null) _hadMarks.add(id);
        for (final sm in ((m?['subject_marks'] as List?) ?? []).whereType<Map>()) {
          final subj = '${sm['subject']}';
          final isGradeRow = _flag(sm['isGradeSubject']) || sm['grade'] != null;
          if (!isGradeRow && sm['maxOral'] != null && sm['maxWritten'] != null) {
            // oral + written: each box on its own, Ab where that part was absent
            final both = _flag(sm['absent']) && !_flag(sm['absentOral']) && !_flag(sm['absentWritten']);   // saved before parts had their own Ab
            _c['$id|$subj|o'] = TextEditingController(text: _flag(sm['absentOral']) || both ? kAbsent : '${sm['obtainedOral'] ?? 0}');
            _c['$id|$subj|w'] = TextEditingController(text: _flag(sm['absentWritten']) || both ? kAbsent : '${sm['obtainedWritten'] ?? 0}');
          } else if (_flag(sm['absent']) && !isGradeRow) {
            _c['$id|$subj|m'] = TextEditingController(text: kAbsent);
          } else if (isGradeRow) {
            _grades['$id|$subj'] = '${sm['grade'] ?? ''}';
          } else if (sm['obtainedMarks'] != null) {
            _c['$id|$subj|m'] = TextEditingController(text: '${sm['obtainedMarks']}');
          }
        }
      }
      if (mounted) setState(() => _students = students);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loadingSheet = false);
    }
  }

  TextEditingController _ctl(String key) => _c.putIfAbsent(key, () => TextEditingController());
  double? _val(String key) => double.tryParse(_c[key]?.text ?? '');

  /// Marks of one subject cell: (obtained, max) or null when empty.
  (double, num)? _cell(String id, Map e) {
    final subj = '${e['subject']}';
    if (_isOral(e)) {
      final o = _c['$id|$subj|o']?.text ?? '', w = _c['$id|$subj|w']?.text ?? '';
      if (o.isEmpty && w.isEmpty) return null;
      // an Ab part counts as 0, the other part as marked
      return ((isAbsentMark(o) ? 0 : double.tryParse(o) ?? 0) + (isAbsentMark(w) ? 0 : double.tryParse(w) ?? 0), _maxOf(e));
    }
    if (isAbsentMark(_c['$id|$subj|m']?.text)) return (0, _maxOf(e));
    final v = _val('$id|$subj|m');
    return v == null ? null : (v, _maxOf(e));
  }

  /// "Send marks to Parent" (super admin / accountant only): the parents see the marks and get a notification only now.
  Future<void> _send() async {
    final tt = _tt;
    if (tt == null || _unsent == 0) return;
    if (!await confirmDialog(context, 'Send ${tt['exam_name']} marks to the parents of $_unsent student${_unsent == 1 ? '' : 's'}? They will be notified.', yes: 'Send')) return;
    setState(() => _busy = true);
    try {
      final r = await apiOf(context).post('/api/super-admin/exam-marks/send', {'classId': _cls, 'section': _section, 'examType': tt['exam_name'], 'academicYear': _year}) as Map;
      if (mounted) {
        showSnack(context, 'Marks sent to the parents of ${r['sent'] ?? 0} students');
        await _loadSheet();
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() async {
    final tt = _tt;
    if (tt == null) return;
    // validation: nothing above its maximum, named by student and subject
    for (final s in _students) {
      final id = '${s['id']}';
      for (final e in _entries) {
        final subj = '${e['subject']}';
        if (_isGrade(subj)) continue;
        if (_isOral(e)) {
          for (final part in ['o', 'w']) {
            final raw = _c['$id|$subj|$part']?.text ?? '';
            if (raw.isEmpty || isAbsentMark(raw)) continue;
            final mx = (e[part == 'o' ? 'maxOral' : 'maxWritten'] as num);
            final v = double.tryParse(raw);
            if (v == null || v < 0 || v > mx) {
              setState(() => _validation = '${part == 'o' ? 'Oral' : 'Written'} marks for "$subj" — ${s['name']}: "$raw" is not between 0 and ${_trim(mx)}');
              return;
            }
          }
          continue;
        }
        final raw = _c['$id|$subj|m']?.text ?? '';
        if (raw.isEmpty || isAbsentMark(raw)) continue;
        final v = double.tryParse(raw);
        if (v == null || v < 0) {
          setState(() => _validation = 'Invalid value for "$subj" — ${s['name']}: "$raw"');
          return;
        }
        if (v > _maxOf(e)) {
          setState(() => _validation = '"$subj" for ${s['name']}: ${_trim(v)} exceeds max marks (${_trim(_maxOf(e))})');
          return;
        }
      }
    }
    setState(() => _validation = null);
    if (!await confirmDialog(context, 'Save exam marks for this class?')) return;
    setState(() => _busy = true);
    try {
      final api = apiOf(context);
      final who = context.read<StaffState>().name;
      var saved = 0;
      for (final s in _students) {
        final id = '${s['id']}';
        final marks = <Json>[];
        for (final e in _entries) {
          final subj = '${e['subject']}';
          if (_isGrade(subj)) {
            final g = _grades['$id|$subj'] ?? '';
            if (g.isNotEmpty) marks.add({'subject': subj, 'maxMarks': 0, 'obtainedMarks': 0, 'grade': g, 'isGradeSubject': true, if (isAbsentMark(g)) 'absent': true});
          } else if (_isOral(e)) {
            final o = _c['$id|$subj|o']?.text ?? '', w = _c['$id|$subj|w']?.text ?? '';
            if (o.isEmpty && w.isEmpty) continue;
            final mo = e['maxOral'] as num, mw = e['maxWritten'] as num;
            // "Ab" in a box: absent for that part only (counted as 0); both Ab = absent for the subject
            final aO = isAbsentMark(o), aW = isAbsentMark(w);
            final ob = aO ? 0.0 : (double.tryParse(o) ?? 0).clamp(0, mo).toDouble(), wr = aW ? 0.0 : (double.tryParse(w) ?? 0).clamp(0, mw).toDouble();
            marks.add({'subject': subj, 'maxMarks': mo + mw, 'obtainedMarks': ob + wr, 'maxOral': mo, 'maxWritten': mw, 'obtainedOral': ob, 'obtainedWritten': wr,
              'absentOral': aO, 'absentWritten': aW, if (aO && aW) 'absent': true});
          } else {
            final m = _c['$id|$subj|m']?.text ?? '';
            if (m.isEmpty) continue;
            final mm = _maxOf(e);
            if (isAbsentMark(m)) {
              marks.add({'subject': subj, 'maxMarks': mm, 'obtainedMarks': 0, 'absent': true});   // Ab: counted as 0
              continue;
            }
            marks.add({'subject': subj, 'maxMarks': mm, 'obtainedMarks': (double.tryParse(m) ?? 0).clamp(0, mm).toDouble()});
          }
        }
        // a student who had marks is always saved again: an emptied box is left out, so its old mark is removed
        if (marks.isEmpty && !_hadMarks.contains(id)) continue;
        await api.post('/api/super-admin/exam-marks', {
          'studentId': s['id'],
          'classId': _cls,
          'section': _section,
          'examType': tt['exam_name'],
          'academicYear': _year,
          'createdBy': who,
          'subjectMarks': marks,
        });
        saved++;
      }
      if (mounted) {
        showSnack(context, saved == 0 ? 'Nothing to save' : 'Saved! Marks saved for $saved students');
        setState(() {
          _saved = true;
          _dirty = false;
        });
        await _loadSheet();
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _touch() => setState(() {
        _dirty = true;
        _saved = false;
        _validation = null;
      });

  // ---- the sheet: like the website's table. The student column and the header stay in place, the rest scrolls ----------
  static const double _rowH = 58, _headH = 50, _nameW = 132, _totW = 84, _pctW = 56;
  final ScrollController _hBody = ScrollController(), _hHead = ScrollController();
  bool _syncing = false;

  void _syncHead() {
    if (_syncing || !_hHead.hasClients || !_hBody.hasClients) return;
    _syncing = true;
    _hHead.jumpTo(_hBody.offset.clamp(0.0, _hHead.position.maxScrollExtent));
    _syncing = false;
  }

  double _colW(Map e) => _isGrade('${e['subject']}') ? 96 : (_isOral(e) ? 188 : 88);

  Widget _cellBox(String key, num max, String hint) => SizedBox(
        width: 68,
        height: 40,
        child: TextField(
          controller: _ctl(key),
          // a text keyboard so "Ab" (absent) can be typed as well as marks
          keyboardType: TextInputType.text,
          textCapitalization: TextCapitalization.none,
          autocorrect: false,
          enableSuggestions: false,
          textInputAction: TextInputAction.next,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 14),
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.aAbB]')), LengthLimitingTextInputFormatter(6)],
          onChanged: (v) {
            final clean = cleanMark(v, max);
            if (clean != v) _c[key]!.value = TextEditingValue(text: clean, selection: TextSelection.collapsed(offset: clean.length));
            // each box on its own: Ab in the oral box = absent for the oral only (the written mark still counts)
            _touch();
          },
          onTap: () => _c[key]!.selection = TextSelection(baseOffset: 0, extentOffset: _c[key]!.text.length),
          decoration: InputDecoration(hintText: hint, isDense: true, contentPadding: const EdgeInsets.symmetric(horizontal: 4, vertical: 10)),
        ),
      );

  Widget _gradeChip(String g) => miniPill(g);

  Widget _subjectCell(String id, Map e) {
    final subj = '${e['subject']}';
    if (_isGrade(subj)) {
      return SizedBox(
        width: 76,
        child: DropdownField(
          value: (_grades['$id|$subj'] ?? '').isEmpty ? null : _grades['$id|$subj'],
          hint: '—',
          items: [for (final g in subjectGrades) (g, g), (kAbsent, 'Ab')],
          onChanged: (v) {
            _grades['$id|$subj'] = v ?? '';
            _touch();
          },
        ),
      );
    }
    final c = _cell(id, e);
    final sum = c == null ? const Text('—', style: TextStyle(color: AppColors.gray300)) : Text(_trim(c.$1), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13));
    if (_isOral(e)) {
      return Row(mainAxisSize: MainAxisSize.min, children: [
        _cellBox('$id|$subj|o', e['maxOral'] as num, 'Oral'),
        const SizedBox(width: 6),
        _cellBox('$id|$subj|w', e['maxWritten'] as num, 'Writ.'),
        const SizedBox(width: 8),
        sum,
      ]);
    }
    return _cellBox('$id|$subj|m', _maxOf(e), '—');
  }

  Widget _sheet() {
    final entries = _entries;
    final bodyW = entries.fold<double>(0, (w, e) => w + _colW(e)) + _totW + _pctW;
    const head = TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: Colors.white);
    const sub = TextStyle(fontSize: 10, color: Colors.white70);
    Widget headCell(Map e) {
      final subj = '${e['subject']}';
      final grade = _isGrade(subj);
      final detail = grade ? 'Grade' : (_isOral(e) ? 'Oral /${_trim(e['maxOral'] as num)} · Writ. /${_trim(e['maxWritten'] as num)}' : '/${_trim(_maxOf(e))}');
      return SizedBox(
        width: _colW(e),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Text(subj, maxLines: 1, overflow: TextOverflow.ellipsis, style: head),
          Text(detail, maxLines: 1, overflow: TextOverflow.ellipsis, style: sub),
        ]),
      );
    }

    return Column(children: [
      Container(
        height: _headH,
        color: const Color(0xFF0F6E8C),
        child: Row(children: [
          Container(width: _nameW, alignment: Alignment.centerLeft, padding: const EdgeInsets.only(left: 10), child: const Text('Student', style: head)),
          Expanded(
            child: SingleChildScrollView(
              controller: _hHead,
              scrollDirection: Axis.horizontal,
              physics: const NeverScrollableScrollPhysics(),
              child: Row(children: [
                for (final e in entries) headCell(e),
                const SizedBox(width: _totW, child: Center(child: Text('Total', style: head))),
                const SizedBox(width: _pctW, child: Center(child: Text('%', style: head))),
              ]),
            ),
          ),
        ]),
      ),
      Expanded(
        child: SingleChildScrollView(
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            // frozen student column
            SizedBox(
              width: _nameW,
              child: Column(children: [
                for (var i = 0; i < _students.length; i++)
                  Container(
                    height: _rowH,
                    padding: const EdgeInsets.only(left: 10, right: 4),
                    decoration: const BoxDecoration(color: Colors.white, border: Border(bottom: BorderSide(color: AppColors.gray100), right: BorderSide(color: AppColors.gray200))),
                    child: Row(children: [
                      Text('${i + 1}', style: const TextStyle(color: AppColors.gray400, fontSize: 11)),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('${_students[i]['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                          Text(pick(_students[i], ['roll_no', 'student_id'], '–'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray400, fontSize: 10.5)),
                        ]),
                      ),
                    ]),
                  ),
              ]),
            ),
            // the subject columns scroll sideways
            Expanded(
              child: SingleChildScrollView(
                controller: _hBody,
                scrollDirection: Axis.horizontal,
                child: SizedBox(
                  width: bodyW,
                  child: Column(children: [
                    for (final s in _students) _sheetRow('${s['id']}', entries),
                  ]),
                ),
              ),
            ),
          ]),
        ),
      ),
    ]);
  }

  Widget _sheetRow(String id, List<Map> entries) {
    num total = 0, totalMax = 0;
    var counted = 0;
    for (final e in entries) {
      if (_isGrade('${e['subject']}')) continue;
      final c = _cell(id, e);
      if (c != null && c.$1 >= 0 && c.$1 <= c.$2) {
        total += c.$1;
        totalMax += c.$2;
        counted++;
      }
    }
    final pct = counted > 0 && totalMax > 0 ? total / totalMax * 100 : null;
    return Container(
      height: _rowH,
      decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.gray100))),
      child: Row(children: [
        for (final e in entries) SizedBox(width: _colW(e), child: Center(child: _subjectCell(id, e))),
        SizedBox(
          width: _totW,
          child: Center(
            child: pct == null
                ? const Text('—', style: TextStyle(color: AppColors.gray300))
                : Text('${_trim(total)}/${_trim(totalMax)}', style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.teal700, fontSize: 12.5)),
          ),
        ),
        SizedBox(
          width: _pctW,
          child: Center(
            child: pct == null ? const Text('—', style: TextStyle(color: AppColors.gray300)) : Column(mainAxisSize: MainAxisSize.min, children: [Text('${pct.toStringAsFixed(0)}%', style: const TextStyle(fontSize: 11.5)), _gradeChip(webGrade(pct))]),
          ),
        ),
      ]),
    );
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
    final rel = _relevant;
    final subjects = _entries.map((e) => '${e['subject']}').toSet();
    final gradeCount = _gradeSubjects.where(subjects.contains).length;
    var filled = 0;
    for (final s in _students) {
      for (final e in _entries) {
        final id = '${s['id']}', subj = '${e['subject']}';
        if (_isGrade(subj)) {
          if ((_grades['$id|$subj'] ?? '').isNotEmpty) filled++;
        } else if (_isOral(e)) {
          if ((_c['$id|$subj|o']?.text ?? '').isNotEmpty || (_c['$id|$subj|w']?.text ?? '').isNotEmpty) filled++;
        } else if ((_c['$id|$subj|m']?.text.trim() ?? '').isNotEmpty) {
          filled++;
        }
      }
    }
    final hasSheet = !_loadingSheet && _tt != null && _students.isNotEmpty;
    final selectors = <Widget>[
      const Text('Marks Entry Sheet — select a completed exam timetable', style: TextStyle(fontWeight: FontWeight.w900)),
      ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) {
        setState(() {
          _cls = c;
          _section = s ?? (c == null ? null : info.sectionsOf(c).firstOrNull);
          _ttId = null;
          _students = [];
          _resetSheet();
        });
      }),
      const FieldLabel('Exam (completed only)'),
      DropdownField(
        value: _ttId == null ? null : '$_ttId',
        hint: '— Select exam —',
        items: [for (final t in rel) ('${t['id']}', '${t['exam_name']} — ${formatDateIn(_date(t['start_date']))} to ${formatDateIn(_date(t['end_date']))}')],
        onChanged: (v) {
          setState(() {
            _ttId = v == null ? null : int.parse(v);
            _students = [];
            _resetSheet();
          });
          _loadSheet();
        },
      ),
      if (rel.isEmpty) infoBanner('No completed exams for this class/section. Mark a timetable as "Complete" in the Timetables tab first.', bg: AppColors.amber50, fg: AppColors.amber800),
      if (_loadingSheet) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (!_loadingSheet && _tt == null) const EmptyNote('Select a completed exam above to enter marks'),
      if (!_loadingSheet && _tt != null && _students.isEmpty) const EmptyNote('No students found for this class / section'),
    ];
    if (!hasSheet) return pageList(selectors);
    final teacher = context.read<StaffState>().role == StaffRole.teacher;
    return Column(children: [
      // the choices fold away once a sheet is open, so the sheet gets the screen
      Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.symmetric(horizontal: 16),
          dense: true,
          title: Text('${info.className(_cls ?? '')} / Section $_section — ${_tt!['exam_name']} · $_year', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.teal700, fontSize: 13)),
          subtitle: const Text('Tap to change class, section or exam', style: TextStyle(fontSize: 11)),
          childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          children: selectors.skip(1).toList(),
        ),
      ),
      // always visible: the summary and the buttons
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 6, runSpacing: 4, children: [
            miniPill('${_students.length} students'),
            miniPill('$filled/${_students.length * subjects.length} cells filled'),
            miniPill('${subjects.length - gradeCount} marks + $gradeCount grade subjects'),
            if (_dirty) const Text('Unsaved changes', style: TextStyle(color: AppColors.amber800, fontSize: 12, fontWeight: FontWeight.w700)),
          ]),
          if (_validation != null) infoBanner(_validation!, bg: AppColors.rose50, fg: AppColors.rose700),
          const SizedBox(height: 6),
          Row(children: [
            if (!teacher) ...[
              Expanded(
                child: ElevatedButton(
                  onPressed: _busy || _unsent == 0 ? null : _send,
                  style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 6)),
                  child: FittedBox(fit: BoxFit.scaleDown, child: Text(_unsent == 0 ? 'Sent to Parent' : 'Send marks to Parent')),
                ),
              ),
              const SizedBox(width: 8),
            ],
            Expanded(child: OutlinedButton(onPressed: _busy ? null : () => setState(() { _resetSheet(); _saved = false; }), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)), child: const Text('Clear All'))),
            const SizedBox(width: 8),
            Expanded(child: ElevatedButton(onPressed: _busy ? null : _save, style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 6)), child: Text(_busy ? 'Saving…' : (_saved ? '✓ Saved!' : 'Save All Marks'), maxLines: 1, overflow: TextOverflow.ellipsis))),
          ]),
        ]),
      ),
      Expanded(child: _sheet()),
    ]);
  }
}
