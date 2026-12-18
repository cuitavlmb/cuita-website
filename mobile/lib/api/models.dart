// Models mirroring the JSON returned by /api/mobile/* (see web/src/app/api/mobile).

String _s(dynamic v) => v == null ? '' : v.toString();
num _n(dynamic v) => v is num ? v : num.tryParse(_s(v)) ?? 0;
bool _b(dynamic v) => v == true || v == 1 || v == '1' || v == 'true';
List<Map<String, dynamic>> _list(dynamic v) =>
    v is List ? v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];

class Parent {
  final String name;
  final String phone;
  Parent({required this.name, required this.phone});
  factory Parent.fromJson(Map<String, dynamic> j) => Parent(name: _s(j['name']), phone: _s(j['phone']));
  Map<String, dynamic> toJson() => {'name': name, 'phone': phone};
}

class Child {
  final int id;
  final String studentId; // e.g. STU-00001, used for the photo URL
  final String name;
  final String classId;
  final String classDisplay;
  final String section;
  final String rollNo;
  final String admissionNumber;
  final String school;
  final String dob;
  final String gender;
  final bool hasHostel;
  final bool hasTransport;
  final String dropPoint;
  final String? classTeacherName;

  Child({
    required this.id,
    required this.studentId,
    required this.name,
    required this.classId,
    required this.classDisplay,
    required this.section,
    required this.rollNo,
    required this.admissionNumber,
    required this.school,
    required this.dob,
    required this.gender,
    required this.hasHostel,
    required this.hasTransport,
    required this.dropPoint,
    required this.classTeacherName,
  });

  String get classSection => '$classDisplay - $section';
  bool get hasClassTeacher => (classTeacherName ?? '').isNotEmpty;

  factory Child.fromJson(Map<String, dynamic> j) => Child(
        id: _n(j['id']).toInt(),
        studentId: _s(j['studentId']),
        name: _s(j['name']),
        classId: _s(j['class']),
        classDisplay: _s(j['classDisplay']),
        section: _s(j['section']),
        rollNo: _s(j['rollNo']),
        admissionNumber: _s(j['admissionNumber']),
        school: _s(j['school']),
        dob: _s(j['dob']),
        gender: _s(j['gender']),
        hasHostel: _b(j['hasHostel']),
        hasTransport: _b(j['hasTransport']),
        dropPoint: _s(j['dropPoint']),
        classTeacherName: j['classTeacherName']?.toString(),
      );
}

class UpcomingEvent {
  final String title;
  final String eventDate;
  final int days;
  final String? venue;
  final String? invitationImage;
  UpcomingEvent({required this.title, required this.eventDate, required this.days, this.venue, this.invitationImage});
}

class Overview {
  final Child student;
  final String? transportRouteNo;
  final String? todayAttendance; // "Present" | "Absent" | null
  final UpcomingEvent? upcomingEvent;
  Overview({required this.student, this.transportRouteNo, this.todayAttendance, this.upcomingEvent});

  factory Overview.fromJson(Map<String, dynamic> j) {
    final ev = j['upcomingEvent'];
    return Overview(
      student: Child.fromJson(Map<String, dynamic>.from(j['student'] as Map)),
      transportRouteNo: j['transportRouteNo']?.toString(),
      todayAttendance: j['todayAttendance']?.toString(),
      upcomingEvent: ev is Map
          ? UpcomingEvent(
              title: _s(ev['title']),
              eventDate: _s(ev['eventDate']),
              days: _n(ev['days']).toInt(),
              venue: _s(ev['venue']).isEmpty ? null : _s(ev['venue']),
              invitationImage: _s(ev['invitationImage']).isEmpty ? null : _s(ev['invitationImage']),
            )
          : null,
    );
  }
}

class FeeRow {
  final String label;
  final num amount, discount, net;
  FeeRow(this.label, this.amount, this.discount, this.net);
}

class Fees {
  final num total, paid, due, previousYearPending;
  final List<FeeRow> breakdown;
  Fees({required this.total, required this.paid, required this.due, required this.previousYearPending, required this.breakdown});

  factory Fees.fromJson(Map<String, dynamic> j) => Fees(
        total: _n(j['total']),
        paid: _n(j['paid']),
        due: _n(j['due']),
        previousYearPending: _n(j['previousYearPending']),
        breakdown: _list(j['breakdown'])
            .map((r) => FeeRow(_s(r['label']), _n(r['amount']), _n(r['discount']), _n(r['net'])))
            .toList(),
      );
}

class SubjectMark {
  final String subject;
  final num maxMarks, obtainedMarks;
  final String? grade;
  final bool isGradeSubject;
  /// "Ab": absent for this subject (shown as Ab, counted as 0)
  final bool absent;
  SubjectMark(this.subject, this.maxMarks, this.obtainedMarks, this.grade, this.isGradeSubject, [this.absent = false]);
}

class Exam {
  final int id;
  final String examType, academicYear;
  final List<SubjectMark> subjects;
  Exam(this.id, this.examType, this.academicYear, this.subjects);
}

class AttendanceDay {
  final String date, status;
  AttendanceDay(this.date, this.status);
}

class HomeworkItem {
  final String subject, content, assignedBy;
  final String? image;
  /// the video and voice note as the server sends them (see media/media_net.dart MediaItem.fromJson); null when none
  final Object? video, audio;
  HomeworkItem(this.subject, this.content, this.assignedBy, [this.image, this.video, this.audio]);

  factory HomeworkItem.fromJson(Map<String, dynamic> j) =>
      HomeworkItem(_s(j['subject']), _s(j['content']), _s(j['assignedBy']), _s(j['image']).isEmpty ? null : _s(j['image']), j['video'], j['audio']);
}

class Academics {
  final List<Exam> exams;
  final int present, absent;
  final num percentage;
  final List<AttendanceDay> recent;
  Academics({required this.exams, required this.present, required this.absent, required this.percentage, required this.recent});

  factory Academics.fromJson(Map<String, dynamic> j) {
    final a = Map<String, dynamic>.from((j['attendance'] as Map?) ?? {});
    return Academics(
      exams: _list(j['exams'])
          .map((e) => Exam(
                _n(e['id']).toInt(),
                _s(e['examType']),
                _s(e['academicYear']),
                _list(e['subjects'])
                    .map((s) => SubjectMark(_s(s['subject']), _n(s['maxMarks']), _n(s['obtainedMarks']),
                        s['grade']?.toString(), _b(s['isGradeSubject']), _b(s['absent'])))
                    .toList(),
              ))
          .toList(),
      present: _n(a['present']).toInt(),
      absent: _n(a['absent']).toInt(),
      percentage: _n(a['percentage']),
      recent: _list(a['recent']).map((r) => AttendanceDay(_s(r['date']), _s(r['status']))).toList(),
    );
  }
}

class RouteArea {
  final String name;
  final num distanceKm;
  RouteArea(this.name, this.distanceKm);
}

class Transport {
  final String status; // none | unassigned | assigned
  final String studentName;
  final String routeNo, routeName, busNumber, driverName, driverPhone, dropPoint;
  final List<RouteArea> areas;
  final num vanFee, vanFeeDiscount, netVanFee;
  Transport({
    required this.status,
    required this.studentName,
    this.routeNo = '',
    this.routeName = '',
    this.busNumber = '',
    this.driverName = '',
    this.driverPhone = '',
    this.dropPoint = '',
    this.areas = const [],
    this.vanFee = 0,
    this.vanFeeDiscount = 0,
    this.netVanFee = 0,
  });

  factory Transport.fromJson(Map<String, dynamic> j) {
    final r = Map<String, dynamic>.from((j['route'] as Map?) ?? {});
    return Transport(
      status: _s(j['status']),
      studentName: _s(j['studentName']),
      routeNo: _s(r['routeNo']),
      routeName: _s(r['routeName']),
      busNumber: _s(r['busNumber']),
      driverName: _s(r['driverName']),
      driverPhone: _s(r['driverPhone']),
      areas: _list(r['areas']).map((a) => RouteArea(_s(a['name']), _n(a['distanceKm']))).toList(),
      dropPoint: _s(j['dropPoint']),
      vanFee: _n(j['vanFee']),
      vanFeeDiscount: _n(j['vanFeeDiscount']),
      netVanFee: _n(j['netVanFee']),
    );
  }
}

class SchoolEvent {
  final int id;
  final String title, description, eventDate, eventType, venue;
  final String? invitationImage;
  final bool isCompleted;
  /// the event video as the server sends it (see media/media_net.dart MediaItem.fromJson); null when none
  final Object? video;
  SchoolEvent(this.id, this.title, this.description, this.eventDate, this.eventType, this.venue, this.invitationImage, this.isCompleted, [this.video]);

  factory SchoolEvent.fromJson(Map<String, dynamic> j) => SchoolEvent(
        _n(j['id']).toInt(),
        _s(j['title']),
        _s(j['description']),
        _s(j['eventDate']),
        _s(j['eventType']),
        _s(j['venue']),
        (j['invitationImage'] as String?)?.isNotEmpty == true ? j['invitationImage'] as String : null,
        _b(j['isCompleted']),
        j['video'],
      );
}

class ParentMessage {
  final int id;
  final String subject, message, status, createdAt;
  final String? teacherReply, repliedAt;
  /// 'parent' (the parent wrote it) or 'teacher' (the class teacher wrote a remark/complaint the parent can answer once)
  final String sender;
  final String? teacherName, parentResponse, parentRespondedAt;
  ParentMessage(this.id, this.subject, this.message, this.status, this.createdAt, this.teacherReply, this.repliedAt,
      {this.sender = 'parent', this.teacherName, this.parentResponse, this.parentRespondedAt});
  bool get responded => status == 'responded';
  bool get fromTeacher => sender == 'teacher';

  factory ParentMessage.fromJson(Map<String, dynamic> j) => ParentMessage(
        _n(j['id']).toInt(),
        _s(j['subject']),
        _s(j['message']),
        _s(j['status']),
        _s(j['created_at']),
        (j['teacher_reply'] as String?)?.isNotEmpty == true ? j['teacher_reply'] as String : null,
        j['replied_at']?.toString(),
        sender: j['sender'] == 'teacher' ? 'teacher' : 'parent',
        teacherName: (j['teacher_name'] as String?)?.isNotEmpty == true ? j['teacher_name'] as String : null,
        parentResponse: (j['parent_response'] as String?)?.isNotEmpty == true ? j['parent_response'] as String : null,
        parentRespondedAt: j['parent_responded_at']?.toString(),
      );
}

class LeaveRequest {
  final int id;
  final String fromDate, reason, status, appliedAt;
  /// 'Full Day', 'Session 1' or 'Session 2' (a half day); older servers send none = full day
  final String session;
  LeaveRequest(this.id, this.fromDate, this.reason, this.status, this.appliedAt, [this.session = 'Full Day']);

  factory LeaveRequest.fromJson(Map<String, dynamic> j) => LeaveRequest(_n(j['id']).toInt(), _s(j['fromDate']), _s(j['reason']), _s(j['status']),
      _s(j['appliedAt']), _s(j['session']).isEmpty ? 'Full Day' : _s(j['session']));
}

// ── Public school content (same JSON the website landing page uses) ─────────

class SchoolContent {
  final Map<String, dynamic> raw;
  SchoolContent(this.raw);

  Map<String, dynamic> _m(String k) => Map<String, dynamic>.from((raw[k] as Map?) ?? {});

  String get schoolName => _s(_m('branding')['schoolName']);
  String get shortName => _s(_m('branding')['schoolShortName']);
  String get tagline => _s(_m('branding')['tagline']);
  String get establishedYear => _s(_m('branding')['establishedYear']);
  String get headerAddress => _s(_m('branding')['headerAddress']);
  String? get logo {
    final l = _m('assets')['logo'];
    return (l is String && l.isNotEmpty) ? l : null;
  }

  List<String> get photos => ((_m('assets')['photos'] as List?) ?? []).map(_s).where((p) => p.isNotEmpty).toList();
  List<String> get heroCaptions => ((raw['heroCaptions'] as List?) ?? []).map(_s).toList();
  String get heroTitle => _s(_m('hero')['title']);
  List<Map<String, dynamic>> get stats => _list(_m('hero')['stats']);
  String get aboutTitle => _s(raw['aboutTitle']);
  String get aboutText => _s(raw['aboutText']);
  String get institutionsTitle => _s(raw['institutionsTitle']);
  String get institutionsSubtitle => _s(raw['institutionsSubtitle']);
  List<Map<String, dynamic>> get institutions => _list(raw['institutions']);
  String get leadershipTitle => _s(raw['leadershipTitle']);
  String get leadershipSubtitle => _s(raw['leadershipSubtitle']);
  List<Map<String, dynamic>> get leadership => _list(raw['leadership']);
  String get whyChooseUsTitle => _s(raw['whyChooseUsTitle']);
  String get whyChooseUsSubtitle => _s(raw['whyChooseUsSubtitle']);
  List<Map<String, dynamic>> get whyChooseUs => _list(raw['whyChooseUs']);
  String get contactTitle => _s(raw['contactTitle']);
  String get contactSubtitle => _s(raw['contactSubtitle']);
  Map<String, dynamic> get contact => _m('contact');
}
