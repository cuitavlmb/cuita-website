import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../fees.dart';
import '../portal_kit.dart';
import '../teacher/teacher_screens.dart';
import 'admin_extras.dart' show shareCsv;
import 'student_add.dart';
import 'student_profile.dart';

bool _on(dynamic v) => v == true || v == 1 || v == '1';

/// The Students screen: filters, summary cards, the table and its actions. The same screen serves the office roles and,
/// in read-only mode, the teacher (limited to their classes), exactly like the website's StudentsSection.
class StudentsList extends StatefulWidget {
  final bool readOnly;
  const StudentsList({super.key, this.readOnly = false});
  @override
  State<StudentsList> createState() => _StudentsListState();
}

class _StudentsListState extends State<StudentsList> {
  String? _cls;
  String? _sec;
  String? _type;
  String _hostelF = 'All';
  String _transF = 'All';
  String _q = '';
  int _tick = 0;
  bool _inactive = false;

  void _reload() => setState(() => _tick++);

  Future<({List<Json> students, List<Json> classes, Map<String, String> routes})> _load() async {
    final api = apiOf(context);
    if (widget.readOnly) {
      final info = await loadTeacherInfo(context);
      final students = await teacherStudents(context);
      return (students: students, classes: info.classes.where((c) => info.classIds.contains('${c['id']}')).toList(), routes: <String, String>{});
    }
    // the three requests go out at the same time, not one after the other
    final res = await Future.wait([
      _inactive ? api.get('/api/super-admin/students?status=inactive') : api.get('/api/super-admin/dashboard-stats'),
      api.get('/api/super-admin/classes'),
      api.get('/api/super-admin/routes'),
    ]);
    final classes = listOf(res[1], 'classes');
    final routes = <String, String>{for (final r in listOf(res[2], 'routes')) '${r['id']}': '${r['route_no']}'};
    return (students: listOf(res[0], 'students'), classes: classes, routes: routes);
  }

  String _transport(Json s, Map<String, String> routes) => _on(s['has_transport']) && s['transport_route_id'] != null ? (routes['${s['transport_route_id']}'] ?? 'Van') : (_on(s['has_hostel']) ? 'N/A' : 'Self');

  Future<void> _setActive(Json s, bool active) async {
    final msg = active
        ? 'Activate ${s['name']}? They will reappear in all dashboards, fee totals, and reports.'
        : 'Mark ${s['name']} inactive? Their record stays in the database and can be restored later, but they will be excluded from all dashboards and totals.';
    if (!await confirmDialog(context, msg, yes: active ? 'Activate' : 'Mark inactive', danger: !active)) return;
    try {
      await apiOf(context).patch('/api/super-admin/students/${s['id']}', {'isActive': active, 'editedBy': context.read<StaffState>().name});
      _reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  Future<void> _deleteForever(Json s) async {
    if (!await confirmDialog(context, 'Permanently delete ${s['name']}? This cannot be undone and will remove all their fee and history records.', yes: 'Delete', danger: true)) return;
    try {
      await apiOf(context).delete('/api/super-admin/students/${s['id']}');
      _reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  Future<void> _openProfile(Json s, {int tab = 0}) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => StudentProfileScreen(student: s, canEdit: !widget.readOnly, initialTab: tab)));
    if (mounted) _reload();
  }

  Future<void> _add() async {
    final id = await Navigator.of(context).push<int>(MaterialPageRoute(builder: (_) => const StudentAddScreen()));
    if (id == null || !mounted) return;
    _reload();
    // the website asks whether to go straight to the fee and payment page
    if (await confirmDialog(context, 'Student Added Successfully! Go to Fee & Payment?', yes: 'Go to Fee & Payment')) {
      try {
        final d = await apiOf(context).get('/api/super-admin/students/$id');
        final row = d is Map ? ((d['student'] ?? d) as Map).cast<String, dynamic>() : <String, dynamic>{};
        if (mounted) await _openProfile(row, tab: 1);
      } catch (e) {
        if (mounted) showSnack(context, friendly(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Loader<({List<Json> students, List<Json> classes, Map<String, String> routes})>(
        key: ValueKey('$_tick-$_inactive'),
        load: _load,
        builder: (context, data, reload) {
          final classes = data.classes;
          final q = _q.trim().toLowerCase();
          final rows = data.students.where((s) {
            if (!_inactive && (s['is_active'] == 0 || s['is_active'] == false)) return false;
            if (_cls != null && '${s['class']}' != _cls) return false;
            if (_sec != null && '${s['section']}' != _sec) return false;
            if (_type != null && '${s['student_type']}' != _type) return false;
            if (_hostelF != 'All' && _on(s['has_hostel']) != (_hostelF == 'Yes')) return false;
            if (_transF != 'All' && _on(s['has_transport']) != (_transF == 'Van')) return false;
            return q.isEmpty ||
                '${s['name']}'.toLowerCase().contains(q) ||
                '${s['roll_no']}'.toLowerCase().contains(q) ||
                '${s['admission_number']}'.toLowerCase().contains(q) ||
                '${s['reg_no']}'.toLowerCase().contains(q);
          }).toList();
          String cname(String id) => pick(classes.firstWhere((c) => '${c['id']}' == id, orElse: () => {}), ['name'], id);
          final sections = _cls == null ? <String>[] : ((classes.firstWhere((c) => '${c['id']}' == _cls, orElse: () => {})['sections'] as List?) ?? []).map((e) => '$e').toList();
          num totalSum = 0, paidSum = 0, dueSum = 0;
          for (final s in rows) {
            totalSum += totalFee(s);
            paidSum += feesPaid(s);
            dueSum += pendingOf(s);
          }
          return pageList([
            if (!widget.readOnly)
              Row(children: [
                Expanded(child: SegmentTabs(labels: const ['Active', 'Inactive'], index: _inactive ? 1 : 0, onChanged: (i) => setState(() => _inactive = i == 1))),
                if (!_inactive) ...[
                  const SizedBox(width: 10),
                  ElevatedButton.icon(
                    onPressed: _add,
                    style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 12)),
                    icon: const Icon(LucideIcons.userPlus, size: 16),
                    label: const Text('Add'),
                  ),
                ],
              ]),
            if (!widget.readOnly && !_inactive) ...[
              const SizedBox(height: 10),
              summaryRow([
                SummaryTile('Total Students', '${rows.length}'),
                SummaryTile('Fees Collected', formatInr(paidSum), color: AppColors.emerald700),
                SummaryTile('Fees Due', formatInr(dueSum), color: AppColors.rose600),
                SummaryTile('Total Fee', formatInr(totalSum), color: AppColors.gray800),
              ]),
            ],
            const FieldLabel('Class'),
            DropdownField(
              value: _cls,
              hint: 'All classes',
              items: [for (final c in classes) ('${c['id']}', '${c['name']}')],
              onChanged: (v) => setState(() {
                _cls = v;
                _sec = null;
              }),
            ),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: IgnorePointer(ignoring: _cls == null, child: Opacity(opacity: _cls == null ? 0.5 : 1, child: DropdownField(value: _sec, hint: 'All sections', items: [for (final x in sections) (x, x)], onChanged: (v) => setState(() => _sec = v))))),
              const SizedBox(width: 8),
              Expanded(child: DropdownField(value: _type, hint: 'All types', items: const [('Regular', 'Regular'), ('New Admission', 'New Admission')], onChanged: (v) => setState(() => _type = v))),
            ]),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: DropdownField(value: _hostelF, items: const [('All', 'Hostel: all'), ('Yes', 'Hostel: yes'), ('No', 'Hostel: no')], onChanged: (v) => setState(() => _hostelF = v ?? 'All'))),
              const SizedBox(width: 8),
              Expanded(child: DropdownField(value: _transF, items: const [('All', 'Transport: all'), ('Van', 'Transport: van'), ('Self', 'Transport: self')], onChanged: (v) => setState(() => _transF = v ?? 'All'))),
            ]),
            if (_cls != null || _sec != null || _type != null || _hostelF != 'All' || _transF != 'All')
              TextButton(
                onPressed: () => setState(() {
                  _cls = null;
                  _sec = null;
                  _type = null;
                  _hostelF = 'All';
                  _transF = 'All';
                }),
                child: const Text('Clear all'),
              ),
            const SizedBox(height: 8),
            SearchBox(value: _q, hint: 'Search by name, roll no, admission no, reg no…', onChanged: (v) => setState(() => _q = v)),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: Text('${rows.length} students', style: const TextStyle(color: AppColors.gray500, fontSize: 12))),
              TextButton.icon(
                onPressed: rows.isEmpty
                    ? null
                    // SATS / PEN numbers are office-only: left out of the teacher's export
                    : () => shareCsv(context, 'Students', ['Student ID', 'Roll No', if (!widget.readOnly) ...['SATS No', 'PEN No'], 'Name', 'Class', 'Section', 'Type', 'Hostel', 'Transport', if (!widget.readOnly) ...['Total Fee', 'Paid', 'Due']], [
                          for (final s in rows) [
                            '${s['student_id'] ?? ''}', '${s['roll_no'] ?? ''}', if (!widget.readOnly) ...['${s['sats_number'] ?? ''}', '${s['pen_number'] ?? ''}'], '${s['name']}', cname('${s['class']}'), '${s['section'] ?? ''}',
                            '${s['student_type'] ?? ''}', _on(s['has_hostel']) ? 'Yes' : 'No', _transport(s, data.routes), if (!widget.readOnly) ...['${totalFee(s)}', '${feesPaid(s)}', '${pendingOf(s)}'],
                          ],
                        ]),
                icon: const Icon(LucideIcons.download, size: 16),
                label: const Text('Export'),
              ),
            ]),
            if (rows.isEmpty) const EmptyNote('No students match the current filters.'),
            for (final s in rows.take(400))
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AppCard(
                  padding: const EdgeInsets.all(12),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    InkWell(
                      onTap: () => _openProfile(s),
                      child: Row(children: [
                        PersonAvatar(name: '${s['name']}', studentId: pick(s, ['student_id']), gender: pick(s, ['gender']), size: 40),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                            Text('${cname('${s['class']}')} ${s['section']} · Roll ${pick(s, ['roll_no'], '—')}${widget.readOnly ? '' : ' · SATS ${pick(s, ['sats_number'], '—')}'}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                          ]),
                        ),
                        const Icon(LucideIcons.chevronRight, size: 18, color: AppColors.gray400),
                      ]),
                    ),
                    const SizedBox(height: 8),
                    Wrap(spacing: 6, runSpacing: 4, children: [
                      miniPill('${s['student_type']}' == 'New Admission' ? 'New' : 'Regular'),
                      miniPill('Hostel: ${_on(s['has_hostel']) ? 'Yes' : 'No'}'),
                      miniPill('Transport: ${_transport(s, data.routes)}'),
                    ]),
                    // fee figures are for the office only, not the teacher's list
                    if (!widget.readOnly) ...[
                    const SizedBox(height: 6),
                    Row(children: [
                      Expanded(child: Text('Total ${formatInr(totalFee(s))}   Paid ${formatInr(feesPaid(s))}', style: const TextStyle(fontSize: 12.5, color: AppColors.gray600))),
                      Text(pendingOf(s) > 0 ? 'Due ${formatInr(pendingOf(s))}' : 'Paid ✓', style: TextStyle(fontWeight: FontWeight.w800, color: pendingOf(s) > 0 ? AppColors.rose600 : AppColors.emerald600)),
                    ]),
                    ],
                    if (!widget.readOnly)
                      Wrap(alignment: WrapAlignment.end, spacing: 2, children: [
                        if (!_inactive) TextButton(onPressed: () => _setActive(s, false), child: const Text('Mark Inactive', style: TextStyle(color: Color(0xFFD97706)))),
                        if (_inactive) TextButton(onPressed: () => _setActive(s, true), child: const Text('Activate', style: TextStyle(color: AppColors.emerald700))),
                        if (_inactive) TextButton(onPressed: () => _deleteForever(s), child: const Text('Delete Permanently', style: TextStyle(color: AppColors.rose600))),
                      ]),
                  ]),
                ),
              ),
            if (rows.isNotEmpty && !widget.readOnly)
              AppCard(
                color: AppColors.gray50,
                padding: const EdgeInsets.all(12),
                child: Column(children: [
                  Row(children: [const Expanded(child: Text('Total fee', style: TextStyle(fontWeight: FontWeight.w700))), Text(formatInr(totalSum), style: const TextStyle(fontWeight: FontWeight.w900))]),
                  Row(children: [const Expanded(child: Text('Paid', style: TextStyle(fontWeight: FontWeight.w700))), Text(formatInr(paidSum), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700))]),
                  Row(children: [const Expanded(child: Text('Due', style: TextStyle(fontWeight: FontWeight.w700))), Text(formatInr(dueSum), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose600))]),
                ]),
              ),
          ]);
        },
      );
}
