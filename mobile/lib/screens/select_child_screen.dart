import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';

/// "Select Your Child" — shown when the parent's phone is linked to several students.
class SelectChildScreen extends StatelessWidget {
  /// Opened from the dashboard's "Switch Student" (pops back) vs. right after login.
  final bool fromDashboard;
  const SelectChildScreen({super.key, this.fromDashboard = false});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: AppGradients.login),
        child: SafeArea(
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 8, 0),
              child: Row(children: [
                SchoolLogo(logo: app.school?.logo, size: 40),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text('Parent Portal',
                      style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16)),
                ),
                if (fromDashboard)
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: const Icon(LucideIcons.x, color: Colors.white70),
                  )
                else
                  TextButton.icon(
                    onPressed: () => app.logout(),
                    icon: const Icon(LucideIcons.logOut, size: 16),
                    label: const Text('Logout'),
                    style: TextButton.styleFrom(foregroundColor: Colors.white70),
                  ),
              ]),
            ),
            Expanded(
              child: RefreshIndicator(
                color: AppColors.teal500,
                onRefresh: () => app.refreshChildren().catchError((_) {}),
                child: ListView(padding: const EdgeInsets.all(20), children: [
                  Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                      decoration: BoxDecoration(color: Colors.white10, borderRadius: BorderRadius.circular(99)),
                      child: Text('Logged in as ${app.parent?.name ?? ''}',
                          style: const TextStyle(color: AppColors.teal300, fontSize: 13)),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text('Select Your Child',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w900)),
                  const SizedBox(height: 4),
                  const Text('Choose whose dashboard you want to view',
                      textAlign: TextAlign.center, style: TextStyle(color: Colors.white60, fontSize: 13)),
                  const SizedBox(height: 20),
                  for (final c in app.children)
                    _ChildCard(
                      child: c,
                      selected: c.id == app.selectedChildId,
                      onTap: () async {
                        await app.selectChild(c.id);
                        if (fromDashboard && context.mounted) Navigator.of(context).pop();
                      },
                    ),
                ]),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

class _ChildCard extends StatelessWidget {
  final Child child;
  final bool selected;
  final VoidCallback onTap;
  const _ChildCard({required this.child, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          child: InkWell(
            borderRadius: BorderRadius.circular(20),
            onTap: onTap,
            child: Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: selected ? AppColors.teal500 : Colors.transparent, width: 2),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  PersonAvatar(name: child.name, studentId: child.studentId, gender: child.gender, size: 52),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(child.name, style: kHeading.copyWith(fontSize: 17)),
                      const SizedBox(height: 4),
                      Pill(child.classSection, bg: AppColors.teal50, fg: AppColors.teal700),
                    ]),
                  ),
                ]),
                const SizedBox(height: 14),
                InfoGrid([
                  InfoCell.text('Roll No', child.rollNo),
                  InfoCell.text('Admission No', child.admissionNumber),
                  InfoCell.text('School', child.school),
                ]),
                const SizedBox(height: 14),
                const Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                  Text('View Dashboard', style: TextStyle(color: AppColors.teal600, fontWeight: FontWeight.w700)),
                  SizedBox(width: 4),
                  Icon(LucideIcons.arrowRight, size: 16, color: AppColors.teal600),
                ]),
              ]),
            ),
          ),
        ),
      );
}
