import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// The school's values the app used to type into many files. Defaults live here (one place to edit); when the server answers
/// `/api/mobile/config` (built from web/src/config/school.config.ts) those values replace them, so the app and the website
/// always agree.
class SchoolConfig {
  SchoolConfig._();

  static String shortName = 'School';

  /// The app's own name (phone task switcher); the launcher name is android:label in AndroidManifest.xml.
  static const appName = 'CUITA School';
  static int academicYearStartMonth = 4; // April
  static int attendanceMinPercent = 75;
  static int defaultMaxMarks = 100;
  static List<({int min, String grade})> subjectGradeScale = const [
    (min: 90, grade: 'A+'),
    (min: 70, grade: 'A'),
    (min: 50, grade: 'B+'),
    (min: 30, grade: 'B'),
    (min: 0, grade: 'C'),
  ];

  /// "2026-27" for the current school year (used until the server's `academic_year` setting is read).
  static String academicYearLabel([DateTime? now]) {
    final d = now ?? DateTime.now();
    final y = d.month >= academicYearStartMonth ? d.year : d.year - 1;
    return '$y-${((y + 1) % 100).toString().padLeft(2, '0')}';
  }

  /// First day (yyyy-MM-dd) of the school year that contains [now].
  static String academicYearStart([DateTime? now]) {
    final d = now ?? DateTime.now();
    final y = d.month >= academicYearStartMonth ? d.year : d.year - 1;
    return '$y-${academicYearStartMonth.toString().padLeft(2, '0')}-01';
  }

  static String subjectGrade(num pct) => subjectGradeScale.firstWhere((g) => pct >= g.min, orElse: () => subjectGradeScale.last).grade;

  static bool attendanceGood(num pct) => pct >= attendanceMinPercent;

  static const _prefKey = 'school_config_v1';

  /// Applies the values remembered from the last time (a quick local read, so the app never waits for the network).
  static Future<void> restore() async {
    try {
      final raw = (await SharedPreferences.getInstance()).getString(_prefKey);
      if (raw != null) apply((jsonDecode(raw) as Map).cast<String, dynamic>());
    } catch (_) {/* the defaults stay */}
  }

  /// Applies the server's answer and remembers it for the next start.
  static Future<void> update(Map<String, dynamic> j) async {
    apply(j);
    try {
      await (await SharedPreferences.getInstance()).setString(_prefKey, jsonEncode(j));
    } catch (_) {}
  }

  /// Applies the server's answer (silently ignores anything unexpected).
  static void apply(Map<String, dynamic> j) {
    try {
      final school = j['school'];
      if (school is Map && '${school['shortName'] ?? ''}'.isNotEmpty) shortName = '${school['shortName']}';
      final ay = j['academicYear'];
      if (ay is Map && ay['startMonth'] is num) academicYearStartMonth = (ay['startMonth'] as num).toInt();
      final rules = j['rules'];
      if (rules is Map) {
        if (rules['attendanceMinPercent'] is num) attendanceMinPercent = (rules['attendanceMinPercent'] as num).toInt();
        if (rules['defaultMaxMarks'] is num) defaultMaxMarks = (rules['defaultMaxMarks'] as num).toInt();
      }
      final g = (j['grading'] is Map) ? (j['grading'] as Map)['subject'] : null;
      if (g is List && g.isNotEmpty) {
        subjectGradeScale = [for (final e in g.whereType<Map>()) (min: (e['min'] as num).toInt(), grade: '${e['grade']}')];
      }
    } catch (_) {/* keep the defaults */}
  }
}
