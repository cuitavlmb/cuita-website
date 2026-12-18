import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';

class FeesSection extends StatelessWidget {
  final Child child;
  const FeesSection({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<Fees>(
      loadingText: 'Loading fee details…',
      load: () async => Fees.fromJson(await api.get('/api/mobile/children/${child.id}/fees')),
      builder: (context, f, _) => Column(children: [
        _SummaryCard('Total Fee', formatInr(f.total), LucideIcons.fileText, AppColors.blue100, AppColors.blue600, AppColors.gray800),
        const SizedBox(height: 12),
        _SummaryCard('Paid', formatInr(f.paid), LucideIcons.circleCheck, AppColors.emerald100, AppColors.emerald600, AppColors.emerald600),
        const SizedBox(height: 12),
        _SummaryCard('Due', f.due > 0 ? formatInr(f.due) : 'Paid ✓', LucideIcons.circleAlert, AppColors.rose100, AppColors.rose600, AppColors.rose600),
        const SizedBox(height: 16),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 16, 20, 16),
              child: Text('Fee Breakdown', style: kHeading),
            ),
            const Divider(height: 1, color: AppColors.gray100),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
              child: Table(
                columnWidths: const {0: FlexColumnWidth(2.2), 1: FlexColumnWidth(1.4), 2: FlexColumnWidth(1.4), 3: FlexColumnWidth(1.4)},
                defaultVerticalAlignment: TableCellVerticalAlignment.middle,
                children: [
                  _row(['Fee Type', 'Amount', 'Discount', 'Net'], header: true),
                  for (final r in f.breakdown)
                    TableRow(
                      decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.gray50))),
                      children: [
                        _cell(r.label, color: AppColors.gray700),
                        _cell(formatInr(r.amount), right: true, color: AppColors.gray600),
                        _cell(r.discount > 0 ? '-${formatInr(r.discount)}' : '—', right: true, color: AppColors.emerald600),
                        _cell(formatInr(r.net), right: true, weight: FontWeight.w600),
                      ],
                    ),
                  TableRow(
                    decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.gray200, width: 2))),
                    children: [
                      _cell('TOTAL', weight: FontWeight.w900),
                      const SizedBox(),
                      const SizedBox(),
                      _cell(formatInr(f.total), right: true, weight: FontWeight.w900, color: AppColors.gray900),
                    ],
                  ),
                ],
              ),
            ),
            if (f.breakdown.isEmpty) const EmptyNote('No fees assigned yet.'),
          ]),
        ),
        if (f.previousYearPending > 0) ...[
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.orange50,
              border: Border.all(color: AppColors.orange200),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(children: [
              const Icon(LucideIcons.circleAlert, color: AppColors.orange600),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Previous Year Pending: ${formatInr(f.previousYearPending)}',
                      style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.orange800)),
                  const Text('This amount is included in the total due',
                      style: TextStyle(color: AppColors.orange600, fontSize: 13)),
                ]),
              ),
            ]),
          ),
        ],
      ]),
    );
  }

  static TableRow _row(List<String> cells, {bool header = false}) => TableRow(children: [
        for (var i = 0; i < cells.length; i++)
          _cell(cells[i], right: i > 0, color: AppColors.gray500, size: 12, weight: FontWeight.w600),
      ]);

  static Widget _cell(String t,
          {bool right = false, Color color = AppColors.gray800, FontWeight weight = FontWeight.w400, double size = 13}) =>
      Padding(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 2),
        child: Text(t, textAlign: right ? TextAlign.right : TextAlign.left,
            style: TextStyle(color: color, fontWeight: weight, fontSize: size)),
      );
}

class _SummaryCard extends StatelessWidget {
  final String label, value;
  final IconData icon;
  final Color iconBg, iconFg, valueColor;
  const _SummaryCard(this.label, this.value, this.icon, this.iconBg, this.iconFg, this.valueColor);

  @override
  Widget build(BuildContext context) => AppCard(
        padding: const EdgeInsets.all(18),
        child: Row(children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: iconBg, borderRadius: BorderRadius.circular(10)),
            child: Icon(icon, color: iconFg),
          ),
          const SizedBox(width: 14),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: kLabel),
            Text(value, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: valueColor)),
          ]),
        ]),
      );
}
