import 'package:flutter/material.dart';
import '../config/school_config.dart';
import '../config/staff_attendance.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../state/staff_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'portal_kit.dart';

String _s(dynamic v) => '${v ?? ''}';

/// The id of a teacher or staff row (the server sends person_id; older answers have teacher_id / staff_id).
String _pid(Json r) => _s(r['person_id'] ?? r['teacher_id'] ?? r['staff_id']);

/// Teacher / Staff attendance for the admin and super admin (the website's "Teacher/Staff Attendance"): mark every teacher
/// or staff member Present or Absent for a day, and look the saved days up again. Absent asks full day (FA) or half day (HA).
class TeacherAttendanceScreen extends StatefulWidget {
  const TeacherAttendanceScreen({super.key});
  @override
  State<TeacherAttendanceScreen> createState() => _TeacherAttendanceScreenState();
}

class _TeacherAttendanceScreenState extends State<TeacherAttendanceScreen> {
  int _tab = 0;
  bool _staff = false; // false = Teachers, true = Staff
  String _date = todayIso();
  String _search = '';
  List<Json> _rows = [];
  final Map<String, String> _local = {}; // teacher id -> status chosen on screen
  List<Json> _records = [];
  String? _viewing; // teacher id on View Records
  bool _loading = true, _saving = false, _editing = false;
  Object? _error;
  ({String text, bool error})? _message;

  @override
  void initState() {
    super.initState();
    _loadDay();
  }

  Future<void> _loadDay() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final r = await apiOf(context).get('/api/super-admin/$_kind-attendance?date=$_date');
      if (!mounted) return;
      setState(() {
        _rows = listOf(r, _staff ? 'staff' : 'teachers');
        _local.clear();
        _editing = false;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadRecords() async {
    try {
      final r = await apiOf(context).get('/api/super-admin/$_kind-attendance');
      if (mounted) setState(() => _records = listOf(r, 'records'));
    } catch (e) {
      if (mounted) setState(() => _message = (text: friendly(e), error: true));
    }
  }

  bool get _hasSaved => _rows.any((r) => r['status'] != null);
  bool get _locked => _hasSaved && !_editing;
  String get _kind => _staff ? 'staff' : 'teacher';
  String get _noun => _staff ? 'staff' : 'teachers';

  String _statusOf(Json r) => _local[_pid(r)] ?? (r['status'] as String?) ?? 'Present';

  List<Json> get _shown {
    final q = _search.trim().toLowerCase();
    return _rows.where((r) => q.isEmpty || _s(r['name']).toLowerCase().contains(q) || _s(r['code']).toLowerCase().contains(q)).toList();
  }

  Future<void> _save() async {
    final shown = _shown;
    final present = shown.where((r) => _statusOf(r) == 'Present').length;
    final fa = shown.where((r) => _statusOf(r) == 'Absent').length;
    final ha = shown.where((r) => _statusOf(r) == kHalfDayAbsent).length;
    if (!await confirmDialog(context, 'Save teacher attendance for $_date?\n\nPresent: $present   FA: $fa   HA: $ha   Total: ${shown.length}${_hasSaved ? '\n\nThe existing record will be updated.' : ''}', yes: 'Save')) return;
    if (!mounted) return;
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      await apiOf(context).post('/api/super-admin/$_kind-attendance', {
        'date': _date,
        'markedBy': context.read<StaffState>().name,
        'entries': [for (final r in _rows) {_staff ? 'staffId' : 'teacherId': r['person_id'] ?? r['teacher_id'] ?? r['staff_id'], 'status': _statusOf(r)}],
      });
      if (!mounted) return;
      setState(() => _message = (text: 'Attendance saved — $present present, $fa FA, $ha HA', error: false));
      await _loadDay();
    } catch (e) {
      if (mounted) setState(() => _message = (text: friendly(e), error: true));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  ({int total, int present, int fa, int ha, int pct}) _summary(String id) {
    final mine = _records.where((r) => _pid(r) == id).toList();
    final p = mine.where((r) => r['status'] == 'Present').length;
    final fa = mine.where((r) => r['status'] == 'Absent').length;
    final ha = mine.where((r) => r['status'] == kHalfDayAbsent).length;
    // a half day absent is half a day present
    return (total: mine.length, present: p, fa: fa, ha: ha, pct: mine.isEmpty ? 0 : ((p + ha / 2) * 100 / mine.length).round());
  }

  /// Absent was tapped for these people: ask full day or half day, then set it.
  Future<void> _markAbsent(List<String> ids, String who) async {
    final kind = await askAbsentKind(context, who);
    if (kind == null || !mounted) return;
    setState(() {
      for (final id in ids) {
        _local[id] = kind;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
        child: SegmentTabs(
          labels: const ['Mark Attendance', 'View Records'],
          index: _tab,
          onChanged: (i) {
            setState(() {
              _tab = i;
              _message = null;
              _viewing = null;
            });
            if (i == 1) _loadRecords();
          },
        ),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
        child: SegmentTabs(
          labels: const ['Teachers', 'Staff'],
          index: _staff ? 1 : 0,
          onChanged: (i) {
            if ((i == 1) == _staff) return;
            setState(() {
              _staff = i == 1;
              _rows = [];
              _records = [];
              _local.clear();
              _viewing = null;
              _search = '';
              _message = null;
            });
            _loadDay();
            if (_tab == 1) _loadRecords();
          },
        ),
      ),
      Expanded(child: _tab == 0 ? _mark() : _view()),
    ]);
  }

  Widget _mark() {
    if (_error != null) return Center(child: ErrorRetry(error: _error!, onRetry: _loadDay));
    final shown = _shown;
    final present = shown.where((r) => _statusOf(r) == 'Present').length;
    final fa = shown.where((r) => _statusOf(r) == 'Absent').length;
    final ha = shown.where((r) => _statusOf(r) == kHalfDayAbsent).length;
    return pageList([
      const FieldLabel('Date'),
      DateField(value: _date, max: todayIso(), onChanged: (v) {
        setState(() {
          _date = v;
          _message = null;
        });
        _loadDay();
      }),
      const SizedBox(height: 10),
      SearchBox(value: _search, hint: 'Search name or ID…', onChanged: (v) => setState(() => _search = v)),
      const SizedBox(height: 10),
      if (_message != null) infoBanner(_message!.text, bg: _message!.error ? AppColors.rose50 : AppColors.emerald50, fg: _message!.error ? AppColors.rose700 : AppColors.emerald700),
      if (_loading)
        const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
      else if (_rows.isEmpty)
        EmptyNote('No $_noun found.')
      else ...[
        if (_hasSaved)
          AppCard(
            borderColor: _locked ? AppColors.amber200 : const Color(0xFFBFDBFE),
            child: Row(children: [
              Expanded(child: Text(_locked ? 'Attendance already marked for this date.' : 'Editing saved attendance. Save again to update.', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
              TextButton(
                onPressed: () => setState(() {
                  _editing = _locked;
                  _local.clear();
                }),
                child: Text(_locked ? 'Edit' : 'Cancel'),
              ),
            ]),
          ),
        if (!_locked)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
              Text('Present: $present', style: const TextStyle(color: AppColors.emerald700, fontWeight: FontWeight.w800, fontSize: 12.5)),
              Text('FA: $fa', style: const TextStyle(color: AppColors.rose700, fontWeight: FontWeight.w800, fontSize: 12.5)),
              Text('HA: $ha', style: const TextStyle(color: AppColors.amber700, fontWeight: FontWeight.w800, fontSize: 12.5)),
              Text('/ ${shown.length}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
              const SizedBox(width: 6),
              MiniAction('All Present', LucideIcons.check, () => setState(() {
                    for (final r in shown) {
                      _local[_pid(r)] = 'Present';
                    }
                  })),
              MiniAction('All Absent', LucideIcons.x, () => _markAbsent([for (final r in shown) _pid(r)], 'all ${shown.length} $_noun shown')),
            ]),
          ),
        for (final r in shown) _teacherRow(r),
        const SizedBox(height: 8),
        if (!_locked)
          Row(children: [
            Expanded(child: OutlinedButton(onPressed: _local.isEmpty ? null : () => setState(_local.clear), child: const Text('Reset'))),
            const SizedBox(width: 10),
            Expanded(flex: 2, child: ElevatedButton.icon(onPressed: _saving ? null : _save, icon: const Icon(LucideIcons.save, size: 16), label: Text(_saving ? 'Saving…' : 'Save Attendance'))),
          ]),
      ],
    ]);
  }

  Widget _teacherRow(Json r) {
    final st = _statusOf(r);
    final isP = st == 'Present';
    final id = _pid(r);
    Widget chip(String label, bool on, Color c, VoidCallback? tap) => InkWell(
          onTap: tap,
          borderRadius: BorderRadius.circular(10),
          child: Container(
            width: 40,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: on ? c : Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: on ? c : AppColors.gray200, width: 1.5)),
            child: Text(label, style: TextStyle(fontWeight: FontWeight.w900, color: on ? Colors.white : AppColors.gray400)),
          ),
        );
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: AppCard(
        padding: const EdgeInsets.all(10),
        child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(_s(r['name']), style: const TextStyle(fontWeight: FontWeight.w800), maxLines: 1, overflow: TextOverflow.ellipsis),
            Text('${_s(r['code'])}${_s(_staff ? r['role'] : r['subject']).isEmpty ? '' : ' · ${_s(_staff ? r['role'] : r['subject'])}'}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
          ])),
          if (_locked)
            Text(isP ? 'Present' : staffAttShort(st), style: TextStyle(fontWeight: FontWeight.w900, color: staffAttColor(st)))
          else ...[
            chip('P', isP, AppColors.emerald600, () => setState(() => _local[id] = 'Present')),
            const SizedBox(width: 6),
            chip(isP ? 'A' : staffAttShort(st), !isP, st == kHalfDayAbsent ? AppColors.amber600 : AppColors.rose600, () => _markAbsent([id], _s(r['name']))),
          ],
        ]),
      ),
    );
  }

  Widget _view() {
    if (_viewing != null) {
      final t = _rows.where((r) => _pid(r) == _viewing).firstOrNull;
      final s = _summary(_viewing!);
      final days = _records.where((r) => _pid(r) == _viewing).toList();
      return pageList([
        Row(children: [
          Expanded(child: Text(_s(t?['name']), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
          IconButton(onPressed: () => setState(() => _viewing = null), icon: const Icon(LucideIcons.x)),
        ]),
        Wrap(spacing: 10, runSpacing: 6, children: [
          Text('Days ${s.total}', style: const TextStyle(fontWeight: FontWeight.w800)),
          Text('Present ${s.present}', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.emerald700)),
          Text('FA ${s.fa}', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.rose700)),
          Text('HA ${s.ha}', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.amber700)),
          Text('${s.pct}%', style: TextStyle(fontWeight: FontWeight.w900, color: SchoolConfig.attendanceGood(s.pct) ? AppColors.emerald700 : AppColors.rose700)),
        ]),
        const SizedBox(height: 8),
        if (days.isEmpty) const EmptyNote('No attendance records found.'),
        for (final d in days)
          AppCard(
            padding: const EdgeInsets.all(10),
            child: Row(children: [
              Expanded(child: Text(formatDateIn(_s(d['date'])))),
              Text(d['status'] == 'Present' ? 'Present' : staffAttLabel(_s(d['status'])), style: TextStyle(fontWeight: FontWeight.w800, color: staffAttColor(d['status'] as String?))),
            ]),
          ),
      ]);
    }
    return pageList([
      if (_message != null) infoBanner(_message!.text, bg: AppColors.rose50, fg: AppColors.rose700),
      Text(_staff ? 'Staff Attendance Summary' : 'Teacher Attendance Summary', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
      const SizedBox(height: 6),
      if (_records.isEmpty) const EmptyNote('No attendance records found.'),
      if (_records.isNotEmpty)
        for (final t in _rows)
          Builder(builder: (_) {
            final s = _summary(_pid(t));
            return Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: InkWell(
                onTap: () => setState(() => _viewing = _pid(t)),
                borderRadius: BorderRadius.circular(16),
                child: AppCard(
                padding: const EdgeInsets.all(10),
                child: Row(children: [
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_s(t['name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${_s(t['code'])} · ${s.total} days · P ${s.present} · FA ${s.fa} · HA ${s.ha}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                  ])),
                  Text('${s.pct}%', style: TextStyle(fontWeight: FontWeight.w900, color: SchoolConfig.attendanceGood(s.pct) ? AppColors.emerald700 : AppColors.rose700)),
                ]),
              )),
            );
          }),
    ]);
  }
}
