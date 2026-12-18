import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../notifications/notifications_screen.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../select_child_screen.dart';
import 'academics_section.dart';
import 'change_password_dialog.dart';
import 'events_section.dart';
import 'fees_section.dart';
import 'home_section.dart';
import 'homework_section.dart';
import 'leaves_section.dart';
import 'messages_section.dart';
import 'transport_section.dart';
import 'upcoming_exams_section.dart';
import '../../media/gallery_screen.dart';

class _MenuItem {
  final String label;
  final IconData icon;
  final Color color;
  const _MenuItem(this.label, this.icon, this.color);
}

/// Same menu (labels, icons, colours, order) as the web parent sidebar (Events the last but one).
const _menu = [
  _MenuItem('Dashboard', LucideIcons.layoutDashboard, AppColors.blue600),
  _MenuItem('Fee Details', LucideIcons.wallet, AppColors.emerald600),
  _MenuItem('Academics', LucideIcons.bookOpen, AppColors.teal600),
  _MenuItem('Upcoming Exams', LucideIcons.calendarClock, AppColors.teal600),
  _MenuItem('Home Work', LucideIcons.notebookPen, AppColors.emerald600),
  _MenuItem('Transport', LucideIcons.bus, AppColors.blue600),
  _MenuItem('Remarks & Complaints', LucideIcons.messageSquare, AppColors.teal600),
  _MenuItem('Gallery', LucideIcons.images, AppColors.rose600),
  _MenuItem('Events & Photos', LucideIcons.image, AppColors.rose600),
  _MenuItem('Leaves', LucideIcons.calendarOff, AppColors.orange600),
];

class DashboardShell extends StatefulWidget {
  const DashboardShell({super.key});
  @override
  State<DashboardShell> createState() => _DashboardShellState();
}

class _DashboardShellState extends State<DashboardShell> {
  int _index = 0;

  Widget _section(Child c, AppState app) {
    // Keyed by child so switching student reloads every section.
    final k = ValueKey('${c.id}-$_index');
    // by label, so the menu order can change without changing this
    switch (_menu[_index].label) {
      case 'Gallery':
        return GalleryScreen(key: k, api: GalleryApi(base: '/api/mobile/gallery', auth: app.api.authHeaders, get: (p) => app.api.get(p)));
      case 'Events & Photos':
        return EventsSection(key: k);
      case 'Fee Details':
        return FeesSection(key: k, child: c);
      case 'Academics':
        return AcademicsSection(key: k, child: c);
      case 'Upcoming Exams':
        return UpcomingExamsSection(key: k, child: c);
      case 'Home Work':
        return HomeworkSection(key: k, child: c);
      case 'Transport':
        return TransportSection(key: k, child: c);
      case 'Remarks & Complaints':
        return MessagesSection(key: k, child: c);
      case 'Leaves':
        return LeavesSection(key: k, child: c);
      default:
        return HomeSection(key: k, child: c, photos: app.school?.photos ?? const []);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final child = app.selectedChild!;
    return PopScope(
      canPop: _index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _index = 0);
      },
      child: Scaffold(
        appBar: AppBar(
          titleSpacing: 0,
          title: Row(children: [
            const Text('Parent Portal', style: TextStyle(fontSize: 13, color: AppColors.gray400)),
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 4),
              child: Icon(LucideIcons.chevronRight, size: 14, color: AppColors.gray400),
            ),
            Flexible(
              child: Text(_menu[_index].label,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.gray800)),
            ),
          ]),
          actions: [
            const NotificationBell(),
            Padding(
              padding: const EdgeInsets.only(right: 14),
              child: PersonAvatar(name: child.name, studentId: child.studentId, gender: child.gender, size: 34),
            ),
          ],
        ),
        drawer: _Drawer(
          child: child,
          selected: _index,
          siblingCount: app.children.length,
          onSelect: (i) {
            Navigator.of(context).pop();
            setState(() => _index = i);
          },
        ),
        body: _section(child, app),
      ),
    );
  }
}

class _Drawer extends StatelessWidget {
  final Child child;
  final int selected;
  final int siblingCount;
  final ValueChanged<int> onSelect;
  const _Drawer({required this.child, required this.selected, required this.siblingCount, required this.onSelect});

  @override
  Widget build(BuildContext context) {
    final app = context.read<AppState>();
    return Drawer(
      width: 290,
      child: Container(
        decoration: const BoxDecoration(gradient: AppGradients.sidebar),
        child: SafeArea(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
              child: Row(children: [
                SchoolLogo(logo: context.watch<AppState>().school?.logo, size: 44),
                const SizedBox(width: 12),
                const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Parent Portal', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16)),
                  Text('CUITA', style: TextStyle(color: AppColors.teal300, fontSize: 12)),
                ]),
              ]),
            ),
            Container(
              margin: const EdgeInsets.symmetric(horizontal: 12),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: Colors.white10, borderRadius: BorderRadius.circular(14)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Viewing:', style: TextStyle(color: Colors.white54, fontSize: 11)),
                const SizedBox(height: 6),
                Row(children: [
                  PersonAvatar(name: child.name, studentId: child.studentId, gender: child.gender, size: 36),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(child.name,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                      Text(child.classSection, style: const TextStyle(color: AppColors.teal300, fontSize: 12)),
                    ]),
                  ),
                ]),
                if (siblingCount > 1) ...[
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: () {
                        Navigator.of(context).pop();
                        Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const SelectChildScreen(fromDashboard: true)));
                      },
                      icon: const Icon(LucideIcons.arrowLeftRight, size: 16),
                      label: const Text('Switch Student'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.teal300,
                        side: const BorderSide(color: Colors.white24),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                      ),
                    ),
                  ),
                ],
              ]),
            ),
            const SizedBox(height: 12),
            Expanded(
              child: ListView(padding: const EdgeInsets.symmetric(horizontal: 10), children: [
                for (var i = 0; i < _menu.length; i++)
                  _DrawerTile(item: _menu[i], active: i == selected, onTap: () => onSelect(i)),
              ]),
            ),
            const Divider(color: Colors.white12, height: 1),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(children: [
                _DrawerTile(
                  item: const _MenuItem('Change Password', LucideIcons.keyRound, Colors.white70),
                  active: false,
                  onTap: () {
                    Navigator.of(context).pop();
                    showDialog(context: context, builder: (_) => const ChangePasswordDialog());
                  },
                ),
                _DrawerTile(
                  item: const _MenuItem('Logout', LucideIcons.logOut, Color(0xFFFDA4AF)),
                  active: false,
                  onTap: () async {
                    final ok = await showDialog<bool>(
                      context: context,
                      builder: (d) => AlertDialog(
                        title: const Text('Logout'),
                        content: const Text('Are you sure you want to log out?'),
                        actions: [
                          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
                          TextButton(
                            onPressed: () => Navigator.pop(d, true),
                            child: const Text('Logout', style: TextStyle(color: AppColors.rose600)),
                          ),
                        ],
                      ),
                    );
                    if (ok == true) await app.logout();
                  },
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class _DrawerTile extends StatelessWidget {
  final _MenuItem item;
  final bool active;
  final VoidCallback onTap;
  const _DrawerTile({required this.item, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Material(
          color: active ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              child: Row(children: [
                Icon(item.icon, size: 20, color: active ? item.color : Colors.white70),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(item.label,
                      style: TextStyle(
                          color: active ? AppColors.teal700 : Colors.white.withValues(alpha: 0.85),
                          fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                          fontSize: 14)),
                ),
                if (active) const Icon(LucideIcons.chevronRight, size: 16, color: AppColors.teal700),
              ]),
            ),
          ),
        ),
      );
}
