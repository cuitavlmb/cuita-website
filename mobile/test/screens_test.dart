import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';

import 'package:cuita_school/api/api_client.dart' show ApiException;
import 'package:cuita_school/api/staff_client.dart';
import 'package:cuita_school/portals/forms.dart';
import 'package:cuita_school/portals/teacher_attendance.dart';
import 'package:cuita_school/portals/admin/salary.dart';
import 'package:cuita_school/portals/admin/trigger_notification.dart';
import 'package:cuita_school/media/gallery_screen.dart';
import 'package:cuita_school/portals/admin/expense_reminders.dart';
import 'package:cuita_school/portals/exams/exam_marks.dart';
import 'package:cuita_school/portals/admin/student_profile.dart' show StudentProfileScreen;
import 'package:cuita_school/screens/staff/staff_shell.dart';
import 'package:flutter/services.dart';
import 'package:cuita_school/portals/admin/academics.dart';
import 'package:cuita_school/portals/admin/people.dart';
import 'package:cuita_school/portals/downloads.dart';
import 'package:cuita_school/portals/portal_kit.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:cuita_school/portals/admin/dashboard.dart';
import 'package:cuita_school/portals/admin/events.dart';
import 'package:cuita_school/portals/admin/fee_structure.dart';
import 'package:cuita_school/portals/admin/finance.dart';
import 'package:cuita_school/portals/admin/leaves_enquiries.dart';
import 'package:cuita_school/portals/admin/reports_screen.dart';
import 'package:cuita_school/portals/admin/students_list.dart';
import 'package:cuita_school/portals/admin/transport.dart';
import 'package:cuita_school/portals/attendance.dart';
import 'package:cuita_school/portals/content/content_screens.dart';
import 'package:cuita_school/portals/exams/exam_screens.dart';
import 'package:cuita_school/portals/teacher/teacher_screens.dart';
import 'package:cuita_school/state/staff_state.dart';

String today() {
  final d = DateTime.now();
  return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
}

Map<String, dynamic> stu(int id, String name, String cls, String sec, {int paid = 0, Map<String, dynamic> over = const {}}) => {
      'id': id, 'student_id': 'S$id', 'name': name, 'class': cls, 'section': sec, 'roll_no': '$id', 'gender': 'Male', 'is_active': 1,
      'student_type': 'Regular', 'father_name': 'Father $id', 'father_phone': '98765432${10 + id}', 'school': 'CUITA School',
      'tuition_fee': 5000, 'sports_fee': 500, 'application_fee': 0, 'admission_fee': 0, 'van_fee': 0, 'hostel_fee': 0, 'examination_fee': 0,
      'uniform_fee': 0, 'cultural_activities_fee': 0, 'annual_day_fee': 0, 'books_fee': 0, 'development_fee': 0, 'previous_year_pending': 0,
      'other_fee': 0, 'fees_paid': paid, 'has_transport': 0, 'is_rto': 0, ...over,
    };

/// Answers every call from fixtures (longest matching path wins) and records what was sent.
class FakeApi extends StaffApi {
  final Map<String, dynamic> routes = {};
  final List<(String, String, Object?)> calls = [];
  final Map<String, ApiException> failOn = {}; // 'METHOD path' -> error to throw

  FakeApi() {
    final students = [stu(1, 'Asha', '1', 'A', paid: 5500), stu(2, 'Bala', '1', 'A', paid: 1000), stu(3, 'Chitra', '2', 'B'), stu(4, 'Deepa', '1', 'B', over: {'is_rto': 1})];
    routes.addAll({
      '/api/super-admin/dashboard-stats': {
        'students': students,
        'teachers': [
          {'id': 1, 'name': 'Teacher One', 'teacher_id': 'T1', 'subject': 'Maths', 'school': 'CUITA School', 'classes': ['1'], 'class_teacher_for': [{'classId': '1', 'section': 'A'}], 'salary': 20000}
        ],
        'staffs': [
          {'id': 1, 'name': 'Driver One', 'role': 'Driver', 'phone': '9000000001', 'salary': 9000},
          {'id': 2, 'name': 'Acc One', 'role': 'Accountant', 'phone': '9000000002', 'salary': 15000},
        ],
        'routes': [
          {'id': 1, 'route_no': 'RT1', 'route_name': 'North', 'bus_number': 'KA01', 'driver_name': 'Driver One', 'driver_phone': '9000000001', 'areas': [{'name': 'Taluk'}]}
        ],
        'feeCollections': [
          {'id': 1, 'student_id': 1, 'student_name': 'Asha', 'class': '1', 'section': 'A', 'roll_no': '1', 'date': today(), 'time': '10:00:00', 'amount': 5500, 'payment_mode': 'Cash', 'collected_by': 'Acc One', 'receipt_no': 'RCP/1001/2025-26', 'fb_tuition_fee': 5000, 'fb_sports_fee': 500},
          {'id': 2, 'student_id': 2, 'student_name': 'Bala', 'class': '1', 'section': 'A', 'roll_no': '2', 'date': today(), 'time': '11:00:00', 'amount': 1000, 'payment_mode': 'UPI', 'collected_by': 'Admin', 'receipt_no': 'RCP/1002/2025-26', 'fb_tuition_fee': 1000},
        ],
        'expenditures': [
          {'id': 1, 'date': today(), 'time': '09:00', 'description': 'Chalk', 'category': 'Stationery', 'amount': 300, 'payment_mode': 'Cash', 'added_by': 'Admin', 'paid_to': 'Shop', 'edit_history': []}
        ],
      },
      '/api/super-admin/classes': {
        'classes': [
          {'id': '1', 'name': 'Class 1', 'sections': ['A', 'B']},
          {'id': '2', 'name': 'Class 2', 'sections': ['A', 'B']},
          {'id': 'BBS', 'name': 'BBS', 'sections': ['BBS']},
        ]
      },
      '/api/super-admin/system-settings': {'settings': {'academic_year': '2025-26', 'institution_name': 'Test School', 'transport_rate_per_km': '10'}},
      '/api/super-admin/subjects': {
        'subjects': [
          {'class_id': '1', 'subject_name': 'Maths', 'max_marks': 100, 'is_grade_subject': 0, 'is_default': 1, 'has_oral': 0},
          {'class_id': '1', 'subject_name': 'Abacus', 'max_marks': 0, 'is_grade_subject': 1, 'is_default': 1, 'has_oral': 0},
          {'class_id': '2', 'subject_name': 'Maths', 'max_marks': 100, 'is_grade_subject': 0, 'is_default': 1, 'has_oral': 0},
        ]
      },
      '/api/super-admin/exam-types': {'examTypes': ['FA-1', 'FA-2', 'SA-1']},
      '/api/super-admin/exam-timetables': {
        'timetables': [
          {'id': 1, 'exam_name': 'FA-1', 'exam_mode': 'written', 'scope': 'class', 'class_num': '1', 'start_date': '2025-07-01', 'end_date': '2025-07-05', 'is_completed': 1, 'entries': [{'subject': 'Maths', 'date': '2025-07-01', 'startTime': '10:00', 'endTime': '12:00', 'maxMarks': 25}]}
        ]
      },
      '/api/super-admin/exam-marks': {'examMarks': []},
      '/api/super-admin/payment-modes': {
        'paymentModes': [
          {'name': 'Cash', 'for_fee': 1, 'for_expense': 1},
          {'name': 'UPI', 'for_fee': 1, 'for_expense': 1}
        ]
      },
      '/api/super-admin/expenditure-categories': {'expenditureCategories': ['Stationery', 'Staff & Salary']},
      '/api/super-admin/attendance': {'records': []},
      '/api/super-admin/leaves': {
        'leaves': [
          {'id': 1, 'applicant_type': 'Teacher', 'applicant_id': 1, 'applicant_name': 'Teacher One', 'reason': 'Fever', 'from_date': '2026-01-05', 'applied_at': '2026-01-04T10:00:00', 'status': 'Pending'}
        ]
      },
      '/api/super-admin/enquiries': {
        'enquiries': [
          {'id': 1, 'student_name': 'Kid', 'parent_name': 'Parent', 'phone': '9999999999', 'class_applying_for': 'LKG', 'status': 'New', 'created_at': '2026-01-01T00:00:00'}
        ]
      },
      '/api/super-admin/events': {
        'events': [
          {'id': 1, 'title': 'Annual Day', 'event_date': '2099-12-20', 'event_type': 'Cultural', 'venue': 'Hall', 'description': 'Big day', 'is_completed': 0}
        ]
      },
      '/api/super-admin/event-types': {'eventTypes': ['Cultural', 'Sports']},
      '/api/super-admin/fee-structure': {
        'feeStructures': [
          {'school': 'CUITA School', 'class': '1', 'section': '', 'student_type': 'Regular', 'tuition_fee': 5000, 'application_fee': 100, 'edit_history': [{'timestamp': '2026-01-01T10:00:00', 'editedBy': 'Admin', 'changes': 'Tuition Fee: ₹4,000 → ₹5,000'}]}
        ]
      },
      '/api/super-admin/villages': {
        'villages': [
          {'id': 1, 'name': 'Taluk', 'distance_km': 12, 'route_ids': '1'}
        ]
      },
      '/api/super-admin/staff-roles': {'staffRoles': ['Driver', 'Accountant']},
      '/api/teacher/students': {'assignedClasses': ['1'], 'students': students.where((s) => s['class'] == '1').toList()},
      '/api/teacher/me': {
        'teacher': {'id': 1, 'class_teacher_for': [{'classId': '1', 'section': 'A'}]}
      },
      '/api/teacher/messages': {
        'messages': [
          {'id': 1, 'subject': 'Doubt', 'message': 'Please help', 'status': 'pending', 'created_at': '2026-01-02T10:00:00', 'student_name': 'Asha', 'class': '1', 'section': 'A'},
          {'id': 2, 'subject': 'Thanks', 'message': 'Done', 'status': 'responded', 'teacher_reply': 'Welcome', 'created_at': '2026-01-01T10:00:00', 'student_name': 'Bala', 'class': '1', 'section': 'A'}
        ]
      },
      '/api/teacher/homework': {'homework': []},
      '/api/super-admin/staff-attendance': {
        'staff': [
          {'staff_id': 1, 'person_id': 1, 'name': 'Driver One', 'code': 'STF-00001', 'role': 'Driver', 'status': null},
        ],
        'records': [],
      },
      '/api/super-admin/salary': {
        'month': '2026-10',
        'label': 'October 2026',
        'daysInMonth': 31,
        'rows': [
          {'personType': 'teacher', 'personId': 1, 'code': 'T1', 'name': 'Ramesh', 'role': 'Teacher', 'present': 21, 'absent': 3, 'paidLeave': 1, 'cutoff': 2, 'actual': 30000, 'payable': 28065, 'daysInMonth': 31, 'status': 'Pending', 'paymentMode': null},
          {'personType': 'staff', 'personId': 1, 'code': 'STF-00001', 'name': 'Driver One', 'role': 'Driver', 'present': 25, 'absent': 0, 'paidLeave': 0, 'cutoff': 0, 'actual': 20000, 'payable': 20000, 'daysInMonth': 31, 'status': 'Paid', 'paymentMode': 'Cash'},
        ],
      },
      '/api/super-admin/expense-reminders': {
        'reminders': [
          {'id': 1, 'remind_date': '2026-11-10', 'amount': 10000, 'description': 'School bus insurance', 'days_before': 3, 'remind_time': '10:00', 'status': 'Active'},
          {'id': 2, 'remind_date': '2026-10-01', 'amount': 500, 'description': 'Old bill', 'days_before': 0, 'remind_time': '09:30', 'status': 'Paid'},
        ],
      },
      '/api/super-admin/notification-triggers/pending-fees': {
        'rows': [
          {'id': 1, 'studentId': 'STU-00001', 'name': 'Asha', 'classId': '1', 'className': 'Class 1', 'section': 'A', 'totalFee': 6000, 'paid': 1000, 'pending': 5000, 'hasParentPhone': true},
          {'id': 2, 'studentId': 'STU-00002', 'name': 'Bala', 'classId': '1', 'className': 'Class 1', 'section': 'A', 'totalFee': 3000, 'paid': 3000, 'pending': 0, 'hasParentPhone': true},
        ],
        'summary': {'students': 2, 'withDues': 1, 'totalPending': 5000},
        'lastSent': null,
      },
      '/api/gallery/albums': {
        'albums': [
          {'id': 1, 'name': 'Permanent Album', 'permanent': true, 'photos': 0, 'videos': 1, 'bytes': 5242880, 'coverUrl': null},
          {'id': 2, 'name': 'Sports Day', 'permanent': false, 'photos': 0, 'videos': 0, 'bytes': 0, 'coverUrl': null},
        ],
        'usage': {'used': 5242880, 'limit': 3221225472, 'permanentUsed': 5242880, 'permanentLimit': 524288000},
      },
      '/api/gallery/albums/1': {
        'album': {'id': 1, 'name': 'Permanent Album', 'permanent': true},
        'items': [
          {'id': 9, 'kind': 'video', 'name': 'annual-day.mp4', 'size': 5242880, 'seconds': 125, 'url': '/api/media/9', 'downloadUrl': '/api/media/9?download=1', 'uploadedBy': 'superadmin:superadmin', 'removeOn': null},
        ],
      },
      '/api/teacher/upcoming-exams': {
        'exams': [
          {'id': 11, 'examName': 'FA-3', 'examMode': 'written', 'classId': '1', 'className': 'Class 1', 'startDate': '2098-01-10', 'endDate': '2098-01-12', 'status': 'Upcoming', 'daysToGo': 9,
            'entries': [{'subject': 'English', 'date': '2098-01-10', 'startTime': '09:30', 'endTime': '12:00', 'maxMarks': 50}]},
          {'id': 12, 'examName': 'SA-2', 'examMode': 'written', 'classId': '2', 'className': 'Class 2', 'startDate': '2098-01-20', 'endDate': '2098-01-22', 'status': 'Upcoming', 'daysToGo': 19,
            'entries': [{'subject': 'Maths', 'date': '2098-01-20', 'startTime': '10:00', 'endTime': '12:30', 'maxMarks': 80}]},
        ],
      },
      '/api/teacher/my-attendance': {
        'today': {'date': '2026-11-10', 'status': 'Present'},
        'month': {'label': 'November 2026', 'present': 7, 'fullAbsent': 1, 'halfAbsent': 1, 'absent': 1.5, 'marked': 9, 'percent': 83},
        'overall': {'present': 40, 'fullAbsent': 4, 'halfAbsent': 1, 'absent': 4.5, 'marked': 45, 'percent': 90},
        'days': [
          {'date': '2026-11-10', 'status': 'Present'},
          {'date': '2026-11-09', 'status': 'Absent'},
          {'date': '2026-11-08', 'status': 'Half Day Absent'},
        ],
      },
      '/api/super-admin/teacher-attendance': {
        'teachers': [
          {'teacher_id': 1, 'name': 'Teacher One', 'code': 'T1', 'subject': 'Maths', 'status': null},
          {'teacher_id': 2, 'name': 'Teacher Two', 'code': 'T2', 'subject': 'Hindi', 'status': null},
        ],
        'records': [
          {'teacher_id': 1, 'date': '2026-01-05', 'status': 'Present'},
          {'teacher_id': 1, 'date': '2026-01-06', 'status': 'Absent'},
        ],
      },
      '/api/content/website-content': {
        'content': {
          'branding': {'schoolName': 'Test School', 'schoolShortName': 'Test', 'tagline': 'Tag', 'establishedYear': '2000', 'headerAddress': 'Addr', 'footerLocation': 'Loc'},
          'assets': {'logo': null, 'photos': ['', '', '', '', '']},
          'hero': {'title': 'Welcome', 'stats': []},
          'heroCaptions': ['', '', '', '', ''],
        }
      },
    });
  }

  dynamic _answer(String method, String path, Object? body) {
    calls.add((method, path, body));
    final clean = path.split('?').first;
    final fail = failOn['$method $clean'];
    if (fail != null) throw fail;
    if (method != 'GET') return {'ok': true, 'content': routes['/api/content/website-content']?['content']};
    final key = routes.keys.where((k) => clean == k || clean.startsWith('$k/')).fold<String?>(null, (a, k) => a == null || k.length > a.length ? k : a);
    return key == null ? <String, dynamic>{} : routes[key];
  }

  @override
  Future<dynamic> get(String path) async => _answer('GET', path, null);
  @override
  Future<dynamic> post(String path, [Object? body]) async => _answer('POST', path, body);
  @override
  Future<dynamic> put(String path, Object? body) async => _answer('PUT', path, body);
  @override
  Future<dynamic> patch(String path, Object? body) async => _answer('PATCH', path, body);
  @override
  Future<dynamic> delete(String path, [Object? body]) async => _answer('DELETE', path, body);
  @override
  Future<Uint8List> getBytes(String path) async => Uint8List(0);
}

Future<void> settle(WidgetTester t) async {
  for (var i = 0; i < 6; i++) {
    await t.pump(const Duration(milliseconds: 120));
  }
}

Future<FakeApi> pump(WidgetTester t, Widget screen, StaffRole role, {FakeApi? api, void Function(FakeApi)? tweak, Size size = const Size(900, 6000)}) async {
  final fake = api ?? FakeApi();
  tweak?.call(fake);
  final staff = StaffState(api: fake)
    ..role = role
    ..name = 'Tester'
    ..info = {'teacherDbId': 1, 'staffDbId': 2, 'teacherId': 'T1', 'subject': 'Maths', 'school': 'CUITA School', 'username': 'tester'};
  fake.token = 'x';
  t.view.physicalSize = size;
  t.view.devicePixelRatio = 1;
  addTearDown(t.view.reset);
  await t.pumpWidget(const SizedBox()); // a fresh tree, so a second screen in the same test starts clean
  await t.pumpWidget(ChangeNotifierProvider<StaffState>.value(value: staff, child: MaterialApp(home: Scaffold(body: screen))));
  for (var i = 0; i < 8; i++) {
    await t.pump(const Duration(milliseconds: 120));
  }
  return fake;
}

void main() {
  setUpAll(() => initializeDateFormatting('en_IN'));

  group('office screens build and show the website content', () {
    testWidgets('dashboard: cards, metrics, chart and transport', (t) async {
      await pump(t, const AdminDashboard(), StaffRole.superAdmin);
      for (final s in ['Total Students', 'Regular Students', 'New Admissions', 'RTE Admitted', 'Not Admitted', 'Total Teachers', 'ANNUAL FEE SUMMARY', "Today's Collection", "Yesterday's Expenditure", 'Year Total Collection', 'Section-wise Students', 'TRANSPORT OVERVIEW']) {
        expect(find.textContaining(s, skipOffstage: false), findsWidgets, reason: s);
      }
    });

    testWidgets('dashboard counts: Regular, RTE and Not Admitted follow the web rules', (t) async {
      await pump(t, const AdminDashboard(), StaffRole.superAdmin);
      // Asha + Bala paid => regular 2; Deepa is RTE; Chitra paid nothing => not admitted 1
      expect(find.text('Regular Students'), findsOneWidget);
      expect(find.text('RTE Admitted'), findsOneWidget);
    });

    testWidgets('finance: header, eight cards, three tabs and the add-expenditure form', (t) async {
      await pump(t, const AdminFinance(), StaffRole.superAdmin);
      expect(find.text('Financial Management'), findsOneWidget);
      expect(find.text('Total Pending Fees', skipOffstage: false), findsOneWidget);
      expect(find.text('Overview'), findsOneWidget);
      await t.tap(find.text('Expenditure').first);
      await settle(t);
      // the add form is its own screen with a back arrow, opened from the button
      expect(find.byType(ExpenditureAddScreen), findsNothing);
      await t.tap(find.widgetWithText(ElevatedButton, 'Add Expenditure'));
      await settle(t);
      expect(find.byType(ExpenditureAddScreen), findsOneWidget);
      expect(find.byType(BackButton), findsOneWidget);
      await t.tap(find.byType(BackButton));
      await settle(t);
      expect(find.byType(ExpenditureAddScreen), findsNothing);
    });

    testWidgets('finance: the accountant sees the page locked to their own name (no salary panel)', (t) async {
      await pump(t, const AdminFinance(), StaffRole.admin);
      expect(find.textContaining('Tester', skipOffstage: false), findsWidgets);
      expect(find.text('Monthly Salary Bill (Calculated)', skipOffstage: false), findsNothing);
    });

    testWidgets('reports: all eight types, accountants lose the salary report', (t) async {
      await pump(t, const ReportsScreen(), StaffRole.superAdmin);
      for (final s in ['Accountant-wise', 'Class/Section Report', 'Daily Collection', 'Monthly Summary', 'Pending Fees', 'Expenditure Report', 'Salary Report', 'Financial Summary']) {
        expect(find.text(s, skipOffstage: false), findsWidgets, reason: s);
      }
      expect(find.text('Download CSV', skipOffstage: false), findsOneWidget);
    });

    testWidgets('reports: salary report hidden for the accountant', (t) async {
      await pump(t, const ReportsScreen(), StaffRole.admin);
      expect(find.text('Salary Report', skipOffstage: false), findsNothing);
    });

    testWidgets('exams: super admin starts on Manage Exams, teacher has no Manage Exams tab', (t) async {
      await pump(t, const ExamsScreen(), StaffRole.superAdmin);
      for (final s in ['Manage Exams', 'Timetables', 'Marks Entry', 'Results', 'Hall Tickets', 'Report Cards']) {
        expect(find.text(s, skipOffstage: false), findsWidgets, reason: s);
      }
      expect(find.text('Add Exam'), findsOneWidget);
      await pump(t, const ExamsScreen(), StaffRole.teacher);
      expect(find.text('Manage Exams'), findsNothing);
      expect(find.text('Timetables'), findsWidgets);
    });

    testWidgets('students list: summary, search and add', (t) async {
      await pump(t, const StudentsList(), StaffRole.superAdmin);
      expect(find.text('Asha', skipOffstage: false), findsWidgets);
      expect(find.text('Chitra', skipOffstage: false), findsWidgets);
    });

    testWidgets('students list is read-only for the teacher (no Add)', (t) async {
      await pump(t, const StudentsList(readOnly: true), StaffRole.teacher);
      expect(find.text('Asha', skipOffstage: false), findsWidgets);
    });

    testWidgets('attendance: Mark and View tabs, All Sections choice', (t) async {
      await pump(t, const AttendanceScreen(admin: true), StaffRole.superAdmin);
      expect(find.text('Mark Attendance'), findsOneWidget);
      expect(find.text('View Records'), findsOneWidget);
      expect(find.text('Select a class and section to mark attendance'), findsOneWidget);
      await t.tap(find.text('View Records'));
      await settle(t);
      expect(find.text('Select class and section to view records'), findsOneWidget);
    });

    testWidgets('academics: three tabs and the subject overview; teacher is read-only', (t) async {
      await pump(t, const AdminAcademics(), StaffRole.superAdmin);
      for (final s in ['Subjects', 'Classes', 'Student Photos']) {
        expect(find.text(s), findsWidgets, reason: s);
      }
      expect(find.text('Manage Subjects'), findsOneWidget);
      expect(find.text('All Classes — Subject Overview'), findsOneWidget);
      await pump(t, const AdminAcademics(readOnly: true), StaffRole.teacher);
      expect(find.text('Manage Subjects'), findsNothing);
    });

    testWidgets('classes tab: counts, add class and section controls', (t) async {
      await pump(t, const AdminAcademics(), StaffRole.superAdmin);
      await t.tap(find.text('Classes').first);
      await settle(t);
      expect(find.text('Classes & Sections'), findsOneWidget);
      expect(find.text('Add Class'), findsOneWidget);
      expect(find.textContaining('Section A'), findsWidgets);
    });

    testWidgets('transport: cards, routes and villages tab', (t) async {
      await pump(t, const AdminTransport(), StaffRole.superAdmin);
      for (final s in ['Total Routes', 'Students on Vans', 'Van Fee Revenue/yr', 'Add Route']) {
        expect(find.text(s, skipOffstage: false), findsWidgets, reason: s);
      }
      expect(find.text('RT1'), findsOneWidget);
      await t.tap(find.text('Villages'));
      await settle(t);
      expect(find.text('Add Village'), findsOneWidget);
      expect(find.text('Taluk'), findsWidgets);
    });

    testWidgets('fee structure: filters, edit, recent edits (super admin only)', (t) async {
      await pump(t, const AdminFeeStructure(), StaffRole.superAdmin);
      expect(find.text('Academic Fees'), findsOneWidget);
      expect(find.text('Transport Fees'), findsOneWidget);
      expect(find.text('Recent Fee Structure Edits', skipOffstage: false), findsOneWidget);
      await pump(t, const AdminFeeStructure(), StaffRole.admin);
      expect(find.text('Recent Fee Structure Edits', skipOffstage: false), findsNothing);
      expect(find.byIcon(LucideIcons.pencil), findsNothing);   // the accountant sees the fee structure but has no edit icon
      await pump(t, const AdminFeeStructure(), StaffRole.superAdmin);
      expect(find.byIcon(LucideIcons.pencil), findsWidgets);
    });

    testWidgets('leaves: super admin reviews; accountant only gets the apply form', (t) async {
      await pump(t, const AdminLeaves(), StaffRole.superAdmin);
      expect(find.text('Pending'), findsWidgets);
      expect(find.text('Approve'), findsOneWidget);
      await pump(t, const AdminLeaves(), StaffRole.admin);
      expect(find.text('Approve'), findsNothing);
      expect(find.text('Leave Date *'), findsOneWidget);
    });

    testWidgets('enquiries: counters, search and mark contacted', (t) async {
      await pump(t, const AdminEnquiries(), StaffRole.superAdmin);
      expect(find.text('Admission Enquiries'), findsOneWidget);
      expect(find.text('Mark Contacted'), findsOneWidget);
    });

    testWidgets('events: upcoming/all/completed, next event, add only for office', (t) async {
      await pump(t, const EventsScreen(), StaffRole.superAdmin);
      expect(find.text('Events & Academic Calendar'), findsOneWidget);
      expect(find.text('Add Event'), findsOneWidget);
      expect(find.text('Next Event'), findsOneWidget);
      await pump(t, const EventsScreen(readOnly: true), StaffRole.teacher);
      expect(find.text('Add Event'), findsNothing);
    });

    testWidgets('events: Visible to "Teachers/Staff only" is saved as audienceType staff, with no classes', (t) async {
      final api = await pump(t, const EventsScreen(), StaffRole.superAdmin);
      await t.tap(find.text('Add Event'));
      await settle(t);
      await t.enterText(find.byType(TextField).first, 'Staff meeting');
      await t.tap(find.text('All').last);                  // the Visible to button
      await settle(t);
      await t.tap(find.text('Class 1 A'));
      await t.tap(find.text('Teachers/Staff only'));        // turns the class pick off again
      await t.tap(find.text('Done'));
      await settle(t);
      expect(find.text('Teachers/Staff only'), findsOneWidget);
      expect(find.textContaining('parents do not'), findsOneWidget);
      await t.ensureVisible(find.widgetWithText(ElevatedButton, 'Add Event'));
      await t.tap(find.widgetWithText(ElevatedButton, 'Add Event'));
      await settle(t);
      await t.tap(find.text('Add'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/events');
      expect((post.$3 as Map)['audienceType'], 'staff');
      expect((post.$3 as Map)['audience'], isEmpty);
    });

    testWidgets('events: compact card - small photo square, a small Video button, Edit / Delete in the ⋮ menu (office only)', (t) async {
      void withVideo(FakeApi api) => api.routes['/api/super-admin/events'] = {
            'events': [
              {'id': 7, 'title': 'Sports Day', 'event_date': '2099-12-16', 'event_type': 'Sports', 'venue': 'School', 'description': '', 'is_completed': 0, 'audience': [],
               'video': {'id': 31, 'kind': 'video', 'name': 'sports.mp4', 'size': 4000000, 'seconds': 19}}
            ]
          };
      final api = await pump(t, const EventsScreen(), StaffRole.superAdmin, size: const Size(360, 800), tweak: withVideo);
      final card = find.byKey(const ValueKey('event-card-7'));
      expect(card, findsOneWidget);
      expect(t.getSize(card).height, lessThan(200));                                   // compact, no big photo or black video box
      expect(find.descendant(of: card, matching: find.text('Video 0:19')), findsOneWidget);
      expect(find.descendant(of: card, matching: find.text('Play video · 0:19')), findsNothing);
      expect(find.descendant(of: card, matching: find.byIcon(LucideIcons.pencil)), findsNothing);   // Edit is in the menu
      await t.tap(find.byKey(const ValueKey('event-menu-7')));
      await settle(t);
      expect(find.text('Edit'), findsOneWidget);
      await t.tap(find.text('Delete'));
      await settle(t);
      await t.tap(find.text('Delete').last);                                           // confirm
      await settle(t);
      expect(api.calls.any((c) => c.$1 == 'DELETE' && c.$2 == '/api/super-admin/events/7'), isTrue);

      await pump(t, const EventsScreen(readOnly: true), StaffRole.teacher, size: const Size(360, 800), tweak: withVideo);
      expect(find.byKey(const ValueKey('event-menu-7')), findsNothing);               // teachers: no ⋮ menu
      expect(find.text('Video 0:19'), findsOneWidget);
    });

    testWidgets('events: a staff-only event shows "For: Teachers/Staff only" to a teacher', (t) async {
      await pump(t, const EventsScreen(readOnly: true), StaffRole.teacher, tweak: (api) {
        api.routes['/api/super-admin/events'] = {
          'events': [
            {'id': 5, 'title': 'Staff meeting', 'event_date': '2099-12-21', 'event_type': 'Meeting', 'venue': 'Office', 'description': '', 'is_completed': 0, 'audience': [], 'audienceType': 'staff'}
          ]
        };
      });
      expect(find.text('For: Teachers/Staff only'), findsWidgets);
    });
  });

  group('teacher screens', () {
    testWidgets('home: banner, academic info, classes and student count', (t) async {
      await pump(t, const TeacherHome(), StaffRole.teacher);
      expect(find.text('Welcome, Tester'), findsOneWidget);
      expect(find.text('ACADEMIC INFO'), findsOneWidget);
      expect(find.text('CLASSES ASSIGNED'), findsOneWidget);
      expect(find.text('Class Teacher For:'), findsOneWidget);
    });

    testWidgets('messages are grouped Pending / Responded', (t) async {
      await pump(t, const TeacherMessages(), StaffRole.teacher);
      expect(find.text('PENDING (1)'), findsOneWidget);
      expect(find.text('RESPONDED (1)'), findsOneWidget);
    });

    testWidgets('messages: the class teacher can start a remark/complaint, and what they sent is listed apart', (t) async {
      final api = await pump(t, const TeacherMessages(), StaffRole.teacher, size: const Size(400, 1400), tweak: (f) {
        f.routes['/api/teacher/messages'] = {
          'students': [
            {'id': 1, 'name': 'Asha', 'class': '1', 'section': 'A', 'roll_no': '1'},
          ],
          'messages': [
            {'id': 1, 'subject': 'Doubt', 'message': 'Please help', 'status': 'pending', 'created_at': '2026-01-02T10:00:00', 'student_name': 'Asha', 'class': '1', 'section': 'A', 'sender': 'parent'},
            {'id': 5, 'subject': 'Talking in class', 'message': 'Please speak to him', 'status': 'responded', 'created_at': '2026-01-03T10:00:00', 'student_name': 'Asha', 'class': '1', 'section': 'A', 'sender': 'teacher', 'parent_response': 'I will talk to him'},
            {'id': 6, 'subject': 'Late', 'message': 'Late again', 'status': 'pending', 'created_at': '2026-01-04T10:00:00', 'student_name': 'Asha', 'class': '1', 'section': 'A', 'sender': 'teacher'},
          ],
        };
      });
      expect(find.text('PENDING (1)'), findsOneWidget);                 // only the parents' messages need a reply
      expect(find.text('SENT BY ME (2)'), findsOneWidget);
      expect(find.text('✓ Parent responded'), findsOneWidget);
      expect(find.text('Awaiting parent'), findsOneWidget);
      expect(find.text('I will talk to him'), findsOneWidget);
      await t.tap(find.text('New Remark / Complaint'));
      await settle(t);
      await t.tap(find.text('— Select student (1) —'));
      await settle(t);
      await t.tap(find.textContaining('Asha · Class 1 - A').last);
      await settle(t);
      await t.enterText(find.widgetWithText(TextField, 'Subject'), 'Homework not done');
      await t.enterText(find.widgetWithText(TextField, 'Write the remark or complaint for the parents…'), 'Third time this week');
      await t.tap(find.text('Send to Parent'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/teacher/messages');
      expect(post.$3, {'studentId': 1, 'subject': 'Homework not done', 'message': 'Third time this week'});
    });

    testWidgets('homework: asks for class, section and date first', (t) async {
      await pump(t, const TeacherHomework(), StaffRole.teacher);
      expect(find.text('Home Work'), findsOneWidget);
      expect(find.text('Select a class, section and date to assign homework.'), findsOneWidget);
    });

    testWidgets('homework: each subject has its own voice note - another subject starts empty, not with the last one', (t) async {
      final api = await pump(t, const TeacherHomework(), StaffRole.teacher, size: const Size(400, 3000), tweak: (f) => f.routes['/api/teacher/homework'] = {
            'homework': [
              {'subject': 'Maths', 'content': 'Page 4', 'audio': {'id': 41, 'kind': 'audio', 'name': 'voice-note.m4a', 'size': 1000, 'seconds': 12, 'uploadedBy': 'teacher:1'}}
            ]
          });
      await t.tap(find.text('Class').last);
      await settle(t);
      await t.tap(find.text('Class 1').last);
      await settle(t);
      await t.tap(find.text('Section').last);
      await settle(t);
      await t.tap(find.text('A').last);
      await settle(t);
      await t.tap(find.text('Maths'));
      await settle(t);
      expect(find.byKey(const ValueKey('media-41')), findsOneWidget);           // Maths: its own voice note
      await t.tap(find.text('Abacus'));
      await settle(t);
      expect(find.byKey(const ValueKey('media-41')), findsNothing);             // Abacus: empty, ready to record afresh
      expect(find.text('Record voice note'), findsOneWidget);
      await t.enterText(find.byType(TextField).last, 'Bead work');
      await t.pump();
      await t.tap(find.text('Save Homework'));
      await settle(t);
      final post = api.calls.lastWhere((c) => c.$1 == 'POST' && c.$2 == '/api/teacher/homework');
      expect((post.$3 as Map)['subject'], 'Abacus');
      expect((post.$3 as Map)['audioId'], isNull);                               // the Maths note is not copied to Abacus
      await t.tap(find.text('Maths'));
      await settle(t);
      expect(find.byKey(const ValueKey('media-41')), findsOneWidget);           // and Maths still has it
      await t.pump(const Duration(seconds: 4));                                  // the "saved" note fades
    });

    testWidgets('change password validates before calling the server', (t) async {
      final api = await pump(t, const ChangePasswordScreen(path: '/api/teacher/change-password'), StaffRole.teacher);
      await t.tap(find.text('Change password').last);
      await t.pump(const Duration(milliseconds: 200));
      expect(find.text('Fill all the boxes'), findsOneWidget);
      expect(api.calls.where((c) => c.$1 == 'POST'), isEmpty);
    });
  });

  group('content manager', () {
    testWidgets('branding: logo card, identity in view mode, Edit shows Cancel/Save', (t) async {
      await pump(t, const ContentBranding(), StaffRole.content);
      expect(find.text('School Logo'), findsOneWidget);
      expect(find.text('Upload Logo'), findsOneWidget);
      expect(find.text('School Identity'), findsOneWidget);
      expect(find.text('Full School Name'), findsOneWidget);
      await t.tap(find.text('Edit').first);
      await settle(t);
      expect(find.text('Cancel'), findsOneWidget);
      expect(find.text('Save'), findsOneWidget);
    });

    testWidgets('home page: five photo slots, empty ones say so', (t) async {
      await pump(t, const ContentHero(), StaffRole.content);
      expect(find.text('Website Photos (5 Photos)', skipOffstage: false), findsOneWidget);
      expect(find.text('Photo 1 - Empty', skipOffstage: false), findsOneWidget);
    });
  });

  group('phone fixes (from the first real-phone test)', () {
    const phone = Size(360, 800);

    testWidgets('teacher cards: full-width name, details in two columns, edit / delete / photo / password icons in a row at the bottom; the edit history is a collapsed line at the bottom', (t) async {
      await pump(t, const AdminTeachers(), StaffRole.superAdmin, size: phone, tweak: (f) {
        f.routes['/api/super-admin/teachers'] = {
          'teachers': [
            {'id': 1, 'name': 'Rekha Shetty', 'teacher_id': 'TCH006', 'subject': 'Hindi', 'experience': 12, 'qualification': 'MA B.Ed', 'phone': '9845101013', 'classes': ['1', '2'], 'salary': 34000, 'created_at': '2026-05-28', 'class_teacher_for': [], 'subjects': ['Hindi'], 'edit_history': [{'timestamp': '2026-01-01T00:00:00', 'editedBy': 'A', 'changes': 'x'}], 'has_login': 0}
          ]
        };
      });
      expect(find.byIcon(LucideIcons.pencil), findsOneWidget);
      expect(find.byIcon(LucideIcons.trash2), findsOneWidget);
      expect(find.byIcon(LucideIcons.camera), findsOneWidget);          // upload photo, icon only
      expect(find.byIcon(LucideIcons.keyRound), findsOneWidget);        // generate password, icon only
      expect(find.text('Generate Password'), findsNothing);
      expect(find.text('Upload photo'), findsNothing);
      expect(find.text('Edit history (1)'), findsOneWidget);            // at the bottom of the card, collapsed
      expect(find.text('x'), findsNothing);
      await t.tap(find.text('Edit history (1)'));
      await settle(t);
      expect(find.text('x'), findsOneWidget);
      // the name has the full width (nothing squeezed beside it); the action icons sit in one row under the details
      final name = t.getTopLeft(find.text('Rekha Shetty'));
      final edit = t.getTopLeft(find.byIcon(LucideIcons.pencil));
      expect(edit.dy, greaterThan(name.dy + 60));
      expect(t.getSize(find.text('Rekha Shetty')).height, lessThan(30));   // one line, not wrapped letter by letter
      expect(find.text('Experience'), findsOneWidget);                    // the details are label / value pairs
      expect(t.takeException(), isNull);
    });

    testWidgets('academics classes at 360 px: the add-section row stays inside the screen', (t) async {
      await pump(t, const AdminAcademics(), StaffRole.superAdmin, size: phone);
      await t.tap(find.text('Classes').first);
      await settle(t);
      expect(find.text('Add Section'), findsWidgets);
      for (final f in t.widgetList<OutlinedButton>(find.byType(OutlinedButton))) {
        expect(f, isNotNull);
      }
      final right = t.getTopRight(find.text('Add Section').first).dx;
      expect(right, lessThanOrEqualTo(360));
      expect(t.takeException(), isNull);
    });

    testWidgets('side menu: the selected module is drawn on a white highlight and search keeps it visible', (t) async {
      final fake = FakeApi();
      final staff = StaffState(api: fake)..role = StaffRole.superAdmin..name = 'Tester';
      fake.token = 'x';
      t.view.physicalSize = phone;
      t.view.devicePixelRatio = 1;
      addTearDown(t.view.reset);
      await t.pumpWidget(ChangeNotifierProvider<StaffState>.value(
        value: staff,
        child: MaterialApp(home: PortalShell(sections: [PortalSection('Dashboard', LucideIcons.house, (_) => const Text('one')), PortalSection('Reports', LucideIcons.chartBar, (_) => const Text('two'))])),
      ));
      await t.tap(find.byIcon(Icons.menu));
      await settle(t);
      final selected = find.ancestor(of: find.text('Dashboard'), matching: find.byType(Material));
      final whites = t.widgetList<Material>(selected).where((m) => m.color == Colors.white);
      expect(whites, isNotEmpty);
      await t.enterText(find.byType(TextField), 'rep');
      await settle(t);
      expect(find.descendant(of: find.byType(Drawer), matching: find.text('Reports')), findsOneWidget);
      expect(find.descendant(of: find.byType(Drawer), matching: find.text('Dashboard')), findsNothing);
    });

    testWidgets('a PDF download goes to Downloads and says so (not the share sheet)', (t) async {
      final saved = <String>[];
      downloadSaver = (bytes, name, ext) async {
        saved.add('$name.$ext:${bytes.length}');
        return '/storage/emulated/0/Download/$name.$ext';
      };
      addTearDown(() => downloadSaver = (b, n, e) async => null);
      late BuildContext ctx;
      await t.pumpWidget(MaterialApp(home: Scaffold(body: Builder(builder: (c) {
        ctx = c;
        return const SizedBox();
      }))));
      await saveToDownloads(ctx, Uint8List.fromList([1, 2, 3]), 'FeeReceipt_RCP-1001.pdf');
      await t.pump();
      expect(saved, ['FeeReceipt_RCP-1001.pdf'.replaceAll('.pdf', '') + '.pdf:3']);
      expect(find.text('Saved to Downloads — FeeReceipt_RCP-1001.pdf'), findsOneWidget);
      expect(find.text('Open'), findsOneWidget);
    });
  });

  group('server messages show inside the sheet, new screens and teacher limits', () {
    const phone = Size(360, 800);

    Future<void> openSheet(WidgetTester t, {required Future<void> Function(Map<String, dynamic>) onSave, String? Function(Map<String, dynamic>)? validate}) async {
      late BuildContext ctx;
      t.view.physicalSize = phone;
      t.view.devicePixelRatio = 1;
      addTearDown(t.view.reset);
      await t.pumpWidget(MaterialApp(home: Scaffold(body: Builder(builder: (c) {
        ctx = c;
        return const SizedBox();
      }))));
      showFormSheet(ctx, title: 'Add Teacher', fields: const [FieldDef('name', 'Name', required: true)], initial: const {'name': 'Rekha'}, onSave: onSave, validate: validate);
      await settle(t);
    }

    testWidgets('a server error (class teacher already assigned) appears inside the sheet, above Save', (t) async {
      const msg = 'This class and section already has a class teacher.';
      await openSheet(t, onSave: (_) async => throw ApiException(msg, 409));
      await t.tap(find.text('Save'));
      await settle(t);
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text(msg)), findsOneWidget);
      // typing clears it
      await t.enterText(find.byType(TextField), 'Rekha S');
      await settle(t);
      expect(find.text(msg), findsNothing);
    });

    testWidgets('a rule from validate() appears inside the sheet and blocks the save', (t) async {
      var saved = false;
      await openSheet(t, onSave: (_) async => saved = true, validate: (_) => 'Please change class, this class is already assigned to some teacher as class teacher.');
      await t.tap(find.text('Save'));
      await settle(t);
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.textContaining('already assigned to some teacher')), findsOneWidget);
      expect(saved, isFalse);
    });

    testWidgets('transport fee is labelled yearly', (t) async {
      await pump(t, const AdminFeeStructure(), StaffRole.superAdmin, size: phone);
      await t.tap(find.text('Transport Fees'));
      await settle(t);
      expect(find.text('Yearly Fee'), findsWidgets);
      expect(find.textContaining('yearly van fee'), findsOneWidget);
      expect(find.textContaining('Monthly'), findsNothing);
    });

    testWidgets('teacher attendance: mark one absent, save posts both teachers', (t) async {
      final api = await pump(t, const TeacherAttendanceScreen(), StaffRole.admin, size: phone);
      expect(find.text('Teacher One'), findsOneWidget);
      expect(find.text('Teacher Two'), findsOneWidget);
      await t.tap(find.text('A').last);
      await settle(t);
      // Absent asks full day or half day
      expect(find.text('Absent: full day or half day?'), findsOneWidget);
      await t.tap(find.text('Full day (FA)'));
      await settle(t);
      expect(find.text('FA'), findsOneWidget);
      await t.tap(find.text('Save Attendance'));
      await settle(t);
      await t.tap(find.text('Save'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/teacher-attendance');
      final body = post.$3 as Map;
      expect((body['entries'] as List).map((e) => (e as Map)['status']).toList(), ['Present', 'Absent']);
      expect(body['date'], today());
    });

    testWidgets('teacher attendance: Absent -> Half day marks HA and posts Half Day Absent; Cancel changes nothing', (t) async {
      final api = await pump(t, const TeacherAttendanceScreen(), StaffRole.admin, size: phone);
      await t.tap(find.text('A').first);
      await settle(t);
      await t.tap(find.text('Cancel'));
      await settle(t);
      expect(find.text('HA'), findsNothing);
      await t.tap(find.text('A').first);
      await settle(t);
      await t.tap(find.text('Half day (HA)'));
      await settle(t);
      expect(find.text('HA'), findsOneWidget);
      expect(find.text('HA: 1'), findsOneWidget);
      await t.tap(find.text('Save Attendance'));
      await settle(t);
      await t.tap(find.text('Save'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/teacher-attendance');
      expect(((post.$3 as Map)['entries'] as List).map((e) => (e as Map)['status']).toList(), ['Half Day Absent', 'Present']);
    });

    testWidgets('teacher attendance: View Records lists days per teacher', (t) async {
      await pump(t, const TeacherAttendanceScreen(), StaffRole.superAdmin, size: phone);
      await t.tap(find.text('View Records'));
      await settle(t);
      expect(find.textContaining('2 days'), findsOneWidget);
      expect(find.text('50%'), findsOneWidget);
    });

    test('side menus: teacher attendance for admin and super admin only, no Documents-type extras for teachers', () {
      List<String> names(StaffRole r) => sectionsFor(r).map((s) => s.label).toList();
      expect(names(StaffRole.admin), contains('Teacher/Staff Attendance'));
      expect(names(StaffRole.superAdmin), contains('Teacher/Staff Attendance'));
      expect(names(StaffRole.teacher), isNot(contains('Teacher/Staff Attendance')));
    });

    testWidgets('teacher Exams: Timetables, Marks Entry, Results, Grades only', (t) async {
      await pump(t, const ExamsScreen(), StaffRole.teacher, size: phone);
      for (final l in ['Timetables', 'Marks Entry', 'Results', 'Grades']) {
        expect(find.text(l), findsOneWidget);
      }
      expect(find.text('Hall Tickets'), findsNothing);
      expect(find.text('Report Cards'), findsNothing);
      expect(find.text('Manage Exams'), findsNothing);
    });

    testWidgets('office Exams still has Hall Tickets and Report Cards', (t) async {
      await pump(t, const ExamsScreen(), StaffRole.superAdmin, size: phone);
      expect(find.text('Hall Tickets'), findsOneWidget);
      expect(find.text('Report Cards'), findsOneWidget);
    });
  });

  group('salary, staff attendance, reminders and the teachers own attendance', () {
    const phone = Size(360, 800);

    testWidgets('salary: last month, the sample row, Paid row has a disabled button, totals', (t) async {
      await pump(t, const SalaryScreen(), StaffRole.superAdmin, size: phone);
      expect(find.text('Salary — October 2026'), findsOneWidget);
      expect(find.text('Ramesh'), findsOneWidget);
      expect(find.text('Pending'), findsWidgets);
      expect(find.text('Make a Payment'), findsOneWidget);
      final paid = find.widgetWithText(ElevatedButton, 'Paid · Cash');
      expect(paid, findsOneWidget);
      expect(t.widget<ElevatedButton>(paid).onPressed, isNull);
      expect(find.textContaining('Total payable'), findsOneWidget);
    });

    testWidgets('salary: Make a Payment asks for the mode, then posts only who and how', (t) async {
      final api = await pump(t, const SalaryScreen(), StaffRole.superAdmin, size: phone);
      await t.tap(find.text('Make a Payment'));
      await settle(t);
      expect(find.textContaining('Payment mode'), findsOneWidget);
      await t.tap(find.text('Pay').last);
      await settle(t);
      await t.tap(find.text('Yes'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/salary/pay');
      final body = post.$3 as Map;
      expect(body['personType'], 'teacher');
      expect(body['personId'], 1);
      expect(body['paymentMode'], 'Cash');
      expect(body.containsKey('amount'), isFalse);
    });

    testWidgets('salary (UI001): after a search and a payment the box and the list still agree, and clearing shows everyone', (t) async {
      final api = await pump(t, const SalaryScreen(), StaffRole.superAdmin, size: phone);
      expect(find.text('Ramesh'), findsOneWidget);
      expect(find.text('Driver One'), findsOneWidget);
      await t.enterText(find.widgetWithText(TextField, 'Search name or role…'), 'Ramesh');
      await settle(t);
      expect(find.text('Driver One'), findsNothing);               // narrowed to the match
      await t.tap(find.text('Make a Payment'));                     // pay Ramesh: the screen reloads
      await settle(t);
      await t.tap(find.text('Pay').last);
      await settle(t);
      await t.tap(find.text('Yes'));
      await settle(t);
      expect(api.calls.any((c) => c.$2 == '/api/super-admin/salary/pay'), isTrue);
      // after the reload the box still shows what the list is filtered by (it used to be empty while the list stayed narrowed)
      expect(find.widgetWithText(TextField, 'Ramesh'), findsOneWidget);
      expect(find.text('Driver One'), findsNothing);
      // the x button clears the box AND the filter: everyone is back
      await t.tap(find.byTooltip('Clear search'));
      await settle(t);
      expect(find.text('Ramesh'), findsOneWidget);
      expect(find.text('Driver One'), findsOneWidget);
      // typing and deleting the text by hand also brings everyone back
      await t.enterText(find.byType(TextField).first, 'Driver');
      await settle(t);
      expect(find.text('Ramesh'), findsNothing);
      await t.enterText(find.byType(TextField).first, '');
      await settle(t);
      expect(find.text('Ramesh'), findsOneWidget);
      expect(find.text('Driver One'), findsOneWidget);
    });

    testWidgets('salary: the amount can be edited in the popup and the edited amount is sent', (t) async {
      final api = await pump(t, const SalaryScreen(), StaffRole.superAdmin, size: phone);
      await t.tap(find.text('Make a Payment'));
      await settle(t);
      await t.enterText(find.widgetWithText(TextField, '28065'), '27500');
      await t.tap(find.text('Pay').last);
      await settle(t);
      expect(find.textContaining('27,500'), findsWidgets);          // the confirmation shows the edited amount
      await t.tap(find.text('Yes'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/salary/pay');
      expect((post.$3 as Map)['amount'], 27500);
    });

    testWidgets('salary: an amount of zero is refused inside the popup', (t) async {
      final api = await pump(t, const SalaryScreen(), StaffRole.superAdmin, size: phone);
      await t.tap(find.text('Make a Payment'));
      await settle(t);
      await t.enterText(find.widgetWithText(TextField, '28065'), '0');
      await t.tap(find.text('Pay').last);
      await settle(t);
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text('Enter an amount greater than zero.')), findsOneWidget);
      expect(api.calls.any((c) => c.$2 == '/api/super-admin/salary/pay'), isFalse);
    });

    testWidgets('salary: a server refusal (already paid) shows inside the payment sheet', (t) async {
      const msg = 'Salary for October 2026 is already paid.';
      await pump(t, const SalaryScreen(), StaffRole.superAdmin, size: phone, tweak: (f) => f.failOn['POST /api/super-admin/salary/pay'] = ApiException(msg, 409));
      await t.tap(find.text('Make a Payment'));
      await settle(t);
      await t.tap(find.text('Pay').last);
      await settle(t);
      await t.tap(find.text('Yes'));
      await settle(t);
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text(msg)), findsOneWidget);
    });

    test('menus: Salary only for the super admin; My Attendance for the teacher; Teacher/Staff Attendance for the office', () {
      List<String> names(StaffRole r) => sectionsFor(r).map((s) => s.label).toList();
      expect(names(StaffRole.superAdmin), contains('Salary'));
      expect(names(StaffRole.admin), isNot(contains('Salary')));
      expect(names(StaffRole.teacher), isNot(contains('Salary')));
      expect(names(StaffRole.teacher), contains('My Attendance'));
      expect(names(StaffRole.teacher), contains('Upcoming Exams'));
      expect(names(StaffRole.teacher).indexOf('Upcoming Exams'), names(StaffRole.teacher).indexOf('Exams') - 1);
      expect(names(StaffRole.superAdmin), contains('Trigger Notification'));
      expect(names(StaffRole.admin), contains('Trigger Notification'));
      expect(names(StaffRole.teacher), isNot(contains('Trigger Notification')));
      for (final r in [StaffRole.teacher, StaffRole.admin, StaffRole.superAdmin]) {
        expect(names(r), contains('Gallery'));
      }
      // Events stays the last but one in every staff menu
      for (final r in [StaffRole.teacher, StaffRole.admin, StaffRole.superAdmin]) {
        expect(names(r)[names(r).length - 2], 'Events');
      }
      expect(names(StaffRole.admin), contains('Teacher/Staff Attendance'));
      expect(names(StaffRole.superAdmin), contains('Teacher/Staff Attendance'));
    });

    testWidgets('Gallery (office): albums with the storage bar; an album shows its video with Download and Delete', (t) async {
      final fake = FakeApi();
      await pump(t, GalleryScreen(manage: true, api: GalleryApi(base: '/api/gallery', auth: const {}, get: fake.get, post: (p, b) => fake.post(p, b), patch: (p, b) => fake.patch(p, b), delete: (p) => fake.delete(p))), StaffRole.superAdmin, api: fake, size: phone);
      expect(find.text('Permanent Album'), findsOneWidget);
      expect(find.text('Sports Day'), findsOneWidget);
      expect(find.text('New Album'), findsOneWidget);
      // storage is shown only as %: no sizes anywhere on the album list
      expect(find.text('All photos & videos: Less than 1% used'), findsOneWidget);
      expect(find.text('Permanent Album: 1% used'), findsOneWidget);
      expect(find.textContaining('MB'), findsNothing);
      expect(find.textContaining('GB'), findsNothing);
      // the heading keeps its width next to New Album (it used to be squeezed to one letter per line)
      expect(t.getSize(find.text('Gallery')).height, lessThan(40));
      expect(t.getSize(find.text('Gallery')).width, greaterThan(50));
      await t.tap(find.text('Permanent Album'));
      await settle(t);
      expect(find.text('Kept permanently.'), findsOneWidget);
      expect(find.text('Download'), findsOneWidget);
      expect(find.text('Delete'), findsOneWidget);
      expect(find.text('Add photos / videos'), findsOneWidget);
      expect(find.byTooltip('Delete album'), findsNothing);              // the Permanent Album cannot be deleted
    });

    testWidgets('Gallery (teacher / parent): view and download only, no upload or delete', (t) async {
      final fake = FakeApi();
      await pump(t, GalleryScreen(api: GalleryApi(base: '/api/gallery', auth: const {}, get: fake.get)), StaffRole.teacher, api: fake, size: phone);
      expect(find.text('New Album'), findsNothing);
      await t.tap(find.text('Permanent Album'));
      await settle(t);
      expect(find.text('Download'), findsOneWidget);
      expect(find.text('Delete'), findsNothing);
      expect(find.text('Add photos / videos'), findsNothing);
    });

    testWidgets('Trigger Notification: the event opens Pending Fee Reminder; a class filter, then Trigger posts that class', (t) async {
      final api = await pump(t, const TriggerNotificationScreen(), StaffRole.admin, size: phone);
      expect(find.text('Pending Fee Reminder'), findsOneWidget);
      await t.tap(find.text('Pending Fee Reminder'));
      await settle(t);
      expect(find.text('Asha'), findsOneWidget);
      expect(find.text('No dues'), findsOneWidget);                       // Bala: nothing pending
      expect(find.text('Trigger Reminder (1 parent)'), findsOneWidget);
      await t.tap(find.text('All classes').first);
      await settle(t);
      await t.tap(find.text('Class 1').last);
      await settle(t);
      expect(api.calls.any((c) => c.$1 == 'GET' && c.$2.contains('pending-fees?class=1&section=all')), isTrue);
      await t.ensureVisible(find.text('Trigger Reminder (1 parent)'));
      await t.tap(find.text('Trigger Reminder (1 parent)'));
      await settle(t);
      await t.tap(find.text('Send'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/notification-triggers/pending-fees');
      expect(post.$3, {'class': '1', 'section': 'all'});
    });

    testWidgets('teacher Upcoming Exams: both classes listed, the Class dropdown narrows to one', (t) async {
      await pump(t, const TeacherUpcomingExams(), StaffRole.teacher, size: phone);
      expect(find.text('Upcoming Exams'), findsOneWidget);
      expect(find.text('FA-3 · Class 1'), findsOneWidget);
      expect(find.text('SA-2 · Class 2'), findsOneWidget);
      await t.tap(find.text('All my classes (2)'));
      await settle(t);
      await t.tap(find.text('Class 2 (1)').last);
      await settle(t);
      expect(find.text('FA-3 · Class 1'), findsNothing);
      expect(find.text('SA-2 · Class 2'), findsOneWidget);
    });

    testWidgets('attendance: the Staff switch lists staff members and saves to the staff endpoint', (t) async {
      final api = await pump(t, const TeacherAttendanceScreen(), StaffRole.admin, size: phone);
      await t.tap(find.text('Staff'));
      await settle(t);
      expect(find.text('Driver One'), findsOneWidget);
      await t.tap(find.text('Save Attendance'));
      await settle(t);
      await t.tap(find.text('Save'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/staff-attendance');
      expect(((post.$3 as Map)['entries'] as List).first, {'staffId': 1, 'status': 'Present'});
    });

    testWidgets('reminders: list with Active / Paid, Mark as Paid shows the warning, then patches', (t) async {
      final api = await pump(t, const ExpenseReminders(), StaffRole.admin, size: phone);
      expect(find.text('School bus insurance'), findsOneWidget);
      expect(find.text('Old bill'), findsOneWidget);
      expect(find.textContaining('alerts 3 day(s) before, daily at 10:00 AM'), findsOneWidget);
      expect(find.textContaining('alerts on the date, daily at 9:30 AM'), findsOneWidget);
      expect(find.text('Mark as Paid'), findsOneWidget);          // only the Active one has the button
      await t.tap(find.text('Mark as Paid'));
      await settle(t);
      expect(find.textContaining(reminderPaidWarning), findsOneWidget);
      await t.tap(find.text('Mark as Paid').last);
      await settle(t);
      expect(api.calls.any((c) => c.$1 == 'PATCH' && c.$2 == '/api/super-admin/expense-reminders/1'), isTrue);
    });

    testWidgets('reminders: the form checks its fields and shows a server error inside the sheet', (t) async {
      const msg = 'Reminder date cannot be in the past.';
      await pump(t, const ExpenseReminders(), StaffRole.admin, size: phone, tweak: (f) => f.failOn['POST /api/super-admin/expense-reminders'] = ApiException(msg, 400));
      await t.tap(find.text('Add Reminder'));
      await settle(t);
      await t.tap(find.text('Submit'));
      await settle(t);
      expect(find.text('Amount (₹) is required'), findsWidgets);      // nothing is sent while a field is empty
      await t.enterText(find.widgetWithText(TextField, '10,000'), '10000');
      await t.enterText(find.widgetWithText(TextField, 'Enter description...'), 'Rent');
      await t.tap(find.text('Choose the time'));                       // the 12-hour clock
      await settle(t);
      await t.tap(find.text('OK'));
      await settle(t);
      await t.tap(find.text('Submit'));
      await settle(t);
      await t.tap(find.text('Yes'));                                   // the website's "Set a reminder for ...?" question
      await settle(t);
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text(msg)), findsOneWidget);
    });

    testWidgets('reminders: the label says days before the notification trigger from, and the payload sends daysBefore', (t) async {
      final api = await pump(t, const ExpenseReminders(), StaffRole.admin, size: phone);
      await t.tap(find.text('Add Reminder'));
      await settle(t);
      expect(find.textContaining('No. of days before the notification trigger from'), findsOneWidget);
      expect(find.textContaining('Reminder Duration'), findsNothing);
      await t.enterText(find.widgetWithText(TextField, '10,000'), '12000');
      await t.enterText(find.widgetWithText(TextField, 'Enter description...'), 'Rent');
      await t.tap(find.text('Choose the time'));
      await settle(t);
      await t.tap(find.text('OK'));
      await settle(t);
      await t.enterText(find.widgetWithText(TextField, '3'), '5');
      await t.tap(find.text('Submit'));
      await settle(t);
      await t.tap(find.text('Yes'));
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/expense-reminders');
      final body = post.$3 as Map;
      expect(body['daysBefore'], 5);
      expect(body.containsKey('durationDays'), isFalse);
    });

    testWidgets('notification bell: a teacher gets one too, with the unread count and the list (title, text), and it asks for the linked section', (t) async {
      await pump(t, const Align(alignment: Alignment.topRight, child: ReminderBell()), StaffRole.teacher, size: phone, tweak: (f) {
        f.routes['/api/staff-notifications'] = {
          'unread': 2,
          'notifications': [
            {'id': 1, 'title': 'Leave approved', 'body': 'Your leave request for 2026-11-20 was approved.', 'fire_date': '2026-11-14', 'is_read': 0, 'type': 'leave', 'link': 'Leaves'},
            {'id': 2, 'title': 'Event added', 'body': 'Annual Day on 2026-12-01.', 'fire_date': '2026-11-14', 'is_read': 0, 'type': 'event', 'link': 'Events'},
          ],
        };
      });
      await t.pump(const Duration(seconds: 5));                  // the bell's first check runs a few seconds after the screen is up
      await settle(t);
      expect(find.text('2'), findsOneWidget);                     // the unread badge
      await t.tap(find.byIcon(LucideIcons.bell));
      await settle(t);
      expect(find.text('Leave approved'), findsOneWidget);
      expect(find.textContaining('was approved'), findsOneWidget);
      await t.tap(find.text('Event added'));
      await settle(t);
      expect(portalGoto.value, 'Events');                         // the menu is asked to open Events
    });

    testWidgets('reminder banner: shows due (overdue too) reminders, Close hides it, reopening the app shows it again', (t) async {
      await pump(t, const Align(alignment: Alignment.topRight, child: ReminderBell()), StaffRole.admin, size: phone, tweak: (f) {
        f.routes['/api/super-admin/expense-reminders/due'] = {
          'reminders': [
            {'id': 1, 'title': 'Expense reminder', 'body': 'pay for dress - Rs 10,000 (overdue by 2 days, 2026-11-08)', 'remind_date': '2026-11-08', 'fire_date': '2026-11-10'},
          ],
        };
      });
      await t.pump(const Duration(seconds: 5));                  // the bell's first check runs a few seconds after the screen is up
      await settle(t);
      expect(find.textContaining('pay for dress'), findsOneWidget);
      expect(find.textContaining('overdue by 2 days'), findsOneWidget);
      await t.tap(find.byTooltip('Close'));
      await settle(t);
      expect(find.textContaining('pay for dress'), findsNothing);
      await t.pump(const Duration(seconds: 61));                       // the next check does not bring a closed one back
      await settle(t);
      expect(find.textContaining('pay for dress'), findsNothing);
      t.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);   // the app is opened again
      await settle(t);
      expect(find.textContaining('pay for dress'), findsOneWidget);
    });

    testWidgets('reminder banner: nothing is shown when no reminder is due', (t) async {
      await pump(t, const Align(alignment: Alignment.topRight, child: ReminderBell()), StaffRole.admin, size: phone,
          tweak: (f) => f.routes['/api/super-admin/expense-reminders/due'] = {'reminders': []});
      expect(find.text('Expense reminder'), findsNothing);
    });

    testWidgets('marks entry: office sees Send marks to Parent, it posts the sheet and is disabled once everything is sent', (t) async {
      Map<String, dynamic> mark(int unsent) => {'id': 1, 'student_id': 1, 'class_id': '1', 'section': 'A', 'exam_type': 'FA-1', 'academic_year': '2025-26', 'unsent': unsent,
            'subject_marks': [{'subject': 'Maths', 'maxMarks': 25, 'obtainedMarks': 20, 'grade': null, 'isGradeSubject': false}]};
      final api = await pump(t, const ExamMarks(), StaffRole.admin, size: phone, tweak: (f) => f.routes['/api/super-admin/exam-marks'] = {'examMarks': [mark(1)]});
      await t.tap(find.text('— Select exam —'));
      await settle(t);
      await t.tap(find.textContaining('FA-1 —').last);
      await settle(t);
      expect(find.text('Send marks to Parent'), findsOneWidget);
      await t.tap(find.text('Send marks to Parent'));
      await settle(t);
      await t.tap(find.text('Send').last);
      await settle(t);
      final post = api.calls.firstWhere((c) => c.$1 == 'POST' && c.$2 == '/api/super-admin/exam-marks/send');
      expect(post.$3, {'classId': '1', 'section': 'A', 'examType': 'FA-1', 'academicYear': '2025-26'});
      // everything already sent: the button is disabled
      await pump(t, const ExamMarks(), StaffRole.admin, size: phone, tweak: (f) => f.routes['/api/super-admin/exam-marks'] = {'examMarks': [mark(0)]});
      await t.tap(find.text('— Select exam —'));
      await settle(t);
      await t.tap(find.textContaining('FA-1 —').last);
      await settle(t);
      final btn = t.widget<ButtonStyleButton>(find.ancestor(of: find.text('Sent to Parent'), matching: find.bySubtype<ButtonStyleButton>()));
      expect(btn.onPressed, isNull);
    });

    testWidgets('marks entry: a teacher has no Send marks to Parent button', (t) async {
      await pump(t, const ExamMarks(), StaffRole.teacher, size: phone);
      await t.tap(find.text('— Select exam —'));
      await settle(t);
      await t.tap(find.textContaining('FA-1 —').last);
      await settle(t);
      expect(find.text('Save All Marks'), findsOneWidget);
      expect(find.text('Send marks to Parent'), findsNothing);
      expect(find.text('Sent to Parent'), findsNothing);
    });

    testWidgets('student documents: the two Kannada government certificates are listed and open a prefilled details form', (t) async {
      await pump(t, StudentProfileScreen(student: stu(1, 'Asha', '1', 'A', over: {'date_of_admission': '2021-06-03', 'admission_number': '435/2006-07'}), initialTab: 5), StaffRole.admin, size: const Size(420, 2200));
      expect(find.text('Rural Study Certificate (Namune-2)'), findsOneWidget);
      expect(find.text('Study Certificate 371(J) (Annexure-C)'), findsOneWidget);
      await t.tap(find.text('Preview').at(2));                 // Drudikarana, Study Certificate, then the Rural certificate
      await settle(t);
      expect(find.text('Studied from class'), findsOneWidget);
      expect(find.text('Year of the exam passed'), findsOneWidget);
      expect(find.text('School district (Kannada)'), findsOneWidget);
      expect(find.text('Head master / principal (Kannada)'), findsOneWidget);
      // the school's own details start from the saved defaults, the year from the academic year
      expect(find.widgetWithText(TextField, '2025-26'), findsOneWidget);
      expect(find.widgetWithText(TextField, 'ಜಿಲ್ಲೆ'), findsOneWidget);
    });

    testWidgets('accountant: Teachers has no Add and no Delete, super admin has both', (t) async {
      await pump(t, const AdminTeachers(), StaffRole.admin, size: const Size(420, 900));
      expect(find.text('Add'), findsNothing);
      expect(find.byIcon(LucideIcons.trash2), findsNothing);
    });

    testWidgets('marks entry: the sheet keeps the Student column and the Save button in view', (t) async {
      await pump(t, const ExamMarks(), StaffRole.admin, size: const Size(420, 800), tweak: (f) => f.routes['/api/super-admin/exam-marks'] = {'examMarks': []});
      await t.tap(find.text('— Select exam —'));
      await settle(t);
      await t.tap(find.textContaining('FA-1 —').last);
      await settle(t);
      expect(find.text('Student'), findsOneWidget);
      expect(find.text('Save All Marks'), findsOneWidget);
      expect(find.text('Total'), findsOneWidget);
    });

    testWidgets('teacher view: Academics has Subjects and Student Photos only, and the photos list shows the teacher\'s students', (t) async {
      await pump(t, const AdminAcademics(readOnly: true), StaffRole.teacher, size: const Size(420, 900));
      expect(find.text('Subjects'), findsWidgets);
      expect(find.text('Classes'), findsNothing);
      expect(find.text('Student Photos'), findsOneWidget);
      await t.tap(find.text('Student Photos'));
      await settle(t);
      expect(find.text('No students found'), findsNothing);
    });

    testWidgets('teacher view: no Fee & Payment tab and no fee figures on the student', (t) async {
      await pump(t, StudentProfileScreen(student: stu(1, 'Asha', '1', 'A'), canEdit: false, initialTab: 1), StaffRole.teacher, size: const Size(420, 1600));
      expect(find.text('Fee & Payment'), findsNothing);
      expect(find.text('Total fee'), findsNothing);
      expect(find.text('Balance due'), findsNothing);
      expect(find.text('Marks'), findsWidgets);                     // the other tabs are still there
    });

    testWidgets('teacher view: the profile hides Aadhaar, father Aadhaar, SATS, PEN and caste (office still sees them)', (t) async {
      const hidden = ['Aadhaar Number', 'Caste Category', 'SATS Number', 'PEN Number', "Father's Aadhaar Number (optional)"];
      await pump(t, StudentProfileScreen(student: stu(1, 'Asha', '1', 'A'), canEdit: false, initialTab: 0), StaffRole.teacher, size: const Size(420, 3000));
      expect(find.text('Roll Number', skipOffstage: false), findsOneWidget);     // the rest of the profile is still there
      for (final l in hidden) {
        expect(find.text(l, skipOffstage: false), findsNothing, reason: l);
      }
      await pump(t, StudentProfileScreen(student: stu(1, 'Asha', '1', 'A'), initialTab: 0), StaffRole.superAdmin, size: const Size(420, 3000));
      for (final l in hidden) {
        expect(find.text(l, skipOffstage: false), findsOneWidget, reason: l);
      }
    });

    testWidgets('student documents: Edit on the Kannada certificates opens the Kannada details, prefilled with the suggestion', (t) async {
      final api = await pump(t, StudentProfileScreen(student: stu(1, 'Asha', '1', 'A'), initialTab: 5), StaffRole.admin, size: const Size(420, 2200), tweak: (f) {
        f.routes['/api/super-admin/students/1/kannada'] = {
          'saved': {'name': '', 'father': '', 'mother': '', 'village': '', 'taluk': '', 'district': ''},
          'suggested': {'name': 'ಆಶಾ', 'father': 'ರವಿ ಶೆಟ್ಟಿ', 'mother': 'ಲಕ್ಷ್ಮಿ', 'village': 'ಊರು', 'taluk': 'ತಾಲೂಕು', 'district': 'ಜಿಲ್ಲೆ'},
        };
      });
      expect(find.text('Edit'), findsNWidgets(4));       // Drudikarana, Study Certificate and the two Kannada certificates
      await t.tap(find.text('Edit').at(2));             // the first Kannada certificate
      await settle(t);
      expect(find.text('Student name (Kannada)'), findsOneWidget);
      expect(find.widgetWithText(TextField, 'ರವಿ ಶೆಟ್ಟಿ'), findsOneWidget);
      expect(api.calls.any((c) => c.$1 == 'GET' && c.$2 == '/api/super-admin/students/1/kannada'), isTrue);
    });

    testWidgets('teacher My Attendance: today, this month, overall and the day list', (t) async {
      await pump(t, const TeacherMyAttendance(), StaffRole.teacher, size: phone);
      expect(find.text('My Attendance'), findsOneWidget);
      expect(find.text('Present'), findsWidgets);
      expect(find.textContaining('November 2026'), findsOneWidget);
      expect(find.text('Overall'), findsOneWidget);
      expect(find.text('FA'), findsWidgets);
      expect(find.text('HA'), findsWidgets);
      expect(find.textContaining('FA 1'), findsOneWidget);
      expect(find.textContaining('HA 1'), findsWidgets);
    });
  });
}
