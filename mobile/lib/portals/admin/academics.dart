import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../portal_kit.dart';
import '../teacher/teacher_screens.dart' show loadTeacherInfo, teacherStudents;

String _s(dynamic v) => '${v ?? ''}';
bool _on(dynamic v) => v == true || v == 1 || v == '1';

class _Master {
  String name;
  bool grade, oral, isDefault;
  _Master(this.name, {this.grade = false, this.oral = false, this.isDefault = false});
}

class _Data {
  final List<Json> subjects, classes, students;
  _Data(this.subjects, this.classes, this.students);
  List<_Master> get masters {
    final m = <String, _Master>{};
    for (final r in subjects) {
      final n = _s(r['subject_name']);
      final e = m[n] ?? _Master(n);
      e.grade = e.grade || _on(r['is_grade_subject']);
      e.oral = e.oral || _on(r['has_oral']);
      e.isDefault = e.isDefault || _on(r['is_default']);
      m[n] = e;
    }
    return m.values.toList()..sort((a, b) => a.name.compareTo(b.name));
  }
}

/// Academics: Subjects, Classes & Sections and Student Photos. [readOnly] is the teacher's view, limited to their own classes.
class AdminAcademics extends StatefulWidget {
  final bool readOnly;
  const AdminAcademics({super.key, this.readOnly = false});
  @override
  State<AdminAcademics> createState() => _AdminAcademicsState();
}

class _AdminAcademicsState extends State<AdminAcademics> {
  int _tab = 0;
  int _tick = 0;
  List<String>? _restrict;
  Object? _error;

  @override
  void initState() {
    super.initState();
    if (widget.readOnly) {
      loadTeacherInfo(context).then((i) {
        if (mounted) setState(() => _restrict = i.classIds);
      }).catchError((e) {
        if (mounted) setState(() => _error = e);
      });
    }
  }

  Future<_Data> _load() async {
    final api = apiOf(context);
    final r = await Future.wait([
      api.get('/api/super-admin/subjects'),
      api.get('/api/super-admin/classes'),
      if (!widget.readOnly) api.get('/api/super-admin/dashboard-stats') else Future.value(<String, dynamic>{}),
    ]);
    // a teacher's students come from the teacher route (already limited to their classes)
    if (widget.readOnly) return _Data(listOf(r[0], 'subjects'), listOf(r[1], 'classes'), await teacherStudents(context));
    return _Data(listOf(r[0], 'subjects'), listOf(r[1], 'classes'), listOf(r[2], 'students').where((s) => s['is_active'] != 0 && s['is_active'] != false).toList());
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: ErrorRetry(error: _error!, onRetry: () => setState(() => _error = null)));
    if (widget.readOnly && _restrict == null) return const Center(child: LoadingView('Loading…'));
    return Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: SegmentTabs(labels: widget.readOnly ? const ['Subjects', 'Student Photos'] : const ['Subjects', 'Classes', 'Student Photos'], index: _tab, onChanged: (i) => setState(() => _tab = i))),
      Expanded(
        child: Loader<_Data>(
          key: ValueKey('$_tab-$_tick'),
          load: _load,
          builder: (context, d, reload) {
            final classes = _restrict == null || _restrict!.isEmpty ? d.classes : d.classes.where((c) => _restrict!.contains(_s(c['id']))).toList();
            void changed() => setState(() => _tick++);
            // the teacher has no Classes tab: Student Photos is the second tab
            return switch (widget.readOnly && _tab == 1 ? 2 : _tab) {
              0 => _Subjects(d: d, classes: classes, readOnly: widget.readOnly, onChanged: changed),
              1 => _Classes(d: d, readOnly: widget.readOnly, onChanged: changed),
              _ => _Photos(d: d, classes: classes, readOnly: widget.readOnly),
            };
          },
        ),
      ),
    ]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------------------------------------

class _Subjects extends StatefulWidget {
  final _Data d;
  final List<Json> classes;
  final bool readOnly;
  final VoidCallback onChanged;
  const _Subjects({required this.d, required this.classes, required this.readOnly, required this.onChanged});
  @override
  State<_Subjects> createState() => _SubjectsState();
}

class _SubjectsState extends State<_Subjects> {
  bool _manage = false;
  String? _cls;
  String? _addSubject;
  String? _expanded;
  final List<_Master> _localMasters = []; // added in the list but not on any class yet (like the website)
  bool _showAdd = false;
  final _newName = TextEditingController(), _editName = TextEditingController();
  bool _newGrade = false, _newOral = false, _editGrade = false, _editOral = false;
  String? _editing;
  String _addError = '';

  @override
  void dispose() {
    _newName.dispose();
    _editName.dispose();
    super.dispose();
  }

  List<_Master> get _masters {
    final m = widget.d.masters;
    for (final l in _localMasters) {
      if (!m.any((x) => x.name == l.name)) m.add(l);
    }
    return m..sort((a, b) => a.name.compareTo(b.name));
  }

  Future<void> _run(Future<void> Function() f) async {
    try {
      await f();
      widget.onChanged();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    final classes = widget.classes;
    _cls ??= classes.isEmpty ? null : _s(classes.first['id']);
    final cls = classes.firstWhere((c) => _s(c['id']) == _cls, orElse: () => {});
    final clsName = _s(cls['name']);
    final inClass = d.subjects.where((s) => _s(s['class_id']) == _cls).toList();
    final masters = _masters;
    final available = masters.where((m) => !inClass.any((s) => _s(s['subject_name']) == m.name)).toList();
    final defaults = masters.where((m) => m.isDefault).toList();
    final customs = masters.where((m) => !m.isDefault).toList();

    if (_manage && !widget.readOnly) {
      Widget typePill(_Master m) => miniPill(m.grade ? 'Grade' : 'Marks');
      Widget row(_Master m, {required bool lock}) {
        if (_editing == m.name) {
          return Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(14)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextField(controller: _editName),
              const SizedBox(height: 8),
              Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                ChoiceChip(label: const Text('Marks'), selected: !_editGrade, onSelected: (_) => setState(() => _editGrade = false)),
                ChoiceChip(label: const Text('Grade'), selected: _editGrade, onSelected: (_) => setState(() {
                      _editGrade = true;
                      _editOral = false;
                    })),
                if (!_editGrade) FilterChip(label: const Text('Oral'), selected: _editOral, onSelected: (v) => setState(() => _editOral = v)),
              ]),
              Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                TextButton(onPressed: () => setState(() => _editing = null), child: const Text('Cancel')),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(minimumSize: const Size(0, 40)),
                  onPressed: () async {
                    final n = _editName.text.trim();
                    if (n.isEmpty) return;
                    if (!await confirmDialog(context, 'Save changes to "${m.name}"?', yes: 'Save')) return;
                    final old = m.name;
                    setState(() => _editing = null);
                    if (_localMasters.any((x) => x.name == old)) {
                      final l = _localMasters.firstWhere((x) => x.name == old);
                      setState(() {
                        l.name = n;
                        l.grade = _editGrade;
                        l.oral = _editOral;
                      });
                      return;
                    }
                    _run(() => apiOf(context).put('/api/super-admin/subjects', {'oldName': old, 'newName': n, 'isGradeSubject': _editGrade, 'hasOral': _editOral}));
                  },
                  child: const Text('Save'),
                ),
              ]),
            ]),
          );
        }
        return Container(
          margin: const EdgeInsets.only(bottom: 6),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12)),
          child: Row(children: [
            Expanded(child: Wrap(spacing: 6, runSpacing: 2, crossAxisAlignment: WrapCrossAlignment.center, children: [Text(m.name, style: const TextStyle(fontWeight: FontWeight.w700)), if (lock) miniPill('Default'), if (m.oral) miniPill('Oral'), typePill(m)])),
            IconButton(icon: const Icon(LucideIcons.pencil, size: 16), onPressed: () => setState(() {
                  _editing = m.name;
                  _editName.text = m.name;
                  _editGrade = m.grade;
                  _editOral = m.oral;
                })),
            lock
                ? const Padding(padding: EdgeInsets.all(12), child: Icon(LucideIcons.lock, size: 15, color: AppColors.gray300))
                : IconButton(
                    icon: const Icon(LucideIcons.trash2, size: 16, color: AppColors.rose600),
                    onPressed: () async {
                      if (!await confirmDialog(context, 'Delete "${m.name}" from the subject list? It will also be removed from all classes.', yes: 'Delete', danger: true)) return;
                      _localMasters.removeWhere((x) => x.name == m.name);
                      _run(() async {
                        for (final s in d.subjects.where((s) => _s(s['subject_name']) == m.name)) {
                          await apiOf(context).delete('/api/super-admin/subjects', {'classId': s['class_id'], 'subjectName': m.name});
                        }
                      });
                    },
                  ),
          ]),
        );
      }

      return pageList([
        Row(children: [
          TextButton.icon(onPressed: () => setState(() {
                _manage = false;
                _showAdd = false;
                _editing = null;
              }), icon: const Icon(LucideIcons.arrowLeft, size: 16), label: const Text('Back')),
          const Spacer(),
          ElevatedButton.icon(onPressed: () => setState(() {
                _showAdd = !_showAdd;
                _editing = null;
              }), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 42)), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add New Subject')),
        ]),
        const Text('All Available Subjects', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
        Text('${masters.length} subjects (${defaults.length} default · ${customs.length} custom)', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        if (_showAdd)
          Container(
            margin: const EdgeInsets.only(top: 10),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(14)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextField(controller: _newName, onChanged: (_) => setState(() => _addError = ''), decoration: InputDecoration(hintText: 'Subject name (e.g. Computer Science)', errorText: _addError.isEmpty ? null : _addError)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                ChoiceChip(label: const Text('Marks-based'), selected: !_newGrade, onSelected: (_) => setState(() => _newGrade = false)),
                ChoiceChip(label: const Text('Grade-based'), selected: _newGrade, onSelected: (_) => setState(() {
                      _newGrade = true;
                      _newOral = false;
                    })),
                if (!_newGrade) FilterChip(label: const Text('Oral'), selected: _newOral, onSelected: (v) => setState(() => _newOral = v)),
              ]),
              const SizedBox(height: 6),
              ElevatedButton.icon(
                onPressed: () async {
                  final n = _newName.text.trim();
                  if (n.isEmpty) return;
                  if (masters.any((m) => m.name.toLowerCase() == n.toLowerCase())) return setState(() => _addError = '"$n" already exists in the subject list.');
                  if (!await confirmDialog(context, 'Add "$n" as a ${_newGrade ? 'Grade-based' : 'Marks-based'} subject?', yes: 'Add')) return;
                  setState(() {
                    _localMasters.add(_Master(n, grade: _newGrade, oral: !_newGrade && _newOral));
                    _newName.clear();
                    _newGrade = false;
                    _newOral = false;
                    _showAdd = false;
                  });
                },
                icon: const Icon(LucideIcons.check, size: 16),
                label: const Text('Add'),
              ),
            ]),
          ),
        const SizedBox(height: 10),
        const Text('🔒 DEFAULT SUBJECTS', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w800, fontSize: 11.5)),
        const SizedBox(height: 4),
        for (final m in defaults) row(m, lock: true),
        const SizedBox(height: 8),
        const Text('CUSTOM SUBJECTS', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w800, fontSize: 11.5)),
        const SizedBox(height: 4),
        if (customs.isEmpty) const EmptyNote('No custom subjects yet — add one above.'),
        for (final m in customs) row(m, lock: false),
      ]);
    }

    return pageList([
      if (!widget.readOnly) Align(alignment: Alignment.centerRight, child: OutlinedButton.icon(onPressed: () => setState(() => _manage = true), icon: const Icon(LucideIcons.settings2, size: 16), label: const Text('Manage Subjects'))),
      const FieldLabel('Class'),
      DropdownField(value: _cls, items: [for (final c in classes) (_s(c['id']), _s(c['name']))], onChanged: (v) => setState(() {
            _cls = v;
            _addSubject = null;
          })),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('$clsName — ${inClass.length} subjects', style: const TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 8),
          if (inClass.isEmpty) const EmptyNote('No subjects in this class yet.'),
          for (final s in inClass)
            Container(
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12)),
              child: Row(children: [
                Expanded(child: Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [Text(_s(s['subject_name']), style: const TextStyle(fontWeight: FontWeight.w700)), miniPill(_on(s['is_grade_subject']) ? 'Grade' : 'Marks'), if (_on(s['has_oral'])) miniPill('Oral')])),
                if (!widget.readOnly)
                  IconButton(
                    icon: const Icon(LucideIcons.trash2, size: 16, color: AppColors.rose600),
                    onPressed: () async {
                      if (!await confirmDialog(context, 'Remove "${_s(s['subject_name'])}" from $clsName? This cannot be undone.', yes: 'Remove', danger: true)) return;
                      _run(() => apiOf(context).delete('/api/super-admin/subjects', {'classId': _cls, 'subjectName': _s(s['subject_name'])}));
                    },
                  ),
              ]),
            ),
          if (!widget.readOnly) ...[
            const SizedBox(height: 6),
            Row(children: [
              Expanded(child: DropdownField(value: _addSubject, hint: 'Add a subject…', items: [for (final m in available) (m.name, '${m.name} (${m.grade ? 'Grade' : 'Marks'})')], onChanged: (v) => setState(() => _addSubject = v))),
              const SizedBox(width: 8),
              ElevatedButton(
                onPressed: _addSubject == null
                    ? null
                    : () async {
                        final m = available.firstWhere((x) => x.name == _addSubject);
                        if (!await confirmDialog(context, 'Add "${m.name}" to $clsName?', yes: 'Add')) return;
                        _run(() async {
                          await apiOf(context).post('/api/super-admin/subjects', {'classId': _cls, 'subjectName': m.name, 'maxMarks': 100, 'isGradeSubject': m.grade, 'hasOral': !m.grade && m.oral});
                          _addSubject = null;
                        });
                      },
                style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48)),
                child: const Text('Add'),
              ),
            ]),
          ],
        ]),
      ),
      const SizedBox(height: 14),
      const Text('All Classes — Subject Overview', style: TextStyle(fontWeight: FontWeight.w800)),
      const SizedBox(height: 6),
      for (final c in classes)
        Builder(builder: (context) {
          final subs = d.subjects.where((s) => _s(s['class_id']) == _s(c['id'])).toList();
          final open = _expanded == _s(c['id']);
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: InkWell(
                onTap: () => setState(() => _expanded = open ? null : _s(c['id'])),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [Expanded(child: Text(_s(c['name']), style: const TextStyle(fontWeight: FontWeight.w800))), Text('${subs.length} subjects', style: const TextStyle(color: AppColors.gray400, fontSize: 12)), Icon(open ? LucideIcons.chevronUp : LucideIcons.chevronDown, size: 16, color: AppColors.gray400)]),
                  if (open)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Wrap(spacing: 6, runSpacing: 6, children: [for (final s in subs) miniPill('${_s(s['subject_name'])}${_on(s['is_grade_subject']) ? ' · Grade' : ''}${_on(s['has_oral']) ? ' · Oral' : ''}')]),
                    ),
                ]),
              ),
            ),
          );
        }),
    ]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Classes & Sections
// ---------------------------------------------------------------------------------------------------------

const _letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

class _Classes extends StatefulWidget {
  final _Data d;
  final bool readOnly;
  final VoidCallback onChanged;
  const _Classes({required this.d, required this.readOnly, required this.onChanged});
  @override
  State<_Classes> createState() => _ClassesState();
}

class _ClassesState extends State<_Classes> {
  bool _showAdd = false, _busy = false;
  final _newName = TextEditingController(), _editName = TextEditingController(), _other = TextEditingController();
  final Set<String> _newSections = {'A', 'B'};
  String _addError = '', _editError = '';
  String? _editing;
  final Map<String, String> _rowError = {};
  final Map<String, String> _pick = {};

  @override
  void dispose() {
    _newName.dispose();
    _editName.dispose();
    _other.dispose();
    super.dispose();
  }

  int _count(String cls, [String? sec]) => widget.d.students.where((s) => _s(s['class']) == cls && (sec == null || _s(s['section']) == sec)).length;

  Future<void> _save(String? id, String name, List<String> sections, void Function(String) onError) async {
    setState(() => _busy = true);
    try {
      await apiOf(context).post('/api/super-admin/classes', {if (id != null) 'id': id, 'name': name, 'sections': sections});
      widget.onChanged();
    } catch (e) {
      onError(friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final classes = widget.d.classes;
    return pageList([
      Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Classes & Sections', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)), Text('${classes.length} classes', style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
        if (!widget.readOnly) ElevatedButton.icon(onPressed: () => setState(() {
              _showAdd = !_showAdd;
              _addError = '';
            }), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 42)), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add Class')),
      ]),
      if (_showAdd && !widget.readOnly)
        Container(
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(14)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TextField(controller: _newName, decoration: const InputDecoration(hintText: 'Class name')),
            const SizedBox(height: 8),
            Wrap(spacing: 6, children: [for (final l in _letters) FilterChip(label: Text(l), selected: _newSections.contains(l), onSelected: (v) => setState(() => v ? _newSections.add(l) : _newSections.remove(l)))]),
            if (_addError.isNotEmpty) Text(_addError, style: const TextStyle(color: AppColors.rose700, fontSize: 12)),
            const SizedBox(height: 6),
            ElevatedButton(
              onPressed: _busy
                  ? null
                  : () {
                      final n = _newName.text.trim();
                      if (n.isEmpty) return setState(() => _addError = 'Class name is required.');
                      if (_newSections.isEmpty) return setState(() => _addError = 'At least one section is required.');
                      _save(null, n, _letters.where(_newSections.contains).toList(), (m) => setState(() => _addError = m)).then((_) {
                        if (mounted && _addError.isEmpty) {
                          _newName.clear();
                          setState(() {
                            _newSections
                              ..clear()
                              ..addAll(['A', 'B']);
                            _showAdd = false;
                          });
                        }
                      });
                    },
              child: Text(_busy ? 'Adding…' : 'Add Class'),
            ),
          ]),
        ),
      const SizedBox(height: 10),
      for (final c in classes)
        Builder(builder: (context) {
          final id = _s(c['id']);
          final sections = ((c['sections'] as List?) ?? []).map((e) => '$e').toList();
          final available = _letters.where((l) => !sections.contains(l)).toList();
          final pick = _pick[id] ?? (available.isEmpty ? '__other__' : available.first);
          return Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (_editing == id)
                  Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    TextField(controller: _editName, decoration: InputDecoration(errorText: _editError.isEmpty ? null : _editError)),
                    Row(children: [
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () {
                                final n = _editName.text.trim();
                                if (n.isEmpty) return setState(() => _editError = 'Class name is required.');
                                _save(id, n, sections, (m) => setState(() => _editError = m)).then((_) {
                                  if (mounted && _editError.isEmpty) setState(() => _editing = null);
                                });
                              },
                        child: const Text('Save'),
                      ),
                      TextButton(onPressed: () => setState(() => _editing = null), child: const Text('Cancel')),
                    ]),
                  ])
                else
                  Row(children: [
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(_s(c['name']), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)), Text('${_count(id)} students', style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
                    if (!widget.readOnly) ...[
                      IconButton(icon: const Icon(LucideIcons.pencil, size: 16), onPressed: () => setState(() {
                            _editing = id;
                            _editName.text = _s(c['name']);
                            _editError = '';
                          })),
                      IconButton(
                        icon: const Icon(LucideIcons.trash2, size: 16, color: AppColors.rose600),
                        onPressed: () async {
                          setState(() => _rowError.remove(id));
                          if (!await confirmDialog(context, 'Delete "${_s(c['name'])}"? This cannot be undone.', yes: 'Delete', danger: true)) return;
                          try {
                            await apiOf(context).delete('/api/super-admin/classes', {'id': id});
                            widget.onChanged();
                          } catch (e) {
                            if (mounted) setState(() => _rowError[id] = friendly(e));
                          }
                        },
                      ),
                    ],
                  ]),
                const SizedBox(height: 6),
                Wrap(spacing: 6, runSpacing: 4, children: [
                  for (final s in sections)
                    InputChip(
                      label: Text('Section $s · ${_count(id, s)}', style: const TextStyle(fontSize: 12)),
                      onDeleted: widget.readOnly
                          ? null
                          : () async {
                              if (sections.length <= 1) return setState(() => _rowError[id] = 'A class needs at least one section — add another before removing this one.');
                              setState(() => _rowError.remove(id));
                              if (!await confirmDialog(context, 'Remove section "$s" from "${_s(c['name'])}"?', yes: 'Remove', danger: true)) return;
                              try {
                                await apiOf(context).post('/api/super-admin/classes', {'id': id, 'name': _s(c['name']), 'sections': sections.where((x) => x != s).toList()});
                                widget.onChanged();
                              } catch (e) {
                                if (mounted) setState(() => _rowError[id] = friendly(e));
                              }
                            },
                    ),
                ]),
                if (!widget.readOnly) ...[
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                    SizedBox(width: 120, child: DropdownField(value: pick, items: [for (final l in available) (l, l), ('__other__', 'Other…')], onChanged: (v) => setState(() => _pick[id] = v ?? pick))),
                    if (pick == '__other__') ...[SizedBox(width: 140, child: TextField(controller: _other, decoration: const InputDecoration(hintText: 'Section name')))],
                    OutlinedButton.icon(
                      onPressed: _busy
                          ? null
                          : () async {
                              final v = (pick == '__other__' ? _other.text : pick).trim();
                              if (v.isEmpty || sections.contains(v)) return;
                              setState(() => _rowError.remove(id));
                              try {
                                await apiOf(context).post('/api/super-admin/classes', {'id': id, 'name': _s(c['name']), 'sections': [...sections, v]});
                                _other.clear();
                                _pick.remove(id);
                                widget.onChanged();
                              } catch (e) {
                                if (mounted) setState(() => _rowError[id] = friendly(e));
                              }
                            },
                      icon: const Icon(LucideIcons.plus, size: 14),
                      label: const Text('Add Section'),
                    ),
                  ]),
                ],
                if (_rowError[id] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_rowError[id]!, style: const TextStyle(color: AppColors.rose700, fontSize: 12))),
              ]),
            ),
          );
        }),
    ]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Student Photos
// ---------------------------------------------------------------------------------------------------------

class _Photos extends StatefulWidget {
  final _Data d;
  final List<Json> classes;
  final bool readOnly;
  const _Photos({required this.d, required this.classes, required this.readOnly});
  @override
  State<_Photos> createState() => _PhotosState();
}

class _PhotosState extends State<_Photos> {
  String? _cls, _sec;
  String _q = '';
  final Map<String, int> _tick = {};
  String? _uploading;

  Future<void> _upload(String studentId) async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (x == null) return;
    final bytes = await x.readAsBytes();
    final lower = x.name.toLowerCase();
    if (!(lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')) || bytes.length > 5 * 1024 * 1024) {
      if (mounted) showSnack(context, 'Upload failed (JPEG/PNG, max 5MB)', error: true);
      return;
    }
    setState(() => _uploading = studentId);
    try {
      await apiOf(context).upload('/api/people/photo/$studentId', bytes, x.name, lower.endsWith('.png') ? 'image/png' : 'image/jpeg');
      if (mounted) setState(() => _tick[studentId] = (_tick[studentId] ?? 0) + 1);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _uploading = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final classes = widget.classes;
    _cls ??= classes.isEmpty ? null : _s(classes.first['id']);
    final cls = classes.firstWhere((c) => _s(c['id']) == _cls, orElse: () => {});
    final sections = ((cls['sections'] as List?) ?? []).map((e) => '$e').toList();
    _sec ??= sections.isEmpty ? null : sections.first;
    final q = _q.trim().toLowerCase();
    final list = widget.d.students.where((s) => _s(s['class']) == _cls && _s(s['section']) == _sec && (q.isEmpty || _s(s['name']).toLowerCase().contains(q))).toList();
    return pageList([
      Text('${list.length} student${list.length != 1 ? 's' : ''} · upload or view photos', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
      const SizedBox(height: 8),
      SearchBox(value: _q, hint: 'Search student…', onChanged: (v) => setState(() => _q = v)),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(child: DropdownField(value: _cls, items: [for (final c in classes) (_s(c['id']), _s(c['name']))], onChanged: (v) => setState(() {
              _cls = v;
              _sec = null;
            }))),
        const SizedBox(width: 8),
        Expanded(child: DropdownField(value: _sec, items: [for (final s in sections) (s, s)], onChanged: (v) => setState(() => _sec = v))),
      ]),
      const SizedBox(height: 10),
      if (list.isEmpty) const EmptyNote('No students found'),
      LayoutBuilder(builder: (context, c) {
        final w = (c.maxWidth - 20) / 3;
        return Wrap(spacing: 10, runSpacing: 10, children: [
          for (final s in list.take(60))
            SizedBox(
              width: w,
              child: AppCard(
                padding: const EdgeInsets.all(8),
                child: Column(children: [
                  KeyedSubtree(key: ValueKey('${s['student_id']}-${_tick[_s(s['student_id'])] ?? 0}'), child: PersonAvatar(name: _s(s['name']), studentId: _s(s['student_id']), gender: _s(s['gender']), size: 48)),
                  const SizedBox(height: 4),
                  Text(_s(s['name']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 11.5)),
                  Text('Cls ${_s(s['class'])}–${_s(s['section'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 10)),
                  if (!widget.readOnly)
                    TextButton(
                      style: TextButton.styleFrom(visualDensity: VisualDensity.compact, padding: EdgeInsets.zero, minimumSize: const Size(0, 28)),
                      onPressed: _s(s['student_id']).isEmpty || _uploading == _s(s['student_id']) ? null : () => _upload(_s(s['student_id'])),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(LucideIcons.upload, size: 12), const SizedBox(width: 4), Text(_uploading == _s(s['student_id']) ? 'Uploading…' : 'Upload', style: const TextStyle(fontSize: 11))]),
                    ),
                ]),
              ),
            ),
        ]);
      }),
      if (list.length > 60) Padding(padding: const EdgeInsets.all(8), child: Center(child: Text('Showing 60 of ${list.length}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)))),
    ]);
  }
}
