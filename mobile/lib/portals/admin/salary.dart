import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../forms.dart';
import '../portal_kit.dart';
import '../validators.dart';

num _n(dynamic v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String _s(dynamic v) => '${v ?? ''}';

/// Salary (super admin only): last month's salary of every teacher and staff member, worked out on the server from the
/// attendance, with Make a Payment. The month moves on by itself; it is always the previous calendar month.
class SalaryScreen extends StatefulWidget {
  const SalaryScreen({super.key});
  @override
  State<SalaryScreen> createState() => _SalaryScreenState();
}

class _SalaryScreenState extends State<SalaryScreen> {
  int _tick = 0;
  String _search = '';

  Future<void> _pay(Json row, String label, List<String> modes) async {
    final calculated = _n(row['payable']);
    final paid = await showFormSheet(
      context,
      title: 'Pay ${row['name']} — $label',
      fields: [
        FieldDef('mode', 'Payment mode', type: FieldType.select, required: true, options: [for (final m in (modes.isEmpty ? const ['Cash'] : modes)) (m, m)]),
        FieldDef('amount', 'Salary amount to pay (₹)', required: true, filter: digitsMax(8), helper: 'Calculated ${formatInr(calculated)}. Edit it to pay a different amount.'),
      ],
      initial: {'mode': modes.contains('Cash') ? 'Cash' : (modes.isEmpty ? 'Cash' : modes.first), 'amount': '${calculated.round()}'},
      saveLabel: 'Pay',
      validate: (v) {
        final a = _n(v['amount']);
        if (a <= 0) return 'Enter an amount greater than zero.';
        if (a > 10000000) return 'Amount is too large (maximum ₹1,00,00,000).';
        return null;
      },
      confirmBuilder: (v) => 'Pay ${formatInr(_n(v['amount']))} to ${row['name']} for $label by ${v['mode']}? It will be added to the expenditure.',
      onSave: (v) async {
        final amount = _n(v['amount']).round();
        await apiOf(context).post('/api/super-admin/salary/pay', {
          'personType': row['personType'],
          'personId': row['personId'],
          'paymentMode': v['mode'],
          if (amount != calculated.round()) 'amount': amount, // only when the amount was edited
        });
      },
    );
    if (paid && mounted) {
      showSnack(context, 'Salary paid and added to the expenditure');
      setState(() => _tick++);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Loader<(Json, List<String>)>(
      key: ValueKey(_tick),
      load: () async {
        final api = apiOf(context);
        final r = await Future.wait([api.get('/api/super-admin/salary'), api.get('/api/super-admin/payment-modes')]);
        final modes = listOf(r[1], 'paymentModes').where((m) => m['for_expense'] == 1 || m['for_expense'] == true || m['for_expense'] == null).map((m) => _s(m['name'])).where((n) => n.isNotEmpty).toList();
        return ((r[0] as Map).cast<String, dynamic>(), modes);
      },
      builder: (context, d, reload) {
        final (data, modes) = d;
        final label = _s(data['label']);
        final q = _search.trim().toLowerCase();
        final rows = listOf(data, 'rows').where((r) => q.isEmpty || _s(r['name']).toLowerCase().contains(q) || _s(r['role']).toLowerCase().contains(q)).toList();
        final totalPayable = rows.fold<num>(0, (a, r) => a + _n(r['payable']));
        final totalPaid = rows.where((r) => r['status'] == 'Paid').fold<num>(0, (a, r) => a + _n(r['payable']));
        return pageList([
          Text('Salary — $label', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
          Text("Last month's attendance. ${_s(data['daysInMonth'])} days in the month, 1 paid leave each; a half day absent (HA) counts as half a day. Every extra absent day or half day is deducted.", style: const TextStyle(color: AppColors.gray400, fontSize: 12.5)),
          const SizedBox(height: 10),
          SearchBox(value: _search, hint: 'Search name or role…', onChanged: (v) => setState(() => _search = v)),
          const SizedBox(height: 10),
          Wrap(spacing: 8, runSpacing: 6, children: [
            Pill('Total payable ${formatInr(totalPayable)}', bg: AppColors.teal50, fg: AppColors.teal700),
            Pill('Paid ${formatInr(totalPaid)}', bg: AppColors.emerald100, fg: AppColors.emerald700),
            Pill('Pending ${formatInr(totalPayable - totalPaid)}', bg: AppColors.amber100, fg: AppColors.amber700),
          ]),
          const SizedBox(height: 10),
          if (rows.isEmpty) const EmptyNote('No teachers or staff found.'),
          for (final r in rows) _card(r, label, modes),
        ]);
      },
    );
  }

  Widget _card(Json r, String label, List<String> modes) {
    final paid = r['status'] == 'Paid';
    Widget stat(String k, String v, {Color? color}) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(k, style: const TextStyle(color: AppColors.gray400, fontSize: 11)),
          Text(v, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: color ?? AppColors.gray800)),
        ]);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: AppCard(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_s(r['name']), style: const TextStyle(fontWeight: FontWeight.w900), maxLines: 1, overflow: TextOverflow.ellipsis),
              Text(_s(r['role']), style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
            ])),
            Pill(paid ? 'Paid' : 'Pending', bg: paid ? AppColors.emerald100 : AppColors.amber100, fg: paid ? AppColors.emerald700 : AppColors.amber700),
          ]),
          const SizedBox(height: 10),
          Wrap(spacing: 18, runSpacing: 8, children: [
            stat('Present', _s(r['present']), color: AppColors.emerald700),
            stat('Absent days', _s(r['absent']), color: AppColors.rose700),
            if (r['fullAbsent'] != null) stat('FA', _s(r['fullAbsent']), color: AppColors.rose700),
            if (r['halfAbsent'] != null) stat('HA', _s(r['halfAbsent']), color: AppColors.amber700),
            stat('Paid leaves', _s(r['paidLeave'])),
            stat('Cut-off', _s(r['cutoff'])),
            stat('Actual', formatInr(_n(r['actual']))),
            stat('Payable', formatInr(_n(r['payable'])), color: AppColors.teal700),
            if (paid && r['calculatedPayable'] != null && _n(r['calculatedPayable']) != _n(r['payable'])) stat('Edited from', formatInr(_n(r['calculatedPayable'])), color: AppColors.amber700),
          ]),
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: paid || _n(r['payable']) <= 0 ? null : () => _pay(r, label, modes),
              icon: Icon(paid ? LucideIcons.check : LucideIcons.wallet, size: 16),
              label: Text(paid ? 'Paid${_s(r['paymentMode']).isEmpty ? '' : ' · ${_s(r['paymentMode'])}'}' : 'Make a Payment'),
            ),
          ),
        ]),
      ),
    );
  }
}
