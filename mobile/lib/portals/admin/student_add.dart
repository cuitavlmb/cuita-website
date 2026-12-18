import 'package:flutter/material.dart';
import '../../config/school_config.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../fees.dart';
import '../forms.dart' show InlineError;
import '../portal_kit.dart';
import '../validators.dart';
import 'drop_point.dart';

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);

/// Add a new student. The rules, boxes, fee lookup and messages follow the website's Add Student form.
class StudentAddScreen extends StatefulWidget {
  const StudentAddScreen({super.key});
  @override
  State<StudentAddScreen> createState() => _StudentAddScreenState();
}

class _StudentAddScreenState extends State<StudentAddScreen> {
  bool _loading = true;
  Object? _error;
  List<Json> _classes = [];
  List<Json> _structures = [];
  List<Json> _routes = [];
  List<Json> _villages = [];
  num _ratePerKm = 0;
  String _year = SchoolConfig.academicYearLabel();

  final Map<String, TextEditingController> _t = {};
  final Map<String, String?> _err = {};
  String? _cls;
  String? _section;
  String? _type;
  String? _gender;
  String _dob = '';
  String _doa = '';
  bool _rte = false;
  bool _navodaya = false;
  bool _hostel = false;
  bool _transport = false;
  String? _villageId;   // the drop point; it decides the route
  XFile? _photo;
  Uint8List? _photoBytes;
  final Map<String, TextEditingController> _fee = {};
  final Map<String, TextEditingController> _disc = {};
  final Map<String, TextEditingController> _reason = {};
  bool _busy = false;
  String? _formError; // the first problem, shown right above the Add Student button
  final GlobalKey _errKey = GlobalKey();

  TextEditingController _c(String k) => _t.putIfAbsent(k, () => TextEditingController());

  @override
  void initState() {
    super.initState();
    for (final h in feeHeads) {
      _fee[h.$2] = TextEditingController(text: '0');
      _disc[h.$2] = TextEditingController();
      _reason[h.$2] = TextEditingController();
    }
    _load();
  }

  @override
  void dispose() {
    for (final c in [..._t.values, ..._fee.values, ..._disc.values, ..._reason.values]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final api = apiOf(context);
      final r = await Future.wait([
        api.get('/api/super-admin/classes'),
        api.get('/api/super-admin/fee-structure'),
        api.get('/api/super-admin/routes'),
        api.get('/api/super-admin/villages'),
        api.get('/api/super-admin/system-settings'),
        api.get('/api/super-admin/students/next-id'),
      ]);
      final settings = ((r[4] as Map)['settings'] as Map?) ?? {};
      // the same preview the website shows: STU- and the highest student number + 1
      _c('studentId').text = '${(r[5] as Map)['studentId'] ?? ''}';
      if (mounted) {
        setState(() {
          _classes = listOf(r[0], 'classes');
          _structures = listOf(r[1], 'feeStructures');
          _routes = listOf(r[2], 'routes');
          _villages = listOf(r[3], 'villages');
          _ratePerKm = _n(settings['transport_rate_per_km']);
          _year = '${settings['academic_year'] ?? SchoolConfig.academicYearLabel()}';
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e;
          _loading = false;
        });
      }
    }
  }

  // ---- fee structure ------------------------------------------------------------------------------------

  Json? get _structure {
    if (_cls == null || _type == null) return null;
    final m = _structures.where((f) => '${f['class']}' == _cls && '${f['student_type']}' == _type && ('${f['section'] ?? ''}').isEmpty);
    return m.isEmpty ? null : m.first;
  }

  /// "incomplete" | "missing" | "empty" | "loaded"
  String get _status {
    if (_cls == null || _section == null || _type == null) return 'incomplete';
    final fs = _structure;
    if (fs == null) return 'missing';
    final any = feeHeads.where((h) => !['vanFee', 'previousYearPending'].contains(h.$2)).any((h) => _n(fs[h.$3]) > 0);
    return any ? 'loaded' : 'empty';
  }

  void _clearStructureFees() {
    for (final h in feeHeads) {
      if (h.$2 == 'vanFee' || h.$2 == 'previousYearPending') continue;
      _fee[h.$2]!.text = '0';
      _disc[h.$2]!.clear();
      _reason[h.$2]!.clear();
    }
  }

  void _refill() {
    final fs = _status == 'incomplete' ? null : _structure;
    if (fs == null) {
      _clearStructureFees();
      return;
    }
    for (final h in feeHeads) {
      if (h.$2 == 'vanFee' || h.$2 == 'previousYearPending') continue;
      var v = _n(fs[h.$3]);
      if (_rte && (h.$2 == 'tuitionFee' || h.$2 == 'developmentFee')) v = 0;
      _fee[h.$2]!.text = '$v';
      final d = _n(_disc[h.$2]!.text);
      if (d > v) _disc[h.$2]!.text = '$v';
    }
  }

  Json? get _villageRow => findVillage(_villages, id: _villageId);
  Json? get _route => routeOfVillage(_routes, _villageRow);

  void _setVillage(String? id) {
    _villageId = id;
    final v = _villageRow;
    _fee['vanFee']!.text = v == null ? '0' : '${(_n(v['distance_km']) * _ratePerKm).round()}';
  }

  bool get _navodayaClass => _cls == '4' || _cls == '5';

  num _feeOf(String key) => _n(_fee[key]!.text);
  num _discOf(String key) => _n(_disc[key]!.text);

  Json _feeRow(String key) => {
        for (final h in feeHeads)
          if (h.$2 == key || true) h.$3: _n(_fee[h.$2]!.text),
        for (final h in feeHeads) '${h.$3}_discount': _n(_disc[h.$2]!.text),
        'is_rto': _rte,
        'has_hostel': _hostel,
      };

  num get _total => totalFee({
        for (final h in feeHeads) h.$3: (h.$2 == 'vanFee' && !_transport) ? 0 : _n(_fee[h.$2]!.text),
        for (final h in feeHeads) '${h.$3}_discount': (h.$2 == 'vanFee' && !_transport) ? 0 : _n(_disc[h.$2]!.text),
        'is_rto': _rte,
        'has_hostel': _hostel,
      });

  // ---- save -----------------------------------------------------------------------------------------------

  bool _validate() {
    _err.clear();
    void need(String key, String msg) {
      if (_c(key).text.trim().isEmpty) _err[key] = msg;
    }

    need('name', 'Student Name is required');
    need('fatherName', "Father's Name is required");
    final fp = phone10Required(_c('fatherPhone').text.trim());
    if (fp != null) _err['fatherPhone'] = fp;
    final mp = phone10(_c('motherPhone').text.trim());
    if (mp != null) _err['motherPhone'] = mp;
    for (final (k, check) in [('aadhaar', aadhaar12), ('fatherAadhaar', aadhaar12), ('pincode', pincode6)]) {
      final e = check(_c(k).text.trim());
      if (e != null) _err[k] = e;
    }
    final dob = _dob.isEmpty ? 'Date of birth is required' : dobRange(_dob) == null ? null : 'Enter a valid date of birth';
    if (dob != null) _err['dob'] = dob;
    if (_gender == null) _err['gender'] = 'Gender is required';
    if (_cls == null) _err['class'] = 'Class is required';
    if (_section == null) _err['section'] = 'Section is required';
    if (_type == null) _err['type'] = 'Student type is required';
    if (_type == 'Regular' && _doa.isEmpty) _err['doa'] = 'Date of admission is required';
    if (_transport && _villageId == null) _err['village'] = 'Choose the drop point';
    for (final h in feeHeads) {
      if (h.$2 == 'vanFee' && !_transport) continue;
      if (h.$2 == 'hostelFee' && !_hostel) continue;
      final d = _discOf(h.$2);
      if (d > _feeOf(h.$2)) _err['d-${h.$2}'] = 'Discount cannot be more than the fee';
      if (d > 0 && _reason[h.$2]!.text.trim().isEmpty) _err['r-${h.$2}'] = 'Give a reason for this discount';
    }
    setState(() {});
    return _err.isEmpty;
  }

  Future<void> _save() async {
    if (!_validate()) {
      setState(() => _formError = _err.values.whereType<String>().firstOrNull ?? 'Please fix the highlighted fields');
      scrollToKey(_errKey);
      return;
    }
    setState(() => _formError = null);
    if (!await confirmDialog(context, 'Add new student ${_c('name').text.trim()}?', yes: 'Add student')) return;
    final who = context.read<StaffState>().name;
    final now = DateTime.now().toUtc().toIso8601String();
    final body = <String, dynamic>{
      'rollNo': _c('rollNo').text.trim(),
      'regNo': _c('regNo').text.trim(),
      'admissionNumber': _c('admissionNumber').text.trim(),
      'satsNumber': _c('satsNumber').text.trim(),
      'penNumber': _c('penNumber').text.trim(),
      'fatherAadhaar': _c('fatherAadhaar').text.trim(),
      'aadhaar': _c('aadhaar').text.trim(),
      'caste': _c('caste').text.trim(),
      'village': _c('homeVillage').text.trim(),
      'taluk': _c('taluk').text.trim(),
      'city': _c('city').text.trim(),
      'pincode': _c('pincode').text.trim(),
      'otherDetails': _c('otherDetails').text.trim(),
      'name': _c('name').text.trim(),
      'fatherName': _c('fatherName').text.trim(),
      'motherName': _c('motherName').text.trim(),
      'fatherPhone': _c('fatherPhone').text.trim(),
      'motherPhone': _c('motherPhone').text.trim(),
      'class': _cls,
      'section': _section,
      'studentType': _type,
      'gender': _gender,
      'dob': _dob,
      'age': (DateTime.now().difference(DateTime.parse(_dob)).inDays / 365.25).floor(),
      if (_type == 'Regular') 'dateOfAdmission': _doa,
      'admissionYear': _year,
      'school': SchoolConfig.shortName,
      'isRTO': _rte,
      'hasNavodaya': _navodayaClass && _navodaya,
      'hasHostel': _hostel,
      'hasTransport': _transport,
      'dropVillageId': _transport && _villageId != null ? int.tryParse(_villageId!) : null,
      'transportRouteId': _transport ? (_route?['id']) : null,   // the server sets it from the drop point anyway
      'dropPoint': _transport ? (_villageRow?['name']) : null,
      'createdBy': who,
      'feeEdits': <Json>[],
    };
    for (final h in feeHeads) {
      final skipVan = h.$2 == 'vanFee' && !_transport;
      final fee = skipVan ? 0 : _feeOf(h.$2);
      final d = skipVan ? 0 : _discOf(h.$2);
      body[h.$2] = fee;
      body['${h.$2}Discount'] = d;
      if (d > 0) (body['feeEdits'] as List).add({'timestamp': now, 'editedBy': who, 'field': '${h.$1} Discount', 'oldValue': 0, 'newValue': d, 'reason': _reason[h.$2]!.text.trim()});
    }
    setState(() => _busy = true);
    try {
      final r = await apiOf(context).post('/api/super-admin/students', body) as Map;
      if (_photoBytes != null) {
        try {
          final png = (_photo?.name ?? '').toLowerCase().endsWith('.png');
          await apiOf(context).upload('/api/people/photo/${r['studentId']}', _photoBytes!, _photo!.name, png ? 'image/png' : 'image/jpeg');
        } catch (_) {
          if (mounted) showSnack(context, "Student saved, but the photo upload failed. You can add it later from the student's profile.", error: true);
        }
      }
      if (mounted) Navigator.pop(context, r['id'] as int);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, friendly(e), error: true);
      }
    }
  }

  Future<void> _pickPhoto() async {
    final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (x == null) return;
    final bytes = await x.readAsBytes();
    final n = x.name.toLowerCase();
    if (!(n.endsWith('.jpg') || n.endsWith('.jpeg') || n.endsWith('.png'))) {
      if (mounted) showSnack(context, 'Only JPEG or PNG pictures can be used', error: true);
      return;
    }
    if (bytes.length > 5 * 1024 * 1024) {
      if (mounted) showSnack(context, 'The photo must be 5 MB or smaller', error: true);
      return;
    }
    setState(() {
      _photo = x;
      _photoBytes = bytes;
    });
  }

  // ---- widgets --------------------------------------------------------------------------------------------

  Widget _text(String key, String label, {List<TextInputFormatter>? filter, TextInputType? kb, String? Function(String)? check, bool readOnly = false, String? hint, int maxLines = 1}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Focus(
          onFocusChange: (has) {
            if (!has && check != null) setState(() => _err[key] = check(_c(key).text.trim()));
          },
          child: TextField(
            controller: _c(key),
            readOnly: readOnly,
            keyboardType: kb,
            maxLines: maxLines,
            inputFormatters: filter,
            onChanged: (_) {
              if (_err[key] != null) setState(() => _err[key] = null);
            },
            decoration: InputDecoration(labelText: label, hintText: hint, errorText: _err[key]),
          ),
        ),
      );

  Widget _err0(String key) => _err[key] == null ? const SizedBox.shrink() : Padding(padding: const EdgeInsets.only(top: 2, bottom: 6), child: Text(_err[key]!, style: const TextStyle(color: AppColors.rose700, fontSize: 12)));

  @override
  Widget build(BuildContext context) {
    final sections = _cls == null ? <String>[] : ((_classes.firstWhere((c) => '${c['id']}' == _cls, orElse: () => {})['sections'] as List?) ?? []).map((e) => '$e').toList();
    final status = _status;
    return Scaffold(
      appBar: AppBar(title: const Text('Add New Student')),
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
              : ListView(padding: const EdgeInsets.all(16), children: [
                  const CardTitle('Basic Information'),
                  _text('studentId', 'Student ID (preview)', readOnly: true),
                  _text('rollNo', 'Roll Number', filter: codeFilter()),
                  _text('regNo', 'Registration Number', filter: codeFilter()),
                  _text('admissionNumber', 'Admission Number', filter: codeFilter()),
                  _text('satsNumber', 'SATS Number', filter: digitsMax(20), kb: TextInputType.number),
                  _text('penNumber', 'PEN Number', filter: digitsMax(11), kb: TextInputType.number),
                  _text('otherDetails', 'Other Details (optional)', maxLines: 3, filter: [LengthLimitingTextInputFormatter(500)]),
                  _text('name', 'Student Name *', filter: nameFilter(), check: (v) => v.isEmpty ? 'Student Name is required' : null),
                  const FieldLabel('Gender *'),
                  DropdownField(value: _gender, hint: 'Gender', items: const [('Male', 'Male'), ('Female', 'Female'), ('Other', 'Other')], onChanged: (v) => setState(() {
                        _gender = v;
                        _err['gender'] = null;
                      })),
                  _err0('gender'),
                  const FieldLabel('Date of birth *'),
                  DateField(value: _dob, min: '1900-01-01', max: todayIso(), onChanged: (v) => setState(() {
                        _dob = v;
                        _err['dob'] = null;
                      })),
                  _err0('dob'),
                  const FieldLabel('Class *'),
                  DropdownField(value: _cls, hint: 'Class', items: [for (final c in _classes) ('${c['id']}', '${c['name']}')], onChanged: (v) => setState(() {
                        // changing the class starts the section and the type again and clears the fees from the old structure
                        _cls = v;
                        _section = null;
                        _type = null;
                        if (!_navodayaClass) _navodaya = false;
                        _err['class'] = null;
                        _clearStructureFees();
                      })),
                  _err0('class'),
                  const FieldLabel('Section *'),
                  IgnorePointer(ignoring: _cls == null, child: Opacity(opacity: _cls == null ? 0.5 : 1, child: DropdownField(value: _section, hint: 'Section', items: [for (final s in sections) (s, s)], onChanged: (v) => setState(() {
                        _section = v;
                        _type = null;
                        _err['section'] = null;
                        _clearStructureFees();
                      })))),
                  _err0('section'),
                  const FieldLabel('Student type *'),
                  IgnorePointer(ignoring: _section == null, child: Opacity(opacity: _section == null ? 0.5 : 1, child: DropdownField(value: _type, hint: 'Regular / New Admission', items: const [('Regular', 'Regular'), ('New Admission', 'New Admission')], onChanged: (v) => setState(() {
                        _type = v;
                        _err['type'] = null;
                        _refill();
                      })))),
                  _err0('type'),
                  if (_type == 'Regular') ...[
                    const FieldLabel('Date of admission *'),
                    DateField(value: _doa, onChanged: (v) => setState(() => _doa = v)),
                    _err0('doa'),
                  ],
                  if (_navodayaClass)
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Navodaya student'),
                      value: _navodaya,
                      activeThumbColor: AppColors.teal600,
                      onChanged: (v) => setState(() => _navodaya = v),
                    ),
                  const SizedBox(height: 6),
                  const CardTitle('Student photo'),
                  Row(children: [
                    ClipOval(child: SizedBox(width: 64, height: 64, child: _photoBytes == null ? Container(color: AppColors.gray100, child: const Icon(LucideIcons.user, color: AppColors.gray400)) : Image.memory(_photoBytes!, fit: BoxFit.cover))),
                    const SizedBox(width: 12),
                    OutlinedButton.icon(onPressed: _pickPhoto, icon: const Icon(LucideIcons.upload, size: 15), label: Text(_photoBytes == null ? 'Upload photo' : 'Replace')),
                    if (_photoBytes != null) TextButton(onPressed: () => setState(() {
                          _photo = null;
                          _photoBytes = null;
                        }), child: const Text('Remove')),
                  ]),
                  const SizedBox(height: 10),
                  // Same personal/address fields as the profile Edit form (they were only editable after adding)
                  const CardTitle('Personal details & address'),
                  _text('aadhaar', 'Aadhaar Number (optional)', filter: [AadhaarFormatter()], kb: TextInputType.number, check: aadhaar12, hint: 'XXXX-XXXX-XXXX'),
                  _text('caste', 'Caste Category', filter: lettersDigitsSpace()),
                  _text('homeVillage', 'Village', filter: addressFilter(50)),
                  _text('taluk', 'Taluk', filter: addressFilter(50)),
                  _text('city', 'City / District', filter: addressFilter(50)),
                  _text('pincode', 'Pincode', filter: digitsMax(6), kb: TextInputType.number, check: pincode6),
                  const SizedBox(height: 10),
                  const CardTitle('Parents'),
                  _text('fatherName', "Father's Name (Guardian/Caretaker if applicable) *", filter: nameFilter(), check: (v) => v.isEmpty ? "Father's Name is required" : null),
                  _text('fatherPhone', "Father's Phone *", filter: digitsMax(10), kb: TextInputType.phone, check: phone10Required),
                  _text('fatherAadhaar', "Father's Aadhaar Number (optional)", filter: [AadhaarFormatter()], kb: TextInputType.number, check: aadhaar12, hint: 'XXXX-XXXX-XXXX'),
                  _text('motherName', "Mother's name", filter: nameFilter()),
                  _text('motherPhone', "Mother's phone", filter: digitsMax(10), kb: TextInputType.phone, check: phone10),
                  const SizedBox(height: 10),
                  const CardTitle('RTE, hostel and transport'),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('RTE student'),
                    subtitle: const Text('Tuition, development and previous-year fees become ₹0'),
                    value: _rte,
                    activeThumbColor: AppColors.teal600,
                    onChanged: (v) async {
                      if (v && !await confirmDialog(context, 'Entered fee details for tuition, development and previous-year fees will be cleared for an RTE student. Continue?', yes: 'Mark as RTE')) return;
                      setState(() {
                        _rte = v;
                        if (v) {
                          _fee['previousYearPending']!.text = '0';
                          _disc['previousYearPending']!.clear();
                        }
                        _refill();
                      });
                    },
                  ),
                  if (_rte) infoBanner('RTE student: tuition, development and previous-year fees are ₹0 (application, admission, van and hostel fees still apply).', bg: AppColors.emerald50, fg: AppColors.emerald700),
                  SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('Hostel'), value: _hostel, activeThumbColor: AppColors.teal600, onChanged: (v) => setState(() => _hostel = v)),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('School transport'),
                    value: _transport,
                    activeThumbColor: AppColors.teal600,
                    onChanged: (v) => setState(() {
                      _transport = v;
                      if (!v) {
                        _villageId = null;
                        _fee['vanFee']!.text = '0';
                        _disc['vanFee']!.clear();
                      }
                    }),
                  ),
                  if (_transport) ...[
                    const FieldLabel('Drop Point / Village *'),
                    DropdownField(value: _villageId, hint: 'Village', items: dropPointItems(_villages, _routes), onChanged: (v) => setState(() {
                          _setVillage(v);
                          _err['village'] = null;
                        })),
                    RouteInfoBox(route: _route),
                    _err0('village'),
                  ],
                  const SizedBox(height: 14),
                  const CardTitle('Fees'),
                  if (status == 'incomplete') infoBanner('Choose the class, section and student type to load the fees from the Fee Structure.'),
                  if (status == 'missing') infoBanner('No fee structure exists for this class and student type yet. You can enter the fees by hand, or set the Fee Structure up first.', bg: AppColors.amber50, fg: AppColors.amber800),
                  if (status == 'empty') infoBanner('The fee structure for this class and type has every amount at ₹0. Enter the fees by hand if needed.', bg: AppColors.amber50, fg: AppColors.amber800),
                  if (status == 'loaded') infoBanner('Fees loaded from the Fee Structure. You can still change an amount or add a discount.'),
                  for (final h in feeHeads)
                    if (!(h.$2 == 'hostelFee' && !_hostel) && !(h.$2 == 'vanFee' && !_transport))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(h.$1, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                          const SizedBox(height: 4),
                          Row(children: [
                            Expanded(
                              child: TextField(
                                controller: _fee[h.$2],
                                keyboardType: TextInputType.number,
                                inputFormatters: moneyDigits(),
                                readOnly: _rte && ['tuitionFee', 'developmentFee', 'previousYearPending'].contains(h.$2),
                                onChanged: (_) => setState(() {}),
                                decoration: const InputDecoration(labelText: 'Fee', isDense: true),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: _disc[h.$2],
                                keyboardType: TextInputType.number,
                                inputFormatters: moneyDigits(),
                                onChanged: (_) => setState(() => _err['d-${h.$2}'] = null),
                                decoration: InputDecoration(labelText: 'Discount', isDense: true, errorText: _err['d-${h.$2}']),
                              ),
                            ),
                          ]),
                          if (_discOf(h.$2) > 0)
                            Padding(
                              padding: const EdgeInsets.only(top: 6),
                              child: TextField(
                                controller: _reason[h.$2],
                                onChanged: (_) => setState(() => _err['r-${h.$2}'] = null),
                                decoration: InputDecoration(labelText: 'Reason for Discount', isDense: true, errorText: _err['r-${h.$2}']),
                              ),
                            ),
                        ]),
                      ),
                  AppCard(
                    color: AppColors.teal50,
                    padding: const EdgeInsets.all(14),
                    child: Row(children: [
                      const Expanded(child: Text('Total Fee', style: TextStyle(fontWeight: FontWeight.w800))),
                      Text(formatInr(_total), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppColors.teal700)),
                    ]),
                  ),
                  const SizedBox(height: 16),
                  if (_formError != null) KeyedSubtree(key: _errKey, child: InlineError('$_formError (see the highlighted fields)')),
                  const SizedBox(height: 10),
                  ElevatedButton.icon(onPressed: _busy ? null : _save, icon: const Icon(LucideIcons.userPlus, size: 18), label: Text(_busy ? 'Saving…' : 'Add Student')),
                ]),
    );
  }
}
