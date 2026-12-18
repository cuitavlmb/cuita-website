import '../../config/staff_attendance.dart';
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/upcoming_exams.dart';
import '../../media/media_net.dart';
import '../../media/media_widgets.dart';
import '../admin/admin_extras.dart' show shareCsv;
import '../portal_kit.dart';
import '../admin/events.dart' show UpcomingEventsCard;
import '../content/content_screens.dart' show pickAndUpload;

// ---------------------------------------------------------------------------------------------------------
// Data shared by the teacher screens
// ---------------------------------------------------------------------------------------------------------

class TeacherInfo {
  final List<String> classIds; // classes the teacher teaches (subject or class teacher)
  final List<Json> classes; // all classes: {id, name, sections}
  final List<Json> homeroom; // [{classId, section}] the teacher is class teacher of
  TeacherInfo(this.classIds, this.classes, this.homeroom);

  String className(String id) => pick(classes.firstWhere((c) => '${c['id']}' == id, orElse: () => {}), ['name'], id);
  List<String> sectionsOf(String id) {
    final c = classes.firstWhere((c) => '${c['id']}' == id, orElse: () => {});
    final s = c['sections'];
    return s is List ? s.map((e) => '$e').toList() : <String>[];
  }
}

Future<TeacherInfo> loadTeacherInfo(BuildContext context) async {
  final api = apiOf(context);
  final results = await Future.wait([
    api.get('/api/teacher/students'),
    api.get('/api/super-admin/classes'),
    api.get('/api/teacher/me'),
  ]);
  final assigned = ((results[0] as Map)['assignedClasses'] as List? ?? []).map((e) => '$e').toList();
  final me = (results[2] as Map)['teacher'];
  final hr = me is Map && me['class_teacher_for'] is List
      ? (me['class_teacher_for'] as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList()
      : <Json>[];
  return TeacherInfo(assigned, listOf(results[1], 'classes'), hr);
}

/// For the office roles: every class, no teacher restriction.
Future<TeacherInfo> loadAdminInfo(BuildContext context) async {
  final classes = listOf(await apiOf(context).get('/api/super-admin/classes'), 'classes');
  return TeacherInfo(classes.map((c) => '${c['id']}').toList(), classes, []);
}

Future<List<Json>> adminStudents(BuildContext context, String cls, String section) async {
  final d = await apiOf(context).get('/api/super-admin/dashboard-stats');
  return listOf(d, 'students')
      .where((s) => '${s['class']}' == cls && '${s['section']}' == section && s['is_active'] != 0 && s['is_active'] != false)
      .toList();
}

Future<List<Json>> teacherStudents(BuildContext context, {String? cls, String? section}) async {
  final q = <String>[if (cls != null) 'class=${Uri.encodeComponent(cls)}', if (section != null) 'section=${Uri.encodeComponent(section)}'];
  final body = await apiOf(context).get('/api/teacher/students${q.isEmpty ? '' : '?${q.join('&')}'}');
  return listOf(body, 'students');
}

/// Class + section pickers over the classes the teacher teaches.
class ClassSectionPicker extends StatelessWidget {
  final TeacherInfo info;
  final String? cls;
  final String? section;
  final void Function(String? cls, String? section) onChanged;
  const ClassSectionPicker({super.key, required this.info, required this.cls, required this.section, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final sections = cls == null ? <String>[] : info.sectionsOf(cls!);
    return Row(children: [
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const FieldLabel('Class'),
          DropdownField(
            value: cls,
            hint: 'Class',
            items: [for (final c in info.classIds) (c, info.className(c))],
            onChanged: (v) => onChanged(v, null),
          ),
        ]),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const FieldLabel('Section'),
          DropdownField(
            value: section,
            hint: 'Section',
            items: [for (final s in sections) (s, s)],
            onChanged: (v) => onChanged(cls, v),
          ),
        ]),
      ),
    ]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------------------------------------

class TeacherHome extends StatelessWidget {
  const TeacherHome({super.key});

  Widget _card(IconData icon, String label, String value, Color bg, Color fg) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: AppColors.gray100)),
        child: Row(children: [
          Container(width: 40, height: 40, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)), child: Icon(icon, size: 20, color: fg)),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label.toUpperCase(), style: const TextStyle(color: AppColors.gray400, fontSize: 11, fontWeight: FontWeight.w700)), Text(value.isEmpty ? '—' : value, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14), maxLines: 2, overflow: TextOverflow.ellipsis)])),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final staff = context.watch<StaffState>();
    return Loader<(TeacherInfo, List<Json>, Json?)>(
      load: () async {
        // the three requests go out at the same time
        final r = await Future.wait([loadTeacherInfo(context), teacherStudents(context), apiOf(context).get('/api/super-admin/dashboard-stats')]);
        final info = r[0] as TeacherInfo;
        final students = r[1] as List<Json>;
        final stats = r[2];
        final me = listOf(stats, 'teachers').where((t) => '${t['id']}' == '${staff.info['teacherDbId']}').firstOrNull;
        return (info, students, me);
      },
      builder: (context, d, reload) {
        final (info, students, me) = d;
        String f(String k) => pick(me ?? {}, [k]);
        final subject = f('subject').isEmpty ? pick(staff.info, ['subject']) : f('subject');
        final school = f('school').isEmpty ? pick(staff.info, ['school']) : f('school');
        final empId = f('teacher_id').isEmpty ? pick(staff.info, ['teacherId']) : f('teacher_id');
        final exp = f('experience');
        final joined = f('joining_date').split('T').first;
        return pageList([
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0D9488), Color(0xFF0E7490)]), borderRadius: BorderRadius.circular(20)),
            child: Row(children: [
              PersonAvatar(name: staff.name, studentId: empId, gender: '', size: 56),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Welcome, ${staff.name}', style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w900), maxLines: 1, overflow: TextOverflow.ellipsis),
                  Text('$subject Teacher · $school', style: const TextStyle(color: Color(0xFFCCFBF1), fontSize: 13)),
                  Text('Employee ID: $empId', style: const TextStyle(color: Color(0xFF99F6E4), fontSize: 12)),
                ]),
              ),
            ]),
          ),
          const UpcomingEventsCard(),
          const SizedBox(height: 18),
          const Text('ACADEMIC INFO', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.gray700)),
          const SizedBox(height: 8),
          _card(LucideIcons.bookOpen, 'Subject', subject, const Color(0xFFCCFBF1), const Color(0xFF0F766E)),
          const SizedBox(height: 8),
          _card(LucideIcons.award, 'Qualification', f('qualification'), const Color(0xFFE0E7FF), const Color(0xFF4338CA)),
          const SizedBox(height: 8),
          _card(LucideIcons.briefcase, 'Experience', exp.isEmpty ? '' : '$exp years', const Color(0xFFFEF3C7), const Color(0xFFB45309)),
          const SizedBox(height: 8),
          _card(LucideIcons.calendar, 'Joining Date', joined, const Color(0xFFFFE4E6), const Color(0xFFBE123C)),
          const SizedBox(height: 18),
          const Text('CONTACT', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.gray700)),
          const SizedBox(height: 8),
          _card(LucideIcons.phone, 'Phone', f('phone'), const Color(0xFFD1FAE5), const Color(0xFF047857)),
          const SizedBox(height: 8),
          _card(LucideIcons.mail, 'Email', f('email'), const Color(0xFFDBEAFE), const Color(0xFF1D4ED8)),
          const SizedBox(height: 8),
          _card(LucideIcons.mapPin, 'Address', f('address'), const Color(0xFFEDE9FE), const Color(0xFF6D28D9)),
          const SizedBox(height: 18),
          const Text('CLASSES ASSIGNED', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5, color: AppColors.gray700)),
          const SizedBox(height: 8),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (info.classIds.isEmpty)
                const Text('No classes assigned yet. Contact your Super Admin.', style: TextStyle(color: AppColors.gray400))
              else
                Wrap(spacing: 8, runSpacing: 8, children: [for (final c in info.classIds) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: AppColors.teal50, borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFF99F6E4))), child: Text('Class ${info.className(c)}', style: const TextStyle(color: AppColors.teal700, fontWeight: FontWeight.w700)))]),
              if (info.homeroom.isNotEmpty) ...[
                const Divider(height: 22),
                const Text('Class Teacher For:', style: TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w700, fontSize: 12)),
                const SizedBox(height: 6),
                Wrap(spacing: 8, runSpacing: 8, children: [for (final h in info.homeroom) Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6), decoration: BoxDecoration(color: AppColors.rose50, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.rose100)), child: Text('Class ${info.className('${h['classId']}')} - ${h['section']}', style: const TextStyle(color: AppColors.rose700, fontWeight: FontWeight.w700)))]),
              ],
              const Divider(height: 22),
              Row(children: [const Icon(LucideIcons.users, size: 16, color: AppColors.gray500), const SizedBox(width: 8), Expanded(child: Text('${students.length} student${students.length == 1 ? '' : 's'} across your assigned classes', style: const TextStyle(color: AppColors.gray500)))]),
            ]),
          ),
        ]);
      },
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------------------------------------

class TeacherStudents extends StatefulWidget {
  const TeacherStudents({super.key});
  @override
  State<TeacherStudents> createState() => _TeacherStudentsState();
}

class _TeacherStudentsState extends State<TeacherStudents> {
  String? _cls;
  String? _section;
  String _q = '';

  Future<void> _resetParent(Json s) async {
    if (!await confirmDialog(context, 'Reset the parent login for ${s['name']}? The old password stops working at once.', yes: 'Reset', danger: true)) return;
    try {
      final r = await apiOf(context).post('/api/super-admin/students/${s['id']}/password') as Map;
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (_) => AlertDialog(
          title: const Text('Parent login'),
          content: SelectableText('Username: ${r['username']}\nPassword: ${r['password']}\n\nGive this to the parent. It is shown only once.'),
          actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Done'))],
        ),
      );
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  void _open(Json s) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
        builder: (_) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                PersonAvatar(name: '${s['name']}', studentId: pick(s, ['student_id']), gender: pick(s, ['gender']), size: 52),
                const SizedBox(width: 12),
                Expanded(child: Text('${s['name']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
              ]),
              const SizedBox(height: 14),
              InfoGrid([
                InfoCell.text('Class', '${s['class']} ${s['section']}'),
                InfoCell.text('Roll no', pick(s, ['roll_no'], '—')),
                InfoCell.text('Father', pick(s, ['father_name'], '—')),
                InfoCell.text('Mother', pick(s, ['mother_name'], '—')),
              ]),
              const SizedBox(height: 12),
              if (pick(s, ['father_phone']).isNotEmpty)
                OutlinedButton.icon(
                  onPressed: () => launchUrl(Uri.parse('tel:${s['father_phone']}')),
                  icon: const Icon(LucideIcons.phone, size: 16),
                  label: Text('Call ${s['father_phone']}'),
                ),
              OutlinedButton.icon(
                onPressed: () {
                  Navigator.pop(context);
                  _resetParent(s);
                },
                icon: const Icon(LucideIcons.keyRound, size: 16),
                label: const Text('Reset parent login'),
              ),
            ]),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) => Loader<(TeacherInfo, List<Json>)>(
        load: () async => (await loadTeacherInfo(context), await teacherStudents(context)),
        builder: (context, d, reload) {
          final (info, all) = d;
          final q = _q.trim().toLowerCase();
          final rows = all.where((s) {
            if (_cls != null && '${s['class']}' != _cls) return false;
            if (_section != null && '${s['section']}' != _section) return false;
            return q.isEmpty || '${s['name']}'.toLowerCase().contains(q) || '${s['roll_no']}'.toLowerCase().contains(q);
          }).toList();
          return pageList([
            ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) => setState(() {
                  _cls = c;
                  _section = s;
                })),
            const SizedBox(height: 10),
            SearchBox(value: _q, hint: 'Search name or roll no', onChanged: (v) => setState(() => _q = v)),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: Text('${rows.length} students', style: const TextStyle(color: AppColors.gray500, fontSize: 12))),
              TextButton.icon(onPressed: () => shareCsv(context, 'Students', ['Name', 'Class', 'Section', 'Roll No', 'Father', 'Father phone'], [for (final s in rows) ['${s['name']}', info.className('${s['class']}'), '${s['section'] ?? ''}', '${s['roll_no'] ?? ''}', '${s['father_name'] ?? ''}', '${s['father_phone'] ?? ''}']]), icon: const Icon(LucideIcons.download, size: 16), label: const Text('Export')),
            ]),
            const SizedBox(height: 6),
            if (info.classIds.isEmpty) const NoticeBox('No classes assigned yet.'),
            for (final s in rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AppCard(
                  padding: const EdgeInsets.all(12),
                  child: InkWell(
                    onTap: () => _open(s),
                    child: Row(children: [
                      PersonAvatar(name: '${s['name']}', studentId: pick(s, ['student_id']), gender: pick(s, ['gender']), size: 40),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                          Text('${info.className('${s['class']}')} ${s['section']} · Roll ${pick(s, ['roll_no'], '—')}',
                              style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                        ]),
                      ),
                      const Icon(LucideIcons.chevronRight, size: 18, color: AppColors.gray400),
                    ]),
                  ),
                ),
              ),
          ]);
        },
      );
}

// ---------------------------------------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------------------------------------

const _statuses = ['Present', 'Absent', 'Late', 'Half Day', 'Leave', 'Holiday'];

class TeacherAttendance extends StatefulWidget {
  final bool admin; // the office uses the same sheet for every class
  const TeacherAttendance({super.key, this.admin = false});
  @override
  State<TeacherAttendance> createState() => _TeacherAttendanceState();
}

class _TeacherAttendanceState extends State<TeacherAttendance> {
  TeacherInfo? _info;
  Object? _error;
  String? _cls;
  String? _section;
  String _date = todayIso();
  List<Json> _students = [];
  final Map<String, String> _marks = {}; // student id -> status
  bool _saved = false; // already saved for this date (locked until "Edit")
  bool _editing = false;
  bool _loadingSheet = false;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    (widget.admin ? loadAdminInfo(context) : loadTeacherInfo(context)).then((i) {
      if (mounted) setState(() => _info = i);
    }).catchError((e) {
      if (mounted) setState(() => _error = e);
    });
  }

  Future<void> _loadSheet() async {
    if (_cls == null || _section == null) return;
    setState(() => _loadingSheet = true);
    try {
      final students = widget.admin ? await adminStudents(context, _cls!, _section!) : await teacherStudents(context, cls: _cls, section: _section);
      final rec = listOf(
          await apiOf(context).get('/api/super-admin/attendance?class=${Uri.encodeComponent(_cls!)}&section=${Uri.encodeComponent(_section!)}&date=$_date'),
          'records');
      _marks.clear();
      for (final s in students) {
        _marks['${s['id']}'] = 'Present';
      }
      _saved = rec.isNotEmpty;
      if (rec.isNotEmpty) {
        for (final e in (rec.first['entries'] as List? ?? []).whereType<Map>()) {
          _marks['${e['studentId']}'] = '${e['status']}';
        }
      }
      _editing = false;
      if (mounted) setState(() => _students = students);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _loadingSheet = false);
    }
  }

  Future<void> _save() async {
    if (!await confirmDialog(context, 'Save attendance for ${formatDateIn(_date)}?')) return;
    setState(() => _saving = true);
    try {
      await apiOf(context).post('/api/super-admin/attendance', {
        'classId': _cls,
        'section': _section,
        'date': _date,
        'markedBy': context.read<StaffState>().name,
        'entries': [for (final s in _students) {'studentId': s['id'], 'status': _marks['${s['id']}'] ?? 'Present'}],
      });
      if (mounted) {
        showSnack(context, 'Attendance saved');
        await _loadSheet();
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: ErrorRetry(error: _error!, onRetry: () => setState(() => _error = null)));
    final info = _info;
    if (info == null) return const Center(child: LoadingView('Loading…'));
    final locked = _saved && !_editing;
    final counts = <String, int>{};
    for (final v in _marks.values) {
      counts[v] = (counts[v] ?? 0) + 1;
    }
    return pageList([
      const FieldLabel('Date'),
      DateField(value: _date, onChanged: (v) {
        setState(() => _date = v);
        _loadSheet();
      }),
      ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) {
        setState(() {
          _cls = c;
          _section = s;
          _students = [];
        });
        _loadSheet();
      }),
      const SizedBox(height: 14),
      if (_loadingSheet) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (!_loadingSheet && _cls != null && _section != null && _students.isEmpty) const EmptyNote('No students in this class and section.'),
      if (!_loadingSheet && _students.isNotEmpty) ...[
        if (locked)
          AppCard(
            color: const Color(0xFFFFFBEB),
            borderColor: const Color(0xFFFDE68A),
            child: Row(children: [
              const Icon(LucideIcons.lock, size: 18, color: Color(0xFFB45309)),
              const SizedBox(width: 10),
              const Expanded(child: Text('Attendance for this date is already saved.', style: TextStyle(color: Color(0xFF92400E)))),
              TextButton(onPressed: () => setState(() => _editing = true), child: const Text('Edit')),
            ]),
          )
        else
          Row(children: [
            Expanded(child: Text(_saved ? 'Editing saved attendance' : 'Mark attendance', style: const TextStyle(fontWeight: FontWeight.w800))),
            TextButton(
              onPressed: () => setState(() {
                for (final s in _students) {
                  _marks['${s['id']}'] = 'Present';
                }
              }),
              child: const Text('All present'),
            ),
          ]),
        const SizedBox(height: 6),
        Wrap(spacing: 8, runSpacing: 6, children: [for (final e in counts.entries) miniPill('${e.key}: ${e.value}')]),
        const SizedBox(height: 10),
        for (final s in _students)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${pick(s, ['roll_no'], '–')}. ${s['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  for (final st in _statuses)
                    ChoiceChip(
                      label: Text(st, style: const TextStyle(fontSize: 12)),
                      selected: _marks['${s['id']}'] == st,
                      onSelected: locked ? null : (_) => setState(() => _marks['${s['id']}'] = st),
                    ),
                ]),
              ]),
            ),
          ),
        if (!locked) ...[
          const SizedBox(height: 8),
          ElevatedButton(
            onPressed: _saving ? null : _save,
            child: _saving ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)) : const Text('Save Attendance'),
          ),
        ],
      ],
    ]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Home Work
// ---------------------------------------------------------------------------------------------------------

class TeacherHomework extends StatefulWidget {
  const TeacherHomework({super.key});
  @override
  State<TeacherHomework> createState() => _TeacherHomeworkState();
}

class _TeacherHomeworkState extends State<TeacherHomework> {
  TeacherInfo? _info;
  List<Json> _subjects = [];
  Object? _error;
  String? _cls;
  String? _section;
  String _date = todayIso();
  String? _subject;
  Map<String, String> _assigned = {}; // subject -> saved content for this class, section and day
  Map<String, String> _assignedImg = {}; // subject -> saved photo
  String? _photo; // photo of the subject being edited
  MediaItem? _video, _audio; // video and voice note of the subject being edited
  Map<String, (MediaItem?, MediaItem?)> _assignedMedia = {}; // subject -> saved (video, voice note)
  bool _uploading = false;
  final Set<String> _mediaBusy = {}; // 'video' / 'audio' while recording or uploading: Save waits for them
  final _content = TextEditingController();
  bool _busy = false, _loading = false;
  ({bool ok, String text})? _toast;

  @override
  void initState() {
    super.initState();
    Future.wait([loadTeacherInfo(context), apiOf(context).get('/api/super-admin/subjects')]).then((r) {
      if (mounted) {
        setState(() {
          _info = r[0] as TeacherInfo;
          _subjects = listOf(r[1], 'subjects');
        });
      }
    }).catchError((e) {
      if (mounted) setState(() => _error = e);
    });
  }

  @override
  void dispose() {
    _content.dispose();
    super.dispose();
  }

  void _toastNow(bool ok, String text) {
    setState(() => _toast = (ok: ok, text: text));
    Future.delayed(const Duration(seconds: 3), () {
      if (mounted) setState(() => _toast = null);
    });
  }

  bool get _ready => _cls != null && _section != null && _date.isNotEmpty;

  // a different class, section or day starts the editor afresh
  void _resetEditor() {
    _subject = null;
    _photo = null;
    _video = null;
    _audio = null;
    _content.clear();
  }

  Future<void> _loadAssigned() async {
    if (!_ready) {
      setState(() => _assigned = {});
      return;
    }
    setState(() => _loading = true);
    try {
      final r = await apiOf(context).get('/api/teacher/homework?class=${Uri.encodeComponent(_cls!)}&section=${Uri.encodeComponent(_section!)}&date=$_date');
      if (mounted) {
        setState(() {
          _assigned = {for (final h in listOf(r, 'homework')) '${h['subject']}': '${h['content']}'};
          _assignedImg = {for (final h in listOf(r, 'homework')) if ('${h['image'] ?? ''}'.isNotEmpty) '${h['subject']}': '${h['image']}'};
          _assignedMedia = {for (final h in listOf(r, 'homework')) '${h['subject']}': (MediaItem.fromJson(h['video']), MediaItem.fromJson(h['audio']))};
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _assigned = {});
        _toastNow(false, friendly(e));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    final text = _content.text.trim();
    if (_subject == null) return;
    if (_mediaBusy.isNotEmpty) return _toastNow(false, 'Wait for the voice note / video to finish uploading.');
    if (text.isEmpty) return _toastNow(false, 'Enter the homework content.');
    setState(() => _busy = true);
    try {
      await apiOf(context).post('/api/teacher/homework', {'date': _date, 'classId': _cls, 'section': _section, 'subject': _subject, 'content': text, 'image': _photo, 'videoId': _video?.id, 'audioId': _audio?.id});
      if (mounted) {
        setState(() {
          _assigned = {..._assigned, _subject!: text};
          _assignedImg = {..._assignedImg}..remove(_subject);
          if (_photo != null) _assignedImg[_subject!] = _photo!;
          _assignedMedia = {..._assignedMedia, _subject!: (_video, _audio)};
        });
        _toastNow(true, 'Homework saved for $_subject.');
      }
    } catch (e) {
      if (mounted) _toastNow(false, friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickPhoto() async {
    setState(() => _uploading = true);
    try {
      final url = await pickAndUpload(context, path: '/api/teacher/homework/photo', onError: (m) => _toastNow(false, m));
      if (url != null && mounted) setState(() => _photo = url);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _clear() async {
    if (_subject == null) return;
    setState(() => _busy = true);
    try {
      await apiOf(context).delete('/api/teacher/homework?class=${Uri.encodeComponent(_cls!)}&section=${Uri.encodeComponent(_section!)}&date=$_date&subject=${Uri.encodeComponent(_subject!)}');
      if (mounted) {
        setState(() {
          _assigned = {..._assigned}..remove(_subject);
          _assignedImg = {..._assignedImg}..remove(_subject);
          _assignedMedia = {..._assignedMedia}..remove(_subject);
          _photo = null;
          _video = null;
          _audio = null;
          _content.clear();
        });
        _toastNow(true, 'Homework cleared for $_subject.');
      }
    } catch (e) {
      if (mounted) _toastNow(false, friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  // the video and the voice note; only the teacher who uploaded one may delete it (the server checks this too)
  List<Widget> _mediaFields() {
    final staff = context.read<StaffState>();
    final me = 'teacher:${staff.info['teacherDbId']}';
    final api = apiOf(context);
    Future<void> del(int id) async => api.delete('/api/media/$id');
    // keyed by class, section, date and subject: each subject starts with its own empty recorder and upload
    final k = '$_cls|$_section|$_date|$_subject';
    void busy(String what, bool b) {
      if (mounted) setState(() => b ? _mediaBusy.add(what) : _mediaBusy.remove(what));
    }
    return [
      MediaPickerField(key: ValueKey('$k|video'), onBusy: (b) => busy('video', b), kind: 'video', owner: 'homework', value: _video, onChanged: (m) => setState(() => _video = m), auth: api.authHeaders, deleteOnServer: del, canDelete: _video == null || _video!.uploadedBy == me),
      const SizedBox(height: 12),
      MediaPickerField(key: ValueKey('$k|audio'), onBusy: (b) => busy('audio', b), kind: 'audio', owner: 'homework', value: _audio, onChanged: (m) => setState(() => _audio = m), auth: api.authHeaders, deleteOnServer: del, canDelete: _audio == null || _audio!.uploadedBy == me),
      const SizedBox(height: 8),
    ];
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: ErrorRetry(error: _error!, onRetry: () => setState(() => _error = null)));
    final info = _info;
    if (info == null) return const Center(child: LoadingView('Loading…'));
    final names = _cls == null ? <String>[] : _subjects.where((s) => '${s['class_id']}' == _cls).map((s) => '${s['subject_name']}').toList();
    return pageList([
      const Text('Home Work', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
      const Text('Assign daily homework per class, section and subject.', style: TextStyle(color: AppColors.gray400, fontSize: 12.5)),
      if (_toast != null) infoBanner(_toast!.text, bg: _toast!.ok ? AppColors.emerald50 : AppColors.rose50, fg: _toast!.ok ? AppColors.emerald700 : AppColors.rose700),
      ClassSectionPicker(info: info, cls: _cls, section: _section, onChanged: (c, s) {
        setState(() {
          _cls = c;
          _section = s;
          _resetEditor();
          _assigned = {};
        });
        _loadAssigned();
      }),
      const FieldLabel('Date'),
      DateField(value: _date, min: todayIso(), onChanged: (v) {
        if (v.compareTo(todayIso()) < 0) return _toastNow(false, 'Homework can only be given for today or a later day.');
        setState(() {
          _date = v;
          _resetEditor();
        });
        _loadAssigned();
      }),
      const SizedBox(height: 12),
      if (!_ready) const EmptyNote('Select a class, section and date to assign homework.')
      else if (names.isEmpty) const EmptyNote('No subjects configured for this class.')
      else ...[
        Text('SUBJECTS${_loading ? ' …' : ''}', style: const TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w800, fontSize: 11.5)),
        const SizedBox(height: 6),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final n in names)
            ChoiceChip(
              selected: _subject == n,
              label: Row(mainAxisSize: MainAxisSize.min, children: [Text(n), if (_assigned[n]?.isNotEmpty ?? false) Padding(padding: const EdgeInsets.only(left: 6), child: Icon(LucideIcons.check, size: 13, color: _subject == n ? Colors.white : AppColors.emerald600))]),
              onSelected: _loading
                  ? null
                  : (_) => setState(() {
                        _subject = n;
                        _photo = _assignedImg[n];
                        _video = _assignedMedia[n]?.$1;
                        _audio = _assignedMedia[n]?.$2;
                        _content.text = _assigned[n] ?? '';
                      }),
            ),
        ]),
        const SizedBox(height: 12),
        if (_subject == null)
          const EmptyNote('Select a subject to add or edit its homework.')
        else
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [Expanded(child: Text(_subject!, style: const TextStyle(fontWeight: FontWeight.w900))), Text('${_content.text.length}/10000', style: const TextStyle(color: AppColors.gray400, fontSize: 12))]),
              const SizedBox(height: 6),
              TextField(controller: _content, minLines: 6, maxLines: 12, maxLength: 10000, onChanged: (_) => setState(() {}), decoration: InputDecoration(hintText: 'Write the $_subject homework for this day…', counterText: '')),
              const SizedBox(height: 10),
              if (_photo != null) ...[
                ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(height: 160, width: double.infinity, child: NetImage(_photo, fit: BoxFit.contain))),
                const SizedBox(height: 6),
              ],
              Wrap(spacing: 8, children: [
                UploadButton(label: _photo == null ? 'Upload photo' : 'Replace photo', busy: _uploading, onPressed: _pickPhoto),
                if (_photo != null) TextButton(onPressed: () => setState(() => _photo = null), child: const Text('Delete photo')),
              ]),
              const SizedBox(height: 10),
              ..._mediaFields(),
              const Text('The photo, video and voice note are kept for 7 days, then removed automatically. Press Save to keep the changes.', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: ElevatedButton.icon(onPressed: _busy || _mediaBusy.isNotEmpty || _content.text.trim().isEmpty ? null : _save, icon: const Icon(LucideIcons.save, size: 16), label: Text(_busy ? 'Saving…' : (_mediaBusy.isNotEmpty ? 'Uploading…' : 'Save Homework')))),
                if (_assigned[_subject] != null) ...[
                  const SizedBox(width: 10),
                  OutlinedButton.icon(onPressed: _busy ? null : _clear, style: OutlinedButton.styleFrom(foregroundColor: AppColors.rose600), icon: const Icon(LucideIcons.trash2, size: 16), label: const Text('Clear')),
                ],
              ]),
            ]),
          ),
      ],
    ]);
  }
}


// ---------------------------------------------------------------------------------------------------------
// Leaves
// ---------------------------------------------------------------------------------------------------------

Color _statusColor(String s) => s == 'Approved' ? AppColors.emerald600 : (s == 'Rejected' ? AppColors.rose600 : const Color(0xFFD97706));

class TeacherLeaves extends StatefulWidget {
  const TeacherLeaves({super.key});
  @override
  State<TeacherLeaves> createState() => _TeacherLeavesState();
}

class _TeacherLeavesState extends State<TeacherLeaves> {
  int _tab = 0;
  String _date = '';
  String _session = 'Full Day';
  final _reason = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _apply(Future<void> Function() reload, StaffState staff) async {
    if (_date.isEmpty || _reason.text.trim().isEmpty) {
      showSnack(context, 'Fill all fields', error: true);
      return;
    }
    if (!await confirmDialog(context, 'Submit this leave application?\n\n${formatDateIn(_date)}: ${leaveSessionLabel(_session)}')) return;
    setState(() => _busy = true);
    try {
      await apiOf(context).post('/api/super-admin/leaves', {
        'applicantId': staff.info['teacherDbId'],
        'applicantType': 'Teacher',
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
      setState(() => _session = 'Full Day');
      await reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _review(Json l, String action, Future<void> Function() reload, String name) async {
    if (!await confirmDialog(context, '${action == 'Approved' ? 'Approve' : 'Reject'} this leave application?')) return;
    try {
      await apiOf(context).put('/api/super-admin/leaves/${l['id']}', {'status': action, 'reviewedBy': name, 'remarks': '$action by $name'});
      await reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  Future<void> _withdraw(Json l, Future<void> Function() reload) async {
    if (!await confirmDialog(context, 'Withdraw this leave application?', yes: 'Withdraw', danger: true)) return;
    try {
      await apiOf(context).delete('/api/super-admin/leaves/${l['id']}');
      await reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  Widget _leaveCard(Json l, {List<Widget> actions = const []}) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: AppCard(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [Text(pick(l, ['applicant_name']), style: const TextStyle(fontWeight: FontWeight.w800)), if (pick(l, ['class_section']).isNotEmpty) miniPill('Class ${pick(l, ['class_section'])}')])),
              Icon(l['status'] == 'Approved' ? LucideIcons.circleCheck : (l['status'] == 'Rejected' ? LucideIcons.circleX : LucideIcons.clock), size: 15, color: _statusColor('${l['status']}')),
              const SizedBox(width: 4),
              Text('${l['status']}', style: TextStyle(color: _statusColor('${l['status']}'), fontWeight: FontWeight.w800)),
            ]),
            const SizedBox(height: 4),
            Text('${formatDateIn(pick(l, ['from_date']))}${pick(l, ['to_date']) != pick(l, ['from_date']) ? ' – ${formatDateIn(pick(l, ['to_date']))}' : ''} · ${leaveSessionLabel(pick(l, ['leave_session']))}',
                style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
            const SizedBox(height: 6),
            Text(pick(l, ['reason']), style: const TextStyle(height: 1.4)),
            Text('Applied: ${pick(l, ['applied_at']).split('T').first}${pick(l, ['reviewed_by']).isNotEmpty && l['status'] != 'Pending' ? ' · ${l['status']} by ${pick(l, ['reviewed_by'])}' : ''}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
            if (actions.isNotEmpty) Row(mainAxisAlignment: MainAxisAlignment.end, children: actions),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final staff = context.watch<StaffState>();
    final myId = '${staff.info['teacherDbId']}';
    return Loader<(TeacherInfo, List<Json>, List<Json>)>(
      load: () async {
        // the three lists are asked for at the same time
        final r = await Future.wait([loadTeacherInfo(context), apiOf(context).get('/api/super-admin/leaves'), teacherStudents(context)]);
        return (r[0] as TeacherInfo, listOf(r[1], 'leaves'), r[2] as List<Json>);
      },
      builder: (context, d, reload) {
        final (info, leaves, students) = d;
        final mine = leaves.where((l) => l['applicant_type'] == 'Teacher' && '${l['applicant_id']}' == myId).toList();
        final studentLeaves = leaves.where((l) {
          if (l['applicant_type'] != 'Student') return false;
          final s = students.where((x) => '${x['id']}' == '${l['applicant_id']}');
          if (s.isEmpty) return false;
          return info.homeroom.any((h) => '${h['classId']}' == '${s.first['class']}' && '${h['section']}' == '${s.first['section']}');
        }).toList()
          ..sort((a, b) => '${b['applied_at']}'.compareTo('${a['applied_at']}'));
        return pageList([
          SegmentTabs(labels: const ['Apply Leave', 'Leave Requests from Students'], index: _tab, onChanged: (i) => setState(() => _tab = i)),
          const SizedBox(height: 14),
          if (_tab == 0) ...[
            const FieldLabel('Leave Date *'),
            DateField(value: _date, onChanged: (v) => setState(() => _date = v)),
            const FieldLabel('Full day or half day *'),
            LeaveSessionPicker(value: _session, onChanged: (v) => setState(() => _session = v)),
            const FieldLabel('Leave Reason *'),
            TextField(controller: _reason, minLines: 3, maxLines: 5, decoration: const InputDecoration(hintText: 'Reason for leave…')),
            const SizedBox(height: 12),
            ElevatedButton(onPressed: _busy ? null : () => _apply(reload, staff), child: Text(_busy ? 'Submitting…' : 'Submit')),
            const SizedBox(height: 18),
            const Text('My leave requests', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            const SizedBox(height: 8),
            if (mine.isEmpty) const EmptyNote('No leave requests yet.'),
            for (final l in mine)
              _leaveCard(l, actions: [if (l['status'] == 'Pending') TextButton(onPressed: () => _withdraw(l, reload), child: const Text('Withdraw'))]),
          ] else ...[
            if (info.homeroom.isEmpty)
              const NoticeBox('You are not class teacher of any class, so there are no student leave requests to review here.')
            else if (studentLeaves.isEmpty)
              const EmptyNote('No leave requests from students.')
            else
              for (final l in studentLeaves)
                _leaveCard(l, actions: [
                  if (l['status'] == 'Pending') ...[
                    TextButton(onPressed: () => _review(l, 'Rejected', reload, staff.name), child: const Text('Reject', style: TextStyle(color: AppColors.rose600))),
                    TextButton(onPressed: () => _review(l, 'Approved', reload, staff.name), child: const Text('Approve')),
                  ],
                ]),
          ],
        ]);
      },
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Messages from parents
// ---------------------------------------------------------------------------------------------------------

class TeacherMessages extends StatefulWidget {
  const TeacherMessages({super.key});
  @override
  State<TeacherMessages> createState() => _TeacherMessagesState();
}

class _TeacherMessagesState extends State<TeacherMessages> {
  final Map<String, TextEditingController> _replies = {};
  // new remark / complaint about one of the class teacher's own students
  final _cSubject = TextEditingController(), _cMessage = TextEditingController();
  String? _cStudent;
  String? _cGroup; // null = all my classes, else "class|section"
  final _cSearch = TextEditingController();
  bool _composeOpen = false, _composing = false;

  @override
  void dispose() {
    for (final c in _replies.values) {
      c.dispose();
    }
    _cSubject.dispose();
    _cMessage.dispose();
    _cSearch.dispose();
    super.dispose();
  }

  Future<void> _compose(Future<void> Function() reload) async {
    if (_cStudent == null || _cSubject.text.trim().isEmpty || _cMessage.text.trim().isEmpty) {
      showSnack(context, 'Select a student and write a subject and message', error: true);
      return;
    }
    setState(() => _composing = true);
    try {
      await apiOf(context).post('/api/teacher/messages', {'studentId': int.parse(_cStudent!), 'subject': _cSubject.text.trim(), 'message': _cMessage.text.trim()});
      _cSubject.clear();
      _cMessage.clear();
      if (mounted) {
        setState(() {
          _cStudent = null;
          _cGroup = null;
          _cSearch.clear();
          _composeOpen = false;
        });
        showSnack(context, 'Sent to the parents');
      }
      await reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _composing = false);
    }
  }

  Future<void> _send(Json m, Future<void> Function() reload, String name) async {
    final c = _replies['${m['id']}'];
    if (c == null || c.text.trim().isEmpty) {
      showSnack(context, 'Write a reply first', error: true);
      return;
    }
    try {
      await apiOf(context).patch('/api/teacher/messages/${m['id']}', {'reply': c.text.trim(), 'repliedBy': name});
      if (mounted) showSnack(context, 'Reply sent');
      await reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final name = context.watch<StaffState>().name;
    return Loader<Json>(
      load: () async => Map<String, dynamic>.from(await apiOf(context).get('/api/teacher/messages') as Map),
      builder: (context, data, reload) {
        final msgs = listOf(data, 'messages');
        final students = listOf(data, 'students');
        final groups = <String>{for (final st in students) '${st['class']}|${st['section']}'}.toList();
        final q = _cSearch.text.trim().toLowerCase();
        final matching = students.where((st) {
          if (_cGroup != null && '${st['class']}|${st['section']}' != _cGroup) return false;
          return q.isEmpty || '${st['name']}'.toLowerCase().contains(q) || '${st['roll_no'] ?? ''}'.toLowerCase() == q;
        }).toList();
        // what the teacher wrote waits for the PARENT, so it is listed apart from the parents' messages
        final sentByMe = msgs.where((m) => m['sender'] == 'teacher').toList();
        final fromParents = msgs.where((m) => m['sender'] != 'teacher').toList();
        final pending = fromParents.where((m) => m['status'] == 'pending').toList();
        final responded = fromParents.where((m) => m['status'] == 'responded').toList();
        String stamp(String v) {
          final t = DateTime.tryParse(v)?.toLocal();
          return t == null ? v : '${t.day}/${t.month}/${t.year}, ${t.hour % 12 == 0 ? 12 : t.hour % 12}:${t.minute.toString().padLeft(2, '0')}:${t.second.toString().padLeft(2, '0')} ${t.hour >= 12 ? 'pm' : 'am'}';
        }

        Widget card(Json m) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(pick(m, ['subject']), style: const TextStyle(fontWeight: FontWeight.w800))),
                    miniPill(m['status'] == 'responded' ? '✓ Responded' : 'Pending'),
                  ]),
                  Text('${pick(m, ['student_name'])} · Class ${pick(m, ['class'])} - ${pick(m, ['section'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                  const SizedBox(height: 8),
                  Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: AppColors.teal50, borderRadius: BorderRadius.circular(10)), child: Text(pick(m, ['message']))),
                  const SizedBox(height: 8),
                  if (pick(m, ['teacher_reply']).isNotEmpty)
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(10)),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Your reply:', style: TextStyle(color: Color(0xFF3B82F6), fontWeight: FontWeight.w700, fontSize: 12)), Text(pick(m, ['teacher_reply']))]),
                    )
                  else
                    Row(children: [
                      Expanded(child: TextField(controller: _replies.putIfAbsent('${m['id']}', () => TextEditingController()), decoration: const InputDecoration(hintText: 'Type a reply…', isDense: true))),
                      const SizedBox(width: 8),
                      ElevatedButton.icon(onPressed: () => _send(m, reload, name), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44)), icon: const Icon(LucideIcons.send, size: 14), label: const Text('Reply')),
                    ]),
                  const SizedBox(height: 6),
                  Text(stamp(pick(m, ['created_at'])), style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                ]),
              ),
            );

        Widget sentCard(Json m) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(pick(m, ['subject']), style: const TextStyle(fontWeight: FontWeight.w800))),
                    miniPill(m['status'] == 'responded' ? '✓ Parent responded' : 'Awaiting parent'),
                  ]),
                  Text('${pick(m, ['student_name'])} · Class ${pick(m, ['class'])} - ${pick(m, ['section'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                  const SizedBox(height: 8),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(10)),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('You wrote:', style: TextStyle(color: Color(0xFF3B82F6), fontWeight: FontWeight.w700, fontSize: 12)), Text(pick(m, ['message']))]),
                  ),
                  if (pick(m, ['parent_response']).isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(color: AppColors.teal50, borderRadius: BorderRadius.circular(10)),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Parent responded:', style: TextStyle(color: AppColors.teal700, fontWeight: FontWeight.w700, fontSize: 12)), Text(pick(m, ['parent_response']))]),
                    ),
                  ],
                  const SizedBox(height: 6),
                  Text(stamp(pick(m, ['created_at'])), style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                ]),
              ),
            );

        return pageList([
          const Text('Messages', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
          const Text('From parents of your homeroom class', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
          const SizedBox(height: 10),
          if (students.isNotEmpty) ...[
            AppCard(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                TextButton.icon(
                  onPressed: () => setState(() => _composeOpen = !_composeOpen),
                  icon: Icon(_composeOpen ? LucideIcons.x : LucideIcons.plus, size: 16),
                  label: Text(_composeOpen ? 'Cancel' : 'New Remark / Complaint'),
                ),
                if (_composeOpen) ...[
                  // a teacher can be class teacher of several sections and a class has many students: class first, then search
                  DropdownField(
                    value: _cGroup,
                    hint: 'All my classes',
                    items: [for (final g in groups) (g, 'Class ${g.split('|')[0]} - ${g.split('|')[1]}')],
                    onChanged: (v) => setState(() {
                      _cGroup = v;
                      _cStudent = null;
                    }),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _cSearch,
                    decoration: const InputDecoration(hintText: 'Search student by name or roll no…', isDense: true, prefixIcon: Icon(LucideIcons.search, size: 16)),
                    onChanged: (_) => setState(() => _cStudent = null),
                  ),
                  const SizedBox(height: 8),
                  DropdownField(
                    value: _cStudent,
                    hint: matching.isEmpty ? 'No student matches' : '— Select student (${matching.length}) —',
                    items: [for (final st in matching) ('${st['id']}', '${st['roll_no'] != null && '${st['roll_no']}'.isNotEmpty ? '${st['roll_no']}. ' : ''}${st['name']} · Class ${st['class']} - ${st['section']}')],
                    onChanged: (v) => setState(() => _cStudent = v),
                  ),
                  const SizedBox(height: 8),
                  TextField(controller: _cSubject, maxLength: 200, decoration: const InputDecoration(counterText: '', hintText: 'Subject', isDense: true)),
                  const SizedBox(height: 8),
                  TextField(controller: _cMessage, maxLines: 4, maxLength: 5000, decoration: const InputDecoration(counterText: '', hintText: 'Write the remark or complaint for the parents…')),
                  const SizedBox(height: 8),
                  ElevatedButton.icon(
                    onPressed: _composing ? null : () => _compose(reload),
                    icon: const Icon(LucideIcons.send, size: 14),
                    label: Text(_composing ? 'Sending…' : 'Send to Parent'),
                  ),
                ],
              ]),
            ),
            const SizedBox(height: 10),
          ],
          if (msgs.isEmpty) const EmptyNote('No messages yet.'),
          if (pending.isNotEmpty) ...[Text('PENDING (${pending.length})', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5)), const SizedBox(height: 6), for (final m in pending) card(m)],
          if (responded.isNotEmpty) ...[Text('RESPONDED (${responded.length})', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5)), const SizedBox(height: 6), for (final m in responded) card(m)],
          if (sentByMe.isNotEmpty) ...[Text('SENT BY ME (${sentByMe.length})', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5)), const SizedBox(height: 6), for (final m in sentByMe) sentCard(m)],
        ]);
      },
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Events (read only) and Academics (subjects, read only)
// ---------------------------------------------------------------------------------------------------------

class TeacherEvents extends StatelessWidget {
  const TeacherEvents({super.key});
  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () async => listOf(await apiOf(context).get('/api/super-admin/events'), 'events'),
        builder: (context, events, reload) {
          if (events.isEmpty) return pageList([const EmptyNote('No events yet.')]);
          return pageList([
            for (final e in events)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AppCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(pick(e, ['title']), style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${formatDateIn(pick(e, ['event_date']))}${pick(e, ['venue']).isEmpty ? '' : ' · ${pick(e, ['venue'])}'}',
                        style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                    if (pick(e, ['description']).isNotEmpty) ...[const SizedBox(height: 6), Text(pick(e, ['description']))],
                  ]),
                ),
              ),
          ]);
        },
      );
}

class TeacherAcademics extends StatelessWidget {
  const TeacherAcademics({super.key});
  @override
  Widget build(BuildContext context) => Loader<(TeacherInfo, List<Json>)>(
        load: () async {
          final r = await Future.wait([loadTeacherInfo(context), apiOf(context).get('/api/super-admin/subjects')]);
          return (r[0] as TeacherInfo, listOf(r[1], 'subjects'));
        },
        builder: (context, d, reload) {
          final (info, subjects) = d;
          if (info.classIds.isEmpty) return pageList([const NoticeBox('No classes assigned yet.')]);
          return pageList([
            for (final c in info.classIds)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: AppCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(info.className(c), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                    const SizedBox(height: 8),
                    Wrap(spacing: 8, runSpacing: 6, children: [
                      for (final s in subjects.where((s) => '${s['class_id']}' == c)) miniPill('${s['subject_name']} · ${s['max_marks']}'),
                    ]),
                  ]),
                ),
              ),
          ]);
        },
      );
}

// ---------------------------------------------------------------------------------------------------------
// Change password
// ---------------------------------------------------------------------------------------------------------

class ChangePasswordScreen extends StatefulWidget {
  final String path;
  final int minLength;
  const ChangePasswordScreen({super.key, required this.path, this.minLength = 4});
  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _cur = TextEditingController();
  final _new = TextEditingController();
  final _again = TextEditingController();
  bool _busy = false, _show = false;
  String? _error;
  bool _done = false;

  @override
  void dispose() {
    _cur.dispose();
    _new.dispose();
    _again.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _error = null;
      _done = false;
    });
    if (_cur.text.isEmpty || _new.text.isEmpty) return setState(() => _error = 'Fill all the boxes');
    // the website's order and wording: the confirmation first, then the length
    if (_new.text != _again.text) return setState(() => _error = 'New password and confirmation do not match.');
    if (_new.text.length < widget.minLength) return setState(() => _error = 'New password must be at least ${widget.minLength} characters.');
    setState(() => _busy = true);
    try {
      final staff = context.read<StaffState>();
      await staff.api.post(widget.path, {'currentPassword': _cur.text, 'newPassword': _new.text});
      // the server ends every older login: sign in again silently with the new password so you stay in
      final user = pick(staff.info, ['username']);
      if (user.isNotEmpty && staff.role != null) {
        await staff.login(staff.role!, user, _new.text);
      } else {
        if (mounted) showSnack(context, 'Password changed. Please sign in again.');
        await staff.logout();
        return;
      }
      if (mounted) {
        _cur.clear();
        _new.clear();
        _again.clear();
        setState(() => _done = true);
      }
    } catch (e) {
      if (mounted) setState(() => _error = friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _box(TextEditingController c, String label) => TextField(
        controller: c,
        obscureText: !_show,
        autocorrect: false,
        enableSuggestions: false,
        maxLength: 100,
        decoration: InputDecoration(counterText: '', labelText: label, suffixIcon: IconButton(icon: Icon(_show ? LucideIcons.eyeOff : LucideIcons.eye, size: 18), onPressed: () => setState(() => _show = !_show))),
      );

  @override
  Widget build(BuildContext context) => pageList([
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const CardTitle('Change password'),
            if (_error != null) infoBanner(_error!, bg: AppColors.rose50, fg: AppColors.rose700),
            if (_done) infoBanner('Password changed. Use the new password the next time you log in.', bg: AppColors.emerald50, fg: AppColors.emerald700),
            const SizedBox(height: 6),
            _box(_cur, 'Current password'),
            const SizedBox(height: 10),
            _box(_new, 'New password (at least ${widget.minLength} characters)'),
            const SizedBox(height: 10),
            _box(_again, 'Confirm new password'),
            const SizedBox(height: 16),
            ElevatedButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : 'Change password')),
          ]),
        ),
      ]);
}

// ---------------------------------------------------------------------------------------------------------
// Upcoming Exams (the exams of the teacher's classes that are not over yet; a Class filter when there are several)
// ---------------------------------------------------------------------------------------------------------

class TeacherUpcomingExams extends StatefulWidget {
  const TeacherUpcomingExams({super.key});
  @override
  State<TeacherUpcomingExams> createState() => _TeacherUpcomingExamsState();
}

class _TeacherUpcomingExamsState extends State<TeacherUpcomingExams> {
  String _cls = 'all';

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () async => listOf(await apiOf(context).get('/api/teacher/upcoming-exams'), 'exams'),
        builder: (context, exams, reload) {
          // the classes that have an upcoming exam, in the order they first come up
          final classes = <String, String>{};
          for (final e in exams) {
            classes.putIfAbsent('${e['classId']}', () => '${e['className'] ?? e['classId']}');
          }
          final cls = classes.containsKey(_cls) ? _cls : 'all';
          final shown = exams.where((e) => cls == 'all' || '${e['classId']}' == cls).toList();
          return pageList([
            const Text('Upcoming Exams', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
            const SizedBox(height: 10),
            if (classes.length > 1) ...[
              const FieldLabel('Class'),
              DropdownField(
                value: cls,
                items: [('all', 'All my classes (${exams.length})'), for (final c in classes.entries) (c.key, '${c.value} (${exams.where((e) => '${e['classId']}' == c.key).length})')],
                onChanged: (v) => setState(() => _cls = v ?? 'all'),
              ),
              const SizedBox(height: 10),
            ],
            if (shown.isEmpty) const EmptyNote('No upcoming exams'),
            for (final e in shown) UpcomingExamCard(e, showClass: classes.length > 1 || cls == 'all'),
          ]);
        },
      );
}

// ---------------------------------------------------------------------------------------------------------
// My Attendance (the attendance the office marked for this teacher)
// ---------------------------------------------------------------------------------------------------------

class TeacherMyAttendance extends StatelessWidget {
  const TeacherMyAttendance({super.key});

  @override
  Widget build(BuildContext context) {
    return Loader<Json>(
      load: () async => ((await apiOf(context).get('/api/teacher/my-attendance')) as Map).cast<String, dynamic>(),
      builder: (context, d, reload) {
        final today = (d['today'] as Map?)?.cast<String, dynamic>() ?? {};
        final month = (d['month'] as Map?)?.cast<String, dynamic>() ?? {};
        final overall = (d['overall'] as Map?)?.cast<String, dynamic>() ?? {};
        final status = today['status'] as String?;
        final color = status == null ? AppColors.gray500 : staffAttColor(status);
        final bg = status == 'Present' ? AppColors.emerald50 : status == 'Absent' ? AppColors.rose50 : status == kHalfDayAbsent ? AppColors.amber50 : AppColors.gray100;
        String pct(dynamic v) => v == null ? '—' : '$v%';
        Widget block(String title, Json m, {bool showLabel = false}) => AppCard(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(showLabel ? '$title — ${m['label'] ?? ''}' : title, style: const TextStyle(fontWeight: FontWeight.w900)),
                const SizedBox(height: 8),
                Wrap(spacing: 20, runSpacing: 6, children: [
                  Text('Present ${m['present'] ?? 0}', style: const TextStyle(color: AppColors.emerald700, fontWeight: FontWeight.w800)),
                  Text('FA ${m['fullAbsent'] ?? m['absent'] ?? 0}', style: const TextStyle(color: AppColors.rose700, fontWeight: FontWeight.w800)),
                  Text('HA ${m['halfAbsent'] ?? 0}', style: const TextStyle(color: AppColors.amber700, fontWeight: FontWeight.w800)),
                  Text('Marked ${m['marked'] ?? 0}', style: const TextStyle(color: AppColors.gray600, fontWeight: FontWeight.w700)),
                  Text(pct(m['percent']), style: const TextStyle(fontWeight: FontWeight.w900)),
                ]),
              ]),
            );
        return pageList([
          const Text('My Attendance', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
          const Text('Marked by the school office. FA = full day absent, HA = half day absent.', style: TextStyle(color: AppColors.gray400, fontSize: 12.5)),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(16)),
            child: Column(children: [
              Text('Today · ${formatDateIn('${today['date'] ?? ''}')}', style: const TextStyle(color: AppColors.gray600, fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Text(status == null ? 'Not marked yet' : status == 'Present' ? 'Present' : staffAttShort(status), style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: color)),
              if (status != null && status != 'Present') Text(staffAttLabel(status), style: TextStyle(fontWeight: FontWeight.w700, color: color)),
            ]),
          ),
          const SizedBox(height: 10),
          block('This month', month, showLabel: true),
          const SizedBox(height: 8),
          block('Overall', overall),
          const SizedBox(height: 10),
          const Text('Day by day', style: TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 6),
          if (listOf(d, 'days').isEmpty) const EmptyNote('No attendance has been marked for you yet.'),
          for (final r in listOf(d, 'days'))
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: AppCard(
                padding: const EdgeInsets.all(10),
                child: Row(children: [
                  Expanded(child: Text(formatDateIn('${r['date']}'))),
                  Text(r['status'] == 'Present' ? 'Present' : staffAttShort('${r['status']}'), style: TextStyle(fontWeight: FontWeight.w800, color: staffAttColor(r['status'] as String?))),
                ]),
              ),
            ),
        ]);
      },
    );
  }
}
