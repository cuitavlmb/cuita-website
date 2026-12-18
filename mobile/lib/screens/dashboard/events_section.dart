import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';
import '../../media/media_net.dart';
import '../../media/media_widgets.dart';

/// Icon + gradient per event type, same as the web ParentEventsGallery.
const _typeStyle = {
  'Festival': (LucideIcons.partyPopper, [Color(0xFFFBBF24), Color(0xFFF97316)]),
  'Sports': (LucideIcons.trophy, [Color(0xFF60A5FA), Color(0xFF06B6D4)]),
  'Cultural': (LucideIcons.music, [Color(0xFFE879F9), Color(0xFFA855F7)]),
  'Academic': (LucideIcons.graduationCap, [Color(0xFF2DD4BF), Color(0xFF10B981)]),
  'Holiday': (LucideIcons.sun, [Color(0xFFFB7185), Color(0xFFEC4899)]),
};
const _defaultStyle = (LucideIcons.calendar, [Color(0xFF9CA3AF), Color(0xFF6B7280)]);

class EventsSection extends StatelessWidget {
  const EventsSection({super.key});

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<List<SchoolEvent>>(
      loadingText: 'Loading events…',
      load: () async {
        final j = await api.get('/api/mobile/events');
        final list = ((j['events'] as List?) ?? [])
            .map((e) => SchoolEvent.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList()
          ..sort((a, b) => b.eventDate.compareTo(a.eventDate));
        return list;
      },
      builder: (context, events, _) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle('School Events & Gallery', icon: LucideIcons.image, iconColor: AppColors.rose600),
          Transform.translate(
            offset: const Offset(0, -8),
            child: const Text('Photos and information about school events',
                style: TextStyle(color: AppColors.gray500, fontSize: 13)),
          ),
          const SizedBox(height: 8),
          if (events.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 40),
              child: Center(
                child: Text('No events posted yet — check back soon.',
                    style: TextStyle(color: AppColors.gray400, fontSize: 14)),
              ),
            )
          else
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              childAspectRatio: 16 / 9,
              children: [for (final e in events) _EventTile(e)],
            ),
        ]),
      ),
    );
  }
}

class _EventTile extends StatelessWidget {
  final SchoolEvent e;
  const _EventTile(this.e);

  @override
  Widget build(BuildContext context) {
    final st = _typeStyle[e.eventType] ?? _defaultStyle;
    final gradientBox = Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: st.$2),
      ),
      child: Center(child: Icon(st.$1, color: Colors.white70, size: 36)),
    );
    return GestureDetector(
      onTap: () => showModalBottomSheet(
        context: context,
        showDragHandle: true,
        isScrollControlled: true, // may grow as tall as the content needs
        useSafeArea: true, // stays below the status bar
        constraints: const BoxConstraints(maxWidth: double.infinity), // full width, not the narrow default
        builder: (_) => SafeArea(
          // keeps the text above the phone's back / home bar
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (e.invitationImage != null) ...[
                // the whole photo, uncropped; tap for full screen with zoom
                GestureDetector(
                  onTap: () => showImageViewer(context, e.invitationImage, title: e.title),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 320),
                      child: NetImage(e.invitationImage, fit: BoxFit.contain),
                    ),
                  ),
                ),
                const Padding(padding: EdgeInsets.only(top: 4, bottom: 10), child: Text('Tap the photo to view it full screen', style: kLabel)),
              ],
              if (MediaItem.fromJson(e.video) case final v?) ...[MediaCard(media: v, auth: context.read<AppState>().api.authHeaders), const SizedBox(height: 10)],
              Text(e.title, style: kHeading.copyWith(fontSize: 18)),
              const SizedBox(height: 4),
              Text([e.eventDate, if (e.venue.isNotEmpty) e.venue, if (e.eventType.isNotEmpty) e.eventType].join(' · '),
                  style: kLabel),
              if (e.description.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(e.description, style: const TextStyle(color: AppColors.gray700, height: 1.5)),
              ],
            ]),
          ),
        ),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Stack(fit: StackFit.expand, children: [
          e.invitationImage != null ? NetImage(e.invitationImage, fallback: gradientBox) : gradientBox,
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              padding: const EdgeInsets.fromLTRB(8, 16, 8, 6),
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                    begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xB3000000), Colors.transparent]),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(e.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                Text('${e.eventDate}${e.venue.isNotEmpty ? ' · ${e.venue}' : ''}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white70, fontSize: 10)),
              ]),
            ),
          ),
          if (e.isCompleted)
            Positioned(
              top: 6,
              right: 6,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.9), borderRadius: BorderRadius.circular(99)),
                child: const Text('Completed',
                    style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppColors.gray700)),
              ),
            ),
        ]),
      ),
    );
  }
}
