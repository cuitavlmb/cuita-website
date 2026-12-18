import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../media/media_net.dart';
import '../../media/media_widgets.dart';
import 'section_loader.dart';

/// Per-date, per-subject homework viewer — mirrors the web ParentHomework page.
class HomeworkSection extends StatefulWidget {
  final Child child;
  const HomeworkSection({super.key, required this.child});
  @override
  State<HomeworkSection> createState() => _HomeworkSectionState();
}

class _HomeworkSectionState extends State<HomeworkSection> {
  DateTime _date = DateTime.now();

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(now.year - 1),
      lastDate: now,
    );
    if (d != null) setState(() => _date = d);
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    final dateStr = DateFormat('yyyy-MM-dd').format(_date);
    return SectionLoader<List<HomeworkItem>>(
      key: ValueKey('${widget.child.id}-$dateStr'),
      loadingText: 'Loading homework…',
      load: () async {
        final j = await api.get('/api/mobile/children/${widget.child.id}/homework?date=$dateStr');
        return ((j['homework'] as List?) ?? [])
            .map((h) => HomeworkItem.fromJson(Map<String, dynamic>.from(h as Map)))
            .toList();
      },
      builder: (context, items, _) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const CardTitle('Homework', icon: LucideIcons.notebookPen),
          InkWell(
            onTap: _pickDate,
            borderRadius: BorderRadius.circular(12),
            child: InputDecorator(
              decoration: const InputDecoration(suffixIcon: Icon(LucideIcons.calendar, size: 18)),
              child: Text(DateFormat('dd MMM yyyy').format(_date),
                  style: const TextStyle(color: AppColors.gray800, fontSize: 15)),
            ),
          ),
          const SizedBox(height: 14),
          if (items.isEmpty)
            const EmptyNote('No homework for this date.')
          else
            for (final h in items) _HomeworkTile(h),
        ]),
      ),
    );
  }
}

class _HomeworkTile extends StatelessWidget {
  final HomeworkItem item;
  const _HomeworkTile(this.item);

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(border: Border.all(color: AppColors.gray200), borderRadius: BorderRadius.circular(12)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(
              child: Text(item.subject,
                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: AppColors.gray800)),
            ),
            if (item.assignedBy.isNotEmpty)
              Text(item.assignedBy, style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
          ]),
          const SizedBox(height: 8),
          Text(item.content, style: const TextStyle(color: AppColors.gray700, fontSize: 14, height: 1.4)),
          if (item.image != null) ...[
            const SizedBox(height: 10),
            GestureDetector(
              onTap: () => showDialog<void>(context: context, builder: (d) => Dialog(child: InteractiveViewer(child: NetImage(item.image, fit: BoxFit.contain)))),
              child: ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(height: 180, width: double.infinity, child: NetImage(item.image))),
            ),
          ],
          // the video and the voice note: play and Download
          for (final m in [MediaItem.fromJson(item.video), MediaItem.fromJson(item.audio)])
            if (m != null) MediaCard(media: m, auth: context.read<AppState>().api.authHeaders),
        ]),
      );
}
