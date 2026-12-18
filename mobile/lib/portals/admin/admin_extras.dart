import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../config/staff_attendance.dart';
import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../forms.dart';
import '../downloads.dart';
import '../portal_kit.dart';

/// Pick a picture from the phone and store it as the photo of a student / teacher / staff member (STU-, TCH-, STF- ids).
Future<void> pickAndUploadPersonPhoto(BuildContext context, String personId) async {
  final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
  if (x == null) return;
  final bytes = await x.readAsBytes();
  if (bytes.length > 5 * 1024 * 1024) {
    if (context.mounted) showSnack(context, 'The photo must be 5 MB or smaller', error: true);
    return;
  }
  try {
    final png = x.name.toLowerCase().endsWith('.png');
    await apiOf(context).upload('/api/people/photo/$personId', bytes, x.name, png ? 'image/png' : 'image/jpeg');
    if (context.mounted) showSnack(context, 'Photo saved');
  } catch (e) {
    if (context.mounted) showSnack(context, friendly(e), error: true);
  }
}

/// Add or remove the villages (stops) of a route.
Future<void> editRouteStops(BuildContext context, Json route) async {
  final api = apiOf(context);
  List<Json> villages;
  try {
    villages = listOf(await api.get('/api/super-admin/villages'), 'villages');
  } catch (e) {
    if (context.mounted) showSnack(context, friendly(e), error: true);
    return;
  }
  if (!context.mounted) return;
  final rid = '${route['id']}';
  final onRoute = <String>{for (final v in villages) if ('${v['route_ids'] ?? ''}'.split(',').contains(rid)) '${v['id']}'};
  String? stopError;
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (sheet) => StatefulBuilder(
      builder: (sheet, setSheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Stops of route ${route['route_no']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
            if (stopError != null) InlineError(stopError!),
            const SizedBox(height: 8),
            Flexible(
              child: ListView(shrinkWrap: true, children: [
                for (final v in villages)
                  CheckboxListTile(
                    dense: true,
                    title: Text('${v['name']}'),
                    subtitle: Text('${v['distance_km']} km'),
                    value: onRoute.contains('${v['id']}'),
                    onChanged: (on) async {
                      setSheet(() => stopError = null);
                      try {
                        if (on == true) {
                          await api.post('/api/super-admin/routes/$rid/stops', {'villageId': v['id']});
                          setSheet(() => onRoute.add('${v['id']}'));
                        } else {
                          await api.delete('/api/super-admin/routes/$rid/stops/${v['id']}');
                          setSheet(() => onRoute.remove('${v['id']}'));
                        }
                      } catch (e) {
                        if (sheet.mounted) setSheet(() => stopError = friendly(e));
                      }
                    },
                  ),
              ]),
            ),
          ]),
        ),
      ),
    ),
  );
}

class SubjectsManager extends StatefulWidget {
  const SubjectsManager({super.key});
  @override
  State<SubjectsManager> createState() => _SubjectsManagerState();
}

class _SubjectsManagerState extends State<SubjectsManager> {
  int _tick = 0;
  String? _cls;

  Future<void> _edit(Json? s, List<Json> classes) async {
    final fields = [
      FieldDef('classId', 'Class', type: FieldType.select, options: [for (final c in classes) ('${c['id']}', '${c['name']}')], required: true),
      const FieldDef('subjectName', 'Subject name', required: true),
      const FieldDef('maxMarks', 'Maximum marks', type: FieldType.number),
      const FieldDef('isGradeSubject', 'Graded subject (letter grade, no marks)', type: FieldType.toggle),
      const FieldDef('hasOral', 'Has an oral exam', type: FieldType.toggle),
    ];
    final initial = s == null
        ? {'classId': _cls, 'maxMarks': 100}
        : {'classId': s['class_id'], 'subjectName': s['subject_name'], 'maxMarks': s['max_marks'], 'isGradeSubject': s['is_grade_subject'], 'hasOral': s['has_oral']};
    final ok = await showFormSheet(context, title: s == null ? 'Add subject' : 'Edit subject', fields: fields, initial: initial, onSave: (v) async {
      await apiOf(context).post('/api/super-admin/subjects', {
        'classId': v['classId'],
        'subjectName': v['subjectName'],
        'maxMarks': v['maxMarks'] ?? 100,
        'isGradeSubject': v['isGradeSubject'] == true,
        'hasOral': v['hasOral'] == true,
      });
    });
    if (ok) setState(() => _tick++);
  }

  Future<void> _delete(Json s) async {
    if (!await confirmDialog(context, 'Delete "${s['subject_name']}" from class ${s['class_id']}?', yes: 'Delete', danger: true)) return;
    try {
      await apiOf(context).delete('/api/super-admin/subjects', {'classId': s['class_id'], 'subjectName': s['subject_name']});
      setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) => Loader<(List<Json>, List<Json>)>(
        key: ValueKey(_tick),
        load: () async => (listOf(await apiOf(context).get('/api/super-admin/subjects'), 'subjects'), listOf(await apiOf(context).get('/api/super-admin/classes'), 'classes')),
        builder: (context, d, reload) {
          final (subjects, classes) = d;
          final shown = _cls == null ? subjects : subjects.where((s) => '${s['class_id']}' == _cls).toList();
          return pageList([
            Row(children: [
              Expanded(child: DropdownField(value: _cls, hint: 'All classes', items: [for (final c in classes) ('${c['id']}', '${c['name']}')], onChanged: (v) => setState(() => _cls = v))),
              const SizedBox(width: 10),
              ElevatedButton.icon(onPressed: () => _edit(null, classes), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48), padding: const EdgeInsets.symmetric(horizontal: 14)), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add')),
            ]),
            const SizedBox(height: 10),
            for (final s in shown)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AppCard(
                  padding: const EdgeInsets.all(12),
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${s['subject_name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('Class ${s['class_id']} · ${s['is_grade_subject'] == 1 || s['is_grade_subject'] == true ? 'Grade' : 'Max ${s['max_marks']}'}${s['has_oral'] == 1 || s['has_oral'] == true ? ' · Oral' : ''}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                      ]),
                    ),
                    IconButton(icon: const Icon(LucideIcons.pencil, size: 18), onPressed: () => _edit(s, classes)),
                    IconButton(icon: const Icon(LucideIcons.trash2, size: 18, color: AppColors.rose600), onPressed: () => _delete(s)),
                  ]),
                ),
              ),
          ]);
        },
      );
}


// ---------------------------------------------------------------------------------------------------------
// CSV export and the admin's own leave
// ---------------------------------------------------------------------------------------------------------

/// Writes a CSV file and opens the phone's share sheet (save, send, open in a spreadsheet).
Future<void> shareCsv(BuildContext context, String name, List<String> headers, List<List<String>> rows) async {
  String esc(String v) => '"${v.replaceAll('"', '""')}"';
  final csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  // saved into the phone's Downloads folder (with a byte-order mark so spreadsheets read the rupee sign and Kannada)
  await saveToDownloads(context, Uint8List.fromList([0xEF, 0xBB, 0xBF, ...utf8.encode(csv)]), '$name.csv');
}

class AdminMyLeave extends StatefulWidget {
  const AdminMyLeave({super.key});
  @override
  State<AdminMyLeave> createState() => _AdminMyLeaveState();
}

class _AdminMyLeaveState extends State<AdminMyLeave> {
  String _date = '';
  String _session = 'Full Day';
  final _reason = TextEditingController();
  bool _busy = false;
  int _tick = 0;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _apply(StaffState staff) async {
    if (_date.isEmpty || _reason.text.trim().isEmpty) {
      showSnack(context, 'Fill all fields', error: true);
      return;
    }
    if (!await confirmDialog(context, 'Submit this leave application?\n\n${formatDateIn(_date)}: ${leaveSessionLabel(_session)}')) return;
    setState(() => _busy = true);
    try {
      await apiOf(context).post('/api/super-admin/leaves', {
        'applicantId': staff.info['staffDbId'],
        'applicantType': 'Staff',
        'applicantName': staff.name,
        'classSection': '',
        'leaveType': 'Casual Leave',
        'fromDate': _date,
        'toDate': _date,
        'totalDays': _session == 'Full Day' ? 1 : 0.5,
        'session': _session,
        'reason': _reason.text.trim(),
        'status': 'Pending',
      });
      _reason.clear();
      if (mounted) {
        setState(() {
          _tick++;
          _session = 'Full Day';
        });
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _withdraw(Json l) async {
    if (!await confirmDialog(context, 'Withdraw this leave application?', yes: 'Withdraw', danger: true)) return;
    try {
      await apiOf(context).delete('/api/super-admin/leaves/${l['id']}');
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final staff = context.watch<StaffState>();
    final myId = '${staff.info['staffDbId']}';
    return Loader<List<Json>>(
      key: ValueKey(_tick),
      load: () async => listOf(await apiOf(context).get('/api/super-admin/leaves'), 'leaves').where((l) => l['applicant_type'] == 'Staff' && '${l['applicant_id']}' == myId).toList(),
      builder: (context, mine, reload) => pageList([
        const FieldLabel('Leave Date *'),
        DateField(value: _date, onChanged: (v) => setState(() => _date = v)),
        const FieldLabel('Full day or half day *'),
        LeaveSessionPicker(value: _session, onChanged: (v) => setState(() => _session = v)),
        const FieldLabel('Leave Reason *'),
        TextField(controller: _reason, minLines: 3, maxLines: 5, decoration: const InputDecoration(hintText: 'Reason for leave…')),
        const SizedBox(height: 12),
        ElevatedButton(onPressed: _busy ? null : () => _apply(staff), child: Text(_busy ? 'Submitting…' : 'Submit')),
        const SizedBox(height: 18),
        const Text('My leave requests', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
        const SizedBox(height: 8),
        if (mine.isEmpty) const EmptyNote('No leave requests yet.'),
        for (final l in mine)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [Expanded(child: Text('${formatDateIn(pick(l, ['from_date']))} · ${leaveSessionLabel(pick(l, ['leave_session']))}', style: const TextStyle(fontWeight: FontWeight.w800))), Pill.leaveStatus('${l['status']}')]),
                const SizedBox(height: 6),
                Text(pick(l, ['reason'])),
                if (l['status'] == 'Pending') Align(alignment: Alignment.centerRight, child: TextButton(onPressed: () => _withdraw(l), child: const Text('Withdraw'))),
              ]),
            ),
          ),
      ]),
    );
  }
}


/// The students who use a bus route, with their van fee.
Future<void> showRouteStudents(BuildContext context, Json route) async {
  List<Json> list;
  try {
    final d = await apiOf(context).get('/api/super-admin/dashboard-stats');
    list = listOf(d, 'students').where((s) => (s['has_transport'] == 1 || s['has_transport'] == true) && '${s['transport_route_id']}' == '${route['id']}' && s['is_active'] != 0 && s['is_active'] != false).toList();
  } catch (e) {
    if (context.mounted) showSnack(context, friendly(e), error: true);
    return;
  }
  if (!context.mounted) return;
  num total = 0;
  for (final s in list) {
    total += num.tryParse('${s['van_fee']}') ?? 0;
  }
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (sheet) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Route ${route['route_no']} - ${list.length} students', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
          Text('Van fee total ${formatInr(total)}', style: const TextStyle(color: AppColors.gray500)),
          const SizedBox(height: 8),
          Flexible(
            child: ListView(shrinkWrap: true, children: [
              for (final s in list) ListTile(dense: true, title: Text('${s['name']}'), subtitle: Text('Class ${s['class']} ${s['section']} - ${s['drop_point'] ?? ''}'), trailing: Text(formatInr(num.tryParse('${s['van_fee']}') ?? 0))),
            ]),
          ),
        ]),
      ),
    ),
  );
}

bool isSuperAdminUser(BuildContext c) => c.read<StaffState>().role == StaffRole.superAdmin;
