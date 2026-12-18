import 'package:flutter/material.dart';
import '../../config/school_config.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../portal_kit.dart';

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);
String _s(dynamic v) => '${v ?? ''}';

// (label, camelKey, column) in the website's column order; hostel is a trailing reference column
const _base = [
  ('Application Fee', 'applicationFee', 'application_fee'),
  ('Admission Fee', 'admissionFee', 'admission_fee'),
  ('Tuition Fee', 'tuitionFee', 'tuition_fee'),
  ('Sports Fee', 'sportsFee', 'sports_fee'),
  ('Examination Fee', 'examinationFee', 'examination_fee'),
  ('Uniform Fee', 'uniformFee', 'uniform_fee'),
  ('Cultural Activities', 'culturalActivitiesFee', 'cultural_activities_fee'),
  ('Annual Day', 'annualDayFee', 'annual_day_fee'),
  ('Books Fee', 'booksFee', 'books_fee'),
  ('Others Fee', 'otherFee', 'other_fee'),
  ('Dev. Fee', 'developmentFee', 'development_fee'),
];
const _hostel = ('Hostel Fee', 'hostelFee', 'hostel_fee');
const _all = [..._base, _hostel];

num _total(Json r) => _base.fold<num>(0, (a, f) => a + _n(r[f.$3]));
String _ts(String v) => formatStamp(v);

class AdminFeeStructure extends StatefulWidget {
  const AdminFeeStructure({super.key});
  @override
  State<AdminFeeStructure> createState() => _AdminFeeStructureState();
}

class _AdminFeeStructureState extends State<AdminFeeStructure> {
  int _tab = 0;
  @override
  Widget build(BuildContext context) => Column(children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: SegmentTabs(labels: const ['Academic Fees', 'Transport Fees'], index: _tab, onChanged: (i) => setState(() => _tab = i))),
        Expanded(child: _tab == 0 ? const _AcademicFees() : const _TransportFees()),
      ]);
}

class _AcademicFees extends StatefulWidget {
  const _AcademicFees();
  @override
  State<_AcademicFees> createState() => _AcademicFeesState();
}

class _AcademicFeesState extends State<_AcademicFees> {
  int _tick = 0;
  String _type = 'All', _class = 'All Classes';
  String _sort = 'class';
  bool _asc = true;
  String? _error;

  Future<void> _edit(Json fs, List<Json> classes) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => _EditFeeScreen(fs: fs, classes: classes)));
    if (saved == true && mounted) setState(() => _tick++);
  }

  @override
  Widget build(BuildContext context) {
    final isSuper = context.read<StaffState>().role == StaffRole.superAdmin;
    return Loader<(List<Json>, List<Json>)>(
      key: ValueKey(_tick),
      load: () async {
        final api = apiOf(context);
        final r = await Future.wait([api.get('/api/super-admin/fee-structure'), api.get('/api/super-admin/classes')]);
        return (listOf(r[0], 'feeStructures'), listOf(r[1], 'classes'));
      },
      builder: (context, d, reload) {
        final (rows, classes) = d;
        final order = {for (var i = 0; i < classes.length; i++) _s(classes[i]['id']): i};
        String className(String id) => pick(classes.firstWhere((c) => _s(c['id']) == id, orElse: () => {}), ['name'], id);
        final shown = rows.where((fs) => (_type == 'All' || _s(fs['student_type']) == _type) && (_class == 'All Classes' || _s(fs['class']) == _class)).toList()
          ..sort((a, b) {
            int c;
            switch (_sort) {
              case 'class':
                c = (order[_s(a['class'])] ?? 99).compareTo(order[_s(b['class'])] ?? 99);
              case 'studentType':
                c = _s(a['student_type']).compareTo(_s(b['student_type']));
              case 'total':
                c = _total(a).compareTo(_total(b));
              default:
                final col = _all.firstWhere((f) => f.$2 == _sort).$3;
                c = _n(a[col]).compareTo(_n(b[col]));
            }
            return _asc ? c : -c;
          });
        final history = [
          for (final fs in rows)
            for (final h in ((fs['edit_history'] as List?) ?? []).whereType<Map>()) {...h.cast<String, dynamic>(), '_school': fs['school'], '_class': fs['class'], '_section': fs['section'], '_type': fs['student_type']},
        ]..sort((a, b) => _s(b['timestamp']).compareTo(_s(a['timestamp'])));
        return RefreshIndicator(
          onRefresh: () async => setState(() => _tick++),
          child: pageList([
            Row(children: [
              Expanded(child: DropdownField(value: _type, items: const [('All', 'All Types'), ('Regular', 'Regular'), ('New Admission', 'New Admission')], onChanged: (v) => setState(() => _type = v ?? 'All'))),
              const SizedBox(width: 8),
              Expanded(child: DropdownField(value: _class, items: [('All Classes', 'All Classes'), for (final c in classes) (_s(c['id']), _s(c['name']))], onChanged: (v) => setState(() => _class = v ?? 'All Classes'))),
            ]),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: DropdownField(value: _sort, items: [('class', 'Sort: Class'), ('studentType', 'Sort: Type'), for (final f in _base) (f.$2, 'Sort: ${f.$1}'), ('total', 'Sort: Total'), (_hostel.$2, 'Sort: ${_hostel.$1}')], onChanged: (v) => setState(() => _sort = v ?? 'class'))),
              IconButton(onPressed: () => setState(() => _asc = !_asc), icon: Icon(_asc ? LucideIcons.arrowUp : LucideIcons.arrowDown, color: const Color(0xFF3B82F6))),
            ]),
            const Text('Tap a fee structure to edit its fee values.', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
            if (_error != null) infoBanner('Save failed: $_error', bg: AppColors.rose50, fg: AppColors.rose700),
            if (shown.isEmpty) const EmptyNote('No fee structure found for this school/type combination.'),
            for (final fs in shown)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: AppCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(className(_s(fs['class'])), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
                      miniPill(_s(fs['student_type']) == 'New Admission' ? 'NA' : 'Reg'),
                      // only the super admin may change a fee structure: nobody else even sees the edit icon
                      if (isSuper) IconButton(icon: const Icon(LucideIcons.pencil, size: 18, color: Color(0xFF3B82F6)), onPressed: () => _edit(fs, classes)),
                    ]),
                    for (final f in _base) _line(f.$1, formatInr(_n(fs[f.$3]))),
                    const Divider(),
                    Row(children: [const Expanded(child: Text('Total', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(_total(fs)), style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF16A34A)))]),
                    _line(_hostel.$1, formatInr(_n(fs[_hostel.$3]))),
                  ]),
                ),
              ),
            if (isSuper) ...[
              const SizedBox(height: 16),
              const Text('Recent Fee Structure Edits', style: TextStyle(fontWeight: FontWeight.w900)),
              if (history.isEmpty) const EmptyNote('No edits recorded yet.'),
              for (final h in history.take(30))
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: AppCard(
                    padding: const EdgeInsets.all(12),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Wrap(spacing: 8, runSpacing: 4, children: [
                        miniPill(_s(h['_school'])),
                        Text('${className(_s(h['_class']))}${_s(h['_section']).isEmpty ? '' : ' / ${_s(h['_section'])}'}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                        miniPill(_s(h['_type'])),
                      ]),
                      const SizedBox(height: 4),
                      Text('${_s(h['editedBy'] ?? h['edited_by'])} · ${_ts(_s(h['timestamp']))}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                      Container(
                        margin: const EdgeInsets.only(top: 4),
                        padding: const EdgeInsets.all(8),
                        decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(8)),
                        child: Text(_s(h['changes']), style: const TextStyle(fontSize: 12)),
                      ),
                    ]),
                  ),
                ),
            ],
          ]),
        );
      },
    );
  }

  Widget _line(String k, String v) => Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(children: [Expanded(child: Text(k, style: const TextStyle(color: AppColors.gray600, fontSize: 13))), Text(v, style: const TextStyle(fontWeight: FontWeight.w600))]));
}

class _EditFeeScreen extends StatefulWidget {
  final Json fs;
  final List<Json> classes;
  const _EditFeeScreen({required this.fs, required this.classes});
  @override
  State<_EditFeeScreen> createState() => _EditFeeScreenState();
}

class _EditFeeScreenState extends State<_EditFeeScreen> {
  late final Map<String, TextEditingController> _c = {for (final f in _all) f.$2: TextEditingController(text: '${_n(widget.fs[f.$3]).toInt()}')};
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!await confirmDialog(context, 'Save changes to this fee structure?', yes: 'Save')) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await apiOf(context).post('/api/super-admin/fee-structure', {
        'class': widget.fs['class'],
        'section': widget.fs['section'] ?? '',
        'studentType': widget.fs['student_type'],
        'school': widget.fs['school'] ?? SchoolConfig.shortName,
        for (final f in _all) f.$2: int.tryParse(_c[f.$2]!.text) ?? 0,
        'lastUpdatedBy': context.read<StaffState>().name,
        'lastUpdatedAt': DateTime.now().toIso8601String(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = friendly(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final cls = pick(widget.classes.firstWhere((c) => _s(c['id']) == _s(widget.fs['class']), orElse: () => {}), ['name'], _s(widget.fs['class']));
    final total = _base.fold<num>(0, (a, f) => a + (int.tryParse(_c[f.$2]!.text) ?? 0));
    return Scaffold(
      appBar: AppBar(title: Text('$cls · ${_s(widget.fs['student_type'])}')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        for (final f in _all)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: TextField(controller: _c[f.$2], keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(12)], onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: f.$1, prefixText: '₹ ')),
          ),
        Text('Total (excluding hostel): ${formatInr(total)}', style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF16A34A))),
        if (_error != null) infoBanner('Save failed: $_error', bg: AppColors.rose50, fg: AppColors.rose700),
        const SizedBox(height: 14),
        ElevatedButton.icon(onPressed: _busy ? null : _save, icon: const Icon(LucideIcons.save, size: 16), label: Text(_busy ? 'Saving…' : 'Save')),
      ]),
    );
  }
}

class _TransportFees extends StatefulWidget {
  const _TransportFees();
  @override
  State<_TransportFees> createState() => _TransportFeesState();
}

class _TransportFeesState extends State<_TransportFees> {
  int _tick = 0;
  final _rate = TextEditingController();
  num? _loaded;
  bool _saving = false, _saved = false;
  String? _error;

  @override
  void dispose() {
    _rate.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final r = int.tryParse(_rate.text) ?? 0;
    if (!await confirmDialog(context, "Set the transport rate to ₹$r/km? This updates every village's computed van fee.", yes: 'Set rate')) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await apiOf(context).post('/api/super-admin/system-settings', {'key': 'transport_rate_per_km', 'value': '$r'});
      if (mounted) {
        setState(() {
          _saved = true;
          _tick++;
        });
        Future.delayed(const Duration(milliseconds: 2500), () {
          if (mounted) setState(() => _saved = false);
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = friendly(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isSuper = context.read<StaffState>().role == StaffRole.superAdmin;
    return Loader<(List<Json>, num)>(
      key: ValueKey(_tick),
      load: () async {
        final api = apiOf(context);
        final r = await Future.wait([api.get('/api/super-admin/villages'), api.get('/api/super-admin/system-settings')]);
        final rate = _n(((r[1] as Map)['settings'] as Map?)?['transport_rate_per_km']);
        return (listOf(r[0], 'villages'), rate);
      },
      builder: (context, d, reload) {
        final (villages, rate) = d;
        if (_loaded != rate) {
          _loaded = rate;
          _rate.text = '${rate.toInt()}';
        }
        final sorted = [...villages]..sort((a, b) => _s(a['name']).compareTo(_s(b['name'])));
        return pageList([
          AppCard(
            borderColor: const Color(0xFF99F6E4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('TRANSPORT RATE', style: TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w800, fontSize: 11.5)),
              const SizedBox(height: 4),
              const Text("Every village's yearly van fee is computed as distance (km) × this rate — the same rate applies to every route and class. Add or edit a village's distance in Transport Management.", style: TextStyle(color: AppColors.gray400, fontSize: 12)),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: TextField(controller: _rate, enabled: isSuper, readOnly: !isSuper, onChanged: (_) => setState(() {}), keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(12)], decoration: const InputDecoration(labelText: '₹ per km (yearly fee = km × rate)', prefixText: '₹ ', suffixText: '/ km'))),
                if (isSuper) ...[
                  const SizedBox(width: 10),
                  ElevatedButton(onPressed: _saving || (int.tryParse(_rate.text) ?? 0) == rate ? null : _save, style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48)), child: Text(_saving ? 'Saving…' : (_saved ? '✓ Saved!' : 'Save Rate'))),
                ],
              ]),
              if (_error != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_error!, style: const TextStyle(color: AppColors.rose700, fontSize: 12))),
            ]),
          ),
          const SizedBox(height: 10),
          if (sorted.isEmpty) const EmptyNote('No villages added yet — add villages in Transport Management → Villages.'),
          for (final v in sorted)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: AppCard(
                padding: const EdgeInsets.all(12),
                child: Row(children: [
                  Expanded(child: Text(_s(v['name']), style: const TextStyle(fontWeight: FontWeight.w700))),
                  Text('${_s(v['distance_km'])} km', style: const TextStyle(color: AppColors.gray600)),
                  const SizedBox(width: 14),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(formatInr((_n(v['distance_km']) * rate).round()), style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF0F766E))),
                    const Text('Yearly Fee', style: TextStyle(color: AppColors.gray400, fontSize: 10.5)),
                  ]),
                ]),
              ),
            ),
        ]);
      },
    );
  }
}
