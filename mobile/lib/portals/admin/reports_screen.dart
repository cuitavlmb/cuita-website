import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../fees.dart';
import '../portal_kit.dart';
import 'accountants.dart';
import 'admin_extras.dart' show shareCsv;

num _n(dynamic v) => v is num ? v : (num.tryParse('$v') ?? 0);
String _s(dynamic v) => '${v ?? ''}';
String _day(Json r) => _s(r['date']).split('T').first;
String _iso(DateTime d) => '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
String _fmtDate(String d) => d.isEmpty ? '' : formatDateIn(d);
const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const _types = [
  ('accountant-report', 'Accountant-wise', 'Collections by accountant', LucideIcons.user),
  ('class-section', 'Class/Section Report', 'Fee status per class & section', LucideIcons.bookOpen),
  ('daily-report', 'Daily Collection', 'Day-by-day collection', LucideIcons.calendar),
  ('monthly-report', 'Monthly Summary', 'Month-wise income vs expense', LucideIcons.chartColumn),
  ('pending-fee', 'Pending Fees', 'Students with dues', LucideIcons.circleAlert),
  ('expenditure-report', 'Expenditure Report', 'All expenditure records', LucideIcons.trendingDown),
  ('salary-report', 'Salary Report', 'Teacher & Staff salaries', LucideIcons.indianRupee),
  ('financial-summary', 'Financial Summary', 'Overall P&L view', LucideIcons.fileChartColumn),
];

class _Data {
  final List<Json> cols, exps, students, teachers, staffs, classes;
  final String institution;
  _Data(this.cols, this.exps, this.students, this.teachers, this.staffs, this.classes, this.institution);
}

class _Report {
  final List<String> headers;
  final List<List<dynamic>> rows; // numbers stay numbers
  final List<List<Json>>? records; // receipts behind each row
  _Report(this.headers, this.rows, [this.records]);
}

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});
  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  String _type = 'accountant-report';
  String _cls = 'All', _sec = 'All', _acc = 'All';
  late String _from, _to;
  int? _open;
  Set<String> _real = {}; // the real accountants (see accountants.dart)
  final GlobalKey _filtersKey = GlobalKey(); // the page scrolls here after a report type or a quick range is chosen

  @override
  void initState() {
    super.initState();
    final t = DateTime.now();
    _from = _iso(DateTime(t.month >= 4 ? t.year : t.year - 1, 4, 1));
    _to = _iso(t);
  }

  Future<_Data> _load() async {
    final api = apiOf(context);
    final r = await Future.wait([
      api.get('/api/super-admin/dashboard-stats'),
      api.get('/api/super-admin/classes'),
      api.get('/api/super-admin/system-settings').catchError((_) => <String, dynamic>{}),
    ]);
    final d = (r[0] as Map).cast<String, dynamic>();
    return _Data(
      listOf(d, 'feeCollections'),
      listOf(d, 'expenditures'),
      listOf(d, 'students').where((s) => s['is_active'] != 0 && s['is_active'] != false).toList(),
      listOf(d, 'teachers'),
      listOf(d, 'staffs'),
      listOf(r[1], 'classes'),
      _s(((r[2] as Map)['settings'] as Map?)?['institution_name']),
    );
  }

  void _resetOpen() => _open = null;

  void _setType(String t) {
    scrollToKey(_filtersKey);
    setState(() {
      _type = t;
      _resetOpen();
      // Monthly and Daily are single-period reports: snap the bounds to a whole month or one day
      if (t == 'monthly-report') {
        final p = _from.split('-');
        final y = int.parse(p[0]), m = int.parse(p[1]);
        _from = '${p[0]}-${p[1]}-01';
        _to = _iso(DateTime(y, m + 1, 0));
      } else if (t == 'daily-report') {
        _from = _to;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final staff = context.read<StaffState>();
    final isAccountant = staff.role == StaffRole.admin;
    final fixedAcc = isAccountant ? staff.name : null;
    final acc = fixedAcc ?? _acc;
    final types = isAccountant ? _types.where((t) => t.$1 != 'salary-report').toList() : _types;
    return Loader<_Data>(
      load: _load,
      builder: (context, d, reload) {
        _real = realAccountants(d.staffs, staff.name);
        final accountants = accountantOptions([for (final c in d.cols) _s(c['collected_by']), for (final e in d.exps) _s(e['added_by'])], _real);
        bool classOk(String c, String s) => (_cls == 'All' || c == _cls) && (_sec == 'All' || s == _sec);
        final cols = d.cols.where((c) => classOk(_s(c['class']), _s(c['section'])) && matchesAccountant(_s(c['collected_by']), acc, _real) && _day(c).compareTo(_from) >= 0 && _day(c).compareTo(_to) <= 0).toList();
        // same filters but without the date bound: "Paid"/"Pending" are lifetime figures, so the detail needs every matching receipt
        final unbounded = d.cols.where((c) => classOk(_s(c['class']), _s(c['section'])) && matchesAccountant(_s(c['collected_by']), acc, _real)).toList();
        final exps = d.exps.where((e) => _day(e).compareTo(_from) >= 0 && _day(e).compareTo(_to) <= 0 && matchesAccountant(_s(e['added_by']), acc, _real)).toList();
        final students = d.students.where((s) => classOk(_s(s['class']), _s(s['section']))).toList();
        final report = _build(d, cols, unbounded, exps, students);
        final sections = _cls == 'All' ? <String>[] : ((d.classes.firstWhere((c) => _s(c['id']) == _cls, orElse: () => {})['sections'] as List?) ?? []).map((e) => '$e').toList();
        final current = types.firstWhere((t) => t.$1 == _type, orElse: () => types.first);

        bool isCurrency(String h) => RegExp(r'amount|fee|paid|pending|collection|expenditure|balance|total|cash|online|dd|cheque|dues|salary', caseSensitive: false).hasMatch(h);
        bool isNumeric(String h) => RegExp(r'amount|fee|paid|pending|collection|expenditure|balance|total|cash|online|dd|cheque|dues|salary|receipts|transactions', caseSensitive: false).hasMatch(h);
        String show(dynamic v, String h) => v is num ? (isCurrency(h) ? formatInr(v) : v.toStringAsFixed(v % 1 == 0 ? 0 : 2)) : '$v';

        Future<void> pickMonth() async {
          final cur = DateTime.tryParse(_from) ?? DateTime.now();
          final p = await showDatePicker(context: context, initialDate: cur, firstDate: DateTime(2020), lastDate: DateTime(2100), helpText: 'Pick any day of the month');
          if (p != null) {
            setState(() {
              _from = _iso(DateTime(p.year, p.month, 1));
              _to = _iso(DateTime(p.year, p.month + 1, 0));
              _resetOpen();
            });
          }
        }

        final totals = <String>[
          for (var j = 0; j < report.headers.length; j++)
            () {
              if (j == 0) return 'TOTAL';
              final vals = [for (final r in report.rows) if (r[j] is num) r[j] as num];
              if (vals.length != report.rows.length) return '';
              final sum = vals.fold<num>(0, (a, b) => a + b);
              return isCurrency(report.headers[j]) ? formatInr(sum) : sum.toStringAsFixed(0);
            }(),
        ];

        return pageList([
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF0F1E3D), Color(0xFF1A3A6E)]), borderRadius: BorderRadius.circular(18)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Reports & Analytics', style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w900)),
              Text('${d.institution.isEmpty ? 'School' : d.institution} — Comprehensive Financial Reports', style: const TextStyle(color: Colors.white70, fontSize: 12.5)),
            ]),
          ),
          const SizedBox(height: 12),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Select Report Type', style: TextStyle(fontWeight: FontWeight.w900)),
              const SizedBox(height: 8),
              LayoutBuilder(builder: (context, c) {
                final w = (c.maxWidth - 8) / 2;
                return Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final t in types)
                    SizedBox(
                      width: w,
                      child: InkWell(
                        onTap: () => _setType(t.$1),
                        borderRadius: BorderRadius.circular(12),
                        child: Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: _type == t.$1 ? const Color(0xFF6366F1) : AppColors.gray100, width: 2), color: _type == t.$1 ? const Color(0xFFEEF2FF) : null),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Row(children: [Icon(t.$4, size: 15, color: _type == t.$1 ? const Color(0xFF4338CA) : AppColors.gray600), const SizedBox(width: 6), Expanded(child: Text(t.$2, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: _type == t.$1 ? const Color(0xFF4338CA) : AppColors.gray600)))]),
                            Text(t.$3, style: const TextStyle(fontSize: 11, color: AppColors.gray400)),
                          ]),
                        ),
                      ),
                    ),
                ]);
              }),
            ]),
          ),
          SizedBox(key: _filtersKey, height: 12),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('Report Filters', style: TextStyle(fontWeight: FontWeight.w900)),
              if (_type == 'monthly-report') ...[
                const FieldLabel('Month'),
                OutlinedButton(onPressed: pickMonth, child: Text('${_months[int.parse(_from.split('-')[1]) - 1]} ${_from.split('-')[0]}')),
              ] else if (_type == 'daily-report') ...[
                const FieldLabel('Date'),
                DateField(value: _to, onChanged: (v) => setState(() {
                      _from = v;
                      _to = v;
                      _resetOpen();
                    })),
              ] else if (_type != 'pending-fee') ...[
                const FieldLabel('From Date'),
                DateField(value: _from, onChanged: (v) => setState(() {
                      _from = v;
                      _resetOpen();
                    })),
                const FieldLabel('To Date'),
                DateField(value: _to, onChanged: (v) => setState(() {
                      _to = v;
                      _resetOpen();
                    })),
              ],
              if (_type != 'pending-fee') ...[
                const FieldLabel('Accountant'),
                if (fixedAcc != null)
                  InputDecorator(decoration: const InputDecoration(), child: Text(fixedAcc, style: const TextStyle(fontWeight: FontWeight.w700)))
                else
                  DropdownField(value: accountants.any((a) => a.$1 == _acc) ? _acc : 'All', items: accountants, onChanged: (v) => setState(() {
                        _acc = v ?? 'All';
                        _resetOpen();
                      })),
              ],
              Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const FieldLabel('Class'),
                    DropdownField(value: _cls, items: [('All', 'All Classes'), for (final c in d.classes) (_s(c['id']), 'Class ${_s(c['id'])}')], onChanged: (v) => setState(() {
                          _cls = v ?? 'All';
                          _sec = 'All';
                          _resetOpen();
                        })),
                  ]),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const FieldLabel('Section'),
                    DropdownField(value: _sec, items: [('All', 'All Sections'), for (final s in sections) (s, s)], onChanged: (v) => setState(() {
                          _sec = v ?? 'All';
                          _resetOpen();
                        })),
                  ]),
                ),
              ]),
              const SizedBox(height: 10),
              if (_type != 'monthly-report' && _type != 'daily-report' && _type != 'pending-fee')
                Wrap(spacing: 8, children: [
                  for (final b in <(String, void Function())>[
                    ('Today', () {
                      final t = _iso(DateTime.now());
                      _from = t;
                      _to = t;
                    }),
                    ('This Month', () {
                      final t = DateTime.now();
                      _from = _iso(DateTime(t.year, t.month, 1));
                      _to = _iso(t);
                    }),
                    ('This Year', () {
                      final t = DateTime.now();
                      _from = '${t.year}-01-01';
                      _to = _iso(t);
                    }),
                    ('Full AY', () {
                      final t = DateTime.now();
                      _from = _iso(DateTime(t.month >= 4 ? t.year : t.year - 1, 4, 1));
                      _to = _iso(t);
                    }),
                  ])
                    ActionChip(label: Text(b.$1, style: const TextStyle(fontSize: 12)), onPressed: () => setState(() {
                          b.$2();
                          _resetOpen();
                          scrollToKey(_filtersKey);
                        })),
                ]),
              const SizedBox(height: 6),
              ElevatedButton.icon(
                onPressed: report.rows.isEmpty
                    ? null
                    : () => shareCsv(context, '$_type-$_from-to-$_to', report.headers, [for (final r in report.rows) [for (final v in r) '$v']]),
                icon: const Icon(LucideIcons.download, size: 16),
                label: const Text('Download CSV'),
              ),
            ]),
          ),
          const SizedBox(height: 12),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [Icon(current.$4, size: 16, color: const Color(0xFF4F46E5)), const SizedBox(width: 6), Text(current.$2, style: const TextStyle(fontWeight: FontWeight.w900))]),
              Text(
                '${_type != 'pending-fee' ? '${_fmtDate(_from)} — ${_fmtDate(_to)} · ' : ''}${_type != 'pending-fee' && acc != 'All' ? '$acc · ' : ''}${report.rows.length} records',
                style: const TextStyle(color: AppColors.gray400, fontSize: 12),
              ),
              const SizedBox(height: 8),
              if (report.rows.isEmpty) const EmptyNote('No data for the selected filters'),
              for (var i = 0; i < report.rows.length; i++)
                Builder(builder: (context) {
                  final row = report.rows[i];
                  final isHeader = row.first is String && '${row.first}'.startsWith('──');
                  final recs = report.records != null && i < report.records!.length ? report.records![i] : null;
                  final expandable = recs != null && recs.isNotEmpty;
                  final open = _open == i;
                  return Container(
                    margin: const EdgeInsets.only(bottom: 6),
                    decoration: BoxDecoration(color: isHeader ? AppColors.gray100 : AppColors.gray50, borderRadius: BorderRadius.circular(12)),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      InkWell(
                        onTap: expandable ? () => setState(() => _open = open ? null : i) : null,
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            for (var j = 0; j < row.length; j++)
                              if (!(isHeader && j == 1 && row[j] == 0))
                                Padding(
                                  padding: const EdgeInsets.symmetric(vertical: 1.5),
                                  child: Builder(builder: (context) {
                                    final h = report.headers[j];
                                    final v = row[j];
                                    final pend = h.toLowerCase().contains('pending') && v is num && v > 0;
                                    final neg = (h.toLowerCase().contains('net') || h.toLowerCase().contains('balance')) && v is num && v < 0;
                                    final color = neg ? AppColors.rose600 : (pend ? const Color(0xFFEA580C) : AppColors.gray800);
                                    if (j == 0) {
                                      return Row(children: [
                                        if (expandable) Icon(open ? LucideIcons.chevronUp : LucideIcons.chevronDown, size: 14, color: const Color(0xFF818CF8)),
                                        if (expandable) const SizedBox(width: 4),
                                        Expanded(child: Text(show(v, h), style: TextStyle(fontWeight: FontWeight.w800, fontSize: isHeader ? 12 : 14, color: isHeader ? AppColors.gray600 : AppColors.gray800))),
                                      ]);
                                    }
                                    return Row(children: [
                                      Expanded(child: Text(h, style: const TextStyle(color: AppColors.gray500, fontSize: 12))),
                                      Text(show(v, h), style: TextStyle(fontWeight: isNumeric(h) || pend || neg ? FontWeight.w800 : FontWeight.w500, fontSize: 13, color: color)),
                                    ]);
                                  }),
                                ),
                          ]),
                        ),
                      ),
                      if (expandable && open) _detail(recs),
                    ]),
                  );
                }),
              if (report.rows.isNotEmpty)
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: const Color(0xFFE0E7FF), borderRadius: BorderRadius.circular(12)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    for (var j = 0; j < report.headers.length; j++)
                      if (j == 0 || totals[j].isNotEmpty)
                        Row(children: [
                          Expanded(child: Text(j == 0 ? 'TOTAL' : report.headers[j], style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF3730A3), fontSize: 12.5))),
                          if (j > 0) Text(totals[j], style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF3730A3))),
                        ]),
                  ]),
                ),
            ]),
          ),
        ]);
      },
    );
  }

  Widget _detail(List<Json> recs) {
    final sorted = [...recs]..sort((a, b) => _day(b).compareTo(_day(a)));
    bool outside(Json r) => _day(r).compareTo(_from) < 0 || _day(r).compareTo(_to) > 0;
    final outsideCount = sorted.where(outside).length;
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (outsideCount > 0)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: AppColors.amber50, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.amber200)),
            child: Text(
              '$outsideCount of ${sorted.length} transaction${sorted.length == 1 ? '' : 's'} ${outsideCount == 1 ? 'is' : 'are'} dated outside your selected range (${_fmtDate(_from)} – ${_fmtDate(_to)}) — shown below so totals reconcile with the lifetime figures.',
              style: const TextStyle(color: AppColors.amber800, fontSize: 11.5),
            ),
          ),
        for (final r in sorted)
          Opacity(
            opacity: outside(r) ? .6 : 1,
            child: Container(
              margin: const EdgeInsets.only(bottom: 4),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFE0E7FF))),
              child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(_s(r['student_name']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                    Text('${_s(r['receipt_no']).isEmpty ? '—' : _s(r['receipt_no'])} · ${_fmtDate(_day(r))} · ${_s(r['class'])}-${_s(r['section'])} · ${_s(r['payment_mode'])}', style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
                    if (outside(r)) miniPill('OUTSIDE PERIOD'),
                  ]),
                ),
                Text(formatInr(_n(r['amount'])), style: const TextStyle(fontWeight: FontWeight.w800)),
              ]),
            ),
          ),
      ]),
    );
  }

  _Report _build(_Data d, List<Json> cols, List<Json> unbounded, List<Json> exps, List<Json> students) {
    num sum(Iterable<Json> r) => r.fold<num>(0, (a, c) => a + _n(c['amount']));
    num byMode(Iterable<Json> r, String m) => sum(r.where((c) => _s(c['payment_mode']) == m));
    if (_type == 'accountant-report') {
      final accs = {for (final c in cols) accountantGroup(_s(c['collected_by']), _real)}.toList()..sort();
      final recs = <List<Json>>[];
      final rows = <List<dynamic>>[];
      for (final a in accs) {
        final mine = cols.where((c) => accountantGroup(_s(c['collected_by']), _real) == a).toList();
        recs.add(mine);
        rows.add([a, mine.length, sum(mine), byMode(mine, 'Cash'), byMode(mine, 'Online'), byMode(mine, 'DD'), byMode(mine, 'Cheque')]);
      }
      return _Report(['Accountant', 'Transactions', 'Total', 'Cash', 'Online', 'DD', 'Cheque'], rows, recs);
    }
    if (_type == 'class-section') {
      final keys = {for (final c in cols) '${_s(c['class'])}|${_s(c['section'])}'}.toList()..sort();
      final recs = <List<Json>>[];
      final rows = <List<dynamic>>[];
      for (final k in keys) {
        final p = k.split('|');
        final cc = cols.where((c) => _s(c['class']) == p[0] && _s(c['section']) == p[1]).toList();
        recs.add(unbounded.where((c) => _s(c['class']) == p[0] && _s(c['section']) == p[1]).toList());
        final sts = students.where((s) => _s(s['class']) == p[0] && _s(s['section']) == p[1]).toList();
        final tf = sts.fold<num>(0, (a, s) => a + totalFee(s));
        final paid = sts.fold<num>(0, (a, s) => a + feesPaid(s));
        rows.add(['Class ${p[0]}', p[1], sts.length, cc.length, tf, paid, tf - paid > 0 ? tf - paid : 0, sum(cc)]);
      }
      return _Report(['Class', 'Section', 'Students', 'Transactions', 'Total Fee', 'Paid', 'Pending', 'Period Collected'], rows, recs);
    }
    if (_type == 'daily-report') {
      final days = <String, List<Json>>{};
      for (final c in cols) {
        days.putIfAbsent(_day(c), () => []).add(c);
      }
      final keys = days.keys.toList()..sort((a, b) => b.compareTo(a));
      return _Report(
        ['Date', 'Transactions', 'Total', 'Cash', 'Online', 'DD', 'Cheque'],
        [for (final k in keys) [_fmtDate(k), days[k]!.length, sum(days[k]!), byMode(days[k]!, 'Cash'), byMode(days[k]!, 'Online'), byMode(days[k]!, 'DD'), byMode(days[k]!, 'Cheque')]],
        [for (final k in keys) days[k]!],
      );
    }
    if (_type == 'monthly-report') {
      final months = <String, ({num col, num exp, int n})>{};
      for (final c in cols) {
        final m = _day(c).substring(0, 7);
        final v = months[m] ?? (col: 0, exp: 0, n: 0);
        months[m] = (col: v.col + _n(c['amount']), exp: v.exp, n: v.n + 1);
      }
      for (final e in exps) {
        final m = _day(e).substring(0, 7);
        final v = months[m] ?? (col: 0, exp: 0, n: 0);
        months[m] = (col: v.col, exp: v.exp + _n(e['amount']), n: v.n);
      }
      final keys = months.keys.toList()..sort((a, b) => b.compareTo(a));
      return _Report(['Month', 'Collections', 'Transactions', 'Expenditure', 'Net Balance'], [
        for (final k in keys) ['${_months[int.parse(k.split('-')[1]) - 1]} ${k.split('-')[0]}', months[k]!.col, months[k]!.n, months[k]!.exp, months[k]!.col - months[k]!.exp],
      ]);
    }
    if (_type == 'pending-fee') {
      final rows = <List<dynamic>>[];
      final list = <({num pending, List<dynamic> row})>[];
      for (final s in students) {
        final total = totalFee(s), paid = feesPaid(s);
        final pending = total - paid > 0 ? total - paid : 0;
        final old = _n(s['previous_year_pending']) - _n(s['previous_year_pending_discount']);
        if (pending > 0) list.add((pending: pending, row: [_s(s['name']), _s(s['roll_no']), 'Class ${_s(s['class'])}-${_s(s['section'])}', total, paid, pending, old > 0 ? old : 0]));
      }
      list.sort((a, b) => b.pending.compareTo(a.pending));
      rows.addAll(list.map((e) => e.row));
      return _Report(['Name', 'Roll No', 'Class', 'Total Fee', 'Paid', 'Pending', 'Old Dues'], rows);
    }
    if (_type == 'expenditure-report') {
      final sorted = [...exps]..sort((a, b) => _day(b).compareTo(_day(a)));
      return _Report(['Date', 'Description', 'Category', 'Amount', 'Paid To', 'Mode', 'Added By', 'Receipt No'], [
        for (final e in sorted) [_fmtDate(_day(e)), _s(e['description']), _s(e['category']), _n(e['amount']), _s(e['paid_to']).isEmpty ? '—' : _s(e['paid_to']), _s(e['payment_mode']), _s(e['added_by']), _s(e['receipt_no']).isEmpty ? '—' : _s(e['receipt_no'])],
      ]);
    }
    if (_type == 'salary-report') {
      final rows = <List<dynamic>>[
        for (final t in d.teachers) [_s(t['name']), 'Teacher', _s(t['subject']).isEmpty ? '—' : _s(t['subject']), _s(t['qualification']).isEmpty ? '—' : _s(t['qualification']), '${_s(t['experience'])} yrs', _n(t['salary']), _n(t['salary']) * 12],
        for (final s in d.staffs) [_s(s['name']), 'Staff', _s(s['role']).isEmpty ? '—' : _s(s['role']), '—', '—', _n(s['salary']), _n(s['salary']) * 12],
      ]..sort((a, b) => (b[5] as num).compareTo(a[5] as num));
      return _Report(['Name', 'Type', 'Subject/Role', 'Qualification', 'Experience', 'Monthly Salary', 'Annual Salary'], rows);
    }
    if (_type == 'financial-summary') {
      final totalCol = sum(cols), totalExp = sum(exps);
      final tSal = d.teachers.fold<num>(0, (a, t) => a + _n(t['salary'])), sSal = d.staffs.fold<num>(0, (a, t) => a + _n(t['salary']));
      final tf = students.fold<num>(0, (a, s) => a + totalFee(s)), paid = students.fold<num>(0, (a, s) => a + feesPaid(s));
      final old = students.fold<num>(0, (a, s) => a + (_n(s['previous_year_pending']) - _n(s['previous_year_pending_discount']) > 0 ? _n(s['previous_year_pending']) - _n(s['previous_year_pending_discount']) : 0));
      return _Report(['Description', 'Amount (₹)'], [
        ['── INCOME ──', 0], ['Total Fee Collected (Period)', totalCol],
        ['  · Cash', byMode(cols, 'Cash')], ['  · Online', byMode(cols, 'Online')], ['  · DD', byMode(cols, 'DD')], ['  · Cheque', byMode(cols, 'Cheque')],
        ['── EXPENDITURE ──', 0], ['Total Expenditure (Period)', totalExp],
        ['Monthly Salary Bill (Teachers)', tSal], ['Monthly Salary Bill (Staff)', sSal],
        ['Total Monthly Salary Obligation', tSal + sSal], ['Annual Salary Commitment', (tSal + sSal) * 12],
        ['── BALANCE ──', 0], ['Net Balance (Collection − Expenditure)', totalCol - totalExp],
        ['── FEE STATUS (ALL STUDENTS) ──', 0], ['Total Fee (This Year)', tf],
        ['Total Fees Paid', paid], ['Total Pending Fees', tf - paid > 0 ? tf - paid : 0], ['Old/Previous Year Dues', old],
      ]);
    }
    return _Report([], []);
  }
}
