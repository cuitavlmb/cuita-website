import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../fees.dart';
import '../portal_kit.dart';
import 'student_profile.dart';
import 'events.dart' show UpcomingEventsCard;

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);
bool _on(dynamic v) => v == true || v == 1 || v == '1';
String _s(dynamic v) => '${v ?? ''}';

/// Dashboard: the website's overview for super admin and accountant (accountant figures are their own entries).
class AdminDashboard extends StatefulWidget {
  const AdminDashboard({super.key});
  @override
  State<AdminDashboard> createState() => _AdminDashboardState();
}

class _AdminDashboardState extends State<AdminDashboard> {
  int _tick = 0;

  @override
  Widget build(BuildContext context) {
    final staff = context.read<StaffState>();
    final isAccountant = staff.role == StaffRole.admin;
    return Loader<(Json, List<Json>)>(
      key: ValueKey(_tick),
      load: () async {
        final api = apiOf(context);
        final r = await Future.wait([api.get('/api/super-admin/dashboard-stats'), api.get('/api/super-admin/classes'), api.get('/api/super-admin/system-settings').catchError((_) => <String, dynamic>{})]);
        final stats = Map<String, dynamic>.from(r[0] as Map);
        stats['institutionName'] = ((r[2] as Map)['settings'] as Map?)?['institution_name'];
        stats['academicYear'] = ((r[2] as Map)['settings'] as Map?)?['academic_year'];
        return (stats, listOf(r[1], 'classes'));
      },
      builder: (context, data, reload) {
        final (d, classes) = data;
        final students = listOf(d, 'students').where((s) => s['is_active'] != 0 && s['is_active'] != false).toList();
        final teachers = listOf(d, 'teachers');
        final staffs = listOf(d, 'staffs');
        final routes = listOf(d, 'routes');
        final cols = listOf(d, 'feeCollections');
        final exps = listOf(d, 'expenditures');
        final me = staff.name;
        final today = todayIso();
        final yesterdayDt = DateTime.now().subtract(const Duration(days: 1));
        final yesterday = '${yesterdayDt.year}-${yesterdayDt.month.toString().padLeft(2, '0')}-${yesterdayDt.day.toString().padLeft(2, '0')}';
        final yStart = '${DateTime.now().year}-01-01';
        String day(Json r) => _s(r['date']).split('T').first;
        bool mineC(Json c) => !isAccountant || _s(c['collected_by']) == me;
        bool mineE(Json e) => !isAccountant || _s(e['added_by']) == me;
        num sum(Iterable<Json> rows) => rows.fold<num>(0, (a, r) => a + _n(r['amount']));

        // a student with no fee payment counts as "Not Admitted"; among paid ones the type decides Regular vs New
        final rte = students.where((s) => _on(s['is_rto'])).toList();
        final notAdmitted = students.where((s) => !_on(s['is_rto']) && feesPaid(s) == 0).toList();
        final newAdm = students.where((s) => !_on(s['is_rto']) && feesPaid(s) > 0 && _s(s['student_type']) == 'New Admission').toList();
        final regular = students.where((s) => !_on(s['is_rto']) && feesPaid(s) > 0 && _s(s['student_type']) != 'New Admission').toList();

        final todayCols = cols.where((c) => day(c) == today && mineC(c)).toList();
        final todayExps = exps.where((e) => day(e) == today && mineE(e)).toList();
        final yestCols = cols.where((c) => day(c) == yesterday && mineC(c)).toList();
        final yestExps = exps.where((e) => day(e) == yesterday && mineE(e)).toList();
        final yearCol = sum(cols.where((c) => day(c).compareTo(yStart) >= 0));
        final yearExp = sum(exps.where((e) => day(e).compareTo(yStart) >= 0));
        final allCol = sum(cols), allExp = sum(exps);
        final totalDue = students.fold<num>(0, (a, s) => a + totalFee(s));

        List<({String label, num amount, int? count})> byAccountant(List<Json> rows) {
          final m = <String, ({num amount, int count})>{};
          for (final c in rows) {
            final k = _s(c['collected_by']).isEmpty ? 'Unknown' : _s(c['collected_by']);
            final v = m[k] ?? (amount: 0, count: 0);
            m[k] = (amount: v.amount + _n(c['amount']), count: v.count + 1);
          }
          return [for (final e in m.entries) (label: e.key, amount: e.value.amount, count: e.value.count)];
        }

        List<({String label, num amount, int? count})> byCategory(List<Json> rows) {
          final m = <String, num>{};
          for (final e in rows) {
            final k = _s(e['category']).isEmpty ? 'Other' : _s(e['category']);
            m[k] = (m[k] ?? 0) + _n(e['amount']);
          }
          return [for (final e in m.entries) (label: e.key, amount: e.value, count: null)];
        }

        void openStudents(String title, List<Json> list) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => DashboardStudentList(title: title, list: list, classes: classes))).then((_) => setState(() => _tick++));
        void openSummary(String title, List<({String label, num amount, int? count})> entries, num total, bool accountant, List<Color> grad) =>
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => FinancialSummaryScreen(title: title, entries: entries, total: total, accountantRows: accountant, gradient: grad, cols: cols, exps: exps, students: students, classes: classes)));

        final numericClasses = classes.where((c) => RegExp(r'^\d+$').hasMatch(_s(c['id']))).toList()..sort((a, b) => int.parse(_s(a['id'])).compareTo(int.parse(_s(b['id']))));
        final pre = classes.where((c) => ['BBS', 'LKG', 'UKG'].contains(_s(c['id']))).toList();
        final maxSec = numericClasses.fold<int>(1, (m, c) {
          for (final sec in ['A', 'B', 'C']) {
            final n = students.where((s) => _s(s['class']) == _s(c['id']) && _s(s['section']) == sec).length;
            if (n > m) m = n;
          }
          return m;
        });
        final year = DateTime.now().year;
        const grads = {
          'green': [Color(0xFF10B981), Color(0xFF16A34A)],
          'rose': [Color(0xFFF43F5E), Color(0xFFDC2626)],
          'teal': [Color(0xFF14B8A6), Color(0xFF0891B2)],
          'orange': [Color(0xFFF97316), Color(0xFFD97706)],
          'sky': [Color(0xFF0EA5E9), Color(0xFF2563EB)],
          'violet': [Color(0xFF7C3AED), Color(0xFF7E22CE)],
        };

        Widget metric(String label, num amount, String sub, List<Color> g, IconData icon, {VoidCallback? onTap}) => InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(18),
              child: Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(gradient: LinearGradient(colors: g), borderRadius: BorderRadius.circular(18)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [Icon(icon, size: 14, color: Colors.white70), const SizedBox(width: 6), Expanded(child: Text(label, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w700)))]),
                  const SizedBox(height: 8),
                  FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(formatInr(amount), style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900))),
                  Text(sub, style: const TextStyle(color: Colors.white60, fontSize: 11)),
                  if (onTap != null) const Text('View breakdown ›', style: TextStyle(color: Colors.white70, fontSize: 11)),
                ]),
              ),
            );

        Widget studentCard(String title, int count, List<Json> list, Color c, IconData icon, String desc) => InkWell(
              onTap: () => openStudents(title, list),
              borderRadius: BorderRadius.circular(18),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(width: 34, height: 34, decoration: BoxDecoration(color: c.withValues(alpha: .12), borderRadius: BorderRadius.circular(10)), child: Icon(icon, size: 18, color: c)),
                  const SizedBox(height: 8),
                  Text('$count', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: c, height: 1)),
                  const SizedBox(height: 4),
                  Text(title, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.gray600)),
                  Text(desc, style: const TextStyle(fontSize: 10.5, color: AppColors.gray400)),
                ]),
              ),
            );

        Widget two(List<Widget> items) => LayoutBuilder(builder: (context, c) {
              final w = (c.maxWidth - 10) / 2;
              return Wrap(spacing: 10, runSpacing: 10, children: [for (final i in items) SizedBox(width: w, child: i)]);
            });

        return RefreshIndicator(
          onRefresh: () async => setState(() => _tick++),
          child: pageList([
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F1E3D), Color(0xFF1A3A6E)]), borderRadius: BorderRadius.circular(18)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Welcome back,', style: TextStyle(color: Color(0xFF5EEAD4), fontWeight: FontWeight.w700, fontSize: 13)),
                Text(me, style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
                Text(_s(d['institutionName']).isEmpty ? 'School Management' : _s(d['institutionName']), style: const TextStyle(color: Colors.white70, fontSize: 12.5)),
                const SizedBox(height: 8),
                Wrap(spacing: 10, runSpacing: 4, children: [
                  miniPill(isAccountant ? 'Accountant' : me),
                  Text(formatLongDate(DateTime.now()), style: const TextStyle(color: Colors.white54, fontSize: 12)),
                ]),
              ]),
            ),
            UpcomingEventsCard(key: ValueKey('events-$_tick')),
            const SizedBox(height: 18),
            const Text('STUDENT METRICS — TAP A CARD FOR THE LIST', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w900, fontSize: 11.5)),
            const SizedBox(height: 8),
            two([
              studentCard('Total Students', students.length, students, const Color(0xFF1D4ED8), LucideIcons.users, 'All enrolled'),
              studentCard('Regular Students', regular.length, regular, const Color(0xFF15803D), LucideIcons.userCheck, 'Prev. year, paying'),
              studentCard('New Admissions', newAdm.length, newAdm, const Color(0xFF0F766E), LucideIcons.userPlus, 'Admitted ${d['academicYear'] ?? ''}'),
              studentCard('RTE Admitted', rte.length, rte, const Color(0xFFEA580C), LucideIcons.award, 'Free education'),
              studentCard('Not Admitted', notAdmitted.length, notAdmitted, const Color(0xFFDC2626), LucideIcons.userX, 'Fee not paid'),
            ]),
            const SizedBox(height: 18),
            const Text('STAFF METRICS', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w900, fontSize: 11.5)),
            const SizedBox(height: 8),
            two([
              SummaryTile('Total Teachers', '${teachers.length}', color: AppColors.emerald700),
              SummaryTile('Support Staff', '${staffs.length}', color: const Color(0xFF0369A1)),
              SummaryTile('Total Faculty', '${teachers.length + staffs.length}', color: const Color(0xFF6D28D9)),
            ]),
            const SizedBox(height: 18),
            AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('ANNUAL FEE SUMMARY (${d['academicYear'] ?? ''})', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w900, fontSize: 11.5)),
                const SizedBox(height: 10),
                InfoGrid([
                  InfoCell.text('Total Fee Due', formatInr(totalDue)),
                  InfoCell.text('Total Collected', formatInr(allCol), color: AppColors.emerald700),
                  InfoCell.text('Pending', formatInr(totalDue - allCol > 0 ? totalDue - allCol : 0), color: AppColors.rose600),
                ]),
                Container(
                  margin: const EdgeInsets.only(top: 10),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12)),
                  child: Row(children: [
                    const Expanded(child: Text('Total Expenditure (all time)', style: TextStyle(color: AppColors.gray500, fontSize: 12))),
                    Text(formatInr(allExp), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose700)),
                  ]),
                ),
              ]),
            ),
            const SizedBox(height: 18),
            const Text('FINANCIAL METRICS', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w900, fontSize: 11.5)),
            const SizedBox(height: 8),
            two([
              metric("Today's Collection", sum(todayCols), '${todayCols.length} transactions', grads['green']!, LucideIcons.receipt,
                  onTap: () => openSummary("Today's Collection — Accountant-wise", byAccountant(todayCols), sum(todayCols), true, grads['green']!)),
              metric("Today's Expenditure", sum(todayExps), 'As of today', grads['rose']!, LucideIcons.trendingDown,
                  onTap: () => openSummary("Today's Expenditure — Category-wise", byCategory(todayExps), sum(todayExps), false, grads['rose']!)),
              metric("Yesterday's Collection", sum(yestCols), '${yestCols.length} transactions', grads['teal']!, LucideIcons.receipt,
                  onTap: () => openSummary("Yesterday's Collection — Accountant-wise", byAccountant(yestCols), sum(yestCols), true, grads['teal']!)),
              metric("Yesterday's Expenditure", sum(yestExps), 'Previous day', grads['orange']!, LucideIcons.trendingDown,
                  onTap: () => openSummary("Yesterday's Expenditure — Category-wise", byCategory(yestExps), sum(yestExps), false, grads['orange']!)),
              metric('Year Total Collection', yearCol, 'Jan–Dec $year', grads['sky']!, LucideIcons.trendingUp),
              metric('Year Total Expenditure', yearExp, 'Jan–Dec $year', grads['violet']!, LucideIcons.trendingDown),
            ]),
            const SizedBox(height: 18),
            AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Section-wise Students — Class 1 to 5', style: TextStyle(fontWeight: FontWeight.w900)),
                const Text('Tap any bar to view that class and section', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
                const SizedBox(height: 6),
                Row(children: const [
                  _Dot(Color(0xFF3B82F6), 'Sec A'),
                  SizedBox(width: 12),
                  _Dot(Color(0xFF10B981), 'Sec B'),
                  SizedBox(width: 12),
                  _Dot(Color(0xFFFB923C), 'Sec C'),
                ]),
                const SizedBox(height: 12),
                SizedBox(
                  height: 190,
                  child: ListView(scrollDirection: Axis.horizontal, children: [
                    for (final c in numericClasses)
                      Container(
                        width: 62,
                        margin: const EdgeInsets.only(right: 8),
                        child: Column(children: [
                          Expanded(
                            child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                              for (final (sec, col) in const [('A', Color(0xFF3B82F6)), ('B', Color(0xFF10B981)), ('C', Color(0xFFFB923C))])
                                Builder(builder: (context) {
                                  final list = students.where((s) => _s(s['class']) == _s(c['id']) && _s(s['section']) == sec).toList();
                                  final v = list.length;
                                  return Expanded(
                                    child: GestureDetector(
                                      onTap: v > 0 ? () => openStudents('Class ${_s(c['id'])} – Section $sec', list) : null,
                                      child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                                        if (v > 0) Text('$v', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: col)),
                                        Container(height: v == 0 ? 3 : (v / maxSec * 130).clamp(6, 130).toDouble(), margin: const EdgeInsets.symmetric(horizontal: 1), decoration: BoxDecoration(color: col.withValues(alpha: v == 0 ? .15 : 1), borderRadius: const BorderRadius.vertical(top: Radius.circular(3)))),
                                      ]),
                                    ),
                                  );
                                }),
                            ]),
                          ),
                          const SizedBox(height: 4),
                          Text('Cls ${_s(c['id'])}', style: const TextStyle(fontSize: 10, color: AppColors.gray400)),
                        ]),
                      ),
                  ]),
                ),
              ]),
            ),
            const SizedBox(height: 12),
            two([
              for (final c in pre)
                InkWell(
                  onTap: () => openStudents('${_s(c['id'])} Students', students.where((s) => _s(s['class']) == _s(c['id'])).toList()),
                  child: AppCard(
                    padding: const EdgeInsets.all(14),
                    child: Row(children: [
                      const Icon(LucideIcons.graduationCap, color: Color(0xFFDB2777)),
                      const SizedBox(width: 10),
                      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${students.where((s) => _s(s['class']) == _s(c['id'])).length}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                        Text(_s(c['name']), style: const TextStyle(fontSize: 12, color: AppColors.gray500, fontWeight: FontWeight.w700)),
                      ]),
                    ]),
                  ),
                ),
            ]),
            const SizedBox(height: 14),
            AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('TRANSPORT OVERVIEW', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w900, fontSize: 11.5)),
                const SizedBox(height: 10),
                InfoGrid([
                  InfoCell.text('Total Routes', '${routes.length}'),
                  InfoCell.text('Transport Students', '${students.where((s) => _on(s['has_transport'])).length}', color: AppColors.teal700),
                  InfoCell.text('Drivers', '${staffs.where((s) => _s(s['role']) == 'Driver').length}', color: AppColors.emerald700),
                ]),
              ]),
            ),
          ]),
        );
      },
    );
  }
}

String formatLongDate(DateTime d) {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return '${days[d.weekday - 1]}, ${d.day.toString().padLeft(2, '0')} ${months[d.month - 1]} ${d.year}';
}

class _Dot extends StatelessWidget {
  final Color color;
  final String label;
  const _Dot(this.color, this.label);
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 11, height: 11, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(3))),
        const SizedBox(width: 5),
        Text(label, style: const TextStyle(fontSize: 12, color: AppColors.gray500)),
      ]);
}

// ---------------------------------------------------------------------------------------------------------
// Drill-down: student list
// ---------------------------------------------------------------------------------------------------------

class DashboardStudentList extends StatefulWidget {
  final String title;
  final List<Json> list;
  final List<Json> classes;
  const DashboardStudentList({super.key, required this.title, required this.list, required this.classes});
  @override
  State<DashboardStudentList> createState() => _DashboardStudentListState();
}

class _DashboardStudentListState extends State<DashboardStudentList> {
  String _q = '', _cls = 'all', _sec = 'all';

  String _className(String id) => pick(widget.classes.firstWhere((c) => _s(c['id']) == id, orElse: () => {}), ['name'], id);

  @override
  Widget build(BuildContext context) {
    final order = widget.classes.map((c) => _s(c['id'])).toList();
    final clsOptions = widget.list.map((s) => _s(s['class'])).toSet().toList()..sort((a, b) => order.indexOf(a).compareTo(order.indexOf(b)));
    final base = _cls == 'all' ? widget.list : widget.list.where((s) => _s(s['class']) == _cls);
    final secOptions = base.map((s) => _s(s['section'])).toSet().toList()..sort();
    final filtered = widget.list.where((s) {
      if (_cls != 'all' && _s(s['class']) != _cls) return false;
      if (_sec != 'all' && _s(s['section']) != _sec) return false;
      final q = _q.toLowerCase();
      if (q.isNotEmpty && !_s(s['name']).toLowerCase().contains(q) && !_s(s['roll_no']).toLowerCase().contains(q)) return false;
      return true;
    }).toList();
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: pageList([
        Text('${widget.list.length} students · ${filtered.length} shown', style: const TextStyle(color: AppColors.gray500)),
        const SizedBox(height: 8),
        TextField(onChanged: (v) => setState(() => _q = v), decoration: const InputDecoration(hintText: 'Name / Roll No…', prefixIcon: Icon(LucideIcons.search, size: 18))),
        const SizedBox(height: 8),
        Row(children: [
          Expanded(child: DropdownField(value: _cls, items: [('all', 'All Classes'), for (final c in clsOptions) (c, _className(c))], onChanged: (v) => setState(() {
                _cls = v ?? 'all';
                _sec = 'all';
              }))),
          const SizedBox(width: 8),
          Expanded(child: DropdownField(value: _sec, items: [('all', 'All Sections'), for (final s in secOptions) (s, s)], onChanged: (v) => setState(() => _sec = v ?? 'all'))),
        ]),
        const SizedBox(height: 10),
        if (filtered.isEmpty) const EmptyNote('No students match the filter'),
        for (var i = 0; i < filtered.length && i < 100; i++)
          Builder(builder: (context) {
            final s = filtered[i];
            final total = totalFee(s), paid = feesPaid(s), bal = total - paid;
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: AppCard(
                padding: const EdgeInsets.all(12),
                child: InkWell(
                  onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => StudentProfileScreen(student: s))),
                  child: Row(children: [
                    SizedBox(width: 26, child: Text('${i + 1}', style: const TextStyle(color: AppColors.gray400, fontSize: 12))),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_s(s['name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('${_s(s['roll_no'])} · ${_className(_s(s['class']))} · ${_s(s['section'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                        Text('Total ${formatInr(total)}  Paid ${formatInr(paid)}', style: const TextStyle(color: AppColors.gray600, fontSize: 12)),
                      ]),
                    ),
                    Text(bal > 0 ? formatInr(bal) : 'Paid', style: TextStyle(fontWeight: FontWeight.w900, color: bal > 0 ? AppColors.rose600 : AppColors.emerald600)),
                  ]),
                ),
              ),
            );
          }),
        if (filtered.length > 100) Padding(padding: const EdgeInsets.all(8), child: Center(child: Text('Showing 100 of ${filtered.length}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)))),
      ]),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Drill-down: collection / expenditure breakdown and accountant detail
// ---------------------------------------------------------------------------------------------------------

class FinancialSummaryScreen extends StatelessWidget {
  final String title;
  final List<({String label, num amount, int? count})> entries;
  final num total;
  final bool accountantRows;
  final List<Color> gradient;
  final List<Json> cols, exps, students, classes;
  const FinancialSummaryScreen({super.key, required this.title, required this.entries, required this.total, required this.accountantRows, required this.gradient, required this.cols, required this.exps, required this.students, required this.classes});

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(title, style: const TextStyle(fontSize: 15))),
        body: pageList([
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(gradient: LinearGradient(colors: gradient), borderRadius: BorderRadius.circular(16)),
            child: Text('Total: ${formatInr(total)}', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)),
          ),
          const SizedBox(height: 10),
          if (entries.isEmpty) const EmptyNote('No data'),
          for (var i = 0; i < entries.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: AppCard(
                padding: const EdgeInsets.all(12),
                child: InkWell(
                  onTap: accountantRows ? () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AccountantDetailScreen(name: entries[i].label, cols: cols, exps: exps, students: students, classes: classes))) : null,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      SizedBox(width: 24, child: Text('${i + 1}', style: const TextStyle(color: AppColors.gray400, fontSize: 12))),
                      Expanded(child: Text(entries[i].label, style: const TextStyle(fontWeight: FontWeight.w800))),
                      Text(formatInr(entries[i].amount), style: const TextStyle(fontWeight: FontWeight.w900)),
                      if (accountantRows) const Icon(LucideIcons.chevronRight, size: 16, color: AppColors.gray400),
                    ]),
                    Row(children: [
                      Text('Transactions ${entries[i].count ?? '—'}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                      const Spacer(),
                      Text('${total > 0 ? (entries[i].amount / total * 100).toStringAsFixed(1) : 0}%', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                    ]),
                    ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: total > 0 ? (entries[i].amount / total).toDouble().clamp(0, 1) : 0, minHeight: 5, color: const Color(0xFF3B82F6), backgroundColor: AppColors.gray100)),
                  ]),
                ),
              ),
            ),
          AppCard(
            color: AppColors.gray50,
            padding: const EdgeInsets.all(12),
            child: Row(children: [const Expanded(child: Text('TOTAL', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(total), style: const TextStyle(fontWeight: FontWeight.w900)), const Text('   100%', style: TextStyle(color: AppColors.gray500, fontSize: 12))]),
          ),
        ]),
      );
}

class AccountantDetailScreen extends StatefulWidget {
  final String name;
  final List<Json> cols, exps, students, classes;
  const AccountantDetailScreen({super.key, required this.name, required this.cols, required this.exps, required this.students, required this.classes});
  @override
  State<AccountantDetailScreen> createState() => _AccountantDetailScreenState();
}

class _AccountantDetailScreenState extends State<AccountantDetailScreen> {
  int _tab = 0;
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final cols = widget.cols.where((c) => _s(c['collected_by']) == widget.name).toList()..sort((a, b) => _s(b['date']).compareTo(_s(a['date'])));
    final exps = widget.exps.where((e) => _s(e['added_by']) == widget.name).toList()..sort((a, b) => _s(b['date']).compareTo(_s(a['date'])));
    final q = _q.toLowerCase();
    final fc = q.isEmpty ? cols : cols.where((c) => _s(c['student_name']).toLowerCase().contains(q) || _s(c['receipt_no']).toLowerCase().contains(q)).toList();
    final fe = q.isEmpty ? exps : exps.where((e) => _s(e['description']).toLowerCase().contains(q) || _s(e['category']).toLowerCase().contains(q)).toList();
    num sum(Iterable<Json> r) => r.fold<num>(0, (a, x) => a + _n(x['amount']));
    return Scaffold(
      appBar: AppBar(title: Text(widget.name)),
      body: pageList([
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F1E3D), Color(0xFF1A3A6E)]), borderRadius: BorderRadius.circular(16)),
          child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Total Collected', style: TextStyle(color: Color(0xFF5EEAD4), fontSize: 12, fontWeight: FontWeight.w700)), Text(formatInr(sum(cols)), style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)), Text('${cols.length} transactions', style: const TextStyle(color: Colors.white54, fontSize: 11.5))])),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Total Expenditure', style: TextStyle(color: Color(0xFFFDA4AF), fontSize: 12, fontWeight: FontWeight.w700)), Text(formatInr(sum(exps)), style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)), Text('${exps.length} entries', style: const TextStyle(color: Colors.white54, fontSize: 11.5))])),
          ]),
        ),
        const SizedBox(height: 10),
        SegmentTabs(labels: ['Collections (${cols.length})', 'Expenditures (${exps.length})'], index: _tab, onChanged: (i) => setState(() => _tab = i)),
        const SizedBox(height: 8),
        SearchBox(value: _q, hint: _tab == 0 ? 'Search student, receipt…' : 'Search description…', onChanged: (v) => setState(() => _q = v)),
        const SizedBox(height: 8),
        if (_tab == 0) ...[
          if (fc.isEmpty) const EmptyNote('No collections found'),
          for (final c in fc)
            Builder(builder: (context) {
              final st = widget.students.where((s) => '${s['id']}' == '${c['student_id']}').firstOrNull;
              return Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: AppCard(
                  padding: const EdgeInsets.all(12),
                  child: InkWell(
                    onTap: st == null ? null : () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => StudentProfileScreen(student: st))),
                    child: Row(children: [
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(_s(c['student_name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                          Text('${_s(c['admission_number'])}  ${_s(c['class'])} · ${_s(c['section'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                          Text('${formatDateIn(_s(c['date']).split('T').first)} ${formatTime12(_s(c['time']))} · ${_s(c['receipt_no'])} · ${_s(c['payment_mode'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                        ]),
                      ),
                      Text(formatInr(_n(c['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700)),
                    ]),
                  ),
                ),
              );
            }),
          AppCard(color: AppColors.gray50, padding: const EdgeInsets.all(12), child: Row(children: [const Expanded(child: Text('TOTAL', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(sum(fc)), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700))])),
        ] else ...[
          if (fe.isEmpty) const EmptyNote('No expenditures found'),
          for (final e in fe)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: AppCard(
                padding: const EdgeInsets.all(12),
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(_s(e['description']), style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text('${_s(e['receipt_no'])} · ${_s(e['category'])} · ${_s(e['paid_to'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                      Text('${formatDateIn(_s(e['date']).split('T').first)} ${formatTime12(_s(e['time']))} · ${_s(e['payment_mode'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                    ]),
                  ),
                  Text(formatInr(_n(e['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose600)),
                ]),
              ),
            ),
          AppCard(color: AppColors.gray50, padding: const EdgeInsets.all(12), child: Row(children: [const Expanded(child: Text('TOTAL SPENT', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(sum(fe)), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose600))])),
        ],
      ]),
    );
  }
}
