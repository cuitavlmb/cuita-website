import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../fees.dart';
import '../pdf_tools.dart';
import '../portal_kit.dart';
import 'accountants.dart';
import 'admin_extras.dart' show shareCsv;
import 'expense_reminders.dart';

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);
String _s(dynamic v) => '${v ?? ''}';
String _day(Json r) => _s(r['date']).split('T').first;
String _iso(DateTime d) => '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
num _sum(Iterable<Json> rows, [String key = 'amount']) => rows.fold<num>(0, (a, r) => a + _n(r[key]));
const _pie = [Color(0xFF6366F1), Color(0xFF10B981), Color(0xFFF59E0B), Color(0xFFEF4444), Color(0xFF8B5CF6), Color(0xFFEC4899), Color(0xFF14B8A6), Color(0xFFF97316)];
const _fbHeads = [
  ('fb_tuition_fee', 'Tuition Fee'), ('fb_application_fee', 'Application Fee'), ('fb_admission_fee', 'Admission Fee'), ('fb_sports_fee', 'Sports Fee'),
  ('fb_examination_fee', 'Examination Fee'), ('fb_uniform_fee', 'Uniform Fee'), ('fb_cultural_activities_fee', 'Cultural Activities'), ('fb_annual_day_fee', 'Annual Day'),
  ('fb_books_fee', 'Books Fee'), ('fb_van_fee', 'Van/Transport Fee'), ('fb_hostel_fee', 'Hostel Fee'), ('fb_development_fee', 'Development Fee'),
  ('fb_previous_year_pending', 'Previous Yr Dues'), ('fb_other', 'Other'),
];

({String start, String end}) _range(String period, String from, String to) {
  final now = DateTime.now();
  final t = _iso(now);
  switch (period) {
    case 'week':
      return (start: _iso(now.subtract(const Duration(days: 6))), end: t);
    case 'month':
      return (start: _iso(DateTime(now.year, now.month, 1)), end: t);
    case 'year':
      return (start: _iso(DateTime(now.year, 1, 1)), end: t);
    case 'custom':
      return (start: from.isEmpty ? t : from, end: to.isEmpty ? t : to);
    default:
      return (start: t, end: t);
  }
}

class FinData {
  final List<Json> cols, exps, students, teachers, staffs, classes;
  final List<String> categories, feeModes, expModes;
  final String institution, year;
  FinData(this.cols, this.exps, this.students, this.teachers, this.staffs, this.classes, this.categories, this.feeModes, this.expModes, this.institution, this.year);
}

Widget _modeTag(String mode) {
  const colors = {
    'Cash': (Color(0xFFDCFCE7), Color(0xFF15803D)),
    'Online': (Color(0xFFDBEAFE), Color(0xFF1D4ED8)),
    'DD': (Color(0xFFFEF9C3), Color(0xFFA16207)),
    'Cheque': (Color(0xFFF3E8FF), Color(0xFF7E22CE)),
    'Bank Transfer': (Color(0xFFE0E7FF), Color(0xFF4338CA)),
    'UPI': (Color(0xFFCCFBF1), Color(0xFF0F766E)),
  };
  final c = colors[mode] ?? (const Color(0xFFF3F4F6), const Color(0xFF4B5563));
  return Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: c.$1, borderRadius: BorderRadius.circular(20)), child: Text(mode, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: c.$2)));
}

class AdminFinance extends StatefulWidget {
  const AdminFinance({super.key});
  @override
  State<AdminFinance> createState() => _AdminFinanceState();
}

class _AdminFinanceState extends State<AdminFinance> {
  int _tick = 0;
  int _tab = 0;
  String _period = 'month';
  String _from = '${DateTime.now().year}-04-01';
  String _to = _iso(DateTime.now());
  String _acc = 'All';
  Set<String> _real = {}; // the real accountants (see accountants.dart)
  final GlobalKey _resultsKey = GlobalKey(); // the tabs + period row: the page scrolls here when a tap fills the section below

  Future<FinData> _load() async {
    final api = apiOf(context);
    final r = await Future.wait([
      api.get('/api/super-admin/dashboard-stats'),
      api.get('/api/super-admin/classes'),
      api.get('/api/super-admin/expenditure-categories').catchError((_) => <String, dynamic>{}),
      api.get('/api/super-admin/payment-modes').catchError((_) => <String, dynamic>{}),
      api.get('/api/super-admin/system-settings').catchError((_) => <String, dynamic>{}),
    ]);
    final d = (r[0] as Map).cast<String, dynamic>();
    final modes = listOf(r[3], 'paymentModes');
    final settings = ((r[4] as Map)['settings'] as Map?) ?? {};
    return FinData(
      listOf(d, 'feeCollections'),
      listOf(d, 'expenditures'),
      listOf(d, 'students').where((s) => s['is_active'] != 0 && s['is_active'] != false).toList(),
      listOf(d, 'teachers'),
      listOf(d, 'staffs'),
      listOf(r[1], 'classes'),
      (((r[2] as Map)['expenditureCategories']) as List? ?? []).map((e) => '$e').toList(),
      modes.where((m) => m['for_fee'] == true || m['for_fee'] == 1).map((m) => '${m['name']}').toList(),
      modes.where((m) => m['for_expense'] == true || m['for_expense'] == 1).map((m) => '${m['name']}').toList(),
      _s(settings['institution_name']),
      _s(settings['academic_year']),
    );
  }

  @override
  Widget build(BuildContext context) {
    final staff = context.read<StaffState>();
    final isAccountant = staff.role == StaffRole.admin;
    final fixedAcc = isAccountant ? staff.name : null;
    final acc = fixedAcc ?? _acc;
    return Loader<FinData>(
      key: ValueKey(_tick),
      load: _load,
      builder: (context, d, reload) {
        final today = _iso(DateTime.now());
        final p = _range(_period, _from, _to);
        final m = _range('month', '', '');
        final y = _range('year', '', '');
        _real = realAccountants(d.staffs, staff.name);
        bool accC(Json c) => matchesAccountant(_s(c['collected_by']), acc, _real);
        bool accE(Json e) => matchesAccountant(_s(e['added_by']), acc, _real);
        List<Json> colsIn(String a, String b) => d.cols.where((c) => _day(c).compareTo(a) >= 0 && _day(c).compareTo(b) <= 0 && accC(c)).toList();
        List<Json> expsIn(String a, String b) => d.exps.where((e) => _day(e).compareTo(a) >= 0 && _day(e).compareTo(b) <= 0 && accE(e)).toList();
        final filteredCols = colsIn(p.start, p.end);
        final filteredExps = expsIn(p.start, p.end);
        final todayAll = colsIn(today, today), monthAll = colsIn(m.start, today), yearAll = colsIn(y.start, today);
        final todayCur = _sum(todayAll) - _sum(todayAll, 'fb_previous_year_pending');
        final todayPrev = _sum(todayAll, 'fb_previous_year_pending');
        final monthCur = _sum(monthAll) - _sum(monthAll, 'fb_previous_year_pending');
        final monthPrev = _sum(monthAll, 'fb_previous_year_pending');
        final yearCur = _sum(yearAll) - _sum(yearAll, 'fb_previous_year_pending');
        final yearPrev = _sum(yearAll, 'fb_previous_year_pending');
        final todayExp = _sum(expsIn(today, today)), monthExp = _sum(expsIn(m.start, today)), yearExp = _sum(expsIn(y.start, today));
        final totalPending = d.students.fold<num>(0, (a, s) => a + (totalFee(s) - feesPaid(s) > 0 ? totalFee(s) - feesPaid(s) : 0));
        final oldPending = d.students.fold<num>(0, (a, s) => a + (_n(s['previous_year_pending']) - _n(s['previous_year_pending_discount']) > 0 ? _n(s['previous_year_pending']) - _n(s['previous_year_pending_discount']) : 0));
        final net = yearAll.fold<num>(0, (a, c) => a + _n(c['amount'])) - yearExp;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        final now = DateTime.now();
        final dynMonth = '${months[now.month - 1]} ${now.year}';
        final dynYear = 'Jan–${months[now.month - 1]} ${now.year}';
        final accountants = accountantOptions([for (final c in d.cols) _s(c['collected_by']), for (final e in d.exps) _s(e['added_by'])], _real);

        Widget stat(String title, String value, IconData icon, Color bg, Color fg, {String? prev, String? prevLabel, String? sub, VoidCallback? onTap}) => InkWell(
              onTap: onTap,
              child: AppCard(
                padding: const EdgeInsets.all(12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Container(padding: const EdgeInsets.all(7), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)), child: Icon(icon, size: 16, color: fg)),
                    const Spacer(),
                    if (onTap != null) const Text('View ›', style: TextStyle(color: Color(0xFF3B82F6), fontSize: 11, fontWeight: FontWeight.w700)),
                  ]),
                  const SizedBox(height: 6),
                  Text(title, style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
                  if (prev != null) ...[
                    const Text('CURRENT YEAR', style: TextStyle(color: AppColors.gray400, fontSize: 9.5)),
                    FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(value, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900))),
                    Text((prevLabel ?? 'Prev Year Dues').toUpperCase(), style: const TextStyle(color: Color(0xFFF59E0B), fontSize: 9.5)),
                    Text(prev, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: Color(0xFFD97706))),
                  ] else
                    FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(value, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900))),
                  if (sub != null) Text(sub, style: const TextStyle(color: AppColors.gray400, fontSize: 11)),
                ]),
              ),
            );

        Widget two(List<Widget> items) => LayoutBuilder(builder: (context, c) {
              final w = (c.maxWidth - 10) / 2;
              return Wrap(spacing: 10, runSpacing: 10, children: [for (final i in items) SizedBox(width: w, child: i)]);
            });

        void goto(int tab, String period) => setState(() {
              _tab = tab;
              _period = period;
              scrollToKey(_resultsKey);
            });

        const tabs = ['Overview', 'Fee Collections', 'Expenditure'];
        return RefreshIndicator(
          onRefresh: () async => setState(() => _tick++),
          child: pageList([
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F1E3D), Color(0xFF1A3A6E)]), borderRadius: BorderRadius.circular(18)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Financial Management', style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w900)),
                Text('${d.institution.isEmpty ? 'School' : d.institution} — AY ${d.year}', style: const TextStyle(color: Colors.white70, fontSize: 12.5)),
                const SizedBox(height: 10),
                if (fixedAcc != null)
                  miniPill('👤 $fixedAcc')
                else
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    decoration: BoxDecoration(color: Colors.white12, borderRadius: BorderRadius.circular(10)),
                    child: DropdownButton<String>(
                      value: accountants.any((a) => a.$1 == _acc) ? _acc : 'All',
                      dropdownColor: const Color(0xFF1A3A6E),
                      isExpanded: true,
                      underline: const SizedBox(),
                      style: const TextStyle(color: Colors.white),
                      items: [for (final a in accountants) DropdownMenuItem(value: a.$1, child: Text(a.$2))],
                      onChanged: (v) => setState(() => _acc = v ?? 'All'),
                    ),
                  ),
              ]),
            ),
            const SizedBox(height: 12),
            two([
              stat("Today's Collection", formatInr(todayCur), LucideIcons.banknote, const Color(0xFFDCFCE7), const Color(0xFF16A34A), prev: todayPrev > 0 ? formatInr(todayPrev) : null, sub: '${todayAll.length} transaction${todayAll.length != 1 ? 's' : ''}', onTap: () => goto(1, 'today')),
              stat('Month Collection', formatInr(monthCur), LucideIcons.trendingUp, const Color(0xFFDBEAFE), const Color(0xFF2563EB), prev: monthPrev > 0 ? formatInr(monthPrev) : null, sub: '$dynMonth · ${monthAll.length} transactions', onTap: () => goto(1, 'month')),
              stat('Year Collection', formatInr(yearCur), LucideIcons.chartColumn, const Color(0xFFE0E7FF), const Color(0xFF4F46E5), prev: yearPrev > 0 ? formatInr(yearPrev) : null, sub: '$dynYear · ${yearAll.length} transactions', onTap: () => goto(1, 'year')),
              stat('Total Dues Recovered', formatInr(yearPrev), LucideIcons.circleAlert, const Color(0xFFFEF3C7), const Color(0xFFD97706), sub: 'This AY · ${yearAll.where((c) => _n(c['fb_previous_year_pending']) > 0).length} receipts', onTap: () => goto(1, 'year')),
              stat('Total Pending Fees', formatInr(totalPending), LucideIcons.circleAlert, const Color(0xFFFFEDD5), const Color(0xFFEA580C), sub: 'Old dues pending: ${formatInr(oldPending)}'),
              stat("Today's Expenditure", formatInr(todayExp), LucideIcons.trendingDown, const Color(0xFFFEE2E2), const Color(0xFFDC2626), sub: '${d.exps.where((e) => _day(e) == today && (!isAccountant || _s(e['added_by']) == staff.name)).length} entries', onTap: () => goto(2, 'today')),
              stat('Month Expenditure', formatInr(monthExp), LucideIcons.creditCard, const Color(0xFFFFE4E6), const Color(0xFFE11D48), sub: dynMonth, onTap: () => goto(2, 'month')),
              stat(net >= 0 ? 'Net Surplus (Year)' : 'Net Deficit (Year)', formatInr(net.abs()), net >= 0 ? LucideIcons.arrowUpRight : LucideIcons.arrowDownRight, net >= 0 ? const Color(0xFFCCFBF1) : const Color(0xFFFEF3C7), net >= 0 ? const Color(0xFF0D9488) : const Color(0xFFD97706), sub: 'Collection − Expenditure'),
            ]),
            const SizedBox(height: 12),
            SegmentTabs(key: _resultsKey, labels: tabs, index: _tab, onChanged: (i) => setState(() {
                  _tab = i;
                  scrollToKey(_resultsKey);
                })),
            const SizedBox(height: 8),
            // one compact dropdown instead of five chips that wrap onto two lines on a phone
            Row(children: [
              const Text('PERIOD', style: TextStyle(color: AppColors.gray400, fontWeight: FontWeight.w700, fontSize: 11)),
              const SizedBox(width: 10),
              Expanded(
                child: DropdownField(
                  value: _period,
                  items: const [('today', 'Today'), ('week', 'This Week'), ('month', 'This Month'), ('year', 'This Year'), ('custom', 'Custom')],
                  onChanged: (v) => setState(() {
                    _period = v ?? 'month';
                    scrollToKey(_resultsKey);
                  }),
                ),
              ),
            ]),
            if (_period == 'custom')
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Row(children: [
                  Expanded(child: DateField(value: _from, onChanged: (v) => setState(() => _from = v))),
                  const Padding(padding: EdgeInsets.symmetric(horizontal: 6), child: Text('to')),
                  Expanded(child: DateField(value: _to, onChanged: (v) => setState(() => _to = v))),
                ]),
              ),
            const SizedBox(height: 12),
            if (_tab == 0) _Overview(cols: filteredCols, exps: filteredExps, d: d, hideSalary: isAccountant),
            if (_tab == 1) _Collections(cols: filteredCols, allCols: d.cols, period: _period, accountant: acc, d: d),
            if (_tab == 2) _ExpenditureSection(child: _ExpenditureTab(exps: filteredExps, d: d, fixedAcc: fixedAcc, onChanged: () => setState(() => _tick++))),
          ]),
        );
      },
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------------------------------------

class _PiePainter extends CustomPainter {
  final List<num> values;
  _PiePainter(this.values);
  @override
  void paint(Canvas canvas, Size size) {
    final total = values.fold<num>(0, (a, b) => a + b);
    if (total <= 0) return;
    final rect = Rect.fromCircle(center: size.center(Offset.zero), radius: math.min(size.width, size.height) / 2);
    var start = -math.pi / 2;
    for (var i = 0; i < values.length; i++) {
      final sweep = (values[i] / total * 2 * math.pi).toDouble();
      canvas.drawArc(rect, start, sweep, true, Paint()..color = _pie[i % _pie.length]);
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(covariant _PiePainter old) => old.values != values;
}

class _Overview extends StatelessWidget {
  final List<Json> cols, exps;
  final FinData d;
  final bool hideSalary;
  const _Overview({required this.cols, required this.exps, required this.d, required this.hideSalary});

  @override
  Widget build(BuildContext context) {
    final students = d.students;
    final totalF = students.fold<num>(0, (a, s) => a + totalFee(s));
    final collected = students.fold<num>(0, (a, s) => a + feesPaid(s));
    final pending = totalF - collected > 0 ? totalF - collected : 0;
    final pct = totalF > 0 ? collected / totalF * 100 : 0.0;
    final teacherSal = d.teachers.fold<num>(0, (a, t) => a + _n(t['salary']));
    final staffSal = d.staffs.fold<num>(0, (a, t) => a + _n(t['salary']));
    final totCol = _sum(cols), totExp = _sum(exps);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    final trend = [
      for (var i = 0; i < 14; i++)
        () {
          final dt = DateTime.now().subtract(Duration(days: 13 - i));
          final ds = _iso(dt);
          return (label: '${dt.day} ${months[dt.month - 1]}', col: _sum(cols.where((c) => _day(c) == ds)), exp: _sum(exps.where((e) => _day(e) == ds)));
        }(),
    ];
    final topT = trend.fold<num>(1, (m, t) => math.max(m, math.max(t.col, t.exp)));
    final modeMap = <String, num>{};
    for (final c in cols) {
      final k = _s(c['payment_mode']).isEmpty ? 'Unknown' : _s(c['payment_mode']);
      modeMap[k] = (modeMap[k] ?? 0) + _n(c['amount']);
    }
    final accMap = <String, Map<String, num>>{};
    final real = realAccountants(d.staffs, context.read<StaffState>().name);
    for (final c in cols) {
      final a = accMap.putIfAbsent(accountantGroup(_s(c['collected_by']), real), () => {'n': 0, 'amount': 0, 'Cash': 0, 'Online': 0, 'DD': 0, 'Cheque': 0});
      a['n'] = a['n']! + 1;
      a['amount'] = a['amount']! + _n(c['amount']);
      final mo = _s(c['payment_mode']);
      if (a.containsKey(mo) && mo != 'n') a[mo] = a[mo]! + _n(c['amount']);
    }
    final accs = accMap.entries.toList()..sort((a, b) => b.value['amount']!.compareTo(a.value['amount']!));
    final classMap = <String, ({int n, num total, num paid})>{};
    for (final s in students) {
      final k = _s(s['class']);
      final v = classMap[k] ?? (n: 0, total: 0, paid: 0);
      classMap[k] = (n: v.n + 1, total: v.total + totalFee(s), paid: v.paid + feesPaid(s));
    }
    final classRows = [for (final c in const ['BBS', 'LKG', 'UKG', '1', '2', '3', '4', '5']) if (classMap[c] != null) (label: 'Cls $c', v: classMap[c]!)];
    Color pctColor(num p) => p >= 80 ? AppColors.emerald600 : (p >= 50 ? const Color(0xFFCA8A04) : AppColors.rose600);

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      AppCard(
        color: const Color(0xFFEFF6FF),
        borderColor: const Color(0xFFBFDBFE),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Fee Status Overview (All Students)', style: TextStyle(fontWeight: FontWeight.w900)),
          Text('${students.length} students', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
          const SizedBox(height: 8),
          InfoGrid([InfoCell.text('Total Fee', formatInr(totalF), color: const Color(0xFF1D4ED8)), InfoCell.text('Collected', formatInr(collected), color: AppColors.emerald700), InfoCell.text('Pending', formatInr(pending), color: const Color(0xFFC2410C))]),
          const SizedBox(height: 8),
          Row(children: [const Text('Recovery Rate', style: TextStyle(color: AppColors.gray500, fontSize: 12)), const Spacer(), Text('${pct.toStringAsFixed(1)}%', style: TextStyle(fontWeight: FontWeight.w800, color: pctColor(pct)))]),
          ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: (pct / 100).clamp(0, 1).toDouble(), minHeight: 8, color: AppColors.emerald600, backgroundColor: Colors.white)),
          Text('${cols.length} receipts issued in selected period', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        ]),
      ),
      const SizedBox(height: 12),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Accountant-wise Collection (Selected Period)', style: TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 8),
          if (accs.isEmpty) const EmptyNote('No collection data for this period'),
          for (var i = 0; i < accs.length; i++)
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(accs[i].key, style: const TextStyle(fontWeight: FontWeight.w800)), Text('${accs[i].value['n']!.toInt()} transactions · ${totCol > 0 ? (accs[i].value['amount']! / totCol * 100).toStringAsFixed(1) : 0}% of total', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5))])),
                  Text(formatInr(accs[i].value['amount']!), style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF1D4ED8), fontSize: 16)),
                ]),
                const SizedBox(height: 6),
                ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: totCol > 0 ? (accs[i].value['amount']! / totCol).toDouble().clamp(0, 1) : 0, minHeight: 6, color: _pie[i % _pie.length], backgroundColor: AppColors.gray200)),
                const SizedBox(height: 6),
                Wrap(spacing: 8, children: [for (final m in const ['Cash', 'Online', 'DD', 'Cheque']) Text('$m ${formatInr(accs[i].value[m]!)}', style: const TextStyle(fontSize: 11.5, color: AppColors.gray600))]),
              ]),
            ),
          if (accs.isNotEmpty)
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFBFDBFE))),
              child: Row(children: [const Expanded(child: Text('Total (All Accountants)', style: TextStyle(fontWeight: FontWeight.w800))), Text(formatInr(totCol), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17))]),
            ),
        ]),
      ),
      const SizedBox(height: 12),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Daily Collection vs Expenditure (Last 14 Days)', style: TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          const Row(children: [_Dot2(Color(0xFF3B82F6), 'Collection'), SizedBox(width: 12), _Dot2(Color(0xFFEF4444), 'Expenditure')]),
          const SizedBox(height: 10),
          SizedBox(
            height: 150,
            child: ListView(scrollDirection: Axis.horizontal, children: [
              for (final t in trend)
                Container(
                  width: 44,
                  margin: const EdgeInsets.only(right: 4),
                  child: Column(children: [
                    Expanded(
                      child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Expanded(child: Container(height: t.col == 0 ? 2 : (t.col / topT * 110).clamp(3, 110).toDouble(), margin: const EdgeInsets.symmetric(horizontal: 1), color: const Color(0xFF3B82F6))),
                        Expanded(child: Container(height: t.exp == 0 ? 2 : (t.exp / topT * 110).clamp(3, 110).toDouble(), margin: const EdgeInsets.symmetric(horizontal: 1), color: const Color(0xFFEF4444))),
                      ]),
                    ),
                    Text(t.label, style: const TextStyle(fontSize: 8.5, color: AppColors.gray400)),
                  ]),
                ),
            ]),
          ),
        ]),
      ),
      const SizedBox(height: 12),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Collection by Payment Mode', style: TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 8),
          if (modeMap.isEmpty) const EmptyNote('No collection data') else ...[
            Center(child: SizedBox(width: 130, height: 130, child: CustomPaint(painter: _PiePainter(modeMap.values.toList())))),
            const SizedBox(height: 10),
            for (var i = 0; i < modeMap.length; i++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [
                  Container(width: 10, height: 10, decoration: BoxDecoration(color: _pie[i % _pie.length], shape: BoxShape.circle)),
                  const SizedBox(width: 8),
                  Expanded(child: Text(modeMap.keys.elementAt(i), style: const TextStyle(color: AppColors.gray600))),
                  Text('${formatInr(modeMap.values.elementAt(i))} (${totCol > 0 ? (modeMap.values.elementAt(i) / totCol * 100).toStringAsFixed(1) : 0}%)', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                ]),
              ),
          ],
        ]),
      ),
      if (!hideSalary) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Monthly Salary Bill (Calculated)', style: TextStyle(fontWeight: FontWeight.w900)),
            const SizedBox(height: 8),
            _band('Teacher Salaries', '${d.teachers.length} teachers', teacherSal, const Color(0xFFEFF6FF), const Color(0xFF1D4ED8)),
            _band('Staff Salaries', '${d.staffs.length} staff members', staffSal, const Color(0xFFF0FDFA), const Color(0xFF0F766E)),
            _band('Total Monthly Bill', 'Annual: ${formatInr((teacherSal + staffSal) * 12)}', teacherSal + staffSal, const Color(0xFFFFF1F2), const Color(0xFFBE123C)),
            Container(
              margin: const EdgeInsets.only(top: 4),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12)),
              child: Column(children: [
                Row(children: [const Expanded(child: Text('Period Collection')), Text(formatInr(totCol), style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.emerald700))]),
                Row(children: [const Expanded(child: Text('Period Expenditure')), Text(formatInr(totExp), style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.rose600))]),
                const Divider(),
                Row(children: [const Expanded(child: Text('Net Balance', style: TextStyle(fontWeight: FontWeight.w800))), Text(formatInr(totCol - totExp), style: TextStyle(fontWeight: FontWeight.w800, color: totCol - totExp >= 0 ? AppColors.emerald700 : AppColors.rose600))]),
              ]),
            ),
          ]),
        ),
      ],
      const SizedBox(height: 12),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Class-wise Fee Collection Status', style: TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 8),
          for (final r in classRows)
            Builder(builder: (context) {
              final p = r.v.total > 0 ? r.v.paid / r.v.total * 100 : 0.0;
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [Text(r.label, style: const TextStyle(fontWeight: FontWeight.w800)), Text('  ${r.v.n} students', style: const TextStyle(color: AppColors.gray400, fontSize: 12)), const Spacer(), Text('${p.toStringAsFixed(0)}%', style: TextStyle(fontWeight: FontWeight.w800, color: pctColor(p)))]),
                  Text('Total ${formatInr(r.v.total)} · Collected ${formatInr(r.v.paid)} · Pending ${formatInr(r.v.total - r.v.paid > 0 ? r.v.total - r.v.paid : 0)}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
                  ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: (p / 100).clamp(0, 1).toDouble(), minHeight: 5, color: AppColors.emerald600, backgroundColor: AppColors.gray200)),
                ]),
              );
            }),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFEFF6FF), borderRadius: BorderRadius.circular(10)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Totals', style: TextStyle(fontWeight: FontWeight.w900)),
              Text('${classRows.fold<int>(0, (a, r) => a + r.v.n)} students · ${formatInr(classRows.fold<num>(0, (a, r) => a + r.v.total))} · collected ${formatInr(classRows.fold<num>(0, (a, r) => a + r.v.paid))} · pending ${formatInr(classRows.fold<num>(0, (a, r) => a + (r.v.total - r.v.paid > 0 ? r.v.total - r.v.paid : 0)))}', style: const TextStyle(fontSize: 12)),
            ]),
          ),
        ]),
      ),
    ]);
  }

  Widget _band(String label, String sub, num value, Color bg, Color fg) => Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, style: const TextStyle(fontWeight: FontWeight.w800)), Text(sub, style: const TextStyle(color: AppColors.gray400, fontSize: 11.5))])),
          Text(formatInr(value), style: TextStyle(fontWeight: FontWeight.w900, color: fg, fontSize: 16)),
        ]),
      );
}

class _Dot2 extends StatelessWidget {
  final Color color;
  final String label;
  const _Dot2(this.color, this.label);
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 9, height: 9, decoration: BoxDecoration(color: color, shape: BoxShape.circle)), const SizedBox(width: 5), Text(label, style: const TextStyle(fontSize: 12, color: AppColors.gray500))]);
}

// ---------------------------------------------------------------------------------------------------------
// Fee Collections
// ---------------------------------------------------------------------------------------------------------

class _Collections extends StatefulWidget {
  final List<Json> cols, allCols;
  final String period, accountant;
  final FinData d;
  const _Collections({required this.cols, required this.allCols, required this.period, required this.accountant, required this.d});
  @override
  State<_Collections> createState() => _CollectionsState();
}

class _CollectionsState extends State<_Collections> {
  String _q = '', _cls = 'All', _sec = 'All', _mode = 'All';
  String? _openCur, _openPrev;

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    final today = _iso(DateTime.now());
    final q = _q.toLowerCase();
    final filtered = widget.cols.where((c) =>
        (_cls == 'All' || _s(c['class']) == _cls) &&
        (_sec == 'All' || _s(c['section']) == _sec) &&
        (_mode == 'All' || _s(c['payment_mode']) == _mode) &&
        (q.isEmpty || _s(c['student_name']).toLowerCase().contains(q) || _s(c['roll_no']).contains(_q) || _s(c['receipt_no']).toLowerCase().contains(q))).toList();
    final cur = filtered.where((c) => _n(c['fb_previous_year_pending']) == 0).toList();
    final prev = filtered.where((c) => _n(c['fb_previous_year_pending']) > 0).toList();
    Map<String, List<Json>> group(List<Json> rows) {
      final m = <String, List<Json>>{};
      for (final c in [...rows]..sort((a, b) => _day(b).compareTo(_day(a)))) {
        m.putIfAbsent(_day(c), () => []).add(c);
      }
      return m;
    }

    final todayBy = <String, ({int count, num amount})>{};
    final real = realAccountants(d.staffs, context.read<StaffState>().name);
    for (final c in widget.allCols.where((c) => _day(c) == today && matchesAccountant(_s(c['collected_by']), widget.accountant, real))) {
      final who = accountantGroup(_s(c['collected_by']), real);
      final v = todayBy[who] ?? (count: 0, amount: 0);
      todayBy[who] = (count: v.count + 1, amount: v.amount + _n(c['amount']));
    }
    final sections = _cls == 'All' ? <String>[] : ((d.classes.firstWhere((c) => _s(c['id']) == _cls, orElse: () => {})['sections'] as List?) ?? []).map((e) => '$e').toList();

    Widget section(String title, IconData icon, Color color, List<Json> rows, bool isPrev) {
      final groups = group(rows);
      final open = isPrev ? _openPrev : _openCur;
      final total = rows.fold<num>(0, (a, c) => a + _n(c['amount']));
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Icon(icon, size: 16, color: color),
          const SizedBox(width: 6),
          Text(title, style: const TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(width: 8),
          Flexible(child: miniPill('${rows.length} records · ${formatInr(total)}')),
        ]),
        const SizedBox(height: 6),
        if (groups.isEmpty) EmptyNote(isPrev ? 'No previous year dues collected in this period' : 'No current year collections for the selected filters'),
        for (final e in groups.entries)
          Builder(builder: (context) {
            final dayTotal = e.value.fold<num>(0, (a, c) => a + _n(isPrev ? (_n(c['fb_previous_year_pending']) > 0 ? c['fb_previous_year_pending'] : c['amount']) : c['amount']));
            final expanded = open == e.key || groups.length == 1;
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: AppCard(
                padding: EdgeInsets.zero,
                child: Column(children: [
                  InkWell(
                    onTap: () => setState(() {
                      if (isPrev) {
                        _openPrev = expanded ? null : e.key;
                      } else {
                        _openCur = expanded ? null : e.key;
                      }
                    }),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Row(children: [
                        Container(width: 8, height: 8, decoration: BoxDecoration(color: e.key == today ? color : AppColors.gray300, shape: BoxShape.circle)),
                        const SizedBox(width: 8),
                        Expanded(child: Text('${formatDateIn(e.key)}${e.key == today ? '  · Today' : ''}', style: const TextStyle(fontWeight: FontWeight.w800))),
                        Text('${e.value.length} · ', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                        Text(formatInr(dayTotal), style: TextStyle(fontWeight: FontWeight.w900, color: color)),
                        Icon(expanded ? LucideIcons.chevronUp : LucideIcons.chevronDown, size: 16, color: AppColors.gray400),
                      ]),
                    ),
                  ),
                  if (expanded) ...[
                    const Divider(height: 1),
                    for (final c in [...e.value]..sort((a, b) => _s(a['time']).compareTo(_s(b['time']))))
                      InkWell(
                        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => CollectionDetailScreen(col: c, students: d.students))),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                          child: Row(children: [
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(_s(c['student_name']), style: const TextStyle(fontWeight: FontWeight.w700)),
                                Text('${_s(c['receipt_no'])} · ${formatTime12(_s(c['time']))} · Cls ${_s(c['class'])}-${_s(c['section'])} · ${_s(c['collected_by']).split(' ').first}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                              ]),
                            ),
                            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                              Text(formatInr(_n(isPrev ? (_n(c['fb_previous_year_pending']) > 0 ? c['fb_previous_year_pending'] : c['amount']) : c['amount'])), style: TextStyle(fontWeight: FontWeight.w900, color: color)),
                              _modeTag(_s(c['payment_mode'])),
                            ]),
                          ]),
                        ),
                      ),
                    Container(color: color.withValues(alpha: .08), padding: const EdgeInsets.all(10), child: Row(children: [const Expanded(child: Text('Day Total', style: TextStyle(fontWeight: FontWeight.w800))), Text(formatInr(dayTotal), style: TextStyle(fontWeight: FontWeight.w900, color: color))])),
                  ],
                ]),
              ),
            );
          }),
      ]);
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (todayBy.isNotEmpty)
        Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF2563EB), Color(0xFF1D4ED8)]), borderRadius: BorderRadius.circular(14)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text("Today's Collection — Accountant Wise", style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
            const SizedBox(height: 8),
            for (final e in todayBy.entries)
              Padding(padding: const EdgeInsets.only(bottom: 4), child: Row(children: [Expanded(child: Text(e.key, style: const TextStyle(color: Colors.white70))), Text('${formatInr(e.value.amount)}  (${e.value.count})', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))])),
            const Divider(color: Colors.white24),
            Row(children: [const Expanded(child: Text('Grand Total', style: TextStyle(color: Colors.white70))), Text('${formatInr(todayBy.values.fold<num>(0, (a, v) => a + v.amount))}  (${todayBy.values.fold<int>(0, (a, v) => a + v.count)} collections)', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900))]),
          ]),
        ),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Expanded(child: Text('Filter Collections', style: TextStyle(fontWeight: FontWeight.w900))),
            OutlinedButton.icon(
              onPressed: filtered.isEmpty
                  ? null
                  : () => shareCsv(context, 'fee-collections-${widget.period}', ['Receipt No', 'Date', 'Time', 'Student', 'Roll No', 'Class', 'Section', 'Amount', 'Mode', 'Collected By'], [
                        for (final c in filtered) [_s(c['receipt_no']), _day(c), formatTime12(_s(c['time'])), _s(c['student_name']), _s(c['roll_no']), 'Class ${_s(c['class'])}', _s(c['section']), '${_n(c['amount'])}', _s(c['payment_mode']), _s(c['collected_by'])],
                      ]),
              icon: const Icon(LucideIcons.download, size: 14),
              label: const Text('CSV'),
            ),
          ]),
          const SizedBox(height: 8),
          SearchBox(value: _q, hint: 'Search student / receipt…', onChanged: (v) => setState(() => _q = v)),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: DropdownField(value: _cls, items: [('All', 'All Classes'), for (final c in d.classes) (_s(c['id']), 'Class ${_s(c['id'])}')], onChanged: (v) => setState(() {
                  _cls = v ?? 'All';
                  _sec = 'All';
                }))),
            const SizedBox(width: 8),
            Expanded(child: DropdownField(value: _sec, items: [('All', 'All Sections'), for (final s in sections) (s, s)], onChanged: (v) => setState(() => _sec = v ?? 'All'))),
          ]),
          const SizedBox(height: 8),
          DropdownField(value: _mode, items: [('All', 'All Modes'), for (final m in d.feeModes) (m, m)], onChanged: (v) => setState(() => _mode = v ?? 'All')),
          const SizedBox(height: 6),
          Text('${filtered.length} records · Collection: ${formatInr(_sum(cur))} · Prev Year: ${formatInr(_sum(prev))}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        ]),
      ),
      const SizedBox(height: 12),
      section('Collection', LucideIcons.receipt, AppColors.emerald700, cur, false),
      const SizedBox(height: 12),
      section('Previous Year Collection', LucideIcons.clock, const Color(0xFFB45309), prev, true),
    ]);
  }
}

/// The website's collection detail modal: student information, payment details, fee breakdown, overall status.
class CollectionDetailScreen extends StatelessWidget {
  final Json col;
  final List<Json> students;
  const CollectionDetailScreen({super.key, required this.col, required this.students});

  @override
  Widget build(BuildContext context) {
    final st = students.where((s) => '${s['id']}' == '${col['student_id']}').firstOrNull;
    final breakdown = [for (final h in _fbHeads) if (_n(col[h.$1]) > 0) (h.$2, _n(col[h.$1]))];
    final total = st == null ? 0 : totalFee(st);
    final paid = st == null ? 0 : feesPaid(st);
    final pending = total - paid;
    Widget box(Color bg, String title, Color tc, List<Widget> kids) => Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title.toUpperCase(), style: TextStyle(color: tc, fontWeight: FontWeight.w800, fontSize: 11.5)), const SizedBox(height: 8), ...kids]),
        );
    Widget kv(String k, String v) => Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [Expanded(child: Text(k, style: const TextStyle(color: AppColors.gray500, fontSize: 12.5))), Text(v, style: const TextStyle(fontWeight: FontWeight.w700))]));
    return Scaffold(
      appBar: AppBar(title: Text(_s(col['receipt_no']), style: const TextStyle(fontSize: 16))),
      body: pageList([
        box(const Color(0xFFEFF6FF), 'Student Information', const Color(0xFF2563EB), [
          kv('Name', _s(col['student_name'])),
          kv('Roll No', _s(col['roll_no'])),
          kv('Class / Section', 'Class ${_s(col['class'])} – ${_s(col['section'])}'),
          if (_s(col['admission_number']).isNotEmpty) kv('Adm No', _s(col['admission_number'])),
          if (st != null) kv('Father', _s(st['father_name'])),
        ]),
        box(const Color(0xFFF0FDF4), 'Payment Details', const Color(0xFF16A34A), [
          kv('Date', formatDateIn(_day(col))),
          kv('Time', formatTime12(_s(col['time']))),
          Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [const Expanded(child: Text('Mode', style: TextStyle(color: AppColors.gray500, fontSize: 12.5))), _modeTag(_s(col['payment_mode']))])),
          kv('Collected By', _s(col['collected_by'])),
        ]),
        if (breakdown.isNotEmpty)
          box(AppColors.gray50, 'Fee Breakdown', AppColors.gray600, [
            for (final b in breakdown) kv(b.$1, formatInr(b.$2)),
            const Divider(),
            Row(children: [const Expanded(child: Text('Total Collected', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(_n(col['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.emerald700, fontSize: 17))]),
          ]),
        if (st != null)
          box(pending > 0 ? const Color(0xFFFFF7ED) : const Color(0xFFF0FDF4), 'Overall Fee Status', pending > 0 ? const Color(0xFFEA580C) : const Color(0xFF16A34A), [
            kv('Total Fee', formatInr(total)),
            kv('Paid', formatInr(paid)),
            kv('Pending', formatInr(pending.abs())),
          ]),
        if (_s(col['remarks']).isNotEmpty) box(const Color(0xFFFEFCE8), 'Remarks', const Color(0xFFA16207), [Text(_s(col['remarks']))]),
        ElevatedButton.icon(
          onPressed: () => downloadPdf(context, '/api/pdf/receipt?receiptNo=${Uri.encodeQueryComponent(_s(col['receipt_no']))}', 'FeeReceipt_${safeName(_s(col['receipt_no']))}_${safeName(_s(col['student_name']))}.pdf'),
          icon: const Icon(LucideIcons.download, size: 16),
          label: const Text('Download Receipt'),
        ),
      ]),
    );
  }
}

// ---------------------------------------------------------------------------------------------------------
// Expenditure
// ---------------------------------------------------------------------------------------------------------

/// Expenditure | Expense Reminder switch (the website's Expenditure menu has the Expense Reminder subsection).
class _ExpenditureSection extends StatefulWidget {
  final Widget child;
  const _ExpenditureSection({required this.child});
  @override
  State<_ExpenditureSection> createState() => _ExpenditureSectionState();
}

class _ExpenditureSectionState extends State<_ExpenditureSection> {
  int _sub = 0;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SegmentTabs(labels: const ['Expenditure', 'Expense Reminder'], index: _sub, onChanged: (i) => setState(() => _sub = i)),
        const SizedBox(height: 10),
        if (_sub == 0) widget.child else const SizedBox(height: 700, child: ExpenseReminders()),
      ]);
}

class _ExpenditureTab extends StatefulWidget {
  final List<Json> exps;
  final FinData d;
  final String? fixedAcc;
  final VoidCallback onChanged;
  const _ExpenditureTab({required this.exps, required this.d, required this.fixedAcc, required this.onChanged});
  @override
  State<_ExpenditureTab> createState() => _ExpenditureTabState();
}

class _ExpenditureTabState extends State<_ExpenditureTab> {
  String _cat = 'All', _mode = 'All', _acc = '', _from = '', _to = '';

  @override
  void initState() {
    super.initState();
    _acc = widget.fixedAcc ?? 'All';
  }

  List<String> get _accountants => {context.read<StaffState>().name, for (final s in widget.d.staffs.where((s) => _s(s['role']) == 'Accountant')) _s(s['name'])}.toList();

  /// Opens the add form as its own screen (with a back arrow); on save it closes and the list reloads.
  Future<void> _openAdd() async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => ExpenditureAddScreen(d: widget.d, fixedAcc: widget.fixedAcc)));
    if (saved == true && mounted) {
      showSnack(context, 'Expenditure added');
      widget.onChanged();
    }
  }

  Future<void> _edit(Json r) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => ExpenditureEditScreen(record: r, d: widget.d)));
    if (saved == true) widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    final staff = context.read<StaffState>();
    final isSuper = staff.role == StaffRole.superAdmin;
    final base = widget.fixedAcc != null ? widget.exps.where((e) => _s(e['added_by']) == widget.fixedAcc).toList() : widget.exps;
    final filtered = base.where((e) =>
        (_cat == 'All' || _s(e['category']) == _cat) &&
        (_mode == 'All' || _s(e['payment_mode']) == _mode) &&
        (_acc == 'All' || _s(e['added_by']) == _acc) &&
        (_from.isEmpty || _day(e).compareTo(_from) >= 0) &&
        (_to.isEmpty || _day(e).compareTo(_to) <= 0)).toList()
      ..sort((a, b) => _day(b) == _day(a) ? _s(b['time']).compareTo(_s(a['time'])) : _day(b).compareTo(_day(a)));
    final catMap = <String, num>{};
    for (final e in filtered) {
      final c = _s(e['category']).isEmpty ? 'Uncategorized' : _s(e['category']);
      catMap[c] = (catMap[c] ?? 0) + _n(e['amount']);
    }
    final cats = catMap.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    final catTotal = cats.fold<num>(0, (a, e) => a + e.value);
    final total = _sum(filtered);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      AppCard(
        child: Row(children: [
          const Expanded(child: Text('Expenditure', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
          // the theme makes buttons full-width; inside a Row that would squeeze the title
          ElevatedButton.icon(
              onPressed: _openAdd,
              style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14)),
              icon: const Icon(LucideIcons.plus, size: 16),
              label: const Text('Add Expenditure')),
        ]),
      ),
      if (cats.isNotEmpty) ...[
        const SizedBox(height: 12),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Category Breakdown', style: TextStyle(fontWeight: FontWeight.w900)),
            const SizedBox(height: 8),
            Center(child: SizedBox(width: 120, height: 120, child: CustomPaint(painter: _PiePainter([for (final c in cats) c.value])))),
            const SizedBox(height: 10),
            const Text('By Category', style: TextStyle(fontWeight: FontWeight.w800)),
            for (var i = 0; i < cats.length; i++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Column(children: [
                  Row(children: [Container(width: 9, height: 9, decoration: BoxDecoration(color: _pie[i % _pie.length], shape: BoxShape.circle)), const SizedBox(width: 8), Expanded(child: Text(cats[i].key, style: const TextStyle(color: AppColors.gray600))), Text(formatInr(cats[i].value), style: const TextStyle(fontWeight: FontWeight.w700))]),
                  ClipRRect(borderRadius: BorderRadius.circular(3), child: LinearProgressIndicator(value: catTotal > 0 ? (cats[i].value / catTotal).toDouble() : 0, minHeight: 3, color: _pie[i % _pie.length], backgroundColor: AppColors.gray100)),
                ]),
              ),
            const Divider(),
            Row(children: [const Expanded(child: Text('Total', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(catTotal), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose700))]),
          ]),
        ),
      ],
      const SizedBox(height: 12),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Expanded(child: Text('Expenditure Records', style: TextStyle(fontWeight: FontWeight.w900))),
            OutlinedButton.icon(
              onPressed: filtered.isEmpty
                  ? null
                  : () => shareCsv(context, 'expenditure-report', ['Date', 'Time', 'Description', 'Category', 'Amount', 'Paid To', 'Mode', 'Added By', 'Receipt No', 'Remarks'], [
                        for (final e in filtered) [_day(e), formatTime12(_s(e['time'])), _s(e['description']), _s(e['category']), '${_n(e['amount'])}', _s(e['paid_to']), _s(e['payment_mode']), _s(e['added_by']), _s(e['receipt_no']), _s(e['remarks'])],
                      ]),
              icon: const Icon(LucideIcons.download, size: 14),
              label: const Text('CSV'),
            ),
          ]),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: DropdownField(value: _cat, items: [('All', 'All Categories'), for (final c in d.categories) (c, c)], onChanged: (v) => setState(() => _cat = v ?? 'All'))),
            const SizedBox(width: 8),
            Expanded(child: DropdownField(value: _mode, items: [('All', 'All Modes'), for (final m in d.expModes) (m, m)], onChanged: (v) => setState(() => _mode = v ?? 'All'))),
          ]),
          const SizedBox(height: 8),
          DropdownField(value: _accountants.contains(_acc) || _acc == 'All' ? _acc : 'All', items: [('All', 'All Staff'), for (final a in _accountants) (a, a)], onChanged: (v) => setState(() => _acc = v ?? 'All')),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: DateField(value: _from, onChanged: (v) => setState(() => _from = v))),
            const SizedBox(width: 8),
            Expanded(child: DateField(value: _to, onChanged: (v) => setState(() => _to = v))),
          ]),
          if (_from.isNotEmpty || _to.isNotEmpty) TextButton(onPressed: () => setState(() {
                _from = '';
                _to = '';
              }), child: const Text('Clear dates')),
          Text('${filtered.length} records · Total: ${formatInr(total)}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
          const SizedBox(height: 8),
          if (filtered.isEmpty) const EmptyNote('No expenditure records'),
          for (var i = 0; i < filtered.length; i++)
            Builder(builder: (context) {
              final e = filtered[i];
              final hist = ((e['edit_history'] as List?) ?? []).whereType<Map>().toList();
              return Container(
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.gray100))),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 26, child: Text('${filtered.length - i}', style: const TextStyle(color: AppColors.gray400, fontSize: 12))),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(_s(e['description']), style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text('${formatDateIn(_day(e))} ${formatTime12(_s(e['time']))} · ${_s(e['category'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                      Text('${_s(e['paid_to']).isEmpty ? '—' : _s(e['paid_to'])} · ${_s(e['payment_mode'])} · ${_s(e['added_by']).split(' ').first} · ${_s(e['receipt_no']).isEmpty ? '—' : _s(e['receipt_no'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 11.5)),
                    ]),
                  ),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(formatInr(_n(e['amount'])), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose700)),
                    Row(mainAxisSize: MainAxisSize.min, children: [
                      if (isSuper) IconButton(visualDensity: VisualDensity.compact, icon: const Icon(LucideIcons.pencil, size: 16, color: Color(0xFF3B82F6)), onPressed: () => _edit(e)),
                      if (hist.isNotEmpty)
                        TextButton.icon(
                          style: TextButton.styleFrom(visualDensity: VisualDensity.compact, padding: EdgeInsets.zero, minimumSize: const Size(0, 30)),
                          onPressed: () => showHistorySheet(context, 'Edit History — ${_s(e['description'])}', [for (final h in hist) h.cast<String, dynamic>()]),
                          icon: const Icon(LucideIcons.history, size: 14, color: Color(0xFFD97706)),
                          label: Text('${hist.length}', style: const TextStyle(color: Color(0xFFD97706), fontSize: 11, fontWeight: FontWeight.w800)),
                        ),
                    ]),
                  ]),
                ]),
              );
            }),
          if (filtered.isNotEmpty)
            Container(
              margin: const EdgeInsets.only(top: 4),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: AppColors.rose50, borderRadius: BorderRadius.circular(10)),
              child: Row(children: [const Expanded(child: Text('Total', style: TextStyle(fontWeight: FontWeight.w900))), Text(formatInr(total), style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.rose700))]),
            ),
        ]),
      ),
    ]);
  }
}

/// Super admin only: edit an expenditure with a mandatory reason; the change log is saved with the record.
/// Full-screen "Add New Expenditure" form — the AppBar gives the back arrow; a save pops `true`.
class ExpenditureAddScreen extends StatefulWidget {
  final FinData d;
  final String? fixedAcc;
  const ExpenditureAddScreen({super.key, required this.d, this.fixedAcc});
  @override
  State<ExpenditureAddScreen> createState() => _ExpenditureAddScreenState();
}

class _ExpenditureAddScreenState extends State<ExpenditureAddScreen> {
  bool _busy = false;
  String? _error;
  late String _date, _time, _category, _paymentMode, _addedBy, _paidTo;
  final _desc = TextEditingController(), _amount = TextEditingController(), _receipt = TextEditingController(), _remarks = TextEditingController(), _paid = TextEditingController();

  @override
  void initState() {
    super.initState();
    final staff = context.read<StaffState>();
    _date = _iso(DateTime.now());
    final n = TimeOfDay.now();
    _time = '${n.hour.toString().padLeft(2, '0')}:${n.minute.toString().padLeft(2, '0')}';
    _category = '';
    _paymentMode = 'Cash';
    _addedBy = widget.fixedAcc ?? staff.name;
    _paidTo = '';
  }

  @override
  void dispose() {
    for (final c in [_desc, _amount, _receipt, _remarks, _paid]) {
      c.dispose();
    }
    super.dispose();
  }

  List<String> get _accountants => {context.read<StaffState>().name, for (final s in widget.d.staffs.where((s) => _s(s['role']) == 'Accountant')) _s(s['name'])}.toList();

  Future<void> _add() async {
    setState(() => _error = null);
    final amt = int.tryParse(_amount.text) ?? 0;
    if (_desc.text.trim().isEmpty) return setState(() => _error = 'Description is required.');
    if (_category.isEmpty) return setState(() => _error = 'Category is required.');
    if (amt <= 0) return setState(() => _error = 'Enter an amount greater than zero.');
    if (!await confirmDialog(context, 'Add expenditure of ₹${formatInr(amt).replaceAll('₹', '')} for "${_desc.text.trim()}"?', yes: 'Add')) return;
    setState(() => _busy = true);
    try {
      final paidTo = _category == 'Staff & Salary' ? _paidTo : _paid.text.trim();
      await apiOf(context).post('/api/super-admin/expenditures', {
        'date': _date,
        'time': _time,
        'description': _desc.text.trim(),
        'category': _category,
        'amount': amt,
        if (paidTo.isNotEmpty) 'paidTo': paidTo,
        'paymentMode': _paymentMode,
        'addedBy': widget.fixedAcc ?? _addedBy,
        if (_receipt.text.trim().isNotEmpty) 'receiptNo': _receipt.text.trim(),
        if (_remarks.text.trim().isNotEmpty) 'remarks': _remarks.text.trim(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = friendly(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    return Scaffold(
      appBar: AppBar(title: const Text('Add Expenditure')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        const FieldLabel('Date *'),
        DateField(value: _date, onChanged: (v) => setState(() => _date = v)),
        const FieldLabel('Time'),
        OutlinedButton(
          onPressed: () async {
            final t = await pickTime12(context, current: _time, fallbackHour: 0);
            if (t != null) setState(() => _time = t);
          },
          child: Text(formatTime12(_time)),
        ),
        const FieldLabel('Category *'),
        DropdownField(value: _category.isEmpty ? null : _category, hint: 'Select category', items: [for (final c in d.categories) (c, c)], onChanged: (v) => setState(() {
              _category = v ?? '';
              _paidTo = '';
              _paid.clear();
            })),
        const FieldLabel('Description *'),
        TextField(controller: _desc, decoration: const InputDecoration(hintText: 'e.g. Chalk and stationery purchase')),
        const FieldLabel('Amount (₹) *'),
        TextField(controller: _amount, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(12)], decoration: const InputDecoration(hintText: '0')),
        if (_category == 'Staff & Salary') ...[
          const FieldLabel('Select Staff / Teacher'),
          DropdownField(
            value: _paidTo.isEmpty ? null : _paidTo,
            hint: '-- Select Person --',
            items: [
              for (final t in d.teachers) ('${_s(t['name'])} (Teacher)', '${_s(t['name'])} - ${_s(t['subject']).isEmpty ? 'General' : _s(t['subject'])} (Teacher)'),
              for (final s in d.staffs) ('${_s(s['name'])} (Staff - ${_s(s['role'])})', '${_s(s['name'])} - ${_s(s['role'])}'),
            ],
            onChanged: (v) => setState(() => _paidTo = v ?? ''),
          ),
        ] else ...[
          const FieldLabel('Paid To'),
          TextField(controller: _paid, decoration: const InputDecoration(hintText: 'Vendor / Person name')),
        ],
        const FieldLabel('Payment Mode'),
        DropdownField(value: d.expModes.contains(_paymentMode) ? _paymentMode : null, items: [for (final m in d.expModes) (m, m)], onChanged: (v) => setState(() => _paymentMode = v ?? 'Cash')),
        const FieldLabel('Receipt No'),
        TextField(controller: _receipt, decoration: const InputDecoration(hintText: 'EXP/026/2025-26')),
        const FieldLabel('Added By'),
        if (widget.fixedAcc != null)
          InputDecorator(decoration: const InputDecoration(), child: Text(widget.fixedAcc!, style: const TextStyle(fontWeight: FontWeight.w700)))
        else
          DropdownField(value: _accountants.contains(_addedBy) ? _addedBy : null, items: [for (final a in _accountants) (a, a)], onChanged: (v) => setState(() => _addedBy = v ?? _addedBy)),
        const FieldLabel('Remarks'),
        TextField(controller: _remarks, decoration: const InputDecoration(hintText: 'Optional notes')),
        if (_error != null) infoBanner(_error!, bg: AppColors.rose50, fg: AppColors.rose700),
        const SizedBox(height: 10),
        ElevatedButton.icon(onPressed: _busy ? null : _add, icon: const Icon(LucideIcons.plus, size: 16), label: Text(_busy ? 'Adding…' : 'Add Expenditure')),
        const SizedBox(height: 8),
        OutlinedButton(onPressed: _busy ? null : () => Navigator.pop(context, false), child: const Text('Back')),
      ]),
    );
  }
}

class ExpenditureEditScreen extends StatefulWidget {
  final Json record;
  final FinData d;
  const ExpenditureEditScreen({super.key, required this.record, required this.d});
  @override
  State<ExpenditureEditScreen> createState() => _ExpenditureEditScreenState();
}

class _ExpenditureEditScreenState extends State<ExpenditureEditScreen> {
  late String _date, _time, _category, _mode;
  late final TextEditingController _desc, _amount, _paidTo, _receipt, _remarks, _reason;
  bool _reasonErr = false, _busy = false;
  String? _error;

  Json get r => widget.record;

  @override
  void initState() {
    super.initState();
    _date = _day(r);
    _time = _s(r['time']).length >= 5 ? _s(r['time']).substring(0, 5) : _s(r['time']);
    _category = _s(r['category']);
    _mode = _s(r['payment_mode']);
    _desc = TextEditingController(text: _s(r['description']));
    _amount = TextEditingController(text: '${_n(r['amount']).toInt()}');
    _paidTo = TextEditingController(text: _s(r['paid_to']));
    _receipt = TextEditingController(text: _s(r['receipt_no']));
    _remarks = TextEditingController(text: _s(r['remarks']));
    _reason = TextEditingController();
  }

  @override
  void dispose() {
    for (final c in [_desc, _amount, _paidTo, _receipt, _remarks, _reason]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final amt = int.tryParse(_amount.text) ?? 0;
    if (_desc.text.trim().isEmpty) return setState(() => _error = 'Description is required.');
    if (amt <= 0) return setState(() => _error = 'Enter an amount greater than zero.');
    if (_reason.text.trim().isEmpty) return setState(() => _reasonErr = true);
    if (!await confirmDialog(context, 'Save changes to this expenditure record?', yes: 'Save')) return;
    final ch = <String>[];
    String m(num n) => formatInr(n);
    if (_date != _day(r)) ch.add('Date: ${formatDateIn(_day(r))} → ${formatDateIn(_date)}');
    if (_time != _s(r['time'])) ch.add('Time: ${formatTime12(_s(r['time']))} → ${formatTime12(_time)}');
    if (_desc.text.trim() != _s(r['description'])) ch.add('Description: "${_s(r['description'])}" → "${_desc.text.trim()}"');
    if (_category != _s(r['category'])) ch.add('Category: "${_s(r['category'])}" → "$_category"');
    if (amt != _n(r['amount'])) ch.add('Amount: ${m(_n(r['amount']))} → ${m(amt)}');
    if (_paidTo.text != _s(r['paid_to'])) ch.add('Paid To: "${_s(r['paid_to']).isEmpty ? '—' : _s(r['paid_to'])}" → "${_paidTo.text.isEmpty ? '—' : _paidTo.text}"');
    if (_mode != _s(r['payment_mode'])) ch.add('Mode: ${_s(r['payment_mode'])} → $_mode');
    if (_receipt.text != _s(r['receipt_no'])) ch.add('Receipt No: "${_s(r['receipt_no']).isEmpty ? '—' : _s(r['receipt_no'])}" → "${_receipt.text.isEmpty ? '—' : _receipt.text}"');
    if (_remarks.text != _s(r['remarks'])) ch.add('Remarks: "${_s(r['remarks']).isEmpty ? '—' : _s(r['remarks'])}" → "${_remarks.text.isEmpty ? '—' : _remarks.text}"');
    final changes = '${ch.isEmpty ? 'Expenditure details updated' : ch.join('; ')} — Reason: ${_reason.text.trim()}';
    setState(() => _busy = true);
    try {
      await apiOf(context).put('/api/super-admin/expenditures/${r['id']}', {
        'date': _date,
        'time': _time,
        'description': _desc.text.trim(),
        'category': _category,
        'amount': amt,
        'paidTo': _paidTo.text.isEmpty ? null : _paidTo.text,
        'paymentMode': _mode,
        'receiptNo': _receipt.text.isEmpty ? null : _receipt.text,
        'remarks': _remarks.text.isEmpty ? null : _remarks.text,
        'changes': changes,
        'editedBy': context.read<StaffState>().name,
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
    final d = widget.d;
    return Scaffold(
      appBar: AppBar(title: const Text('Edit Expenditure')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Text('Originally added by ${_s(r['added_by'])}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
        const FieldLabel('Date *'),
        DateField(value: _date, onChanged: (v) => setState(() => _date = v)),
        const FieldLabel('Time'),
        OutlinedButton(
          onPressed: () async {
            final t = await pickTime12(context, current: _time, fallbackHour: 0);
            if (t != null) setState(() => _time = t);
          },
          child: Text(_time.isEmpty ? '--:--' : formatTime12(_time)),
        ),
        const FieldLabel('Category *'),
        DropdownField(value: d.categories.contains(_category) ? _category : null, items: [for (final c in d.categories) (c, c)], onChanged: (v) => setState(() => _category = v ?? _category)),
        const FieldLabel('Description *'),
        TextField(controller: _desc),
        const FieldLabel('Amount (₹) *'),
        TextField(controller: _amount, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(12)]),
        const FieldLabel('Paid To'),
        TextField(controller: _paidTo),
        const FieldLabel('Payment Mode'),
        DropdownField(value: d.expModes.contains(_mode) ? _mode : null, items: [for (final x in d.expModes) (x, x)], onChanged: (v) => setState(() => _mode = v ?? _mode)),
        const FieldLabel('Receipt No'),
        TextField(controller: _receipt),
        const FieldLabel('Remarks'),
        TextField(controller: _remarks),
        const SizedBox(height: 12),
        AppCard(
          color: AppColors.amber50,
          borderColor: _reasonErr ? AppColors.rose600 : AppColors.amber200,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Reason for Editing * (mandatory)', style: TextStyle(fontWeight: FontWeight.w900, color: AppColors.amber800, fontSize: 12.5)),
            const SizedBox(height: 6),
            TextField(controller: _reason, onChanged: (_) => setState(() => _reasonErr = false), decoration: InputDecoration(hintText: 'e.g. Amount correction, wrong category selected…', errorText: _reasonErr ? 'Reason is required before saving.' : null)),
            Text('Edited by: ${context.read<StaffState>().name} · ${DateTime.now().toString().split('.').first}', style: const TextStyle(color: AppColors.amber800, fontSize: 12)),
          ]),
        ),
        if (_error != null) infoBanner(_error!, bg: AppColors.rose50, fg: AppColors.rose700),
        const SizedBox(height: 12),
        ElevatedButton.icon(onPressed: _busy ? null : _save, icon: const Icon(LucideIcons.pencil, size: 16), label: Text(_busy ? 'Saving…' : 'Save Changes')),
      ]),
    );
  }
}
