import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';

class TransportSection extends StatelessWidget {
  final Child child;
  const TransportSection({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<Transport>(
      loadingText: 'Loading transport details…',
      load: () async => Transport.fromJson(await api.get('/api/mobile/children/${child.id}/transport')),
      builder: (context, t, _) {
        if (t.status == 'none') {
          return AppCard(
            padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 20),
            child: Column(children: [
              Container(
                width: 56,
                height: 56,
                decoration: const BoxDecoration(color: AppColors.gray100, shape: BoxShape.circle),
                child: const Icon(LucideIcons.bus, color: AppColors.gray300, size: 28),
              ),
              const SizedBox(height: 12),
              const Text('No School Transport', style: TextStyle(fontWeight: FontWeight.w900, color: AppColors.gray700)),
              const SizedBox(height: 4),
              Text('${t.studentName} does not use school transport.',
                  textAlign: TextAlign.center, style: const TextStyle(color: AppColors.gray400, fontSize: 14)),
            ]),
          );
        }
        if (t.status == 'unassigned') {
          return Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              border: Border.all(color: AppColors.amber200),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Icon(LucideIcons.circleAlert, color: AppColors.amber600),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Transport Not Yet Assigned',
                      style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.amber800)),
                  const SizedBox(height: 2),
                  Text(
                      'Transport is enabled for ${t.studentName}, but no route has been assigned yet — please contact the school office.',
                      style: const TextStyle(color: AppColors.amber600, fontSize: 13)),
                ]),
              ),
            ]),
          );
        }
        return Column(children: [
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Padding(
                padding: EdgeInsets.fromLTRB(20, 16, 20, 2),
                child: CardTitle('Van & Route Details', icon: LucideIcons.bus, iconColor: AppColors.blue600),
              ),
              const Divider(height: 1, color: AppColors.gray100),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  InfoGrid([
                    InfoCell.text('Route Name', t.routeName),
                    InfoCell.text('Route No.', t.routeNo),
                    InfoCell.text('Bus / Van No.', t.busNumber, color: AppColors.blue700),
                    InfoCell.text('Driver', t.driverName.isEmpty ? 'Not assigned' : t.driverName),
                    InfoCell(
                      'Driver Phone',
                      t.driverPhone.isEmpty
                          ? const Text('—', style: kValue)
                          : InkWell(
                              onTap: () => launchUrl(Uri.parse('tel:${t.driverPhone}')),
                              child: Row(mainAxisSize: MainAxisSize.min, children: [
                                Text(t.driverPhone, style: kValue.copyWith(color: AppColors.teal600)),
                                const SizedBox(width: 4),
                                const Icon(LucideIcons.phone, size: 14, color: AppColors.teal600),
                              ]),
                            ),
                    ),
                  ]),
                  if (t.areas.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    const Text('Route Coverage', style: kLabel),
                    const SizedBox(height: 8),
                    Wrap(spacing: 6, runSpacing: 6, children: [
                      for (final a in t.areas)
                        Pill(
                          '${a.name} (${a.distanceKm} km)',
                          bg: a.name == t.dropPoint ? AppColors.blue600 : AppColors.blue50,
                          fg: a.name == t.dropPoint ? Colors.white : AppColors.blue700,
                        ),
                    ]),
                  ],
                  const SizedBox(height: 16),
                  const Divider(color: AppColors.gray100),
                  const SizedBox(height: 8),
                  Row(children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(color: AppColors.blue100, borderRadius: BorderRadius.circular(10)),
                      child: const Icon(LucideIcons.mapPin, color: AppColors.blue600, size: 20),
                    ),
                    const SizedBox(width: 12),
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Text('Drop Point', style: kLabel),
                      t.dropPoint.isEmpty
                          ? const Text('Not set', style: TextStyle(color: AppColors.gray400, fontStyle: FontStyle.italic))
                          : Text(t.dropPoint, style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.gray800)),
                    ]),
                  ]),
                ]),
              ),
            ]),
          ),
          const SizedBox(height: 16),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const CardTitle('Van Fee'),
              _feeRow('Amount', formatInr(t.vanFee)),
              if (t.vanFeeDiscount > 0) _feeRow('Discount', '-${formatInr(t.vanFeeDiscount)}', color: AppColors.emerald600),
              const Divider(color: AppColors.gray100),
              _feeRow('Net Van Fee', formatInr(t.netVanFee), bold: true),
            ]),
          ),
        ]);
      },
    );
  }

  static Widget _feeRow(String label, String value, {Color color = AppColors.gray600, bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(children: [
          Expanded(
            child: Text(label,
                style: TextStyle(
                    fontSize: 14, color: AppColors.gray700, fontWeight: bold ? FontWeight.w900 : FontWeight.w400)),
          ),
          Text(value,
              style: TextStyle(
                  fontSize: 14,
                  color: bold ? AppColors.gray900 : color,
                  fontWeight: bold ? FontWeight.w900 : FontWeight.w400)),
        ]),
      );
}
