import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';

class HomeSection extends StatelessWidget {
  final Child child;
  final List<String> photos;
  const HomeSection({super.key, required this.child, required this.photos});

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<Overview>(
      loadingText: "Loading your child's profile…",
      load: () async => Overview.fromJson(await api.get('/api/mobile/children/${child.id}/overview')),
      builder: (context, o, _) {
        final s = o.student;
        final today = DateFormat('EEEE, dd MMMM yyyy').format(DateTime.now());
        return Column(children: [
          // Welcome banner
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(gradient: AppGradients.welcome, borderRadius: BorderRadius.circular(16)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Welcome Back!', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
              const SizedBox(height: 6),
              Text("Here's ${s.name}'s information at a glance", style: const TextStyle(color: AppColors.teal100)),
              const SizedBox(height: 10),
              Text(today, style: const TextStyle(color: Color(0xFF99F6E4), fontSize: 13)),
            ]),
          ),
          const SizedBox(height: 16),

          // Upcoming event: at the top, right under the welcome banner (only events meant for this child's class)
          if (o.upcomingEvent != null) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                gradient: const LinearGradient(colors: [AppColors.blue50, Color(0xFFEEF2FF)]),
                border: Border.all(color: AppColors.blue200),
                borderRadius: BorderRadius.circular(16),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const CardTitle('Upcoming Event', icon: LucideIcons.calendar, iconColor: AppColors.blue600),
                Row(children: [
                  if (o.upcomingEvent!.invitationImage != null) ...[
                    ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: SizedBox(width: 84, height: 64, child: TapToViewImage(o.upcomingEvent!.invitationImage, title: o.upcomingEvent!.title)),
                    ),
                    const SizedBox(width: 12),
                  ],
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(o.upcomingEvent!.title,
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppColors.blue700)),
                      Text([o.upcomingEvent!.eventDate, if (o.upcomingEvent!.venue != null) o.upcomingEvent!.venue!].join(' · '),
                          style: const TextStyle(color: AppColors.gray600, fontSize: 13)),
                    ]),
                  ),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text('${o.upcomingEvent!.days}',
                        style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w900, color: AppColors.blue600)),
                    Text(o.upcomingEvent!.days == 0 ? 'today!' : 'days to go', style: kLabel),
                  ]),
                ]),
              ]),
            ),
            const SizedBox(height: 16),
          ],

          // Student info
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const CardTitle('Student Information', icon: LucideIcons.user),
              InfoGrid([
                InfoCell.text('Name', s.name),
                InfoCell.text('Class / Section', s.classSection),
                InfoCell.text('Class Teacher', s.classTeacherName ?? ''),
                InfoCell.text('Roll No', s.rollNo),
                InfoCell.text('Admission No', s.admissionNumber),
                InfoCell.text('Date of Birth', s.dob),
                InfoCell(
                  'Hostel Student',
                  s.hasHostel
                      ? const Pill('✓ Yes', bg: AppColors.green100, fg: AppColors.green700)
                      : const Pill('✗ No', bg: AppColors.gray100, fg: AppColors.gray600),
                ),
                InfoCell(
                  'Transport Mode',
                  s.hasTransport && o.transportRouteNo != null
                      ? Pill('🚌 ${o.transportRouteNo}', bg: AppColors.blue100, fg: AppColors.blue700)
                      : const Pill('🚶 Self', bg: AppColors.gray100, fg: AppColors.gray600),
                ),
              ]),
            ]),
          ),
          const SizedBox(height: 16),

          // Today's attendance
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const CardTitle("Today's Attendance", icon: LucideIcons.circleCheck),
              _TodayAttendance(status: o.todayAttendance),
            ]),
          ),
          const SizedBox(height: 16),

          // School moments carousel
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const CardTitle('School Moments'),
              _Moments(photos: photos.isNotEmpty ? photos : [for (var i = 1; i <= 5; i++) '/images/image-$i.png']),
            ]),
          ),

        ]);
      },
    );
  }
}

class _TodayAttendance extends StatelessWidget {
  final String? status;
  const _TodayAttendance({required this.status});
  @override
  Widget build(BuildContext context) {
    final present = status == 'Present', absent = status == 'Absent';
    final bg = present ? AppColors.emerald100 : (absent ? AppColors.rose100 : AppColors.gray100);
    final fg = present ? AppColors.emerald600 : (absent ? AppColors.rose600 : AppColors.gray400);
    final icon = present ? LucideIcons.circleCheck : (absent ? LucideIcons.circleX : LucideIcons.clock);
    return Row(children: [
      Container(
        width: 60,
        height: 60,
        decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
        child: Icon(icon, color: fg, size: 30),
      ),
      const SizedBox(width: 14),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(status ?? 'Not marked yet',
              style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w900,
                  color: present ? AppColors.emerald600 : (absent ? AppColors.rose600 : AppColors.gray500))),
          Text(status != null ? 'Marked by class teacher' : "Attendance for today hasn't been recorded yet",
              style: const TextStyle(color: AppColors.gray500, fontSize: 13)),
        ]),
      ),
    ]);
  }
}

class _Moments extends StatefulWidget {
  final List<String> photos;
  const _Moments({required this.photos});
  @override
  State<_Moments> createState() => _MomentsState();
}

class _MomentsState extends State<_Moments> {
  final _page = PageController();
  int _index = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 3), (_) {
      if (widget.photos.length < 2 || !_page.hasClients) return;
      _page.animateToPage((_index + 1) % widget.photos.length,
          duration: const Duration(milliseconds: 450), curve: Curves.easeInOut);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: AspectRatio(
            aspectRatio: 16 / 9,
            child: PageView.builder(
              controller: _page,
              itemCount: widget.photos.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (_, i) => NetImage(widget.photos[i]),
            ),
          ),
        ),
        const SizedBox(height: 12),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 0; i < widget.photos.length; i++)
            GestureDetector(
              onTap: () => _page.animateToPage(i, duration: const Duration(milliseconds: 300), curve: Curves.easeOut),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 250),
                margin: const EdgeInsets.symmetric(horizontal: 3),
                height: 8,
                width: i == _index ? 24 : 8,
                decoration: BoxDecoration(
                  color: i == _index ? AppColors.teal600 : AppColors.gray300,
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
        ]),
      ]);
}
