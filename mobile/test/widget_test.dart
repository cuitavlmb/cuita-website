import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'package:cuita_school/api/models.dart';
import 'package:cuita_school/config.dart';
import 'package:cuita_school/screens/dashboard/academics_section.dart';
import 'package:flutter/material.dart';
import 'package:cuita_school/widgets/common.dart';
import 'package:cuita_school/widgets/upcoming_exams.dart';

void main() {
  setUpAll(() => initializeDateFormatting('en_IN'));

  test('grade cut-offs match the web portal', () {
    expect(gradeFor(95), 'A+');
    expect(gradeFor(90), 'A+');
    expect(gradeFor(80), 'A');
    expect(gradeFor(70), 'B+');
    expect(gradeFor(60), 'B');
    expect(gradeFor(50), 'C');
    expect(gradeFor(49.99), 'D');
  });

  test('leaders without a real photo get the animated placeholder', () {
    expect(AnimatedPersonPlaceholder.isPlaceholder(null), isTrue);
    expect(AnimatedPersonPlaceholder.isPlaceholder(''), isTrue);
    expect(AnimatedPersonPlaceholder.isPlaceholder('/images/leader-placeholder.svg'), isTrue);
    expect(AnimatedPersonPlaceholder.isPlaceholder('/api/content/uploads/principal.jpg'), isFalse);
  });

  testWidgets('the animated leader placeholder draws a person and keeps moving', (t) async {
    await t.pumpWidget(const MaterialApp(home: Center(child: AnimatedPersonPlaceholder(size: 64))));
    expect(find.byIcon(Icons.person_rounded), findsOneWidget);
    final before = t.getTopLeft(find.byIcon(Icons.person_rounded));
    await t.pump(const Duration(milliseconds: 1300));     // half way: the person has moved up a little
    expect(t.getTopLeft(find.byIcon(Icons.person_rounded)), isNot(before));
    expect(t.takeException(), isNull);
  });

  test('rupees use Indian digit grouping', () {
    expect(formatInr(1234567), '₹12,34,567');
    expect(formatInr(0), '₹0');
  });

  test('relative image paths get the server base URL', () {
    expect(AppConfig.resolveUrl('/images/a.png'), '${AppConfig.apiBaseUrl}/images/a.png');
    expect(AppConfig.resolveUrl('https://x.org/p.jpg'), 'https://x.org/p.jpg');
    expect(AppConfig.resolveUrl(null), isNull);
  });

  test('fees JSON parses', () {
    final f = Fees.fromJson({
      'total': 1000,
      'paid': 400,
      'due': 600,
      'previousYearPending': 0,
      'breakdown': [
        {'label': 'Tuition Fee', 'amount': 1200, 'discount': 200, 'net': 1000},
      ],
    });
    expect(f.due, 600);
    expect(f.breakdown.single.label, 'Tuition Fee');
  });

  testWidgets('upcoming exam card: name, class, when, and each subject with 12-hour times and marks', (t) async {
    await t.pumpWidget(MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: UpcomingExamCard(const {
            'id': 1, 'examName': 'FA-3', 'examMode': 'written', 'classId': '1', 'className': 'Class 1',
            'startDate': '2098-01-10', 'endDate': '2098-01-12', 'status': 'Upcoming', 'daysToGo': 5,
            'entries': [
              {'subject': 'English', 'date': '2098-01-10', 'startTime': '09:30', 'endTime': '12:00', 'maxMarks': 50},
              {'subject': 'Drawing', 'date': '2098-01-12', 'startTime': '14:00', 'endTime': '15:00', 'maxMarks': 0},
            ],
          }, showClass: true),
        ),
      ),
    ));
    expect(find.text('FA-3 · Class 1'), findsOneWidget);
    expect(find.text('In 5 days'), findsOneWidget);
    expect(find.text('English'), findsOneWidget);
    expect(find.text('9:30 AM – 12:00 PM'), findsOneWidget);
    expect(find.text('50 marks'), findsOneWidget);
    expect(find.text('Grade'), findsOneWidget);   // a grade subject has no marks
  });
}
