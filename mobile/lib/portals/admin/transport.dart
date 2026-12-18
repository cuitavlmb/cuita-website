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
bool _on(dynamic v) => v == true || v == 1 || v == '1';

class _Data {
  final List<Json> routes, villages, students, staffs, classes;
  _Data(this.routes, this.villages, this.students, this.staffs, this.classes);
}

Future<_Data> _load(BuildContext context) async {
  final api = apiOf(context);
  final r = await Future.wait([api.get('/api/super-admin/dashboard-stats'), api.get('/api/super-admin/villages'), api.get('/api/super-admin/classes')]);
  final d = (r[0] as Map).cast<String, dynamic>();
  return _Data(listOf(d, 'routes'), listOf(r[1], 'villages'), listOf(d, 'students').where((s) => s['is_active'] != 0 && s['is_active'] != false).toList(), listOf(d, 'staffs'), listOf(r[2], 'classes'));
}

List<String> _routeIds(Json v) => _s(v['route_ids']).split(',').where((e) => e.isNotEmpty).toList();

class AdminTransport extends StatefulWidget {
  const AdminTransport({super.key});
  @override
  State<AdminTransport> createState() => _AdminTransportState();
}

class _AdminTransportState extends State<AdminTransport> {
  int _tab = 0;
  int _tick = 0;
  String _q = '';

  Future<void> _sync(_Data d, String routeLabel, String? newDriver, String? oldDriver) async {
    final api = apiOf(context);
    final who = context.read<StaffState>().name;
    Json body(Json st, String assigned, String changes) => {
          'name': st['name'],
          'role': st['role'],
          'phone': st['phone'],
          'email': st['email'],
          'joiningDate': _s(st['joining_date']).split('T').first,
          'salary': st['salary'],
          'address': st['address'],
          'assignedTo': assigned,
          'school': st['school'],
          'changes': changes,
          'editedBy': who,
        };
    bool isDriver(Json s) => _s(s['role']).toLowerCase().contains('driver');
    if (oldDriver != null && oldDriver.isNotEmpty && oldDriver != newDriver) {
      final prev = d.staffs.where((s) => _s(s['name']) == oldDriver && isDriver(s)).firstOrNull;
      if (prev != null && _s(prev['assigned_to']) == routeLabel) await api.put('/api/super-admin/staff/${prev['id']}', body(prev, '', 'Unassigned from route $routeLabel'));
    }
    if (newDriver != null && newDriver.isNotEmpty && newDriver != oldDriver) {
      final nd = d.staffs.where((s) => _s(s['name']) == newDriver && isDriver(s)).firstOrNull;
      if (nd != null && _s(nd['assigned_to']) != routeLabel) await api.put('/api/super-admin/staff/${nd['id']}', body(nd, routeLabel, 'Assigned to route $routeLabel'));
    }
  }

  Future<void> _edit(_Data d, Json? route) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => _RouteForm(route: route, d: d, sync: (label, nd, od) => _sync(d, label, nd, od))));
    if (saved == true && mounted) setState(() => _tick++);
  }

  Future<void> _delete(_Data d, Json route) async {
    final assigned = d.students.where((s) => _on(s['has_transport']) && '${s['transport_route_id']}' == '${route['id']}').length;
    if (assigned > 0) {
      await showDialog<void>(
        context: context,
        builder: (dlg) => AlertDialog(
          title: const Text('Cannot Delete'),
          content: Text('This route has $assigned student(s) assigned. Please reassign them before deleting this route.'),
          actions: [TextButton(onPressed: () => Navigator.pop(dlg), child: const Text('OK'))],
        ),
      );
      return;
    }
    if (!await confirmDialog(context, 'Delete route "${_s(route['route_name'])}"? This will remove all per-class fee data for this route.', yes: 'Delete', danger: true)) return;
    try {
      await apiOf(context).delete('/api/super-admin/routes/${route['id']}');
      await _sync(d, '${_s(route['route_name'])} (${_s(route['route_no'])})', null, _s(route['driver_name']));
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) => Loader<_Data>(
        key: ValueKey(_tick),
        load: () => _load(context),
        builder: (context, d, reload) {
          final onVans = d.students.where((s) => _on(s['has_transport'])).toList();
          final revenue = d.routes.fold<num>(0, (a, r) => a + onVans.where((s) => '${s['transport_route_id']}' == '${r['id']}').fold<num>(0, (x, s) => x + _n(s['van_fee'])));
          final q = _q.trim().toLowerCase();
          final shown = d.routes.where((r) => q.isEmpty || _s(r['route_name']).toLowerCase().contains(q) || _s(r['route_no']).toLowerCase().contains(q) || _s(r['driver_name']).toLowerCase().contains(q)).toList();
          return RefreshIndicator(
            onRefresh: () async => setState(() => _tick++),
            child: pageList([
              summaryRow([
                SummaryTile('Total Routes', '${d.routes.length}', color: const Color(0xFF1D4ED8)),
                SummaryTile('Students on Vans', '${onVans.length}', color: AppColors.emerald700),
                SummaryTile('Van Fee Revenue/yr', formatInr(revenue), color: const Color(0xFF7E22CE)),
              ]),
              const SizedBox(height: 12),
              SegmentTabs(labels: const ['Routes', 'Villages'], index: _tab, onChanged: (i) => setState(() => _tab = i)),
              const SizedBox(height: 10),
              if (_tab == 1)
                _Villages(d: d, onChanged: () => setState(() => _tick++))
              else ...[
                SearchBox(value: _q, hint: 'Search route / driver…', onChanged: (v) => setState(() => _q = v)),
                const SizedBox(height: 8),
                ElevatedButton.icon(onPressed: () => _edit(d, null), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add Route')),
                if (shown.isEmpty) EmptyNote(d.routes.isEmpty ? 'No routes added yet. Click "Add Route" to get started.' : 'No routes match the search.'),
                for (final r in shown)
                  Builder(builder: (context) {
                    final count = onVans.where((s) => '${s['transport_route_id']}' == '${r['id']}').length;
                    final areas = ((r['areas'] as List?) ?? []).whereType<Map>().map((a) => _s(a['name'])).where((e) => e.isNotEmpty).toList();
                    return Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: AppCard(
                        padding: EdgeInsets.zero,
                        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: const BoxDecoration(gradient: LinearGradient(colors: [Color(0xFF2563EB), Color(0xFF1D4ED8)]), borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Row(children: [
                                const Icon(LucideIcons.bus, color: Colors.white70, size: 18),
                                const SizedBox(width: 8),
                                Expanded(child: Text(_s(r['route_no']), style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900))),
                                IconButton(icon: const Icon(LucideIcons.users, size: 18, color: Colors.white), onPressed: () => _students(d, r)),
                                IconButton(icon: const Icon(LucideIcons.pencil, size: 18, color: Colors.white), onPressed: () => _edit(d, r)),
                                IconButton(icon: const Icon(LucideIcons.trash2, size: 18, color: Colors.white), onPressed: () => _delete(d, r)),
                              ]),
                              Text(_s(r['route_name']), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                              Text('Bus: ${_s(r['bus_number'])}', style: const TextStyle(color: Color(0xFFBFDBFE), fontSize: 12)),
                            ]),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Row(children: [
                                const Icon(LucideIcons.user, size: 16, color: AppColors.gray400),
                                const SizedBox(width: 8),
                                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(_s(r['driver_name']).isEmpty ? 'Not assigned' : _s(r['driver_name']), style: TextStyle(fontWeight: FontWeight.w700, fontStyle: _s(r['driver_name']).isEmpty ? FontStyle.italic : FontStyle.normal, color: _s(r['driver_name']).isEmpty ? AppColors.gray400 : AppColors.gray700)), Text(_s(r['driver_phone']), style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
                              ]),
                              if (areas.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(areas.join(' → '), style: const TextStyle(color: AppColors.gray500, fontSize: 12))),
                              const SizedBox(height: 10),
                              OutlinedButton.icon(onPressed: () => _students(d, r), icon: const Icon(LucideIcons.users, size: 14), label: Text('View $count Students')),
                            ]),
                          ),
                        ]),
                      ),
                    );
                  }),
              ],
            ]),
          );
        },
      );

  void _students(_Data d, Json route) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _RouteStudents(route: route, d: d)));
}

// ---------------------------------------------------------------------------------------------------------
// Route students
// ---------------------------------------------------------------------------------------------------------

class _RouteStudents extends StatefulWidget {
  final Json route;
  final _Data d;
  const _RouteStudents({required this.route, required this.d});
  @override
  State<_RouteStudents> createState() => _RouteStudentsState();
}

class _RouteStudentsState extends State<_RouteStudents> {
  String _q = '', _cls = 'All', _sec = 'All';

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    final all = d.students.where((s) => _on(s['has_transport']) && '${s['transport_route_id']}' == '${widget.route['id']}').toList();
    final order = d.classes.map((c) => _s(c['id'])).toList();
    final classes = all.map((s) => _s(s['class'])).toSet().toList()..sort((a, b) => order.indexOf(a).compareTo(order.indexOf(b)));
    final sections = _cls == 'All' ? <String>[] : (all.where((s) => _s(s['class']) == _cls).map((s) => _s(s['section'])).toSet().toList()..sort());
    String className(String id) => pick(d.classes.firstWhere((c) => _s(c['id']) == id, orElse: () => {}), ['name'], id);
    final q = _q.trim().toLowerCase();
    final filtered = all.where((s) {
      if (_cls != 'All' && _s(s['class']) != _cls) return false;
      if (_sec != 'All' && _s(s['section']) != _sec) return false;
      if (q.isNotEmpty && !_s(s['name']).toLowerCase().contains(q) && !_s(s['roll_no']).toLowerCase().contains(q) && !_s(s['admission_number']).toLowerCase().contains(q)) return false;
      return true;
    }).toList();
    final total = filtered.fold<num>(0, (a, s) => a + _n(s['van_fee']));
    return Scaffold(
      appBar: AppBar(title: Text('${_s(widget.route['route_no'])} · ${_s(widget.route['route_name'])}', style: const TextStyle(fontSize: 15))),
      body: pageList([
        Text('${filtered.length} of ${all.length} students', style: const TextStyle(color: AppColors.gray500)),
        const SizedBox(height: 8),
        SearchBox(value: _q, hint: 'Search name, roll no…', onChanged: (v) => setState(() => _q = v)),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(child: DropdownField(value: _cls, items: [('All', 'All Classes (${all.length})'), for (final c in classes) (c, '${className(c)} (${all.where((s) => _s(s['class']) == c).length})')], onChanged: (v) => setState(() {
                _cls = v ?? 'All';
                _sec = 'All';
              }))),
          const SizedBox(width: 8),
          Expanded(child: DropdownField(value: _sec, items: [('All', 'All Sections'), for (final s in sections) (s, 'Section $s')], onChanged: (v) => setState(() => _sec = v ?? 'All'))),
        ]),
        const SizedBox(height: 8),
        if (filtered.isEmpty) const EmptyNote('No students match the filter.'),
        for (var i = 0; i < filtered.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                SizedBox(width: 24, child: Text('${i + 1}', style: const TextStyle(color: AppColors.gray400, fontSize: 12))),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_s(filtered[i]['name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${_s(filtered[i]['admission_number']).isEmpty ? _s(filtered[i]['reg_no']) : _s(filtered[i]['admission_number'])} · ${className(_s(filtered[i]['class']))} – ${_s(filtered[i]['section'])} · Roll ${_s(filtered[i]['roll_no'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                    Text('📍 ${_s(filtered[i]['drop_point']).isEmpty ? '—' : _s(filtered[i]['drop_point'])}   📞 ${_s(filtered[i]['father_phone'])}', style: const TextStyle(color: Color(0xFF1D4ED8), fontSize: 12)),
                  ]),
                ),
                Text(formatInr(_n(filtered[i]['van_fee'])), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.emerald700)),
              ]),
            ),
          ),
        AppCard(color: AppColors.gray50, padding: const EdgeInsets.all(12), child: Row(children: [const Expanded(child: Text('Total van fee revenue')), Text('${formatInr(total)} / year', style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700))])),
      ]),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Add / edit route
// ---------------------------------------------------------------------------------------------------------

class _RouteForm extends StatefulWidget {
  final Json? route;
  final _Data d;
  final Future<void> Function(String label, String? newDriver, String? oldDriver) sync;
  const _RouteForm({required this.route, required this.d, required this.sync});
  @override
  State<_RouteForm> createState() => _RouteFormState();
}

class _RouteFormState extends State<_RouteForm> {
  late final _no = TextEditingController(text: _s(widget.route?['route_no']));
  late final _name = TextEditingController(text: _s(widget.route?['route_name']));
  late final _bus = TextEditingController(text: _s(widget.route?['bus_number']));
  late final _phone = TextEditingController(text: _s(widget.route?['driver_phone']));
  late String _driver = _s(widget.route?['driver_name']);
  String? _addStop;
  String _stopError = '';
  String? _error;
  bool _busy = false;
  final _touched = <String>{};
  late List<Json> _villages = widget.d.villages;

  @override
  void dispose() {
    for (final c in [_no, _name, _bus, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  String _err(String f) {
    final v = switch (f) { 'no' => _no.text, 'name' => _name.text, 'bus' => _bus.text, _ => _phone.text };
    switch (f) {
      case 'no':
        if (v.trim().isEmpty) return 'Required';
        if (!RegExp(r'^[a-zA-Z0-9-]+$').hasMatch(v)) return 'Alphanumeric and hyphens only (no spaces)';
        return v.length > 10 ? 'Max 10 characters' : '';
      case 'name':
        if (v.trim().isEmpty) return 'Required';
        return v.length > 50 ? 'Max 50 characters' : '';
      case 'bus':
        if (v.trim().isEmpty) return 'Required';
        if (!RegExp(r'^[a-zA-Z0-9]+$').hasMatch(v)) return 'Alphanumeric only (no spaces)';
        return v.length > 20 ? 'Max 20 characters' : '';
      default:
        return v.trim().isNotEmpty && !RegExp(r'^\d{10}$').hasMatch(v) ? 'Must be exactly 10 digits' : '';
    }
  }

  Widget _box(String f, TextEditingController c, String label, String hint, int max, List<TextInputFormatter> filter, {TextInputType? kb}) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Focus(
          onFocusChange: (has) {
            if (!has) setState(() => _touched.add(f));
          },
          child: TextField(
            controller: c,
            keyboardType: kb,
            inputFormatters: [...filter, LengthLimitingTextInputFormatter(max)],
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(labelText: label, hintText: hint, errorText: _touched.contains(f) && _err(f).isNotEmpty ? _err(f) : null, helperText: '${c.text.length}/$max'),
          ),
        ),
      );

  Future<void> _refetchVillages() async {
    final v = listOf(await apiOf(context).get('/api/super-admin/villages'), 'villages');
    if (mounted) setState(() => _villages = v);
  }

  Future<void> _addStopNow() async {
    final r = widget.route;
    if (_addStop == null || r == null) return;
    setState(() => _stopError = '');
    try {
      // a village is on one route only: if it is on another route it moves here, with its students
      final pre = await apiOf(context).get('/api/super-admin/routes/${r['id']}/stops?villageId=$_addStop') as Map;
      final cur = ((pre['currentRoutes'] as List?) ?? []).whereType<Map>().toList();
      if (cur.isNotEmpty) {
        if (!mounted) return;
        final n = (pre['students'] as num?)?.toInt() ?? 0;
        final from = '${cur.first['route_name']} (${cur.first['route_no']})';
        final moving = n > 0 ? " $n student${n > 1 ? 's' : ''} using this drop point will move to this route's bus." : '';
        final msg = 'This village is a stop on $from. Move it to this route?$moving';
        if (!await confirmDialog(context, msg, yes: 'Move')) return;
      }
      if (!mounted) return;
      await apiOf(context).post('/api/super-admin/routes/${r['id']}/stops', {'villageId': int.parse(_addStop!)});
      _addStop = null;
      await _refetchVillages();
    } catch (e) {
      if (mounted) setState(() => _stopError = friendly(e));
    }
  }

  Future<void> _removeStop(Json v) async {
    final r = widget.route;
    if (r == null) return;
    if (!await confirmDialog(context, 'Remove "${_s(v['name'])}" as a stop on this route?', yes: 'Remove', danger: true)) return;
    setState(() => _stopError = '');
    try {
      await apiOf(context).delete('/api/super-admin/routes/${r['id']}/stops/${v['id']}');
      await _refetchVillages();
    } catch (e) {
      if (mounted) setState(() => _stopError = friendly(e));
    }
  }

  Future<void> _save() async {
    if (['no', 'name', 'bus', 'phone'].any((f) => _err(f).isNotEmpty)) {
      setState(() => _touched.addAll(['no', 'name', 'bus', 'phone']));
      return;
    }
    final old = widget.route;
    final label = '${_name.text} (${_no.text})';
    if (!await confirmDialog(context, old == null ? 'Add new route "${_name.text}"?' : 'Save changes to route "${_s(old['route_name'])}"?', yes: old == null ? 'Add' : 'Save')) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final api = apiOf(context);
      final who = context.read<StaffState>().name;
      final body = {
        'routeNo': _no.text,
        'routeName': _name.text,
        'busNumber': _bus.text,
        'driverName': _driver,
        'driverPhone': _phone.text,
        'driverSalary': _n(old?['driver_salary']),
        'totalSeats': _n(old?['total_seats']),
        'monthlyFee': _n(old?['monthly_fee']),
        'areas': old?['areas'] ?? [],
        'school': _s(old?['school']).isEmpty ? SchoolConfig.shortName : _s(old?['school']),
      };
      if (old == null) {
        await api.post('/api/super-admin/routes', {...body, 'createdBy': who});
      } else {
        final ch = <String>[];
        if (_driver != _s(old['driver_name'])) ch.add('Driver: ${_s(old['driver_name'])} → $_driver');
        if (_bus.text != _s(old['bus_number'])) ch.add('Bus: ${_s(old['bus_number'])} → ${_bus.text}');
        if (_name.text != _s(old['route_name'])) ch.add('Name: "${_s(old['route_name'])}" → "${_name.text}"');
        await api.put('/api/super-admin/routes/${old['id']}', {...body, 'changes': ch.isEmpty ? 'Route updated' : ch.join('; '), 'editedBy': who});
      }
      await widget.sync(label, _driver.isEmpty ? null : _driver, old == null ? null : _s(old['driver_name']));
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
    final route = widget.route;
    final drivers = widget.d.staffs.where((s) => _s(s['role']).toLowerCase().contains('driver')).toList();
    final mine = route == null ? <Json>[] : (_villages.where((v) => _routeIds(v).contains('${route['id']}')).toList()..sort((a, b) => _s(a['name']).compareTo(_s(b['name']))));
    final pick0 = route == null ? <Json>[] : (_villages.where((v) => !_routeIds(v).contains('${route['id']}')).toList()..sort((a, b) => _s(a['name']).compareTo(_s(b['name']))));
    return Scaffold(
      appBar: AppBar(title: Text(route == null ? 'Add New Route' : 'Edit Route')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        const Text('ROUTE INFORMATION', style: TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w800, fontSize: 11.5)),
        const SizedBox(height: 8),
        _box('no', _no, 'Route No *', 'e.g. RT001', 10, [FilteringTextInputFormatter.allow(RegExp(r'[a-zA-Z0-9-]'))]),
        _box('name', _name, 'Route Name *', 'e.g. City North Route', 50, [FilteringTextInputFormatter.allow(RegExp(r'[\p{L}\p{M}0-9 ]', unicode: true))]),
        _box('bus', _bus, 'Bus Number *', 'e.g. KA01AB1234', 20, [FilteringTextInputFormatter.allow(RegExp(r'[a-zA-Z0-9]'))]),
        const FieldLabel('Driver Name'),
        DropdownField(
          value: drivers.any((x) => _s(x['name']) == _driver) ? _driver : null,
          hint: '— Select Driver —',
          items: [for (final x in drivers) (_s(x['name']), _s(x['name']))],
          onChanged: (v) => setState(() {
            _driver = v ?? '';
            final dr = drivers.where((x) => _s(x['name']) == v).firstOrNull;
            if (dr != null) {
              final digits = _s(dr['phone']).replaceAll(RegExp(r'\D'), '');
              _phone.text = digits.length > 10 ? digits.substring(0, 10) : digits;
            }
          }),
        ),
        if (drivers.isEmpty) const Padding(padding: EdgeInsets.only(top: 4), child: Text('No driver staff found. Add staff with Driver role first.', style: TextStyle(color: AppColors.amber800, fontSize: 12))),
        const SizedBox(height: 10),
        _box('phone', _phone, 'Driver Phone', '10-digit mobile number', 10, [FilteringTextInputFormatter.digitsOnly], kb: TextInputType.phone),
        const SizedBox(height: 10),
        const FieldLabel('Stops on this Route'),
        if (route == null)
          const Text('You can add stops to this route after creating it. Manage villages from the Villages tab.', style: TextStyle(color: AppColors.gray400, fontSize: 12))
        else ...[
          if (mine.isEmpty) const Text('No stops on this route yet.', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
          Wrap(spacing: 6, runSpacing: 4, children: [
            for (final v in mine) InputChip(label: Text('${_s(v['name'])} (${_s(v['distance_km'])} km)', style: const TextStyle(fontSize: 12)), onDeleted: () => _removeStop(v)),
          ]),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: DropdownField(value: _addStop, hint: '— Select village to add as a stop —', items: [for (final v in pick0) ('${v['id']}', '${_s(v['name'])} (${_s(v['distance_km'])} km)${_routeIds(v).isNotEmpty ? ' — on another route, will move here' : ''}')], onChanged: (v) => setState(() => _addStop = v))),
            const SizedBox(width: 8),
            ElevatedButton.icon(onPressed: _addStop == null ? null : _addStopNow, style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48)), icon: const Icon(LucideIcons.plus, size: 14), label: const Text('Add Stop')),
          ]),
          if (pick0.isEmpty) const Padding(padding: EdgeInsets.only(top: 4), child: Text('No more villages available. Add one from the Villages tab.', style: TextStyle(color: AppColors.gray400, fontSize: 12))),
          if (_stopError.isNotEmpty) Text(_stopError, style: const TextStyle(color: AppColors.rose700, fontSize: 12)),
        ],
        if (_error != null) infoBanner(_error!, bg: AppColors.rose50, fg: AppColors.rose700),
        const SizedBox(height: 16),
        ElevatedButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : (route == null ? 'Add Route' : 'Update Route'))),
      ]),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Villages
// ---------------------------------------------------------------------------------------------------------

class _Villages extends StatefulWidget {
  final _Data d;
  final VoidCallback onChanged;
  const _Villages({required this.d, required this.onChanged});
  @override
  State<_Villages> createState() => _VillagesState();
}

class _VillagesState extends State<_Villages> {
  bool _showAdd = false, _busy = false;
  final _newName = TextEditingController(), _newKm = TextEditingController(), _editName = TextEditingController(), _editKm = TextEditingController();
  String _addError = '', _editError = '';
  int? _editId;
  final Map<int, String> _rowError = {};

  @override
  void dispose() {
    for (final c in [_newName, _newKm, _editName, _editKm]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _add() async {
    final name = _newName.text.trim();
    final km = double.tryParse(_newKm.text);
    if (name.isEmpty) return setState(() => _addError = 'Village name is required.');
    if (km == null || km <= 0) return setState(() => _addError = 'Enter a valid distance in km.');
    if (widget.d.villages.any((v) => _s(v['name']).toLowerCase() == name.toLowerCase())) return setState(() => _addError = '"$name" already exists.');
    setState(() {
      _addError = '';
      _busy = true;
    });
    try {
      await apiOf(context).post('/api/super-admin/villages', {'name': name, 'distanceKm': km, 'createdBy': context.read<StaffState>().name});
      if (mounted) {
        _newName.clear();
        _newKm.clear();
        setState(() => _showAdd = false);
        widget.onChanged();
      }
    } catch (e) {
      if (mounted) setState(() => _addError = friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveEdit() async {
    final name = _editName.text.trim();
    final km = double.tryParse(_editKm.text);
    if (name.isEmpty) return setState(() => _editError = 'Village name is required.');
    if (km == null || km <= 0) return setState(() => _editError = 'Enter a valid distance in km.');
    setState(() {
      _editError = '';
      _busy = true;
    });
    try {
      await apiOf(context).put('/api/super-admin/villages/$_editId', {'name': name, 'distanceKm': km});
      if (mounted) {
        setState(() => _editId = null);
        widget.onChanged();
      }
    } catch (e) {
      if (mounted) setState(() => _editError = friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete(Json v) async {
    if (!await confirmDialog(context, 'Delete village "${_s(v['name'])}"? This cannot be undone.', yes: 'Delete', danger: true)) return;
    setState(() => _rowError.remove(v['id']));
    try {
      await apiOf(context).delete('/api/super-admin/villages/${v['id']}');
      if (mounted) widget.onChanged();
    } catch (e) {
      if (mounted) setState(() => _rowError[v['id'] as int] = friendly(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final sorted = [...widget.d.villages]..sort((a, b) => _s(a['name']).compareTo(_s(b['name'])));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Villages', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)), Text('${sorted.length} villages', style: const TextStyle(color: AppColors.gray400, fontSize: 12))])),
        ElevatedButton.icon(onPressed: () => setState(() {
              _showAdd = !_showAdd;
              _addError = '';
            }), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44)), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add Village')),
      ]),
      if (_showAdd)
        Container(
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(14)),
          child: Column(children: [
            TextField(controller: _newName, decoration: const InputDecoration(hintText: 'Village name')),
            const SizedBox(height: 8),
            TextField(controller: _newKm, keyboardType: const TextInputType.numberWithOptions(decimal: true), inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))], decoration: const InputDecoration(hintText: 'Distance (km)')),
            if (_addError.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_addError, style: const TextStyle(color: AppColors.rose700, fontSize: 12))),
            const SizedBox(height: 8),
            ElevatedButton.icon(onPressed: _busy ? null : _add, icon: const Icon(LucideIcons.check, size: 16), label: Text(_busy ? 'Adding…' : 'Add Village')),
          ]),
        ),
      const SizedBox(height: 10),
      if (sorted.isEmpty) const EmptyNote('No villages yet — add one above.'),
      for (final v in sorted)
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: AppCard(
            padding: const EdgeInsets.all(12),
            child: _editId == v['id']
                ? Column(children: [
                    TextField(controller: _editName),
                    const SizedBox(height: 8),
                    TextField(controller: _editKm, keyboardType: const TextInputType.numberWithOptions(decimal: true), inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))]),
                    if (_editError.isNotEmpty) Text(_editError, style: const TextStyle(color: AppColors.rose700, fontSize: 12)),
                    Row(children: [
                      TextButton(onPressed: _busy ? null : _saveEdit, child: Text(_busy ? 'Saving…' : 'Save')),
                      TextButton(onPressed: () => setState(() => _editId = null), child: const Text('Cancel')),
                    ]),
                  ])
                : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(_s(v['name']), style: const TextStyle(fontWeight: FontWeight.w700))),
                      Text('${_s(v['distance_km'])} km', style: const TextStyle(color: AppColors.gray600)),
                      IconButton(icon: const Icon(LucideIcons.pencil, size: 16), onPressed: () => setState(() {
                            _editId = v['id'] as int;
                            _editName.text = _s(v['name']);
                            _editKm.text = _s(v['distance_km']);
                            _editError = '';
                          })),
                      IconButton(icon: const Icon(LucideIcons.trash2, size: 16, color: AppColors.rose600), onPressed: () => _delete(v)),
                    ]),
                    if (_rowError[v['id']] != null) Text(_rowError[v['id']]!, style: const TextStyle(color: AppColors.rose700, fontSize: 12)),
                  ]),
          ),
        ),
    ]);
  }
}
