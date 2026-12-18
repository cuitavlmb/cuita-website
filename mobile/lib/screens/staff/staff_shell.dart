import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../portals/admin/academics.dart';
import '../../portals/admin/account.dart';
import '../../portals/admin/dashboard.dart';
import '../../portals/admin/events.dart';
import '../../portals/admin/expense_reminders.dart';
import '../../portals/admin/fee_structure.dart';
import '../../portals/admin/leaves_enquiries.dart';
import '../../portals/admin/people.dart';
import '../../portals/admin/finance.dart';
import '../../portals/admin/students_list.dart';
import '../../portals/admin/transport.dart';
import '../../portals/admin/reports_screen.dart';
import '../../portals/admin/salary.dart';
import '../../portals/content/content_screens.dart';
import '../../portals/exams/exam_screens.dart';
import '../../portals/attendance.dart';
import '../../portals/teacher_attendance.dart';
import '../../portals/portal_kit.dart';
import '../../portals/admin/trigger_notification.dart';
import '../../media/gallery_screen.dart';
import '../../portals/portal_kit.dart' show apiOf;
import '../../portals/teacher/teacher_screens.dart';
import '../../state/app_state.dart';
import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';

/// Home of a logged-in Teacher / Admin / Super Admin / Content Manager: the role's menu and its screens.
class StaffShell extends StatelessWidget {
  const StaffShell({super.key});

  @override
  Widget build(BuildContext context) {
    final role = context.watch<StaffState>().role!;
    return PortalShell(sections: sectionsFor(role), actions: [if (role == StaffRole.admin || role == StaffRole.superAdmin || role == StaffRole.teacher) const ReminderBell()]);
  }
}

List<PortalSection> sectionsFor(StaffRole role) {
  switch (role) {
    case StaffRole.teacher:
      return [
        PortalSection('Dashboard', LucideIcons.layoutDashboard, (_) => const TeacherHome()),
        PortalSection('Students', LucideIcons.users, (_) => const StudentsList(readOnly: true)),
        PortalSection('Academics', LucideIcons.bookOpen, (_) => const AdminAcademics(readOnly: true)),
        PortalSection('Attendance', LucideIcons.clipboardCheck, (_) => const AttendanceScreen()),
        PortalSection('My Attendance', LucideIcons.userCheck, (_) => const TeacherMyAttendance()),
        PortalSection('Home Work', LucideIcons.notebookPen, (_) => const TeacherHomework()),
        PortalSection('Upcoming Exams', LucideIcons.calendarClock, (_) => const TeacherUpcomingExams()),
        PortalSection('Exams', LucideIcons.fileText, (_) => const ExamsScreen()),
        PortalSection('Leaves', LucideIcons.calendarOff, (_) => const TeacherLeaves()),
        PortalSection('Messages', LucideIcons.messageSquare, (_) => const TeacherMessages()),
        PortalSection('Gallery', LucideIcons.images, (c) => GalleryScreen(api: staffGalleryApi(c))),
        PortalSection('Events', LucideIcons.calendarDays, (_) => const EventsScreen(readOnly: true)),
        PortalSection('Change Password', LucideIcons.keyRound, (_) => const ChangePasswordScreen(path: '/api/teacher/change-password')),
      ];
    case StaffRole.content:
      return [
        PortalSection('Home Page', LucideIcons.house, (_) => const ContentHero()),
        PortalSection('Branding', LucideIcons.badge, (_) => const ContentBranding()),
        PortalSection('About', LucideIcons.info, (_) => const ContentAbout()),
        PortalSection('Institutions', LucideIcons.school, (_) => const ContentInstitutions()),
        PortalSection('Leadership', LucideIcons.users, (_) => const ContentLeadership()),
        PortalSection('Why Choose Us', LucideIcons.star, (_) => const ContentWhyChooseUs()),
        PortalSection('Contact Info', LucideIcons.phone, (_) => const ContentContact()),
        PortalSection('Account', LucideIcons.userCog, (_) => const SuperAdminAccount(basePath: '/api/content/account', role: StaffRole.content, label: 'content manager')),
      ];
    case StaffRole.admin:
    case StaffRole.superAdmin:
      final sup = role == StaffRole.superAdmin;
      return [
        PortalSection('Dashboard', LucideIcons.layoutDashboard, (_) => const AdminDashboard()),
        PortalSection('Students', LucideIcons.users, (_) => const StudentsList()),
        PortalSection('Teachers', LucideIcons.graduationCap, (_) => const AdminTeachers()),
        PortalSection('Staffs', LucideIcons.user, (_) => const AdminStaffs()),
        PortalSection('Finance', LucideIcons.wallet, (_) => const AdminFinance()),
        if (sup) PortalSection('Salary', LucideIcons.banknote, (_) => const SalaryScreen()),
        PortalSection('Reports', LucideIcons.chartBar, (_) => const ReportsScreen()),
        PortalSection('Fee Structure', LucideIcons.receipt, (_) => const AdminFeeStructure()),
        PortalSection('Academics', LucideIcons.bookOpen, (_) => const AdminAcademics()),
        PortalSection('Transportation', LucideIcons.bus, (_) => const AdminTransport()),
        PortalSection('Attendance', LucideIcons.clipboardCheck, (_) => const AttendanceScreen(admin: true)),
        PortalSection('Teacher/Staff Attendance', LucideIcons.userCheck, (_) => const TeacherAttendanceScreen()),
        PortalSection('Exams', LucideIcons.fileText, (_) => const ExamsScreen()),
        PortalSection('Leaves', LucideIcons.calendarOff, (_) => const AdminLeaves()),
        PortalSection('Enquiries', LucideIcons.messageCircle, (_) => const AdminEnquiries()),
        if (sup) PortalSection('Account', LucideIcons.userCog, (_) => const SuperAdminAccount()),
        PortalSection('Trigger Notification', LucideIcons.bellRing, (_) => const TriggerNotificationScreen()),
        PortalSection('Gallery', LucideIcons.images, (c) => GalleryScreen(api: staffGalleryApi(c), manage: true)),
        PortalSection('Events', LucideIcons.calendarDays, (_) => const EventsScreen()),
        PortalSection('Change Password', LucideIcons.keyRound,
            (_) => ChangePasswordScreen(path: sup ? '/api/super-admin/account/password' : '/api/accountant/change-password', minLength: sup ? 8 : 4)),
      ];
  }
}

class _ComingSoon extends StatelessWidget {
  final StaffRole role;
  const _ComingSoon(this.role);
  @override
  Widget build(BuildContext context) {
    final staff = context.watch<StaffState>();
    final school = context.watch<AppState>().school;
    return pageList([
      AppCard(
        child: Row(children: [
          SchoolLogo(logo: school?.logo, size: 56),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(staff.name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppColors.gray800)),
              Text(role.title, style: const TextStyle(color: AppColors.teal700, fontWeight: FontWeight.w600)),
            ]),
          ),
        ]),
      ),
      const SizedBox(height: 14),
      const AppCard(
        child: Text('Your sections are being added to the app. You are signed in as shown above.',
            style: TextStyle(color: AppColors.gray600, height: 1.5)),
      ),
    ]);
  }
}

/// The Gallery through the staff login (/api/gallery; uploads and deletes are checked by the server: office only).
GalleryApi staffGalleryApi(BuildContext c) {
  final api = apiOf(c);
  return GalleryApi(
    base: '/api/gallery',
    auth: api.authHeaders,
    get: (p) { api.clearCache(); return api.get(p); },
    post: (p, b) => api.post(p, b),
    patch: (p, b) => api.patch(p, b),
    delete: (p) => api.delete(p),
  );
}
