import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../crud.dart';
import '../forms.dart';
import '../pdf_tools.dart';
import '../portal_kit.dart';
import '../validators.dart';
import 'admin_extras.dart' show pickAndUploadPersonPhoto;

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);
bool _on(dynamic v) => v == true || v == 1 || v == '1';
String _who(BuildContext c) => c.read<StaffState>().name;
bool _isSuper(BuildContext c) => c.read<StaffState>().role == StaffRole.superAdmin;

List<TextInputFormatter> _nameFilter50() => [FilteringTextInputFormatter.allow(RegExp(r'[\p{L}\p{M}0-9 ]', unicode: true)), LengthLimitingTextInputFormatter(50)];
String? _phoneCheck(String v) => RegExp(r'^\d{10}$').hasMatch(v) ? null : 'Enter a valid 10-digit phone number';

Widget _photoIcon(BuildContext context, String personId, Future<void> Function() again) => IconButton(
      tooltip: 'Upload photo',
      visualDensity: VisualDensity.compact,
      icon: const Icon(LucideIcons.camera, size: 19, color: AppColors.gray600),
      onPressed: () async {
        await pickAndUploadPersonPhoto(context, personId);
        photoVersion = DateTime.now().millisecondsSinceEpoch;
        await again();
      },
    );

Widget? _historyFooter(Json r, bool sup) {
  final hist = ((r['edit_history'] as List?) ?? []).whereType<Map>().map((h) => h.cast<String, dynamic>()).toList();
  return sup && hist.isNotEmpty ? HistoryFooter(hist) : null;
}

/// Teachers: the website's form rules, class-teacher clash check, detail view, edit history and login wording.
class AdminTeachers extends StatelessWidget {
  const AdminTeachers({super.key});

  @override
  Widget build(BuildContext context) {
    final sup = _isSuper(context);
    return Loader<(List<Json>, List<String>, List<Json>)>(
      load: () async {
        final api = apiOf(context);
        // the three lists are asked for at the same time, not one after the other
        final r = await Future.wait([api.get('/api/super-admin/subjects'), api.get('/api/super-admin/teachers'), api.get('/api/super-admin/classes')]);
        final subs = listOf(r[0], 'subjects').map((s) => '${s['subject_name']}').toSet().toList()..sort();
        return (listOf(r[2], 'classes'), subs, listOf(r[1], 'teachers'));
      },
      builder: (context, d, reload) {
        final (classes, subjects, teachers) = d;
        final fields = [
          FieldDef('name', 'Full Name', required: true, filter: _nameFilter50()),
          FieldDef('subjects', 'Subjects', type: FieldType.multi, options: [for (final s in subjects) (s, s)]),
          FieldDef('classes', 'Classes taught', type: FieldType.multi, options: [for (final c in classes) ('${c['id']}', '${c['name']}')]),
          FieldDef('classTeacherFor', 'Class teacher of (class and section)', type: FieldType.multi, options: [
            for (final c in classes) for (final sec in ((c['sections'] as List?) ?? [])) ('${c['id']}|$sec', '${c['name']} $sec'),
          ]),
          FieldDef('qualification', 'Qualification', required: true, filter: [FilteringTextInputFormatter.allow(RegExp(r'[\p{L}\p{M}0-9 .&-]', unicode: true)), LengthLimitingTextInputFormatter(50)]),
          FieldDef('experience', 'Experience (years)', type: FieldType.number, required: true, filter: digitsMax(3), check: (v) => (int.tryParse(v) ?? -1) >= 0 && (int.tryParse(v) ?? 101) <= 100 ? null : 'Experience must be between 0 and 100 years'),
          FieldDef('phone', 'Phone', type: FieldType.phone, required: true, check: _phoneCheck),
          FieldDef('email', 'E-mail', type: FieldType.email, check: emailOk),
          const FieldDef('joiningDate', 'Joining date', type: FieldType.date, required: true),
          if (sup) FieldDef('salary', 'Monthly salary', type: FieldType.number, required: true, filter: moneyDigits(), check: (v) => (num.tryParse(v) ?? 0) > 0 ? null : 'Required'),
          const FieldDef('address', 'Address', type: FieldType.multiline, required: true, maxLength: 250),
        ];
        return CrudScreen(
          canCreate: sup, // an accountant cannot add teachers
          newInitial: {'experience': '0', 'joiningDate': todayIso()},
          listPath: '/api/super-admin/teachers',
          listKey: 'teachers',
          title: (r) => '${r['name']}',
          subtitle: (r) {
            final classesText = ((r['classes'] as List?) ?? []).isEmpty ? '—' : (r['classes'] as List).join(', ');
            final added = '${r['created_at'] ?? ''}'.split('T').first;
            return '${pick(r, ['teacher_id'])} · ${pick(r, ['subject'])}\nExperience ${pick(r, ['experience'], '0')} yrs · ${pick(r, ['qualification'])}\n${pick(r, ['phone'])} · Classes $classesText'
                '${sup ? '\nMonthly salary ${formatInr(_n(r['salary']))}' : ''}\nAdded: ${added.isEmpty ? '—' : added}';
          },
          details: (r) {
            final cls = ((r['classes'] as List?) ?? []).isEmpty ? '—' : (r['classes'] as List).join(', ');
            final added = '${r['created_at'] ?? ''}'.split('T').first;
            return [
              ('Teacher ID', pick(r, ['teacher_id'])),
              ('Phone', pick(r, ['phone'])),
              ('Subjects', pick(r, ['subject'])),
              ('Experience', '${pick(r, ['experience'], '0')} yrs'),
              ('Qualification', pick(r, ['qualification'])),
              ('Classes', cls),
              if (sup) ('Monthly salary', formatInr(_n(r['salary']))),
              ('Added', added.isEmpty ? '—' : formatDateIn(added)),
            ];
          },
          fields: fields,
          createPath: '/api/super-admin/teachers',
          itemPath: (r) => '/api/super-admin/teachers/${r['id']}',
          canDelete: sup,
          deleteMessage: (r) => 'Delete this teacher?',
          leading: (r) => PersonAvatar(name: '${r['name']}', studentId: pick(r, ['teacher_id']), gender: '', size: 52),
          validate: (v, old) {
            if (((v['subjects'] as List?) ?? []).isEmpty) return 'Select at least one subject.';
            final mine = ((v['classTeacherFor'] as List?) ?? []).map((e) => '$e').toSet();
            final clash = teachers.any((t) => t['id'] != old?['id'] && ((t['class_teacher_for'] as List?) ?? []).whereType<Map>().any((x) => mine.contains('${x['classId']}|${x['section']}')));
            return clash ? 'Please change class, this class is already assigned to some teacher as class teacher.' : null;
          },
          confirmSave: (v, old) => old == null ? 'Add new teacher "${v['name']}"?' : 'Save changes to ${old['name']}?',
          onOpen: (context, r, again) => _showTeacher(context, r, sup),
          toInitial: (r) => {
            ...snakeToCamel(r),
            'subjects': ((r['subjects'] as List?)?.isNotEmpty ?? false) ? r['subjects'] : '${r['subject'] ?? ''}'.split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toList(),
            'classes': r['classes'],
            'classTeacherFor': [for (final x in ((r['class_teacher_for'] as List?) ?? []).whereType<Map>()) '${x['classId']}|${x['section']}'],
          },
          toBody: (v, old) {
            final ch = <String>[];
            if (old != null) {
              if ('${v['name']}' != '${old['name']}') ch.add('Name: "${old['name']}" → "${v['name']}"');
              final subj = (v['subjects'] as List).join(', ');
              if (subj != '${old['subject']}') ch.add('Subject: "${old['subject']}" → "$subj"');
              if (sup && _n(v['salary']) != _n(old['salary'])) ch.add('Salary: ${formatInr(_n(old['salary']))} → ${formatInr(_n(v['salary']))}');
            }
            return {
              ...v,
              'subject': (v['subjects'] as List).join(', '),
              'classTeacherFor': [for (final x in (v['classTeacherFor'] as List? ?? [])) {'classId': '$x'.split('|').first, 'section': '$x'.split('|').last}],
              'editedBy': _who(context),
              'createdBy': _who(context),
              if (old != null) 'changes': ch.isEmpty ? 'Updated' : ch.join('; '),
            };
          },
          // photo and password are small icons beside Edit / Delete; the edit history is a collapsed line at the bottom of the card
          iconActions: (context, r, again) {
            final has = _on(r['has_login']);
            return [
              _photoIcon(context, '${r['teacher_id']}', again),
              IconButton(
                tooltip: has ? 'Reset Password' : 'Generate Password',
                visualDensity: VisualDensity.compact,
                icon: const Icon(LucideIcons.keyRound, size: 19, color: AppColors.gray600),
                onPressed: () async {
                  final msg = has ? "Reset ${r['name']}'s password? Their current password will stop working immediately." : 'Generate a login password for ${r['name']}?';
                  if (!await confirmDialog(context, msg, yes: has ? 'Reset' : 'Generate', danger: has)) return;
                  try {
                    final res = await apiOf(context).post('/api/super-admin/teachers/${r['id']}/password') as Map;
                    if (context.mounted) {
                      await showCredentials(context, 'Teacher', res['username'], res['password']);
                      await again();
                    }
                  } catch (e) {
                    if (context.mounted) showSnack(context, friendly(e), error: true);
                  }
                },
              ),
            ];
          },
          footer: (context, r) => _historyFooter(r, sup),
        );
      },
    );
  }

  /// The teacher's service / experience letter (super admin only). The details the teacher record does not hold are asked here,
  /// prefilled; the server draws the letter and the phone previews it (Download / share from the preview).
  Future<void> _serviceLetter(BuildContext context, Json r) async {
    final joined = '${r['joining_date'] ?? ''}'.split('T').first;
    Json? picked;
    final ok = await showFormSheet(
      context,
      title: 'Service / Experience Letter',
      initial: {
        'startDate': joined,
        'endDate': '',
        'designation': '',
        'pronoun': 'they',
        'signatoryName': '',
        'signatoryTitle': 'Headmaster/Secretary',
        'issueDate': todayIso(),
        'includeClasses': 'yes',
      },
      fields: const [
        FieldDef('startDate', 'Employment start date', type: FieldType.date),
        FieldDef('endDate', 'Employment end date (empty = still working, "till date")', type: FieldType.date),
        FieldDef('designation', 'Designation (optional)', maxLength: 60),
        FieldDef('pronoun', 'Refer to the teacher as', type: FieldType.select, options: [('they', 'They / their'), ('he', 'He / his'), ('she', 'She / her')]),
        FieldDef('includeClasses', 'Mention the classes taught', type: FieldType.select, options: [('yes', 'Yes'), ('no', 'No')]),
        FieldDef('signatoryName', 'Signed by (name)', maxLength: 80),
        FieldDef('signatoryTitle', 'Signed by (title)', maxLength: 60),
        FieldDef('issueDate', 'Date of the letter', type: FieldType.date),
      ],
      saveLabel: 'Preview',
      onSave: (v) async => picked = v,
    );
    final v = picked;
    if (!ok || v == null || !context.mounted) return;
    String g(String k) => '${v[k] ?? ''}'.trim();
    final extra = {
      'startDate': g('startDate'), 'endDate': g('endDate'), 'designation': g('designation'), 'pronoun': g('pronoun'),
      'includeClasses': g('includeClasses') != 'no', 'signatoryName': g('signatoryName'), 'signatoryTitle': g('signatoryTitle'), 'issueDate': g('issueDate'),
    };
    await previewPdf(context, '/api/pdf/teacher-experience-letter?teacherId=${r['id']}&extra=${Uri.encodeComponent(jsonEncode(extra))}',
        'Service_Letter_${safeName('${r['name']}')}.pdf', title: 'Service / Experience Letter');
  }

  void _showTeacher(BuildContext context, Json r, bool sup) {
    Widget kv(String k, String v) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 110, child: Text(k, style: const TextStyle(color: AppColors.gray500, fontSize: 12.5))),
            Expanded(child: Text(v.isEmpty ? '—' : v, style: const TextStyle(fontWeight: FontWeight.w700))),
          ]),
        );
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              PersonAvatar(name: '${r['name']}', studentId: pick(r, ['teacher_id']), gender: '', size: 52),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${r['name']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)), Text(pick(r, ['teacher_id']), style: const TextStyle(color: AppColors.teal700, fontWeight: FontWeight.w700))])),
            ]),
            const SizedBox(height: 10),
            kv('Subject', pick(r, ['subject'])),
            kv('Qualification', pick(r, ['qualification'])),
            kv('Experience', '${pick(r, ['experience'], '0')} yrs'),
            kv('Phone', pick(r, ['phone'])),
            kv('E-mail', pick(r, ['email'])),
            kv('Joining date', '${r['joining_date'] ?? ''}'.split('T').first),
            kv('Classes', ((r['classes'] as List?) ?? []).join(', ')),
            kv('Class teacher of', ((r['class_teacher_for'] as List?) ?? []).whereType<Map>().map((x) => '${x['classId']} ${x['section']}').join(', ')),
            if (sup) kv('Monthly salary', formatInr(_n(r['salary']))),
            kv('Address', pick(r, ['address'])),
            kv('Login', _on(r['has_login']) ? 'Has a login' : 'No login yet'),
            if (sup) ...[
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.of(sheet).pop();
                  _serviceLetter(context, r);
                },
                icon: const Icon(LucideIcons.fileText, size: 16),
                label: const Text('Service / Experience Letter'),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}

/// Staff: role filter, the website's field rules, history and the accountant login.
class AdminStaffs extends StatefulWidget {
  const AdminStaffs({super.key});
  @override
  State<AdminStaffs> createState() => _AdminStaffsState();
}

class _AdminStaffsState extends State<AdminStaffs> {
  String _role = 'All';

  @override
  Widget build(BuildContext context) {
    final sup = _isSuper(context);
    return Loader<List<String>>(
      load: () async => (((await apiOf(context).get('/api/super-admin/staff-roles')) as Map)['staffRoles'] as List? ?? []).map((e) => '$e').toList(),
      builder: (context, roles, reload) {
        final fields = [
          FieldDef('name', 'Full Name', required: true, filter: _nameFilter50()),
          FieldDef('role', 'Role', type: FieldType.select, options: [for (final r in roles) (r, r)], required: true),
          FieldDef('phone', 'Phone', type: FieldType.phone, required: true, check: _phoneCheck),
          FieldDef('email', 'E-mail', type: FieldType.email, check: emailOk),
          const FieldDef('joiningDate', 'Joining date', type: FieldType.date, required: true),
          if (sup) FieldDef('salary', 'Monthly salary', type: FieldType.number, required: true, filter: moneyDigits(), check: (v) => (num.tryParse(v) ?? 0) > 0 ? null : 'Salary must be greater than 0'),
          const FieldDef('address', 'Address', type: FieldType.multiline, required: true, maxLength: 250),
        ];
        return Column(children: [
          Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: DropdownField(value: _role, items: [('All', 'All Roles'), for (final r in roles) (r, r)], onChanged: (v) => setState(() => _role = v ?? 'All'))),
          Expanded(
            child: CrudScreen(
              key: ValueKey(_role),
              canCreate: sup, // an accountant cannot add staff; he sees and edits only his own record (the server limits the list and the fields)
              newInitial: {'joiningDate': todayIso(), if (roles.isNotEmpty) 'role': roles.first},
              listPath: '/api/super-admin/staff',
              listKey: 'staffs',
              filter: (r) => _role == 'All' || '${r['role']}' == _role,
              title: (r) => '${r['name']}',
              subtitle: (r) => '${pick(r, ['staff_id'])} · ${pick(r, ['phone'])}${pick(r, ['assigned_to']).isEmpty ? '' : '\nAssigned: ${pick(r, ['assigned_to'])}'}',
              badge: (r) => pick(r, ['role']),
              details: (r) => [
                ('Staff ID', pick(r, ['staff_id'])),
                ('Phone', pick(r, ['phone'])),
                ('E-mail', pick(r, ['email'])),
                ('Assigned to', pick(r, ['assigned_to'])),
                if (sup) ('Monthly salary', formatInr(_n(r['salary']))),
                ('Joined', pick(r, ['joining_date']).isEmpty ? '' : formatDateIn(pick(r, ['joining_date']).split('T').first)),
              ],
              fields: fields,
              createPath: '/api/super-admin/staff',
              itemPath: (r) => '/api/super-admin/staff/${r['id']}',
              canDelete: sup,
              deleteMessage: (r) => 'Delete this staff member?',
              leading: (r) => PersonAvatar(name: '${r['name']}', studentId: pick(r, ['staff_id']), gender: '', size: 52),
              confirmSave: (v, old) => old == null ? 'Add new staff member "${v['name']}"?' : 'Save changes to ${old['name']}?',
              toBody: (v, old) => {...v, 'editedBy': _who(context), 'createdBy': _who(context), if (old != null) 'changes': 'Updated'},
              iconActions: (context, r, again) => [
                _photoIcon(context, '${r['staff_id']}', again),
                if (sup && r['role'] == 'Accountant')
                  IconButton(
                    tooltip: 'Generate Password',
                    visualDensity: VisualDensity.compact,
                    icon: const Icon(LucideIcons.keyRound, size: 19, color: AppColors.gray600),
                    onPressed: () async {
                      if (!await confirmDialog(context, 'Create or reset the login for ${r['name']}?', yes: 'Continue')) return;
                      try {
                        final res = await apiOf(context).post('/api/super-admin/staff/${r['id']}/password') as Map;
                        if (context.mounted) await showCredentials(context, 'Admin', res['username'], res['password']);
                      } catch (e) {
                        if (context.mounted) showSnack(context, friendly(e), error: true);
                      }
                    },
                  ),
              ],
              footer: (context, r) => _historyFooter(r, sup),
            ),
          ),
        ]);
      },
    );
  }
}
