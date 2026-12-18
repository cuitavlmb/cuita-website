import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:cuita_school/config/school_config.dart';

// The school's values live in lib/config/ (and come from the server). This fails when one is typed again in another file.
void main() {
  test('CFG-1 no file outside lib/config types the school year, the school name or the server address', () {
    final bad = <String>[];
    final forbidden = {
      RegExp(r"'20\d\d-\d\d'"): 'an academic year (use SchoolConfig.academicYearLabel())',
      RegExp(r"'CUITA School'"): 'the school name (use SchoolConfig.shortName)',
      RegExp(r'\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}'): 'an IP address (give API_BASE_URL at build time)',
    };
    for (final f in Directory('lib').listSync(recursive: true).whereType<File>()) {
      final p = f.path.replaceAll(r'\', '/');
      if (!p.endsWith('.dart') || p.contains('lib/config/')) continue;
      final lines = f.readAsLinesSync();
      for (var i = 0; i < lines.length; i++) {
        final l = lines[i].trimLeft();
        if (l.startsWith('//')) continue;
        forbidden.forEach((re, why) {
          if (re.hasMatch(l)) bad.add('$p:${i + 1} $why');
        });
      }
    }
    expect(bad, isEmpty, reason: bad.join('\n'));
  });

  test('CFG-2 the academic year follows the month the school year starts', () {
    expect(SchoolConfig.academicYearLabel(DateTime(2026, 11, 14)), '2026-27');
    expect(SchoolConfig.academicYearLabel(DateTime(2027, 2, 1)), '2026-27');
    expect(SchoolConfig.academicYearLabel(DateTime(2027, 4, 1)), '2027-28');
    expect(SchoolConfig.academicYearStart(DateTime(2027, 2, 1)), '2026-04-01');
  });

  test('CFG-3 the server answer replaces the defaults, a bad answer changes nothing', () {
    SchoolConfig.apply({'rules': {'attendanceMinPercent': 80}, 'school': {'shortName': 'Test School'}});
    expect(SchoolConfig.attendanceMinPercent, 80);
    expect(SchoolConfig.shortName, 'Test School');
    SchoolConfig.apply({'rules': 'garbage'});
    expect(SchoolConfig.attendanceMinPercent, 80);
    SchoolConfig.apply({'rules': {'attendanceMinPercent': 75}, 'school': {'shortName': 'School'}});
  });
}
