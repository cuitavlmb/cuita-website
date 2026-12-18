import 'package:flutter/material.dart';
import '../config/school_config.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../state/staff_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'portal_kit.dart';
import 'teacher/teacher_screens.dart';

String _s(dynamic v) => '${v ?? ''}';
bool _on(dynamic v) => v == true || v == 1 || v == '1';
int _byRoll(Json a, Json b) {
  final x = _s(a['roll_no']), y = _s(b['roll_no']);
  final nx = int.tryParse(x), ny = int.tryParse(y);
  return nx != null && ny != null ? nx.compareTo(ny) : x.compareTo(y);
}

/// Attendance for the office and the teacher: Mark Attendance and View Records, like the website
/// (the teacher gets the same screen limited to their classes).
class AttendanceScreen extends StatefulWidget {
  final bool admin;
  const AttendanceScreen({super.key, this.admin = false});
  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  TeacherInfo? _info;
  List<Json> _allStudents = []; // office: every active student (Navodaya students follow the Navodaya class)
  Object? _error;
  int _tab = 0;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    try {
      // the class list and (for the office) the students are asked for at the same time
      final both = await Future.wait([
        widget.admin ? loadAdminInfo(context) : loadTeacherInfo(context),
        if (widget.admin) apiOf(context).get('/api/super-admin/dashboard-stats'),
      ]);
      final info = both[0] as TeacherInfo;
      var students = <Json>[];
      if (widget.admin) {
        students = listOf(both[1], 'students').where((s) => !(s['is_active'] == 0 || s['is_active'] == false)).toList();
      }
      if (mounted) {
        setState(() {
          _info = info;
          _allStudents = students;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  /// Students of one academic class and section.
  Future<List<Json>> studentsOf(String cls, String section) async {
    if (!widget.admin) return (await teacherStudents(context, cls: cls, section: section))..sort(_byRoll);
    final info = _info!;
    final navSection = info.sectionsOf('navodaya').firstOrNull ?? 'A';
    return _allStudents.where((s) {
      final nav = _on(s['has_navodaya']);
      final c = nav ? 'navodaya' : _s(s['class']);
      final sec = nav ? navSection : _s(s['section']);
      return c == cls && sec == section;
    }).toList()
      ..sort(_byRoll);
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
    return Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: SegmentTabs(labels: const ['Mark Attendance', 'View Records'], index: _tab, onChanged: (i) => setState(() => _tab = i))),
      Expanded(child: _tab == 0 ? _MarkTab(host: this, info: info) : _ViewTab(host: this, info: info)),
    ]);
  }
}

class _MarkTab extends StatefulWidget {
  final _AttendanceScreenState host;
  final TeacherInfo info;
  const _MarkTab({required this.host, required this.info});
  @override
  State<_MarkTab> createState() => _MarkTabState();
}

class _MarkTabState extends State<_MarkTab> {
  String? _cls;
  String? _section; // a section or 'all'
  String _date = todayIso();
  String _q = '';
  List<Json> _students = [];
  final Map<String, String> _local = {}; // studentId -> status typed here
  final Map<String, Json> _existing = {}; // section -> saved record for the date
  bool _loading = false, _editing = false, _saving = false;
  ({bool ok, String text})? _toast;

  TeacherInfo get info => widget.info;

  List<String> get _sections => _cls == null ? [] : info.sectionsOf(_cls!);

  Future<void> _load() async {
    final cls = _cls, sec = _section;
    if (cls == null || sec == null) return;
    setState(() => _loading = true);
    try {
      final secs = sec == 'all' ? _sections : [sec];
      final all = <Json>[];
      for (final s in secs) {
        for (final st in await widget.host.studentsOf(cls, s)) {
          all.add({...st, '_sec': s});
        }
      }
      final recs = <String, Json>{};
      for (final s in secs) {
        final r = listOf(await apiOf(context).get('/api/super-admin/attendance?class=${Uri.encodeComponent(cls)}&section=${Uri.encodeComponent(s)}&date=$_date'), 'records');
        if (r.isNotEmpty) recs[s] = r.first;
      }
      if (!mounted) return;
      setState(() {
        _students = all;
        _existing
          ..clear()
          ..addAll(recs);
        _local.clear();
        _editing = false;
      });
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _status(Json s) {
    final id = _s(s['id']);
    if (_local.containsKey(id)) return _local[id]!;
    final rec = _existing[_s(s['_sec'])];
    final e = ((rec?['entries'] as List?) ?? []).whereType<Map>().where((x) => _s(x['studentId']) == id).firstOrNull;
    return e == null ? 'Present' : _s(e['status']);
  }

  bool get _hasExisting => _existing.isNotEmpty;

  Future<void> _save(int present, int absent, int total) async {
    final cls = _cls!;
    final ok = await showDialog<bool>(
      context: context,
      builder: (dlg) => AlertDialog(
        title: const Text('Confirm Save Attendance'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${info.className(cls)}${_section == 'all' ? ' / All Sections' : ' / Sec $_section'} · $_date', style: const TextStyle(color: AppColors.gray500, fontSize: 12.5)),
          const SizedBox(height: 12),
          Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [
            _num('$present', 'Present', AppColors.emerald600),
            _num('$absent', 'Absent', AppColors.rose600),
            _num('$total', 'Total', AppColors.gray600),
          ]),
          const SizedBox(height: 12),
          Text('Attendance will be saved to the database.${_hasExisting ? ' Existing record will be updated.' : ''}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        ]),
        actions: [TextButton(onPressed: () => Navigator.pop(dlg, false), child: const Text('Cancel')), TextButton(onPressed: () => Navigator.pop(dlg, true), child: const Text('Confirm'))],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _saving = true);
    try {
      final who = context.read<StaffState>().name;
      final bySec = <String, List<Json>>{};
      for (final s in _students) {
        (bySec[_s(s['_sec'])] ??= []).add(s);
      }
      for (final e in bySec.entries) {
        await apiOf(context).post('/api/super-admin/attendance', {
          'classId': cls,
          'section': e.key,
          'date': _date,
          'markedBy': who,
          'entries': [for (final s in e.value) {'studentId': s['id'], 'status': _status(s)}],
        });
      }
      if (mounted) {
        setState(() => _toast = (ok: true, text: 'Attendance saved — $present present, $absent absent'));
        await _load();
      }
    } catch (e) {
      if (mounted) setState(() => _toast = (ok: false, text: friendly(e)));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _num(String v, String l, Color c) => Column(children: [Text(v, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: c)), Text(l, style: const TextStyle(fontSize: 11.5, color: AppColors.gray400))]);

  @override
  Widget build(BuildContext context) {
    final q = _q.trim().toLowerCase();
    final shown = _students.where((s) => q.isEmpty || _s(s['name']).toLowerCase().contains(q) || _s(s['roll_no']).contains(_q.trim())).toList();
    final present = shown.where((s) => _status(s) == 'Present').length;
    final absent = shown.where((s) => _status(s) == 'Absent').length;
    final locked = _hasExisting && !_editing;
    final isAll = _section == 'all';
    return pageList([
      if (_toast != null)
        Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: _toast!.ok ? AppColors.emerald50 : AppColors.rose50, borderRadius: BorderRadius.circular(12), border: Border.all(color: _toast!.ok ? AppColors.emerald100 : AppColors.rose100)),
          child: Row(children: [
            Icon(_toast!.ok ? LucideIcons.circleCheck : LucideIcons.circleAlert, size: 16, color: _toast!.ok ? AppColors.emerald600 : AppColors.rose600),
            const SizedBox(width: 8),
            Expanded(child: Text(_toast!.text, style: TextStyle(fontWeight: FontWeight.w700, color: _toast!.ok ? AppColors.emerald700 : AppColors.rose700, fontSize: 13))),
            InkWell(onTap: () => setState(() => _toast = null), child: const Icon(LucideIcons.x, size: 14, color: AppColors.gray400)),
          ]),
        ),
      const FieldLabel('Date'),
      DateField(value: _date, max: todayIso(), onChanged: (v) {
        setState(() => _date = v);
        _load();
      }),
      Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const FieldLabel('Class'),
            DropdownField(value: _cls, hint: 'Select class...', items: [for (final c in info.classIds) (c, info.className(c))], onChanged: (v) {
              setState(() {
                _cls = v;
                _section = null;
                _students = [];
                _local.clear();
                _editing = false;
              });
            }),
          ]),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const FieldLabel('Section'),
            DropdownField(value: _section, hint: 'Select section...', items: _cls == null ? const [] : [('all', 'All Sections'), for (final s in _sections) (s, 'Section $s')], onChanged: (v) {
              setState(() => _section = v);
              _load();
            }),
          ]),
        ),
      ]),
      const FieldLabel('Search'),
      TextField(enabled: _section != null, onChanged: (v) => setState(() => _q = v), decoration: const InputDecoration(hintText: 'Name or Roll No...', prefixIcon: Icon(LucideIcons.search, size: 18))),
      const SizedBox(height: 10),
      if (_cls == null || _section == null) const EmptyNote('Select a class and section to mark attendance'),
      if (_loading) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (!_loading && _cls != null && _section != null && shown.isEmpty) const EmptyNote('No students found'),
      if (!_loading && shown.isNotEmpty) ...[
        if (_hasExisting)
          AppCard(
            color: locked ? AppColors.amber50 : const Color(0xFFEFF6FF),
            borderColor: locked ? AppColors.amber200 : const Color(0xFFBFDBFE),
            child: Row(children: [
              Icon(LucideIcons.circleAlert, size: 18, color: locked ? const Color(0xFFD97706) : const Color(0xFF3B82F6)),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(locked ? 'Attendance already marked' : 'Editing attendance', style: TextStyle(fontWeight: FontWeight.w800, color: locked ? AppColors.amber800 : const Color(0xFF1E40AF))),
                  Text(locked ? 'Attendance for this date is already saved.' : 'You are editing saved attendance. Save again to update.', style: TextStyle(fontSize: 12, color: locked ? const Color(0xFFB45309) : const Color(0xFF2563EB))),
                ]),
              ),
              TextButton(onPressed: () => setState(() {
                    _editing = !locked ? false : true;
                    _local.clear();
                  }), child: Text(locked ? 'Edit' : 'Cancel')),
            ]),
          ),
        if (!locked) ...[
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
            miniPill('✓ Present: $present'),
            miniPill('✗ Absent: $absent'),
            Text('/ ${shown.length}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
            const Text('Mark all:', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
            ActionChip(label: const Text('Present', style: TextStyle(fontSize: 12)), onPressed: () => setState(() {
                  for (final s in shown) {
                    _local[_s(s['id'])] = 'Present';
                  }
                })),
            ActionChip(label: const Text('Absent', style: TextStyle(fontSize: 12)), onPressed: () => setState(() {
                  for (final s in shown) {
                    _local[_s(s['id'])] = 'Absent';
                  }
                })),
          ]),
        ],
        const SizedBox(height: 8),
        Text('${info.className(_cls!)}${isAll ? ' / All Sections' : ' / Sec $_section'} · $_date · ${shown.length} students', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
        const SizedBox(height: 6),
        for (final s in shown)
          Builder(builder: (context) {
            final present = _status(s) == 'Present';
            return Container(
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.gray100)),
              child: Row(children: [
                PersonAvatar(name: _s(s['name']), studentId: _s(s['student_id']), gender: _s(s['gender']), size: 36),
                const SizedBox(width: 10),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(_s(s['name']), style: const TextStyle(fontWeight: FontWeight.w700), overflow: TextOverflow.ellipsis), Text('${_s(s['roll_no'])}${isAll ? ' · Sec ${_s(s['_sec'])}' : ''}', style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
                if (locked)
                  Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5), decoration: BoxDecoration(color: present ? AppColors.emerald100 : AppColors.rose100, borderRadius: BorderRadius.circular(10)), child: Text(present ? 'P' : 'A', style: TextStyle(fontWeight: FontWeight.w900, color: present ? AppColors.emerald700 : AppColors.rose700)))
                else ...[
                  _pa('P', present, AppColors.emerald600, () => setState(() => _local[_s(s['id'])] = 'Present')),
                  const SizedBox(width: 6),
                  _pa('A', !present, AppColors.rose600, () => setState(() => _local[_s(s['id'])] = 'Absent')),
                ],
              ]),
            );
          }),
        const SizedBox(height: 4),
        Row(children: [
          Expanded(child: Text('$present/${shown.length} Present (${shown.isEmpty ? 0 : (present / shown.length * 100).round()}%)', style: const TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w700, fontSize: 12.5))),
        ]),
        if (!locked)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(children: [
              Expanded(child: OutlinedButton.icon(onPressed: () => setState(_local.clear), icon: const Icon(LucideIcons.rotateCcw, size: 14), label: const Text('Reset'))),
              const SizedBox(width: 10),
              Expanded(child: ElevatedButton.icon(onPressed: _saving ? null : () => _save(present, absent, shown.length), icon: const Icon(LucideIcons.save, size: 14), label: Text(_saving ? 'Saving…' : 'Save Attendance'))),
            ]),
          ),
      ],
    ]);
  }

  Widget _pa(String t, bool on, Color c, VoidCallback onTap) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(width: 38, height: 38, alignment: Alignment.center, decoration: BoxDecoration(color: on ? c : Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: on ? c : AppColors.gray200, width: 2)), child: Text(t, style: TextStyle(fontWeight: FontWeight.w900, color: on ? Colors.white : AppColors.gray400))),
      );
}

class _ViewTab extends StatefulWidget {
  final _AttendanceScreenState host;
  final TeacherInfo info;
  const _ViewTab({required this.host, required this.info});
  @override
  State<_ViewTab> createState() => _ViewTabState();
}

class _ViewTabState extends State<_ViewTab> {
  String? _cls;
  String? _section;
  String? _student;
  List<Json> _students = [];
  List<Json> _records = [];
  bool _loading = false;

  TeacherInfo get info => widget.info;

  Future<void> _load() async {
    if (_cls == null || _section == null) return;
    setState(() => _loading = true);
    try {
      final students = await widget.host.studentsOf(_cls!, _section!);
      final recs = listOf(await apiOf(context).get('/api/super-admin/attendance?class=${Uri.encodeComponent(_cls!)}&section=${Uri.encodeComponent(_section!)}'), 'records')
        ..sort((a, b) => _s(b['date']).compareTo(_s(a['date'])));
      if (mounted) {
        setState(() {
          _students = students;
          _records = recs;
        });
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  ({int total, int present, int absent, int pct}) _sum(String id) {
    String? st(Json r) => ((r['entries'] as List?) ?? []).whereType<Map>().where((e) => _s(e['studentId']) == id).map((e) => _s(e['status'])).firstOrNull;
    final total = _records.length;
    final p = _records.where((r) => st(r) == 'Present').length;
    final a = _records.where((r) => st(r) == 'Absent').length;
    return (total: total, present: p, absent: a, pct: total > 0 ? (p / total * 100).round() : 0);
  }

  @override
  Widget build(BuildContext context) {
    final sections = _cls == null ? <String>[] : info.sectionsOf(_cls!);
    final selected = _student == null ? null : _students.where((s) => _s(s['id']) == _student).firstOrNull;
    return pageList([
      Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const FieldLabel('Class'),
            DropdownField(value: _cls, hint: 'Select class...', items: [for (final c in info.classIds) (c, info.className(c))], onChanged: (v) => setState(() {
                  _cls = v;
                  _section = null;
                  _student = null;
                  _records = [];
                  _students = [];
                })),
          ]),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const FieldLabel('Section'),
            DropdownField(value: _section, hint: 'Select section...', items: [for (final s in sections) (s, 'Section $s')], onChanged: (v) {
              setState(() {
                _section = v;
                _student = null;
              });
              _load();
            }),
          ]),
        ),
      ]),
      const FieldLabel('Student'),
      DropdownField(value: _student, hint: 'All Students', items: [for (final s in _students) (_s(s['id']), '${_s(s['roll_no'])}. ${_s(s['name'])}')], onChanged: (v) => setState(() => _student = v)),
      const SizedBox(height: 10),
      if (_cls == null || _section == null) const EmptyNote('Select class and section to view records'),
      if (_loading) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (!_loading && _cls != null && _section != null && _records.isEmpty) const EmptyNote('No attendance records found'),
      if (!_loading && _records.isNotEmpty) ...[
        if (selected != null) ...[
          Builder(builder: (context) {
            final sum = _sum(_s(selected['id']));
            return AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  PersonAvatar(name: _s(selected['name']), studentId: _s(selected['student_id']), gender: _s(selected['gender']), size: 40),
                  const SizedBox(width: 10),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(_s(selected['name']), style: const TextStyle(fontWeight: FontWeight.w900)), Text('Roll: ${_s(selected['roll_no'])} · ${info.className(_cls!)} / Sec $_section', style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
                  IconButton(onPressed: () => setState(() => _student = null), icon: const Icon(LucideIcons.x, size: 16)),
                ]),
                const SizedBox(height: 8),
                summaryRow([
                  SummaryTile('Days', '${sum.total}', color: const Color(0xFF2563EB)),
                  SummaryTile('Present', '${sum.present}', color: AppColors.emerald600),
                  SummaryTile('Absent', '${sum.absent}', color: AppColors.rose600),
                  SummaryTile('Attd %', '${sum.pct}%', color: SchoolConfig.attendanceGood(sum.pct) ? AppColors.emerald600 : AppColors.rose600),
                ]),
              ]),
            );
          }),
          const SizedBox(height: 8),
          const Text('Day-by-Day Records', style: TextStyle(fontWeight: FontWeight.w900)),
          for (final r in _records)
            Builder(builder: (context) {
              final e = ((r['entries'] as List?) ?? []).whereType<Map>().where((x) => _s(x['studentId']) == _student).firstOrNull;
              final status = e == null ? 'Present' : _s(e['status']);
              return Padding(
                padding: const EdgeInsets.only(top: 6),
                child: AppCard(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  child: Row(children: [
                    const Icon(LucideIcons.calendarDays, size: 14, color: AppColors.gray300),
                    const SizedBox(width: 8),
                    Expanded(child: Text(_s(r['date']).split('T').first)),
                    miniPill(status),
                  ]),
                ),
              );
            }),
        ] else ...[
          Row(children: [Expanded(child: Text('${info.className(_cls!)} / Sec $_section Summary', style: const TextStyle(fontWeight: FontWeight.w900))), Text('${_records.length} records', style: const TextStyle(color: AppColors.gray400, fontSize: 12))]),
          const SizedBox(height: 6),
          for (final st in _students)
            Builder(builder: (context) {
              final sum = _sum(_s(st['id']));
              return Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: AppCard(
                  padding: const EdgeInsets.all(12),
                  child: InkWell(
                    onTap: () => setState(() => _student = _s(st['id'])),
                    child: Row(children: [
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(_s(st['name']), style: const TextStyle(fontWeight: FontWeight.w800)), Text(_s(st['roll_no']), style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
                      Text('${sum.total} · ', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.gray600)),
                      Text('${sum.present} · ', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.emerald600)),
                      Text('${sum.absent}  ', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.rose600)),
                      Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: SchoolConfig.attendanceGood(sum.pct) ? AppColors.emerald100 : AppColors.rose100, borderRadius: BorderRadius.circular(20)), child: Text('${sum.pct}%', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: SchoolConfig.attendanceGood(sum.pct) ? AppColors.emerald700 : AppColors.rose700))),
                    ]),
                  ),
                ),
              );
            }),
          const Text('Columns: Days · Present · Absent · %', style: TextStyle(color: AppColors.gray400, fontSize: 11.5)),
        ],
      ],
    ]);
  }
}
