import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../forms.dart' show InlineError;
import '../portal_kit.dart';
import '../teacher/teacher_screens.dart';

bool _flag(dynamic v) => v == true || v == 1 || v == '1';
String _date(dynamic v) => '${v ?? ''}'.split('T').first;
String _time(dynamic v) => '${v ?? ''}'.isEmpty ? '—' : '$v'.substring(0, '$v'.length < 5 ? '$v'.length : 5); // 24-hour, as stored and edited
String _t12(dynamic v) => '${v ?? ''}'.isEmpty ? '—' : formatTime12('$v'); // what is shown

Future<TeacherInfo> _info(BuildContext c) async => c.read<StaffState>().role == StaffRole.teacher ? loadTeacherInfo(c) : loadAdminInfo(c);

class _Data {
  final List<Json> timetables, subjects;
  final List<String> types;
  final TeacherInfo info;
  _Data(this.timetables, this.subjects, this.types, this.info);
  // subjects whose "Oral" setting is Yes (the web's oralSubjects)
  Set<String> get oral => subjects.where((s) => _flag(s['has_oral'])).map((s) => '${s['subject_name']}').toSet();
  Set<String> gradeOf(String cls) => subjects.where((s) => '${s['class_id']}' == cls && _flag(s['is_grade_subject'])).map((s) => '${s['subject_name']}').toSet();
  List<String> baseOf(String cls) => subjects.where((s) => '${s['class_id']}' == cls).map((s) => '${s['subject_name']}').toList();
}

Future<_Data> _load(BuildContext c) async {
  final api = apiOf(c);
  final r = await Future.wait([
    api.get('/api/super-admin/exam-timetables'),
    api.get('/api/super-admin/subjects'),
    api.get('/api/super-admin/exam-types'),
    _info(c),
  ]);
  final types = (((r[2] as Map)['examTypes']) as List? ?? []).map((e) => e is Map ? '${e['name']}' : '$e').toList();
  return _Data(listOf(r[0], 'timetables'), listOf(r[1], 'subjects'), types, r[3] as TeacherInfo);
}

class ExamTimetables extends StatefulWidget {
  final bool canManage;
  const ExamTimetables({super.key, required this.canManage});
  @override
  State<ExamTimetables> createState() => _ExamTimetablesState();
}

class _ExamTimetablesState extends State<ExamTimetables> {
  int _tick = 0;
  String _type = 'All';
  String _class = 'All';

  String _scope(Json t, TeacherInfo info) {
    if ('${t['scope']}' == 'school') return 'Whole school';
    final parts = '${t['class_num']}'.split('-');
    return 'Class ${info.className(parts.first)}${parts.length > 1 && parts[1].isNotEmpty ? ' ${parts.sublist(1).join('-')}' : ''}';
  }

  Future<void> _act(Future<void> Function() f) async {
    try {
      await f();
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  Future<void> _edit(Json? t) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => TimetableForm(existing: t)));
    if (saved == true && mounted) setState(() => _tick++);
  }

  @override
  Widget build(BuildContext context) => Loader<_Data>(
        key: ValueKey(_tick),
        load: () => _load(context),
        builder: (context, d, reload) {
          final info = d.info;
          final visibleClasses = widget.canManage ? info.classes : info.classes.where((c) => info.classIds.contains('${c['id']}')).toList();
          final shown = d.timetables.where((t) {
            final cls = '${t['class_num']}'.split('-').first;
            if (!widget.canManage && '${t['scope']}' != 'school' && !info.classIds.contains(cls)) return false;
            if (_type != 'All' && '${t['exam_name']}' != _type) return false;
            if (_class != 'All' && cls != _class) return false;
            return true;
          }).toList();
          return pageList([
            Text('${shown.length} timetable(s)', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.gray600)),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: DropdownField(value: _type, items: [('All', 'All Exam Types'), for (final t in d.types) (t, t)], onChanged: (v) => setState(() => _type = v ?? 'All'))),
              const SizedBox(width: 8),
              Expanded(child: DropdownField(value: _class, items: [('All', 'All Classes'), for (final c in visibleClasses) ('${c['id']}', '${c['name']}')], onChanged: (v) => setState(() => _class = v ?? 'All'))),
            ]),
            if (widget.canManage)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                // no timetable PDF here: Hall Tickets print the timetable for each student
                child: Row(children: [
                  Expanded(child: ElevatedButton.icon(onPressed: () => _edit(null), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add Timetable'))),
                ]),
              ),
            if (shown.isEmpty) const EmptyNote('No exam timetables yet'),
            for (final t in shown) _card(t, d),
          ]);
        },
      );

  Widget _card(Json t, _Data d) {
    final done = _flag(t['is_completed']);
    final cls = '${t['class_num']}'.split('-').first;
    final grade = d.gradeOf(cls);
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: AppCard(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
            miniPill('${t['exam_name']}'),
            miniPill(_scope(t, d.info)),
            Text('${formatDateIn(_date(t['start_date']))} – ${formatDateIn(_date(t['end_date']))}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
            miniPill(done ? '✓ Completed' : 'Upcoming'),
          ]),
          const SizedBox(height: 10),
          for (final e in (t['entries'] as List? ?? []).whereType<Map>())
            Container(
              padding: const EdgeInsets.symmetric(vertical: 8),
              decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.gray100))),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text('${e['subject']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                  if (grade.contains('${e['subject']}')) miniPill('Grade') else Text('Total ${e['maxMarks'] ?? 100}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                ]),
                Text(
                  '${formatDateIn(_date(e['date']))} · ${_t12(e['startTime'])} – ${_t12(e['endTime'])}'
                  '${e['maxOral'] != null ? ' · Oral ${e['maxOral']}' : ''}${e['maxWritten'] != null ? ' · Written ${e['maxWritten']}' : ''}'
                  '${('${e['oralStartTime'] ?? ''}').isNotEmpty && ('${e['oralEndTime'] ?? ''}').isNotEmpty ? ' · Oral time ${_t12(e['oralStartTime'])} – ${_t12(e['oralEndTime'])}' : ''}',
                  style: const TextStyle(color: AppColors.gray600, fontSize: 12),
                ),
              ]),
            ),
          if (widget.canManage)
            Wrap(alignment: WrapAlignment.end, children: [
              if (!done) ...[
                TextButton(
                  onPressed: () async {
                    if (await confirmDialog(context, 'Mark this exam timetable as complete?')) {
                      _act(() => apiOf(context).patch('/api/super-admin/exam-timetables/${t['id']}', {'isCompleted': true}));
                    }
                  },
                  child: const Text('Mark Complete'),
                ),
                TextButton(onPressed: () => _edit(t), child: const Text('Edit')),
              ] else
                TextButton(
                  onPressed: () async {
                    if (await confirmDialog(context, 'Reopen this exam timetable?')) {
                      _act(() => apiOf(context).patch('/api/super-admin/exam-timetables/${t['id']}', {'isCompleted': false}));
                    }
                  },
                  child: const Text('Reopen'),
                ),
              TextButton(
                onPressed: () async {
                  if (await confirmDialog(context, 'Delete this exam timetable?', yes: 'Delete', danger: true)) {
                    _act(() => apiOf(context).delete('/api/super-admin/exam-timetables/${t['id']}'));
                  }
                },
                child: const Text('Delete', style: TextStyle(color: AppColors.rose600)),
              ),
            ]),
        ]),
      ),
    );
  }
}


// ---------------------------------------------------------------------------------------------------------
// Add / edit form (same fields and rules as the website)
// ---------------------------------------------------------------------------------------------------------

class _Row {
  String subject;
  bool isGrade;
  String date, start, end, oralStart, oralEnd;
  final maxMarks = TextEditingController();
  final maxOral = TextEditingController();
  final maxWritten = TextEditingController();
  _Row(this.subject, {this.isGrade = false, this.date = '', this.start = '09:00', this.end = '12:00', this.oralStart = '', this.oralEnd = ''}) {
    maxMarks.text = isGrade ? '0' : '100';
  }
  void dispose() {
    maxMarks.dispose();
    maxOral.dispose();
    maxWritten.dispose();
  }
}

class TimetableForm extends StatefulWidget {
  final Json? existing;
  const TimetableForm({super.key, this.existing});
  @override
  State<TimetableForm> createState() => _TimetableFormState();
}

class _TimetableFormState extends State<TimetableForm> {
  _Data? _d;
  Object? _loadError;
  String? _type;
  String _mode = 'written';
  String? _cls;
  String? _section; // 'All' or a section
  String _start = '';
  String _end = '';
  final List<_Row> _rows = [];
  final _extra = TextEditingController();
  String? _error;
  final GlobalKey _errKey = GlobalKey();
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    for (final r in _rows) {
      r.dispose();
    }
    _extra.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      final d = await _load(context);
      final t = widget.existing;
      if (t != null) {
        _type = '${t['exam_name']}';
        _mode = '${t['exam_mode']}' == 'oral_written' ? 'oral_written' : 'written';
        final p = '${t['class_num']}'.split('-');
        _cls = p.first;
        _section = p.length > 1 && p.sublist(1).join('-').isNotEmpty ? p.sublist(1).join('-') : 'All';
        _start = _date(t['start_date']);
        _end = _date(t['end_date']);
        final grade = d.gradeOf(_cls!);
        for (final e in (t['entries'] as List? ?? []).whereType<Map>()) {
          final ig = grade.contains('${e['subject']}');
          final r = _Row('${e['subject']}',
              isGrade: ig,
              date: _date(e['date']),
              start: _time(e['startTime'] ?? '09:00'),
              end: _time(e['endTime'] ?? '12:00'),
              oralStart: '${e['oralStartTime'] ?? ''}'.isEmpty ? '' : _time(e['oralStartTime']),
              oralEnd: '${e['oralEndTime'] ?? ''}'.isEmpty ? '' : _time(e['oralEndTime']));
          r.maxMarks.text = ig ? '0' : '${e['maxMarks'] ?? 100}';
          r.maxOral.text = e['maxOral'] == null ? '' : '${e['maxOral']}';
          r.maxWritten.text = e['maxWritten'] == null ? '' : '${e['maxWritten']}';
          _rows.add(r);
        }
      }
      if (mounted) setState(() => _d = d);
    } catch (e) {
      if (mounted) setState(() => _loadError = e);
    }
  }

  bool _isOral(_Row r) => _mode == 'oral_written' && !r.isGrade && _d!.oral.contains(r.subject);

  void _classChanged(String? v) {
    setState(() {
      _cls = v;
      _section = null;
      if (widget.existing == null) {
        for (final r in _rows) {
          r.dispose();
        }
        _rows.clear();
        if (v != null) {
          final grade = _d!.gradeOf(v);
          for (final s in _d!.baseOf(v)) {
            _rows.add(_Row(s, isGrade: grade.contains(s)));
          }
        }
      }
    });
  }

  void _addSubject(String s) {
    final t = s.trim();
    if (t.isEmpty) return;
    setState(() => _rows.add(_Row(t, isGrade: _cls != null && _d!.gradeOf(_cls!).contains(t))));
  }

  Future<String?> _pickTime(String current) async {
    return pickTime12(context, current: current);
  }

  int _cap(String v, {int min = 0}) {
    final n = int.tryParse(v) ?? 0;
    return n < min ? min : (n > 125 ? 125 : n);
  }

  Future<void> _save() async {
    String? err;
    if (_type == null) {
      err = 'Select an exam type';
    } else if (_cls == null) {
      err = 'Select a class';
    } else if (_section == null) {
      err = 'Select a section';
    } else if (_start.isEmpty || _end.isEmpty) {
      err = 'Start and end dates are required';
    } else if (_rows.isEmpty) {
      err = 'Add at least one subject';
    } else if (_rows.any((r) => r.date.isEmpty)) {
      err = 'All subjects need an exam date';
    } else {
      final bad = _rows.where((r) => _isOral(r) && !(_cap(r.maxOral.text) >= 1 && _cap(r.maxWritten.text) >= 1)).firstOrNull;
      if (bad != null) err = 'Enter both Oral and Written marks for ${bad.subject}';
    }
    setState(() => _error = err);
    if (err != null) {
      scrollToKey(_errKey);
      return;
    }
    if (!await confirmDialog(context, widget.existing == null ? 'Create this exam timetable?' : 'Save changes to this exam timetable?')) return;
    final entries = <Json>[];
    var i = 0;
    for (final r in _rows) {
      i++;
      final oral = _isOral(r);
      final mo = _cap(r.maxOral.text), mw = _cap(r.maxWritten.text);
      entries.add({
        'id': i,
        'subject': r.subject,
        'isGrade': r.isGrade,
        'date': r.date,
        'startTime': r.start,
        'endTime': r.end,
        'oralStartTime': oral ? r.oralStart : '',
        'oralEndTime': oral ? r.oralEnd : '',
        'maxMarks': r.isGrade ? 0 : (oral ? mo + mw : _cap(r.maxMarks.text, min: 1)),
        if (oral) 'maxOral': mo,
        if (oral) 'maxWritten': mw,
      });
    }
    setState(() => _busy = true);
    try {
      final body = {
        'examName': _type,
        'examMode': _mode,
        'classNum': _section == 'All' ? _cls : '$_cls-$_section',
        'startDate': _start,
        'endDate': _end,
        'entries': entries,
      };
      if (widget.existing == null) {
        await apiOf(context).post('/api/super-admin/exam-timetables', {...body, 'scope': 'class', 'createdBy': context.read<StaffState>().name});
      } else {
        await apiOf(context).put('/api/super-admin/exam-timetables/${widget.existing!['id']}', {...body, 'scope': 'class', 'createdBy': context.read<StaffState>().name});
      }
      if (mounted) {
        showSnack(context, 'Saved!');
        Navigator.pop(context, true);
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = friendly(e);
        });
      }
    }
  }

  Widget _timeBox(String label, String value, ValueChanged<String> set, {bool enabled = true}) => Expanded(
        child: OutlinedButton(
          onPressed: !enabled
              ? null
              : () async {
                  final t = await _pickTime(value.isEmpty ? '09:00' : value);
                  if (t != null) setState(() => set(t));
                },
          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 4)),
          child: Text('$label ${value.isEmpty ? '--:--' : formatTime12(value)}', style: const TextStyle(fontSize: 12.5)),
        ),
      );

  Widget _markBox(TextEditingController c, String label, {bool enabled = true}) => Expanded(
        child: TextField(
          controller: c,
          enabled: enabled,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, _Max125()],
          onChanged: (_) => setState(() {}),
          decoration: InputDecoration(labelText: label, isDense: true),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final d = _d;
    final sections = _cls == null || d == null ? <String>[] : d.info.sectionsOf(_cls!);
    final classes = d == null
        ? <Json>[]
        : (context.read<StaffState>().role == StaffRole.teacher ? d.info.classes.where((c) => d.info.classIds.contains('${c['id']}')).toList() : d.info.classes);
    final used = _rows.map((r) => r.subject).toSet();
    final missing = _cls == null || d == null ? <String>[] : d.baseOf(_cls!).where((s) => !used.contains(s)).toList();
    return Scaffold(
      appBar: AppBar(title: Text(widget.existing == null ? 'Add Exam Timetable' : 'Edit Exam Timetable')),
      body: _loadError != null
          ? Center(child: ErrorRetry(error: _loadError!, onRetry: () {
              setState(() => _loadError = null);
              _init();
            }))
          : d == null
              ? const Center(child: LoadingView('Loading…'))
              : ListView(padding: const EdgeInsets.all(16), children: [
                  const FieldLabel('Exam Type *'),
                  DropdownField(value: _type, hint: '— Select exam type —', items: [for (final t in d.types) (t, t)], onChanged: (v) => setState(() => _type = v)),
                  const FieldLabel('Exam Format *'),
                  SegmentTabs(labels: const ['Written only', 'Oral + Written'], index: _mode == 'written' ? 0 : 1, onChanged: (i) => setState(() => _mode = i == 0 ? 'written' : 'oral_written')),
                  if (_mode == 'oral_written')
                    const Padding(padding: EdgeInsets.only(top: 4), child: Text('Subjects marked Oral = Yes get separate Oral and Written marks; the total is calculated automatically.', style: TextStyle(color: AppColors.gray500, fontSize: 12))),
                  const FieldLabel('Class *'),
                  DropdownField(value: _cls, hint: '— Select class —', items: [for (final c in classes) ('${c['id']}', '${c['name']}')], onChanged: _classChanged),
                  const FieldLabel('Section *'),
                  DropdownField(
                    value: _section,
                    hint: '— Select section —',
                    items: _cls == null ? const [] : [('All', 'All Sections'), for (final s in sections) (s, 'Section $s')],
                    onChanged: (v) => setState(() => _section = v),
                  ),
                  const FieldLabel('Start Date *'),
                  DateField(value: _start, onChanged: (v) => setState(() => _start = v)),
                  const FieldLabel('End Date *'),
                  DateField(value: _end, onChanged: (v) => setState(() => _end = v)),
                  const SizedBox(height: 16),
                  const Text('Subject Schedule', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                  if (missing.isNotEmpty)
                    AppCard(
                      color: AppColors.teal50,
                      padding: const EdgeInsets.all(12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        const Text('Click to add subject:', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                        const SizedBox(height: 6),
                        Wrap(spacing: 6, runSpacing: 4, children: [for (final s in missing) ActionChip(label: Text('+ $s', style: const TextStyle(fontSize: 12)), onPressed: () => _addSubject(s))]),
                      ]),
                    ),
                  if (_rows.isEmpty && _cls == null) const EmptyNote('Choose a class to list its subjects.'),
                  for (var i = 0; i < _rows.length; i++) _rowCard(i),
                  const SizedBox(height: 10),
                  Row(children: [
                    Expanded(child: TextField(controller: _extra, onSubmitted: (v) {
                      _addSubject(v);
                      _extra.clear();
                    }, decoration: const InputDecoration(hintText: 'Add subject not in list…', isDense: true))),
                    const SizedBox(width: 8),
                    OutlinedButton.icon(
                      onPressed: () {
                        _addSubject(_extra.text);
                        _extra.clear();
                      },
                      icon: const Icon(LucideIcons.plus, size: 16),
                      label: const Text('Add'),
                    ),
                  ]),
                  const SizedBox(height: 20),
                  // the message sits right above the button, and the page scrolls to it
                  if (_error != null) KeyedSubtree(key: _errKey, child: InlineError(_error!)),
                  const SizedBox(height: 10),
                  ElevatedButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : (widget.existing == null ? 'Save Timetable' : 'Update Timetable'))),
                ]),
    );
  }

  Widget _rowCard(int i) {
    final r = _rows[i];
    final oral = _isOral(r);
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: AppCard(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(r.subject, style: const TextStyle(fontWeight: FontWeight.w800))),
            if (r.isGrade) miniPill('Grade'),
            IconButton(icon: const Icon(LucideIcons.x, size: 18, color: AppColors.rose600), onPressed: () => setState(() => _rows.removeAt(i).dispose())),
          ]),
          if (!r.isGrade) ...[
            if (oral)
              Row(children: [
                _markBox(r.maxOral, 'Oral (1-125)'),
                const SizedBox(width: 8),
                _markBox(r.maxWritten, 'Written (1-125)'),
                const SizedBox(width: 8),
                Expanded(child: InputDecorator(decoration: const InputDecoration(labelText: 'Total', isDense: true), child: Text('${_cap(r.maxOral.text) + _cap(r.maxWritten.text)}', style: const TextStyle(fontWeight: FontWeight.w900)))),
              ])
            else
              Row(children: [_markBox(r.maxMarks, 'Total marks (1-125)')]),
          ],
          const SizedBox(height: 8),
          const FieldLabel('Date'),
          DateField(value: r.date, min: _start.isEmpty ? null : _start, max: _end.isEmpty ? null : _end, onChanged: (v) => setState(() => r.date = v)),
          const SizedBox(height: 8),
          Row(children: [_timeBox('Start', r.start, (t) => r.start = t), const SizedBox(width: 8), _timeBox('End', r.end, (t) => r.end = t)]),
          if (oral) ...[
            const SizedBox(height: 8),
            Row(children: [_timeBox('Oral start', r.oralStart, (t) => r.oralStart = t), const SizedBox(width: 8), _timeBox('Oral end', r.oralEnd, (t) => r.oralEnd = t)]),
          ],
        ]),
      ),
    );
  }
}

/// Keeps a typed mark between 1 and 125 like the website's boxes.
class _Max125 extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    final n = int.tryParse(newValue.text);
    if (n != null && n > 125) return const TextEditingValue(text: '125', selection: TextSelection.collapsed(offset: 3));
    return newValue;
  }
}
