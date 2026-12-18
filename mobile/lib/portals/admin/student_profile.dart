import 'dart:convert';
import '../../config/school_config.dart';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../crud.dart';
import '../fees.dart';
import '../forms.dart';
import '../pdf_tools.dart';
import 'drop_point.dart';
import '../portal_kit.dart';
import '../validators.dart';

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);
bool _on(dynamic v) => v == true || v == 1 || v == '1';

// payment order of the fee heads: (label, camelKey, column, fbColumn, fbCamel)
const _payHeads = <(String, String, String, String, String)>[
  ('Application Fee', 'applicationFee', 'application_fee', 'fb_application_fee', 'fbApplicationFee'),
  ('Admission Fee', 'admissionFee', 'admission_fee', 'fb_admission_fee', 'fbAdmissionFee'),
  ('Tuition Fee', 'tuitionFee', 'tuition_fee', 'fb_tuition_fee', 'fbTuitionFee'),
  ('Sports Fee', 'sportsFee', 'sports_fee', 'fb_sports_fee', 'fbSportsFee'),
  ('Examination Fee', 'examinationFee', 'examination_fee', 'fb_examination_fee', 'fbExaminationFee'),
  ('Uniform Fee', 'uniformFee', 'uniform_fee', 'fb_uniform_fee', 'fbUniformFee'),
  ('Cultural Activities', 'culturalActivitiesFee', 'cultural_activities_fee', 'fb_cultural_activities_fee', 'fbCulturalActivitiesFee'),
  ('Annual Day', 'annualDayFee', 'annual_day_fee', 'fb_annual_day_fee', 'fbAnnualDayFee'),
  ('Books Fee', 'booksFee', 'books_fee', 'fb_books_fee', 'fbBooksFee'),
  ('Development Fee', 'developmentFee', 'development_fee', 'fb_development_fee', 'fbDevelopmentFee'),
  ('Van Fee', 'vanFee', 'van_fee', 'fb_van_fee', 'fbVanFee'),
  ('Hostel Fee', 'hostelFee', 'hostel_fee', 'fb_hostel_fee', 'fbHostelFee'),
  ('Prev Year Pending', 'previousYearPending', 'previous_year_pending', 'fb_previous_year_pending', 'fbPreviousYearPending'),
  ('Other Fee', 'otherFee', 'other_fee', 'fb_other', 'fbOther'),
];
const _rteExempt = ['tuition_fee', 'development_fee', 'previous_year_pending'];
const _modes = ['Cash', 'UPI', 'Online', 'Cheque', 'DD'];

/// The website's numeric grade (Results and student Marks).
String webGrade(num pct) => pct >= 91 ? 'A1' : (pct >= 81 ? 'A2' : (pct >= 71 ? 'B1' : (pct >= 61 ? 'B2' : (pct >= 51 ? 'C1' : (pct >= 41 ? 'C2' : (pct >= 33 ? 'D' : 'E'))))));
const gradeLegend = [('A1', '≥ 91%'), ('A2', '81–90%'), ('B1', '71–80%'), ('B2', '61–70%'), ('C1', '51–60%'), ('C2', '41–50%'), ('D', '33–40%'), ('E', '< 33%')];

String _dateOnly(dynamic v) => '${v ?? ''}'.split('T').first;
String _stamp(dynamic v) => formatStamp(v);

class StudentProfileScreen extends StatefulWidget {
  final Json student;
  final bool canEdit; // false: the teacher's read-only view (no edit, photo, receipts)
  final int initialTab;
  const StudentProfileScreen({super.key, required this.student, this.canEdit = true, this.initialTab = 0});
  @override
  State<StudentProfileScreen> createState() => _StudentProfileScreenState();
}

class _StudentProfileScreenState extends State<StudentProfileScreen> {
  bool _loading = true;
  Object? _error;
  late Json _s;
  List<Json> _collections = [];
  List<Json> _classes = [];
  List<Json> _routes = [];
  List<Json> _villages = [];
  List<Json> _structures = [];
  List<Json> _marks = [];
  List<Json> _attendance = [];
  Json _settings = {};
  late int _tab;
  int _photoTick = 0;
  String? _photoMsg;
  String? _lastReceipt; // the "Payment Recorded!" banner

  bool get _isSuper => context.read<StaffState>().role == StaffRole.superAdmin;
  String get _who => context.read<StaffState>().name;
  // canEdit is false only in the teacher's read-only view: no fee details there at all
  List<String> get _labels => ['Profile', if (widget.canEdit) 'Fee & Payment', if (widget.canEdit) 'Receipts', 'Marks', 'Attendance', if (widget.canEdit) 'Documents'];

  @override
  void initState() {
    super.initState();
    _s = widget.student;
    _tab = widget.initialTab;
    _load();
  }

  String get _year => '${_settings['academic_year'] ?? SchoolConfig.academicYearLabel()}';
  String _className(String id) => pick(_classes.firstWhere((c) => '${c['id']}' == id, orElse: () => {}), ['name'], id);

  Future<dynamic> _try(String path) async {
    try {
      return await apiOf(context).get(path);
    } catch (_) {
      return <String, dynamic>{}; // a read-only role may not be allowed this list
    }
  }

  Future<void> _load() async {
    try {
      final api = apiOf(context);
      final id = '${_s['id']}';
      // everything is asked for at the same time (the big students/collections list used to be waited for first)
      final r = await Future.wait([
        api.get('/api/super-admin/classes'),
        _try('/api/super-admin/system-settings'),
        api.get('/api/super-admin/exam-marks?student_id=$id'),
        api.get('/api/super-admin/attendance?studentId=$id'),
        _try('/api/super-admin/routes'),
        _try('/api/super-admin/villages'),
        _try('/api/super-admin/fee-structure'),
        _try('/api/super-admin/students/$id'),                          // this student only (not every student in the school)
        _try('/api/super-admin/fee-collections?student_id=$id'),        // and only his payments
      ]);
      final fresh = ((r[7] as Map)['student'] as Map?)?.cast<String, dynamic>();
      if (!mounted) return;
      setState(() {
        if (fresh != null) _s = fresh;
        _collections = listOf(r[8], 'feeCollections').where((c) => '${c['student_id']}' == id).toList()..sort((a, b) => '${b['date']}${b['time']}'.compareTo('${a['date']}${a['time']}'));
        _classes = listOf(r[0], 'classes');
        _settings = (((r[1] as Map)['settings']) as Map?)?.cast<String, dynamic>() ?? {};
        _marks = listOf(r[2], 'examMarks')..sort((a, b) => '${b['created_at']}'.compareTo('${a['created_at']}'));
        _attendance = listOf(r[3], 'records');
        _routes = listOf(r[4], 'routes');
        _villages = listOf(r[5], 'villages');
        _structures = listOf(r[6], 'feeStructures');
        _loading = false;
        _error = null;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e;
          _loading = false;
        });
      }
    }
  }

  // ---- fees ---------------------------------------------------------------------------------------------

  num _paidRaw(String fb) => _collections.fold<num>(0, (a, c) => a + _n(c[fb]));
  bool get _rte => _on(_s['is_rto']);
  bool get _hostel => _on(_s['has_hostel']);
  List<(String, String, String, String, String)> get _visible => _hostel ? _payHeads : _payHeads.where((h) => h.$2 != 'hostelFee').toList();
  num _net(Json s, String col) => (_rte && _rteExempt.contains(col)) ? 0 : (_n(s[col]) - _n(s['${col}_discount']));

  Map<String, ({num paid, num pending})> _allocation() {
    final raw = _visible.map((h) {
      final net = _net(_s, h.$3);
      final rawPaid = _paidRaw(h.$4);
      final capped = rawPaid < net ? rawPaid : net;
      return (h: h, net: net, capped: capped, surplus: rawPaid > net ? rawPaid - net : 0);
    }).toList();
    num pool = raw.fold<num>(0, (a, r) => a + r.surplus);
    final out = <String, ({num paid, num pending})>{};
    for (final r in raw) {
      final room = r.net - r.capped > 0 ? r.net - r.capped : 0;
      final absorbed = pool < room ? pool : room;
      pool -= absorbed;
      out[r.h.$2] = (paid: r.capped + absorbed, pending: room - absorbed);
    }
    return out;
  }

  Future<void> _put(Json body) => apiOf(context).put('/api/super-admin/students/${_s['id']}', body);

  Json _base() {
    final b = snakeToCamel(_s);
    b['dob'] = _dateOnly(b['dob']);
    return b;
  }

  // ---- Make Payment -------------------------------------------------------------------------------------

  Future<void> _pay() async {
    final alloc = _allocation();
    final pending = _visible.where((h) => (alloc[h.$2]?.pending ?? 0) > 0).toList();
    if (pending.isEmpty) {
      showSnack(context, 'Nothing is pending for this student');
      return;
    }
    final selected = <String>{pending.first.$2};
    final amountC = TextEditingController();
    final notesC = TextEditingController();
    var mode = _modes.first;
    String? err;
    var busy = false;
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => StatefulBuilder(builder: (sheet, setSheet) {
        final maxPay = pending.where((h) => selected.contains(h.$2)).fold<num>(0, (a, h) => a + (alloc[h.$2]?.pending ?? 0));
        return Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(sheet).viewInsets.bottom),
          child: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Text('Make Payment', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                Row(children: [
                  const Expanded(child: FieldLabel('Fee types')),
                  TextButton(
                    onPressed: () => setSheet(() {
                      if (selected.length == pending.length) {
                        selected.clear();
                      } else {
                        selected.addAll(pending.map((h) => h.$2));
                      }
                    }),
                    child: Text(selected.length == pending.length ? 'Clear All' : 'Select All'),
                  ),
                ]),
                Wrap(spacing: 8, runSpacing: 4, children: [
                  for (final h in pending)
                    FilterChip(
                      label: Text('${h.$1} · ${formatInr(alloc[h.$2]!.pending)}', style: const TextStyle(fontSize: 12)),
                      selected: selected.contains(h.$2),
                      onSelected: (on) => setSheet(() => on ? selected.add(h.$2) : selected.remove(h.$2)),
                    ),
                ]),
                const FieldLabel('Amount'),
                TextField(controller: amountC, keyboardType: TextInputType.number, inputFormatters: moneyDigits(), decoration: InputDecoration(hintText: 'Max: ${formatInr(maxPay)}')),
                const FieldLabel('Payment mode'),
                DropdownField(value: mode, items: [for (final m in _modes) (m, m)], onChanged: (v) => setSheet(() => mode = v ?? mode)),
                const FieldLabel('Received by'),
                InputDecorator(decoration: const InputDecoration(), child: Text(_who)),
                const FieldLabel('Notes'),
                TextField(controller: notesC, decoration: const InputDecoration(hintText: 'Optional')),
                if (err != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(err!, style: const TextStyle(color: AppColors.rose700))),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: busy
                      ? null
                      : () async {
                          final amount = int.tryParse(amountC.text) ?? 0;
                          if (amount <= 0) return setSheet(() => err = 'Enter a valid amount.');
                          if (selected.isEmpty) return setSheet(() => err = 'Select at least one fee type.');
                          if (amount > maxPay) return setSheet(() => err = 'Amount exceeds total pending for selected fees (${formatInr(maxPay)}).');
                          // the website's "have you received the payment?" with where the money goes
                          var left = amount;
                          final lines = <String>[];
                          for (final h in pending.where((h) => selected.contains(h.$2))) {
                            final p = alloc[h.$2]!.pending;
                            final a = left < p ? left : p;
                            left -= a.toInt();
                            lines.add(a <= 0 ? '${h.$1}: not covered' : (a >= p ? '${h.$1}: ${formatInr(a)} cleared ✓' : '${h.$1}: ${formatInr(a)}, ${formatInr(p - a)} still pending'));
                          }
                          if (!await confirmDialog(sheet, 'Have you received the payment?\n\nAmount ${formatInr(amount)} by $mode\n\n${lines.join('\n')}', yes: 'Yes, record it')) return;
                          setSheet(() {
                            busy = true;
                            err = null;
                          });
                          try {
                            await _record(amount, mode, notesC.text.trim(), selected, alloc);
                            if (sheet.mounted) Navigator.pop(sheet, true);
                          } catch (e) {
                            if (sheet.mounted) {
                              setSheet(() {
                                busy = false;
                                err = friendly(e);
                              });
                            }
                          }
                        },
                  child: Text(busy ? 'Saving…' : 'Record payment'),
                ),
              ]),
            ),
          ),
        );
      }),
    );
    amountC.dispose();
    notesC.dispose();
    if (done == true) await _load();
  }

  Future<void> _record(int amount, String mode, String notes, Set<String> selected, Map<String, ({num paid, num pending})> alloc) async {
    final now = DateTime.now();
    final time = '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}:${now.second.toString().padLeft(2, '0')}';
    // always the newest numbers: the list may have changed since this screen opened
    final fresh = listOf(await apiOf(context).get('/api/super-admin/fee-collections'), 'feeCollections');
    final receiptNo = nextReceiptNumber(fresh.map((c) => '${c['receipt_no']}'), _year);
    var remaining = amount;
    final body = <String, dynamic>{
      'studentId': _s['id'],
      'studentName': _s['name'],
      'admissionNumber': _s['admission_number'],
      'class': _s['class'],
      'section': _s['section'],
      'school': _s['school'],
      'rollNo': _s['roll_no'],
      'amount': amount,
      'paymentMode': mode,
      'date': todayIso(),
      'time': time,
      'receiptNo': receiptNo,
      'collectedBy': _who,
      if (notes.isNotEmpty) 'remarks': notes,
      for (final h in _payHeads) h.$5: 0,
    };
    for (final h in _visible.where((h) => selected.contains(h.$2))) {
      final pend = alloc[h.$2]?.pending ?? 0;
      final a = remaining < pend ? remaining : pend;
      remaining -= a.toInt();
      body[h.$5] = a;
    }
    await apiOf(context).post('/api/super-admin/fee-collections', body);
    if (mounted) setState(() => _lastReceipt = receiptNo);
  }

  void _downloadReceipt(String no) =>
      downloadPdf(context, '/api/pdf/receipt?receiptNo=${Uri.encodeQueryComponent(no)}', 'FeeReceipt_${safeName(no)}_${safeName('${_s['name']}')}.pdf');

  // ---- Edit fee structure -------------------------------------------------------------------------------

  Future<void> _editFees() async {
    final fee = {for (final h in _visible) h.$3: TextEditingController(text: '${_n(_s[h.$3])}')};
    final disc = {for (final h in _visible) h.$3: TextEditingController(text: '${_n(_s['${h.$3}_discount'])}')};
    final reason = {for (final h in _visible) h.$3: TextEditingController()};
    final errs = <String, String?>{};
    var busy = false;
    String? sheetError;
    final alloc = _allocation();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setSheet) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(sheet).viewInsets.bottom),
          child: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Text('Edit Fee Structure', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                const SizedBox(height: 8),
                for (final h in _visible)
                  Builder(builder: (context) {
                    final locked = _rte && _rteExempt.contains(h.$3);
                    final paidUp = (alloc[h.$2]?.pending ?? 1) <= 0 && _net(_s, h.$3) > 0;
                    final changed = (num.tryParse(fee[h.$3]!.text) ?? 0) != _n(_s[h.$3]) || (num.tryParse(disc[h.$3]!.text) ?? 0) != _n(_s['${h.$3}_discount']);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(child: Text(h.$1, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
                          if (locked) miniPill('RTE – locked at ₹0') else if (paidUp) miniPill('✓ Fully Paid – locked'),
                        ]),
                        const SizedBox(height: 4),
                        Row(children: [
                          Expanded(child: TextField(controller: fee[h.$3], enabled: !locked && !paidUp, keyboardType: TextInputType.number, inputFormatters: moneyDigits(), onChanged: (_) => setSheet(() {}), decoration: const InputDecoration(labelText: 'Fee', isDense: true))),
                          const SizedBox(width: 8),
                          Expanded(child: TextField(controller: disc[h.$3], enabled: !locked && !paidUp, keyboardType: TextInputType.number, inputFormatters: moneyDigits(), onChanged: (_) => setSheet(() {}), decoration: InputDecoration(labelText: 'Discount', isDense: true, errorText: errs['d-${h.$3}']))),
                        ]),
                        if (changed && !locked && !paidUp)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: TextField(controller: reason[h.$3], onChanged: (_) => setSheet(() => errs['r-${h.$3}'] = null), decoration: InputDecoration(labelText: 'Reason for change', isDense: true, errorText: errs['r-${h.$3}'])),
                          ),
                      ]),
                    );
                  }),
                if (sheetError != null) InlineError(sheetError!),
                const SizedBox(height: 10),
                ElevatedButton(
                  onPressed: busy
                      ? null
                      : () async {
                          setSheet(() => sheetError = null);
                          final changes = <Json>[];
                          var bad = false;
                          errs.clear();
                          for (final h in _visible) {
                            final nf = num.tryParse(fee[h.$3]!.text) ?? 0, nd = num.tryParse(disc[h.$3]!.text) ?? 0;
                            if (nd > nf) {
                              errs['d-${h.$3}'] = 'Discount cannot be more than the fee';
                              bad = true;
                            }
                            final feeChanged = nf != _n(_s[h.$3]), discChanged = nd != _n(_s['${h.$3}_discount']);
                            if ((feeChanged || discChanged) && reason[h.$3]!.text.trim().isEmpty) {
                              errs['r-${h.$3}'] = 'A reason is required';
                              bad = true;
                            }
                            if (discChanged) changes.add({'field': '${h.$1} Discount', 'oldValue': _n(_s['${h.$3}_discount']), 'newValue': nd, 'reason': reason[h.$3]!.text.trim()});
                            if (feeChanged) changes.add({'field': '${h.$1} Amount', 'oldValue': _n(_s[h.$3]), 'newValue': nf, 'reason': reason[h.$3]!.text.trim()});
                          }
                          setSheet(() {});
                          if (bad) return;
                          if (changes.isEmpty) return setSheet(() => sheetError = 'Nothing has changed');
                          if (!await confirmDialog(sheet, "Save changes to this student's fee structure?", yes: 'Save')) return;
                          setSheet(() => busy = true);
                          try {
                            final body = _base();
                            for (final h in _visible) {
                              body[h.$2] = num.tryParse(fee[h.$3]!.text) ?? 0;
                              body['${h.$2}Discount'] = num.tryParse(disc[h.$3]!.text) ?? 0;
                            }
                            body['hasHostel'] = _hostel ? _n(body['hostelFee']) > 0 : false;
                            body['hasTransport'] = _n(body['vanFee']) > 0;
                            body['feeEdits'] = [
                              ...((_s['fee_edits'] as List?) ?? []),
                              for (final c in changes) {...c, 'timestamp': DateTime.now().toUtc().toIso8601String(), 'editedBy': _who},
                            ];
                            body['changes'] = 'Fee structure updated: ${changes.map((c) => '${c['field']}: ${c['oldValue']} → ${c['newValue']}').join('; ')}';
                            body['editedBy'] = _who;
                            await _put(body);
                            if (sheet.mounted) Navigator.pop(sheet, true);
                          } catch (e) {
                            if (sheet.mounted) {
                              setSheet(() {
                                busy = false;
                                sheetError = friendly(e);
                              });
                            }
                          }
                        },
                  child: Text(busy ? 'Saving…' : 'Save fees'),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
    for (final c in [...fee.values, ...disc.values, ...reason.values]) {
      c.dispose();
    }
    if (ok == true) await _load();
  }

  Future<void> _removeCustomFee(Map cf) async {
    if (!await confirmDialog(context, 'Remove the custom fee "${cf['name']}"?', yes: 'Remove', danger: true)) return;
    try {
      final body = _base();
      body['customFees'] = [for (final x in ((_s['custom_fees'] as List?) ?? []).whereType<Map>()) if ('${x['id']}' != '${cf['id']}') x];
      body['changes'] = 'Removed custom fee ${cf['name']}';
      body['editedBy'] = _who;
      await _put(body);
      await _load();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  // ---- photo --------------------------------------------------------------------------------------------

  Future<void> _photo() async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (x == null) return;
    final bytes = await x.readAsBytes();
    final lower = x.name.toLowerCase();
    if (!(lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')) || bytes.length > 5 * 1024 * 1024) {
      if (mounted) setState(() => _photoMsg = 'Photo upload failed (JPEG/PNG, max 5MB)');
      return;
    }
    try {
      await apiOf(context).upload('/api/people/photo/${_s['student_id']}', bytes, x.name, lower.endsWith('.png') ? 'image/png' : 'image/jpeg');
      if (mounted) setState(() {
            _photoTick++;
            _photoMsg = 'Photo updated.';
          });
    } catch (e) {
      if (mounted) setState(() => _photoMsg = friendly(e));
    }
  }

  Future<void> _removePhoto() async {
    if (!await confirmDialog(context, "Remove this student's photo?", yes: 'Remove', danger: true)) return;
    try {
      await apiOf(context).delete('/api/people/photo/${_s['student_id']}');
      if (mounted) setState(() {
            _photoTick++;
            _photoMsg = 'Photo removed.';
          });
    } catch (e) {
      if (mounted) setState(() => _photoMsg = friendly(e));
    }
  }

  Future<void> _parentLogin() async {
    final has = _on(_s['father_has_login']);
    final msg = has ? "Reset ${_s['name']}'s father's login password? The current password will stop working immediately." : "Generate a login password for ${_s['name']}'s father's phone number?";
    if (!await confirmDialog(context, msg, yes: has ? 'Reset' : 'Generate', danger: has)) return;
    try {
      final r = await apiOf(context).post('/api/super-admin/students/${_s['id']}/password') as Map;
      if (mounted) {
        await showCredentials(context, 'Parent', r['username'], r['password']);
        await _load();
      }
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  // ---- screen -------------------------------------------------------------------------------------------

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text('${_s['name']}')),
        body: _loading
            ? const Center(child: LoadingView('Loading…'))
            : _error != null
                ? Center(child: ErrorRetry(error: _error!, onRetry: () {
                    setState(() {
                      _loading = true;
                      _error = null;
                    });
                    _load();
                  }))
                : RefreshIndicator(
                    onRefresh: _load,
                    child: ListView(padding: const EdgeInsets.all(16), children: [
                      SegmentTabs(labels: _labels, index: _tab.clamp(0, _labels.length - 1), onChanged: (i) => setState(() => _tab = i)),
                      const SizedBox(height: 12),
                      switch (_labels[_tab.clamp(0, _labels.length - 1)]) {
                        'Profile' => ProfileTab(
                            key: ValueKey('profile-$_photoTick-${_s['last_edited_at']}'),
                            s: _s, canEdit: widget.canEdit, isSuper: _isSuper, who: _who, classes: _classes, routes: _routes, villages: _villages, structures: _structures,
                            photoTick: _photoTick, photoMsg: _photoMsg, onPhoto: _photo, onRemovePhoto: _removePhoto, onParentLogin: _parentLogin, onSaved: _load, put: _put),
                        'Fee & Payment' => _feesTab(),
                        'Receipts' => _receiptsTab(),
                        'Marks' => MarksTab(marks: _marks),
                        'Attendance' => AttendanceTab(sid: '${_s['id']}', records: _attendance),
                        _ => _documentsTab(),
                      },
                    ]),
                  ),
      );

  // ---- Fee & Payment tab --------------------------------------------------------------------------------

  Widget _feesTab() {
    final alloc = _allocation();
    final total = totalFee(_s);
    final paid = feesPaid(_s);
    final custom = ((_s['custom_fees'] as List?) ?? []).whereType<Map>().toList();
    final feeEdits = ((_s['fee_edits'] as List?) ?? []).whereType<Map>().toList().reversed.toList();
    num totalPaid = 0;
    for (final c in _collections) {
      totalPaid += _n(c['amount']);
    }
    // the teacher's read-only view: total, paid and balance are enough
    if (!widget.canEdit) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        AppCard(
          child: InfoGrid([
            InfoCell.text('Total fee', formatInr(total)),
            InfoCell.text('Paid', formatInr(paid), color: AppColors.emerald700),
            InfoCell.text('Balance due', formatInr(total - paid > 0 ? total - paid : 0), color: AppColors.rose600),
          ]),
        ),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_lastReceipt != null)
        AppCard(
          color: AppColors.emerald50,
          borderColor: AppColors.emerald100,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Payment Recorded!', style: TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700)),
            Text('Receipt $_lastReceipt', style: const TextStyle(color: AppColors.emerald700)),
            const SizedBox(height: 6),
            ElevatedButton.icon(onPressed: () => _downloadReceipt(_lastReceipt!), icon: const Icon(LucideIcons.download, size: 16), label: const Text('Download Receipt')),
          ]),
        ),
      AppCard(
        child: InfoGrid([
          InfoCell.text('Total fee', formatInr(total)),
          InfoCell.text('Paid', formatInr(paid), color: AppColors.emerald700),
          InfoCell.text('Balance due', formatInr(total - paid > 0 ? total - paid : 0), color: AppColors.rose600),
        ]),
      ),
      if (paid - total > 0) infoBanner('Extra amount collected: ${formatInr(paid - total)}', bg: AppColors.amber50, fg: AppColors.amber800),
      if (widget.canEdit) ...[
        const SizedBox(height: 10),
        Row(children: [
          Expanded(child: ElevatedButton.icon(onPressed: _pay, icon: const Icon(LucideIcons.indianRupee, size: 16), label: const Text('Make Payment'))),
          const SizedBox(width: 10),
          Expanded(child: OutlinedButton.icon(onPressed: _editFees, icon: const Icon(LucideIcons.pencil, size: 16), label: const Text('Edit Structure'))),
        ]),
      ],
      const SizedBox(height: 10),
      for (final h in _visible)
        Builder(builder: (context) {
          final a = alloc[h.$2];
          final rteLocked = _rte && _rteExempt.contains(h.$3);
          final reason = ((_s['fee_edits'] as List?) ?? []).whereType<Map>().where((e) => '${e['field']}'.contains(h.$1)).map((e) => '${e['reason'] ?? ''}').lastOrNull ?? '';
          return Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(h.$1, style: const TextStyle(fontWeight: FontWeight.w700))),
                  if (rteLocked) miniPill('RTE – locked at ₹0') else if ((a?.pending ?? 1) <= 0 && _net(_s, h.$3) > 0) miniPill('✓ Fully Paid – locked'),
                ]),
                const SizedBox(height: 4),
                Wrap(spacing: 14, runSpacing: 2, children: [
                  Text('Fee ${formatInr(rteLocked ? 0 : _n(_s[h.$3]))}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
                  Text('Discount ${formatInr(_n(_s['${h.$3}_discount']))}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
                  Text('Net ${formatInr(_net(_s, h.$3))}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  Text('Paid ${formatInr(a?.paid ?? 0)}', style: const TextStyle(fontSize: 12, color: AppColors.emerald700)),
                  Text('Pending ${formatInr(a?.pending ?? 0)}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: (a?.pending ?? 0) > 0 ? AppColors.rose600 : AppColors.emerald600)),
                ]),
                if (reason.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text('Reason: $reason', style: const TextStyle(fontSize: 11.5, color: AppColors.gray500))),
              ]),
            ),
          );
        }),
      if (custom.isNotEmpty) ...[
        const SizedBox(height: 8),
        const CardTitle('Custom fees'),
        for (final cf in custom)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                Expanded(child: Text('${cf['name']}', style: const TextStyle(fontWeight: FontWeight.w700))),
                Text(formatInr(_n(cf['amount']) - _n(cf['discount']))),
                if (widget.canEdit) IconButton(icon: const Icon(LucideIcons.trash2, size: 18, color: AppColors.rose600), onPressed: () => _removeCustomFee(cf)),
              ]),
            ),
          ),
      ],
      const SizedBox(height: 10),
      const CardTitle('Payment history'),
      if (_collections.isEmpty) const EmptyNote('No payments yet.'),
      for (final c in _collections)
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: AppCard(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${c['receipt_no']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text('${formatDateIn('${c['date']}')} ${formatTime12(pick(c, ['time']))} · ${pick(c, ['payment_mode'])} · ${pick(c, ['collected_by'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                ]),
              ),
              Text(formatInr(_n(c['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700)),
            ]),
          ),
        ),
      if (_collections.isNotEmpty)
        AppCard(
          color: AppColors.gray50,
          padding: const EdgeInsets.all(12),
          child: Column(children: [
            Row(children: [const Expanded(child: Text('Total paid', style: TextStyle(fontWeight: FontWeight.w700))), Text(formatInr(totalPaid), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700))]),
            Row(children: [const Expanded(child: Text('Balance due', style: TextStyle(fontWeight: FontWeight.w700))), Text(formatInr(total - paid > 0 ? total - paid : 0), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose600))]),
          ]),
        ),
      if (_isSuper && feeEdits.isNotEmpty) ...[
        const SizedBox(height: 14),
        const CardTitle('Fee edit history'),
        for (final e in feeEdits)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${e['field']}: ${e['oldValue']} → ${e['newValue']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                Text('${e['reason'] ?? ''}', style: const TextStyle(color: AppColors.gray600, fontSize: 12.5)),
                Text('${e['editedBy'] ?? ''} · ${_stamp(e['timestamp'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
              ]),
            ),
          ),
      ],
    ]);
  }

  // ---- Receipts tab: receipts and the paid / pending statements ----------------------------------------

  final Set<String> _paidSel = {};
  final Set<String> _pendingSel = {};

  Widget _receiptsTab() {
    final alloc = _allocation();
    final heads = _visible;
    Widget chips(Set<String> sel, bool Function((String, String, String, String, String)) enabled, String Function((String, String, String, String, String)) tag) => Wrap(spacing: 8, runSpacing: 4, children: [
          for (final h in heads)
            FilterChip(
              label: Text('${h.$1} · ${tag(h)}', style: const TextStyle(fontSize: 12)),
              selected: sel.contains(h.$2),
              onSelected: enabled(h) ? (on) => setState(() => on ? sel.add(h.$2) : sel.remove(h.$2)) : null,
            ),
        ]);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Expanded(child: CardTitle('Paid fee details')),
            TextButton(
              onPressed: () => setState(() {
                final ok = heads.where((h) => (alloc[h.$2]?.paid ?? 0) > 0).map((h) => h.$2);
                if (_paidSel.length == ok.length) {
                  _paidSel.clear();
                } else {
                  _paidSel.addAll(ok);
                }
              }),
              child: const Text('Select All'),
            ),
          ]),
          chips(_paidSel, (h) => (alloc[h.$2]?.paid ?? 0) > 0, (h) => (alloc[h.$2]?.paid ?? 0) > 0 ? formatInr(alloc[h.$2]!.paid) : 'N/A'),
          const SizedBox(height: 8),
          ElevatedButton.icon(
            onPressed: () {
              if (_paidSel.isEmpty) return showSnack(context, 'Please select at least one fee!', error: true);
              downloadPdf(context, '/api/pdf/fee-statement?studentId=${_s['id']}&type=paid&heads=${_paidSel.join(',')}', 'PaidFeeDetails_${safeName('${_s['name']}')}.pdf');
            },
            icon: const Icon(LucideIcons.download, size: 16),
            label: const Text('Download paid fee details'),
          ),
        ]),
      ),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Expanded(child: CardTitle('Pending fee details')),
            TextButton(
              onPressed: () => setState(() {
                final ok = heads.where((h) => (alloc[h.$2]?.pending ?? 0) > 0).map((h) => h.$2);
                if (_pendingSel.length == ok.length) {
                  _pendingSel.clear();
                } else {
                  _pendingSel.addAll(ok);
                }
              }),
              child: const Text('Select All'),
            ),
          ]),
          chips(_pendingSel, (h) => (alloc[h.$2]?.pending ?? 0) > 0, (h) => (alloc[h.$2]?.pending ?? 0) > 0 ? '${formatInr(alloc[h.$2]!.pending)} pending' : '✓ Paid'),
          const SizedBox(height: 8),
          ElevatedButton.icon(
            onPressed: () {
              if (_pendingSel.isEmpty) return showSnack(context, 'No pending fees found for selected items!', error: true);
              downloadPdf(context, '/api/pdf/fee-statement?studentId=${_s['id']}&type=pending&heads=${_pendingSel.join(',')}', 'PendingFeeDetails_${safeName('${_s['name']}')}.pdf');
            },
            icon: const Icon(LucideIcons.download, size: 16),
            label: const Text('Download pending fee details'),
          ),
        ]),
      ),
      const SizedBox(height: 12),
      const CardTitle('Receipts'),
      if (_collections.isEmpty) const EmptyNote('No payments yet.'),
      for (final c in _collections)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${c['receipt_no']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text('${formatDateIn('${c['date']}')} · ${pick(c, ['payment_mode'])} · by ${pick(c, ['collected_by'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                ]),
              ),
              Text(formatInr(_n(c['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700)),
              IconButton(icon: const Icon(LucideIcons.download, size: 18), onPressed: () => _downloadReceipt('${c['receipt_no']}')),
            ]),
          ),
        ),
    ]);
  }

  // ---- Documents tab ------------------------------------------------------------------------------------

  Future<void> _editCertificate() async {
    final base = _base();
    final ok = await showFormSheet(
      context,
      title: 'Edit Certificate Details',
      initial: base,
      fields: [
        FieldDef('name', 'Student Name', filter: nameFilter(), required: true),
        const FieldDef('gender', 'Gender', type: FieldType.select, options: [('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')]),
        const FieldDef('dob', 'Date of Birth', type: FieldType.date),
        FieldDef('caste', 'Caste Category', filter: lettersDigitsSpace()),
        FieldDef('fatherName', "Father's Name", filter: nameFilter(), required: true),
        FieldDef('motherName', "Mother's Name", filter: nameFilter()),
        FieldDef('village', 'Village', filter: addressFilter(50)),
        FieldDef('taluk', 'Taluk', filter: addressFilter(50)),
        FieldDef('city', 'City / District', filter: addressFilter(50)),
        FieldDef('admissionNumber', 'Admission Number', filter: codeFilter()),
        FieldDef('satsNumber', 'SATS Number', filter: digitsMax(20)),
      ],
      confirm: "Save these details to the student's record? The certificate uses them.",
      onSave: (v) async {
        await _put({...base, ...v, 'changes': 'Updated certificate details', 'editedBy': _who});
      },
    );
    if (ok) await _load();
  }

  /// The two Kannada government certificates (Namune-2 and Annexure-C) need details the student record does not hold. They are
  /// asked here (prefilled from the record and the school settings), sent as the `extra` query and never saved to the student.
  Future<void> _certificate(String label, String slug, {required bool tables, bool download = false}) async {
    final className = _className('${_s['class']}');
    final admitted = '${_s['date_of_admission'] ?? ''}'.split('T').first;
    final adm = '${_s['admission_number'] ?? ''}'.trim();
    String setting(String k, String fallback) => '${_settings[k] ?? ''}'.trim().isEmpty ? fallback : '${_settings[k]}'.trim();
    // the certificates are printed in Kannada: class names, place and school are Kannada text too
    final village = setting('school_village_kn', 'ಊರು');
    final initial = <String, dynamic>{
      if (!tables) ...{'classFrom': '', 'classTo': _classKn(className), 'yearPassed': _year, 'leavingDate': ''},
      'place': village,
      'issueDate': todayIso(),
      'sVillage': village,
      'sName': setting('school_name_kn', 'ಕ್ಯುಟಾ ಶಾಲೆ'),
      'sTaluk': setting('school_taluk_kn', 'ತಾಲೂಕು'),
      'sDistrict': setting('school_district_kn', 'ಜಿಲ್ಲೆ'),
      'headmaster': setting('headmaster_name_kn', ''),
      if (tables) ...{'r1cls': _classKn(className), 'r1from': admitted, 'r1ref': adm, 'e1cls': _classKn(className), 'e1year': _year, 'e1ref': adm},
    };
    final fields = <FieldDef>[
      if (!tables) ...const [
        FieldDef('classFrom', 'Studied from class', maxLength: 30),
        FieldDef('classTo', 'Studied up to class', maxLength: 30),
        FieldDef('yearPassed', 'Year of the exam passed', maxLength: 20),
        FieldDef('leavingDate', 'Date of leaving the school', type: FieldType.date),
      ],
      const FieldDef('place', 'Place', maxLength: 60),
      const FieldDef('issueDate', 'Date of issue', type: FieldType.date),
      const FieldDef('sName', 'School name (Kannada)', maxLength: 100),
      const FieldDef('sVillage', 'School village / town (Kannada)', maxLength: 60),
      const FieldDef('sTaluk', 'School taluk (Kannada)', maxLength: 60),
      const FieldDef('sDistrict', 'School district (Kannada)', maxLength: 60),
      const FieldDef('headmaster', 'Head master / principal (Kannada)', maxLength: 80),
      if (tables) ...[
        for (var i = 1; i <= 4; i++) ...[
          FieldDef('r${i}cls', 'Class $i: class / stage', maxLength: 40),
          FieldDef('r${i}from', 'Class $i: from', type: FieldType.date),
          FieldDef('r${i}to', 'Class $i: to', type: FieldType.date),
          FieldDef('r${i}ref', 'Class $i: record reference', maxLength: 30),
        ],
        for (var i = 1; i <= 4; i++) ...[
          FieldDef('e${i}cls', 'Exam $i: class / exam', maxLength: 40),
          FieldDef('e${i}year', 'Exam $i: year', maxLength: 20),
          FieldDef('e${i}result', 'Exam $i: result', type: FieldType.select, options: const [('', '—'), ('ಉತ್ತೀರ್ಣ', 'Passed'), ('ಅನುತ್ತೀರ್ಣ', 'Failed')]),
          FieldDef('e${i}ref', 'Exam $i: record reference', maxLength: 30),
        ],
      ],
    ];
    Json? picked;
    final ok = await showFormSheet(
      context,
      title: label,
      initial: initial,
      fields: fields,
      saveLabel: download ? 'Download' : 'Preview',
      onSave: (v) async => picked = v,
    );
    final v = picked;
    if (!ok || v == null || !mounted) return;
    String g(String k) => '${v[k] ?? ''}'.trim();
    final extra = <String, dynamic>{
      'classFrom': g('classFrom'), 'classTo': g('classTo'), 'yearPassed': g('yearPassed'), 'leavingDate': g('leavingDate'),
      'place': g('place'), 'issueDate': g('issueDate'),
      'school': {'name': g('sName'), 'village': g('sVillage'), 'taluk': g('sTaluk'), 'district': g('sDistrict'), 'headmaster': g('headmaster')},
      'rows': [
        for (var i = 1; i <= 4; i++)
          if (g('r${i}cls').isNotEmpty || g('r${i}from').isNotEmpty || g('r${i}to').isNotEmpty || g('r${i}ref').isNotEmpty)
            {'cls': g('r${i}cls'), 'from': g('r${i}from'), 'to': g('r${i}to'), 'ref': g('r${i}ref')},
      ],
      'exams': [
        for (var i = 1; i <= 4; i++)
          if (g('e${i}cls').isNotEmpty || g('e${i}year').isNotEmpty || g('e${i}result').isNotEmpty || g('e${i}ref').isNotEmpty)
            {'cls': g('e${i}cls'), 'year': g('e${i}year'), 'result': g('e${i}result'), 'ref': g('e${i}ref')},
      ],
    };
    final path = '/api/pdf/$slug?studentId=${_s['id']}&extra=${Uri.encodeComponent(jsonEncode(extra))}';
    final file = '${safeName(label)}_${safeName('${_s['name']}')}.pdf';
    if (download) {
      await downloadPdf(context, path, file);
    } else {
      await previewPdf(context, path, file, title: label);
    }
  }

  /// "LKG" -> "ಎಲ್.ಕೆ.ಜಿ", "Class 3" / "3rd Standard" -> "3ನೇ ತರಗತಿ" (the same rule as the website's classKn).
  String _classKn(String name) {
    final t = name.trim();
    const known = {'nursery': 'ನರ್ಸರಿ', 'lkg': 'ಎಲ್.ಕೆ.ಜಿ', 'ukg': 'ಯು.ಕೆ.ಜಿ', 'navodaya': 'ನವೋದಯ'};
    final k = known[t.toLowerCase().replaceAll(' ', '')];
    if (k != null) return k;
    final m = RegExp(r'^(?:class|std|standard)?\s*(\d{1,2})(?:st|nd|rd|th)?\s*(?:class|std|standard)?$', caseSensitive: false).firstMatch(t);
    return m == null ? t : '${int.parse(m.group(1)!)}ನೇ ತರಗತಿ';
  }

  /// "Edit": the student's Kannada name, parents and address printed on the two Kannada certificates. Each field starts with the
  /// saved text or the server's automatic suggestion; saving keeps them on the student for next time.
  Future<void> _editKannada() async {
    Json d;
    try {
      d = Map<String, dynamic>.from(await apiOf(context).get('/api/super-admin/students/${_s['id']}/kannada') as Map);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
      return;
    }
    if (!mounted) return;
    final saved = Map<String, dynamic>.from((d['saved'] as Map?) ?? {}), sug = Map<String, dynamic>.from((d['suggested'] as Map?) ?? {});
    String f(String k) => '${saved[k] ?? ''}'.trim().isNotEmpty ? '${saved[k]}' : '${sug[k] ?? ''}';
    await showFormSheet(
      context,
      title: 'Edit Certificate Details (Kannada)',
      initial: {for (final k in ['name', 'father', 'mother', 'village', 'taluk', 'district']) k: f(k)},
      fields: const [
        FieldDef('name', 'Student name (Kannada)', maxLength: 80),
        FieldDef('father', "Father's name (Kannada)", maxLength: 80),
        FieldDef('mother', "Mother's name (Kannada)", maxLength: 80),
        FieldDef('village', 'Village (Kannada)', maxLength: 60),
        FieldDef('taluk', 'Taluk (Kannada)', maxLength: 60),
        FieldDef('district', 'District (Kannada)', maxLength: 60),
      ],
      confirm: 'Save these Kannada details on the student? The Kannada certificates use them.',
      onSave: (v) async {
        await apiOf(context).patch('/api/super-admin/students/${_s['id']}/kannada', {for (final e in v.entries) e.key: '${e.value ?? ''}'.trim()});
      },
    );
  }

  /// One document: its name on its own line, the actions underneath (Preview, Download, Edit), so long names never squeeze the buttons.
  Widget _docRow(String title, List<Widget> actions, {String? note}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.gray800)),
          if (note != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text(note, style: const TextStyle(color: AppColors.gray500, fontSize: 12, height: 1.3))),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: actions),
        ]),
      );

  Widget _docAction(String label, IconData icon, VoidCallback onPressed) => OutlinedButton.icon(
        onPressed: onPressed,
        icon: Icon(icon, size: 16),
        label: Text(label),
        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 12), textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
      );

  /// Preview / Download of a server-made PDF, plus Edit when the screen may edit.
  Widget _docButtons(String label, String slug, {String? extra, VoidCallback? onEdit, String editLabel = 'Edit', String? note}) {
    final path = '/api/pdf/$slug?studentId=${_s['id']}${extra ?? ''}';
    final file = '${safeName(label)}_${safeName('${_s['name']}')}.pdf';
    return _docRow(label, [
      _docAction('Preview', LucideIcons.eye, () => previewPdf(context, path, file, title: label)),
      _docAction('Download', LucideIcons.download, () => downloadPdf(context, path, file)),
      if (onEdit != null) _docAction(editLabel, LucideIcons.pencil, onEdit),
    ], note: note);
  }

  /// The two Kannada government certificates: a details form first (classes studied, dates ...), then Preview or Download.
  Widget _certButtons(String label, String slug, {required bool tables, String? note}) => _docRow(label, [
        _docAction('Preview', LucideIcons.eye, () => _certificate(label, slug, tables: tables)),
        _docAction('Download', LucideIcons.download, () => _certificate(label, slug, tables: tables, download: true)),
        if (widget.canEdit) _docAction('Edit', LucideIcons.pencil, _editKannada),
      ], note: note);

  Widget _documentsTab() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const CardTitle('Certificates'),
            _docButtons('Drudikarana Patra', 'drudikarana', onEdit: widget.canEdit ? _editCertificate : null),
            const Divider(height: 1),
            _docButtons('Study Certificate', 'study-certificate', onEdit: widget.canEdit ? _editCertificate : null),
          ]),
        ),
        const SizedBox(height: 10),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const CardTitle('Kannada government certificates'),
            _certButtons('Rural Study Certificate (Namune-2)', 'rural-study-certificate', tables: false, note: 'Printed in Kannada. Check the Kannada name and address with Edit first.'),
            const Divider(height: 1),
            _certButtons('Study Certificate 371(J) (Annexure-C)', 'study-certificate-371j', tables: true, note: 'Printed in Kannada, for the Hyderabad-Karnataka region.'),
          ]),
        ),
        const SizedBox(height: 10),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const CardTitle('Report cards'),
            _docButtons('Semester 1', 'report-card', extra: '&kind=sem1'),
            const Divider(height: 1),
            _docButtons('Semester 2', 'report-card', extra: '&kind=sem2'),
            const Divider(height: 1),
            _docButtons('Annual', 'report-card', extra: '&kind=annual'),
          ]),
        ),
      ]);
}

// =========================================================================================================
// Profile tab: view and edit
// =========================================================================================================

class ProfileTab extends StatefulWidget {
  final Json s;
  final bool canEdit, isSuper;
  final String who;
  final List<Json> classes, routes, villages, structures;
  final int photoTick;
  final String? photoMsg;
  final VoidCallback onPhoto, onRemovePhoto, onParentLogin;
  final Future<void> Function() onSaved;
  final Future<void> Function(Json body) put;
  const ProfileTab({
    super.key,
    required this.s,
    required this.canEdit,
    required this.isSuper,
    required this.who,
    required this.classes,
    required this.routes,
    required this.villages,
    required this.structures,
    required this.photoTick,
    required this.photoMsg,
    required this.onPhoto,
    required this.onRemovePhoto,
    required this.onParentLogin,
    required this.onSaved,
    required this.put,
  });
  @override
  State<ProfileTab> createState() => _ProfileTabState();
}

class _ProfileTabState extends State<ProfileTab> {
  bool get _teacher => context.read<StaffState>().role == StaffRole.teacher;
  bool _editing = false;
  bool _busy = false;
  final Map<String, TextEditingController> _c = {};
  final Map<String, String?> _err = {};
  late String _gender, _dob, _doa, _cls, _section, _dropPoint;
  int? _routeId;
  String? _villageId;   // the drop point; it decides the route
  final _reason = TextEditingController();
  String? _reasonErr;

  Json get s => widget.s;
  TextEditingController _t(String k) => _c.putIfAbsent(k, () => TextEditingController());

  static const _keys = ['name', 'aadhaar', 'caste', 'pincode', 'village', 'taluk', 'city', 'fatherName', 'motherName', 'fatherPhone', 'motherPhone', 'admissionNumber', 'regNo', 'rollNo', 'satsNumber', 'penNumber', 'fatherAadhaar', 'otherDetails'];
  static const _cols = {
    'name': 'name', 'aadhaar': 'aadhaar', 'caste': 'caste', 'pincode': 'pincode', 'village': 'village', 'taluk': 'taluk', 'city': 'city',
    'fatherName': 'father_name', 'motherName': 'mother_name', 'fatherPhone': 'father_phone', 'motherPhone': 'mother_phone',
    'admissionNumber': 'admission_number', 'regNo': 'reg_no', 'rollNo': 'roll_no', 'satsNumber': 'sats_number', 'penNumber': 'pen_number', 'fatherAadhaar': 'father_aadhaar', 'otherDetails': 'other_details',
  };

  @override
  void initState() {
    super.initState();
    _reset();
  }

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    _reason.dispose();
    super.dispose();
  }

  void _reset() {
    for (final k in _keys) {
      _t(k).text = '${s[_cols[k]] ?? ''}'.replaceAll('null', '');
    }
    _gender = '${s['gender'] ?? 'Male'}';
    _dob = _dateOnly(s['dob']);
    _doa = _dateOnly(s['date_of_admission']);
    _cls = '${s['class'] ?? ''}';
    _section = '${s['section'] ?? ''}';
    _routeId = s['transport_route_id'] == null ? null : int.tryParse('${s['transport_route_id']}');
    _dropPoint = '${s['drop_point'] ?? ''}'.replaceAll('null', '');
    _villageId = findVillage(widget.villages, id: s['drop_village_id'], name: _dropPoint)?['id']?.toString();
    _reason.clear();
    _reasonErr = null;
    _err.clear();
  }

  String _className(String id) => pick(widget.classes.firstWhere((c) => '${c['id']}' == id, orElse: () => {}), ['name'], id);
  List<String> _sections(String cls) => ((widget.classes.firstWhere((c) => '${c['id']}' == cls, orElse: () => {})['sections'] as List?) ?? []).map((e) => '$e').toList();
  Json? _route(int? id) => widget.routes.where((r) => r['id'] == id).firstOrNull;
  List<Json> _stops(int? id) => id == null ? [] : widget.villages.where((v) => '${v['route_ids'] ?? ''}'.split(',').contains('$id')).toList();

  String? _check(String key) {
    final v = _t(key).text.trim();
    switch (key) {
      case 'name':
        return v.isEmpty ? 'Student Name is required' : null;
      case 'aadhaar':
      case 'fatherAadhaar':
        final d = v.replaceAll(RegExp(r'\D'), '');
        return d.isNotEmpty && d.length != 12 ? 'Enter all 12 digits (XXXX-XXXX-XXXX)' : null;
      case 'pincode':
        return v.isNotEmpty && v.length != 6 ? 'Enter all 6 digits' : null;
      case 'fatherName':
        return v.isEmpty ? "Father's Name is required" : null;
      case 'fatherPhone':
        return v.isEmpty ? "Father's Phone is required" : (v.length != 10 ? 'Enter exactly 10 digits' : null);
      case 'motherPhone':
        return v.isNotEmpty && v.length != 10 ? 'Enter exactly 10 digits' : null;
    }
    return null;
  }

  Widget _field(String key, String label, {List<TextInputFormatter>? filter, TextInputType? kb, bool required = false, int maxLines = 1}) {
    if (!_editing) {
      final v = _t(key).text;
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, style: kLabel), const SizedBox(height: 2), Text(v.isEmpty ? '—' : v, style: kValue)]),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Focus(
        onFocusChange: (has) {
          if (!has) setState(() => _err[key] = _check(key));
        },
        child: TextField(
          controller: _t(key),
          keyboardType: kb,
          maxLines: maxLines,
          maxLength: maxLines > 1 ? 500 : null,
          inputFormatters: filter,
          onChanged: (_) => setState(() => _err[key] = null),
          decoration: InputDecoration(labelText: '$label${required ? ' *' : ''}', errorText: _err[key]),
        ),
      ),
    );
  }

  Widget _viewRow(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, style: kLabel), const SizedBox(height: 2), Text(value.isEmpty ? '—' : value, style: kValue)]),
      );

  Future<void> _save() async {
    _err.clear();
    for (final k in ['name', 'aadhaar', 'fatherAadhaar', 'pincode', 'fatherName', 'fatherPhone', 'motherPhone']) {
      final e = _check(k);
      if (e != null) _err[k] = e;
    }
    setState(() {});
    if (_err.isNotEmpty) return;
    if (_reason.text.trim().isEmpty) {
      setState(() => _reasonErr = 'Reason is required before saving.');
      return;
    }
    if (!await confirmDialog(context, "Save changes to this student's details?", yes: 'Save')) return;
    setState(() => _busy = true);
    try {
      final body = snakeToCamel(s);
      body['dob'] = _dob;
      body.addAll({
        for (final k in _keys) k: _t(k).text.trim(),
        'gender': _gender,
        'dateOfAdmission': _doa,
        'class': _cls,
        'section': _section,
        'transportRouteId': _routeId,
        'dropVillageId': _villageId == null ? null : int.tryParse(_villageId!),
        'dropPoint': _dropPoint.isEmpty ? null : _dropPoint,
      });
      final hasTransport = _on(s['has_transport']);
      final rte = _on(s['is_rto']);
      var van = _n(s['van_fee']);
      if (hasTransport) {
        final stop = findVillage(widget.villages, id: _villageId, name: _dropPoint);
        final rate = _n(widget.structures.isEmpty ? 0 : 0);
        van = stop == null ? 0 : (_n(stop['distance_km']) * (await _rate())).round();
        if (rate < 0) van = 0;
      }
      body['vanFee'] = van;
      final classChanged = _cls != '${s['class']}' || _section != '${s['section']}';
      if (classChanged) {
        final fs = widget.structures.where((f) => '${f['school']}' == '${s['school']}' && '${f['class']}' == _cls && '${f['student_type']}' == '${s['student_type']}' && ('${f['section'] ?? ''}').isEmpty).firstOrNull ??
            widget.structures.where((f) => '${f['school']}' == '${s['school']}' && '${f['class']}' == _cls && '${f['student_type']}' == '${s['student_type']}').firstOrNull;
        if (fs != null) {
          for (final h in _payHeads) {
            if (h.$2 == 'vanFee' || h.$2 == 'previousYearPending') continue;
            var f = _n(fs[h.$3]);
            if (rte && (h.$2 == 'tuitionFee' || h.$2 == 'developmentFee')) f = 0;
            body[h.$2] = f;
            final old = _n(s['${h.$3}_discount']);
            body['${h.$2}Discount'] = rte && (h.$2 == 'tuitionFee' || h.$2 == 'developmentFee') ? 0 : (old < f ? old : f);
          }
        }
      }
      body['changes'] = 'Updated student details: ${_reason.text.trim()}';
      body['editedBy'] = widget.who;
      await widget.put(body);
      if (!mounted) return;
      setState(() {
        _editing = false;
        _busy = false;
      });
      await widget.onSaved();
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, friendly(e), error: true);
      }
    }
  }

  Future<num> _rate() async {
    try {
      final st = (await apiOf(context).get('/api/super-admin/system-settings') as Map)['settings'] as Map?;
      return _n(st?['transport_rate_per_km']);
    } catch (_) {
      return 0;
    }
  }

  @override
  Widget build(BuildContext context) {
    final route = _route(_routeId);
    final transportLabel = _on(s['has_hostel']) && _on(s['has_transport']) ? 'Both' : (_on(s['has_hostel']) ? 'Hostel' : (_on(s['has_transport']) ? 'Van' : 'Self'));
    final history = ((s['edit_history'] as List?) ?? []).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      AppCard(
        child: Row(children: [
          KeyedSubtree(key: ValueKey(widget.photoTick), child: PersonAvatar(name: '${s['name']}', studentId: pick(s, ['student_id']), gender: pick(s, ['gender']), size: 64)),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${s['name']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
              Text('${_className('${s['class']}')} ${s['section']} · ${pick(s, ['student_id'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12.5)),
              Text('${pick(s, ['student_type'])} · ${pick(s, ['school'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12.5)),
            ]),
          ),
        ]),
      ),
      if (widget.canEdit)
        Wrap(spacing: 4, children: [
          TextButton.icon(onPressed: widget.onPhoto, icon: const Icon(LucideIcons.upload, size: 16), label: const Text('Upload photo')),
          TextButton.icon(onPressed: widget.onRemovePhoto, icon: const Icon(LucideIcons.trash2, size: 16), label: const Text('Remove photo')),
        ]),
      if (widget.photoMsg != null) infoBanner(widget.photoMsg!, bg: AppColors.emerald50, fg: AppColors.emerald700),
      if (widget.canEdit && pick(s, ['father_phone']).isNotEmpty)
        AppCard(
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            const Text('Parent Login:', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: widget.onParentLogin,
                icon: const Icon(LucideIcons.keyRound, size: 14),
                label: Text(_on(s['father_has_login']) ? "Reset Father's Login" : "Generate Father's Login", style: const TextStyle(fontSize: 12)),
              ),
            ),
          ]),
        ),
      const SizedBox(height: 8),
      if (widget.canEdit)
        Row(children: [
          const Spacer(),
          if (!_editing)
            ElevatedButton.icon(onPressed: () => setState(() => _editing = true), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 40)), icon: const Icon(LucideIcons.pencil, size: 16), label: const Text('Edit'))
          else ...[
            TextButton(onPressed: _busy ? null : () => setState(() {
                  _editing = false;
                  _reset();
                }), child: const Text('Cancel')),
            ElevatedButton.icon(onPressed: _busy ? null : _save, style: ElevatedButton.styleFrom(minimumSize: const Size(0, 40)), icon: const Icon(LucideIcons.save, size: 16), label: Text(_busy ? 'Saving…' : 'Save')),
          ],
        ]),
      if (_editing)
        AppCard(
          color: AppColors.amber50,
          borderColor: _reasonErr != null ? AppColors.rose600 : AppColors.amber200,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Reason for Editing * (mandatory)', style: TextStyle(fontWeight: FontWeight.w900, color: AppColors.amber800, fontSize: 12.5)),
            const SizedBox(height: 6),
            TextField(controller: _reason, onChanged: (_) => setState(() => _reasonErr = null), decoration: InputDecoration(hintText: 'e.g. Name spelling correction, DOB update…', errorText: _reasonErr)),
            const SizedBox(height: 4),
            Text('Edited by: ${widget.who} · ${DateTime.now().toString().split('.').first}', style: const TextStyle(color: AppColors.amber800, fontSize: 12)),
          ]),
        ),
      const SizedBox(height: 8),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('Personal Information', icon: LucideIcons.user),
          _field('name', 'Student Name', required: true, filter: nameFilter()),
          if (_editing) ...[
            const FieldLabel('Date of Birth'),
            DateField(value: _dob, onChanged: (v) => setState(() => _dob = v)),
            const FieldLabel('Gender'),
            DropdownField(value: _gender, items: const [('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')], onChanged: (v) => setState(() => _gender = v ?? _gender)),
            const SizedBox(height: 10),
          ] else ...[
            _viewRow('Date of Birth', _dob.isEmpty ? '' : formatDateIn(_dob)),
            _viewRow('Gender', _gender),
          ],
          // Aadhaar, father's Aadhaar, SATS, PEN and caste are office-only: hidden from teachers
          if (!_teacher) ...[
            _field('aadhaar', 'Aadhaar Number', filter: [AadhaarFormatter()], kb: TextInputType.number),
            _field('caste', 'Caste Category', filter: lettersDigitsSpace()),
          ],
        ]),
      ),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('Admission Details', icon: LucideIcons.school),
          if (_editing) ...[
            const FieldLabel('Class'),
            DropdownField(value: _cls, items: [for (final c in widget.classes) ('${c['id']}', '${c['name']}')], onChanged: (v) => setState(() {
                  _cls = v ?? _cls;
                  if (!_sections(_cls).contains(_section)) _section = _sections(_cls).firstOrNull ?? _section;
                })),
            const FieldLabel('Section'),
            DropdownField(value: _section, items: [for (final x in _sections(_cls)) (x, x)], onChanged: (v) => setState(() => _section = v ?? _section)),
            const FieldLabel('Date of Admission'),
            DateField(value: _doa, onChanged: (v) => setState(() => _doa = v)),
            const SizedBox(height: 10),
          ] else ...[
            _viewRow('Class', '${_className('${s['class']}')} ${s['section'] ?? ''}'),
            _viewRow('Student Type', pick(s, ['student_type'])),
            _viewRow('Date of Admission', _doa.isEmpty ? '' : formatDateIn(_doa)),
            _viewRow('Admission Year', pick(s, ['admission_year'])),
          ],
          _field('admissionNumber', 'Admission Number', filter: codeFilter()),
          _field('regNo', 'Registration Number', filter: codeFilter()),
          _field('rollNo', 'Roll Number', filter: codeFilter()),
          if (!_teacher) ...[
            _field('satsNumber', 'SATS Number', filter: digitsMax(20), kb: TextInputType.number),
            _field('penNumber', 'PEN Number', filter: digitsMax(11), kb: TextInputType.number),
            _field('fatherAadhaar', "Father's Aadhaar Number (optional)", filter: [AadhaarFormatter()], kb: TextInputType.number),
          ],
          _field('otherDetails', 'Other details', maxLines: 3),
        ]),
      ),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('Address', icon: LucideIcons.mapPin),
          _field('village', 'Village', filter: addressFilter(50)),
          _field('taluk', 'Taluk', filter: addressFilter(50)),
          _field('city', 'City / District', filter: addressFilter(50)),
          _field('pincode', 'Pincode', filter: digitsMax(6), kb: TextInputType.number),
        ]),
      ),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('Parent / Guardian', icon: LucideIcons.users),
          _field('fatherName', "Father's Name", required: true, filter: nameFilter()),
          _field('fatherPhone', "Father's Phone", required: true, filter: digitsMax(10), kb: TextInputType.phone),
          _field('motherName', "Mother's Name", filter: nameFilter()),
          _field('motherPhone', "Mother's Phone", filter: digitsMax(10), kb: TextInputType.phone),
        ]),
      ),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('Transport', icon: LucideIcons.bus),
          _viewRow('Travel Mode', transportLabel),
          _viewRow('Hostel', _on(s['has_hostel']) ? 'Yes' : 'No'),
          _viewRow('Navodaya', _on(s['has_navodaya']) ? 'Yes' : 'No'),
          if (_on(s['has_transport'])) ...[
            if (_editing) ...[
              const FieldLabel('Drop point / Village'),
              DropdownField(value: _villageId, hint: 'Village', items: dropPointItems(widget.villages, widget.routes), onChanged: (v) => setState(() {
                    final vRow = findVillage(widget.villages, id: v);
                    _villageId = v;
                    _dropPoint = '${vRow?['name'] ?? ''}';
                    final r = routeOfVillage(widget.routes, vRow);
                    _routeId = r == null ? null : int.tryParse('${r['id']}');
                  })),
              const Padding(padding: EdgeInsets.only(top: 4), child: Text('The route, bus and driver follow from the drop point.', style: TextStyle(fontSize: 11, color: AppColors.gray500))),
            ] else ...[
              _viewRow('Route', route == null ? '' : '${route['route_no']} · ${route['route_name']}'),
              _viewRow('Drop Point', _dropPoint),
            ],
            if (route != null) ...[
              _viewRow('Bus Number', pick(route, ['bus_number'])),
              _viewRow('Driver', pick(route, ['driver_name'])),
              _viewRow('Driver Phone', pick(route, ['driver_phone'])),
              _viewRow('Coverage areas', _stops(_routeId).map((v) => '${v['name']}').join(', ')),
            ],
          ],
        ]),
      ),
      if (widget.isSuper && history.isNotEmpty) ...[
        const SizedBox(height: 10),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const CardTitle('Edit History', icon: LucideIcons.history),
            for (final e in history.reversed)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${e['changes'] ?? ''}', style: const TextStyle(fontSize: 13)),
                  Text('${e['editedBy'] ?? ''} · ${_stamp(e['timestamp'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
                ]),
              ),
          ]),
        ),
      ],
    ]);
  }
}

// =========================================================================================================
// Marks tab
// =========================================================================================================

({List<Map<String, dynamic>> rows, num obtained, num max, num pct, String grade}) _examSummary(Json rec) {
  final subs = ((rec['subject_marks'] as List?) ?? []).whereType<Map>().toList();
  final rows = <Map<String, dynamic>>[];
  for (final sm in subs) {
    final isGrade = sm['isGradeSubject'] == true || sm['isGradeSubject'] == 1 || sm['grade'] != null;
    if (isGrade) {
      rows.add({'subject': sm['subject'], 'max': 0, 'obtained': 0, 'grade': sm['grade'] ?? '—', 'isGrade': true});
    } else {
      final ob = _n(sm['obtainedMarks']), mx = _n(sm['maxMarks']);
      final ab = sm['absent'] == true || sm['absent'] == 1;   // "Ab": counted as 0
      rows.add({'subject': sm['subject'], 'max': mx, 'obtained': ab ? 0 : ob, 'grade': ab ? 'Ab' : webGrade(mx > 0 ? ob / mx * 100 : 0), 'isGrade': false, 'absent': ab});
    }
  }
  final marksOnly = rows.where((r) => r['isGrade'] != true);
  final ob = marksOnly.fold<num>(0, (a, r) => a + (r['obtained'] as num));
  final mx = marksOnly.fold<num>(0, (a, r) => a + (r['max'] as num));
  final pct = mx > 0 ? ob / mx * 100 : 0;
  return (rows: rows, obtained: ob, max: mx, pct: pct, grade: mx == 0 ? '—' : webGrade(pct));
}

class MarksTab extends StatefulWidget {
  final List<Json> marks;
  const MarksTab({super.key, required this.marks});
  @override
  State<MarksTab> createState() => _MarksTabState();
}

class _MarksTabState extends State<MarksTab> {
  int? _sel;
  @override
  Widget build(BuildContext context) {
    if (widget.marks.isEmpty) return const EmptyNote('No marks recorded.\nMarks appear once entered under Exams.');
    if (_sel != null) {
      final rec = widget.marks.where((m) => m['id'] == _sel).firstOrNull;
      if (rec == null) return const SizedBox.shrink();
      final sum = _examSummary(rec);
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TextButton.icon(onPressed: () => setState(() => _sel = null), icon: const Icon(LucideIcons.arrowLeft, size: 16), label: const Text('Back to all exams')),
        AppCard(
          color: AppColors.teal50,
          child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${rec['exam_type']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)), Text('${rec['academic_year']}', style: const TextStyle(color: AppColors.gray500, fontSize: 12))])),
            Text('${_trim(sum.obtained)} / ${_trim(sum.max)}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppColors.teal700)),
          ]),
        ),
        const SizedBox(height: 8),
        InfoGrid([InfoCell.text('Total Marks', '${_trim(sum.obtained)} / ${_trim(sum.max)}'), InfoCell.text('Percentage', '${sum.pct.toStringAsFixed(1)}%'), InfoCell.text('Grade', sum.grade)]),
        const SizedBox(height: 10),
        const CardTitle('Subject-wise Marks'),
        for (final r in sum.rows)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                Expanded(child: Text('${r['subject']}${r['isGrade'] == true ? ' (Grade)' : ''}', style: const TextStyle(fontWeight: FontWeight.w700))),
                Text(r['isGrade'] == true ? '—' : r['absent'] == true ? 'Ab / ${_trim(r['max'] as num)}' : '${_trim(r['obtained'] as num)} / ${_trim(r['max'] as num)}'),
                const SizedBox(width: 10),
                Text(r['isGrade'] == true || (r['max'] as num) <= 0 ? '—' : '${((r['obtained'] as num) / (r['max'] as num) * 100).toStringAsFixed(1)}%'),
                const SizedBox(width: 10),
                miniPill('${r['grade']}'),
              ]),
            ),
          ),
        AppCard(
          color: AppColors.gray50,
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            const Expanded(child: Text('Total', style: TextStyle(fontWeight: FontWeight.w900))),
            Text('${_trim(sum.obtained)} / ${_trim(sum.max)}', style: const TextStyle(fontWeight: FontWeight.w900)),
            const SizedBox(width: 10),
            Text('${sum.pct.toStringAsFixed(1)}%', style: const TextStyle(fontWeight: FontWeight.w900)),
            const SizedBox(width: 10),
            miniPill(sum.grade),
          ]),
        ),
        const SizedBox(height: 10),
        const CardTitle('Grade Reference'),
        Wrap(spacing: 8, runSpacing: 6, children: [for (final g in gradeLegend) miniPill('${g.$1}  ${g.$2}')]),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('${widget.marks.length} exam${widget.marks.length == 1 ? '' : 's'} with marks — tap to view details', style: const TextStyle(color: AppColors.gray500, fontSize: 12, fontWeight: FontWeight.w600)),
      const SizedBox(height: 6),
      for (final rec in widget.marks)
        Builder(builder: (context) {
          final sum = _examSummary(rec);
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.all(14),
              child: InkWell(
                onTap: () => setState(() => _sel = rec['id'] as int?),
                child: Row(children: [
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${rec['exam_type']}', style: const TextStyle(fontWeight: FontWeight.w900)), Text('${rec['academic_year']}', style: const TextStyle(color: AppColors.gray500, fontSize: 12))])),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [Text('${_trim(sum.obtained)} / ${_trim(sum.max)}', style: const TextStyle(fontWeight: FontWeight.w900)), Text('${sum.pct.toStringAsFixed(1)}%', style: const TextStyle(color: AppColors.gray500, fontSize: 12))]),
                  const SizedBox(width: 10),
                  miniPill(sum.grade),
                ]),
              ),
            ),
          );
        }),
    ]);
  }

  String _trim(num n) => n % 1 == 0 ? '${n.toInt()}' : n.toStringAsFixed(1);
}

// =========================================================================================================
// Attendance tab
// =========================================================================================================

class AttendanceTab extends StatelessWidget {
  final String sid;
  final List<Json> records;
  const AttendanceTab({super.key, required this.sid, required this.records});

  @override
  Widget build(BuildContext context) {
    final days = <(String, String)>[];
    for (final r in records) {
      final e = ((r['entries'] as List?) ?? []).whereType<Map>().where((x) => '${x['studentId']}' == sid).firstOrNull;
      if (e != null) days.add((_dateOnly(r['date']), '${e['status']}'));
    }
    days.sort((a, b) => b.$1.compareTo(a.$1));
    if (days.isEmpty) return const EmptyNote('No attendance marked yet.');
    final present = days.where((d) => d.$2 == 'Present').length;
    final absent = days.length - present;
    final pct = present / days.length * 100;
    final byMonth = <String, List<(String, String)>>{};
    for (final d in days) {
      byMonth.putIfAbsent(d.$1.substring(0, 7), () => []).add(d);
    }
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      summaryRow([
        SummaryTile('Total Days', '${days.length}'),
        SummaryTile('Present', '$present', color: AppColors.emerald700),
        SummaryTile('Absent', '$absent', color: AppColors.rose600),
        SummaryTile('Attendance', '${pct.toStringAsFixed(1)}%', color: SchoolConfig.attendanceGood(pct) ? AppColors.emerald700 : AppColors.rose600),
      ]),
      const SizedBox(height: 8),
      infoBanner(SchoolConfig.attendanceGood(pct) ? 'Good Standing' : 'Below ${SchoolConfig.attendanceMinPercent}% — attendance needs attention', bg: SchoolConfig.attendanceGood(pct) ? AppColors.emerald50 : AppColors.rose50, fg: SchoolConfig.attendanceGood(pct) ? AppColors.emerald700 : AppColors.rose700),
      for (final m in byMonth.entries) ...[
        const SizedBox(height: 8),
        Builder(builder: (context) {
          final p = m.value.where((d) => d.$2 == 'Present').length;
          final parts = m.key.split('-');
          return Row(children: [
            Expanded(child: Text('${months[int.parse(parts[1]) - 1]} ${parts[0]}', style: const TextStyle(fontWeight: FontWeight.w900))),
            Text('P $p  ·  A ${m.value.length - p}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
          ]);
        }),
        const SizedBox(height: 4),
        for (final d in m.value)
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: AppCard(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              child: Row(children: [
                Expanded(child: Text('${formatDateIn(d.$1)}  ${names[DateTime.parse(d.$1).weekday - 1]}')),
                Text(d.$2, style: TextStyle(fontWeight: FontWeight.w800, color: d.$2 == 'Present' ? AppColors.emerald600 : AppColors.rose600)),
              ]),
            ),
          ),
      ],
    ]);
  }
}
