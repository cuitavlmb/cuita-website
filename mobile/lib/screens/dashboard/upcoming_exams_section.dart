import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/upcoming_exams.dart';
import 'section_loader.dart';

/// The child's exams that are not over yet (the website's "Upcoming Exams"), the soonest first. Completed ones are not shown.
class UpcomingExamsSection extends StatelessWidget {
  final Child child;
  const UpcomingExamsSection({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<List<Map<String, dynamic>>>(
      loadingText: 'Loading exams…',
      load: () async {
        final j = await api.get('/api/mobile/children/${child.id}/upcoming-exams');
        return ((j['exams'] as List?) ?? []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
      },
      builder: (context, exams, _) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const CardTitle('Upcoming Exams', icon: LucideIcons.calendarClock, iconColor: AppColors.teal600),
        if (exams.isEmpty) const EmptyNote('No upcoming exams'),
        for (final e in exams) UpcomingExamCard(e),
      ]),
    );
  }
}
