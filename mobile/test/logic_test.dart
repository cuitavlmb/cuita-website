import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'package:cuita_school/api/models.dart' show ParentMessage;
import 'package:cuita_school/portals/admin/student_profile.dart' show webGrade, gradeLegend;
import 'package:cuita_school/portals/crud.dart' show snakeToCamel;
import 'package:cuita_school/portals/exams/exam_marks.dart' show cleanMark, subjectGrade, subjectGrades, subjectGradeFor;
import 'package:cuita_school/portals/fees.dart';
import 'package:cuita_school/portals/pdf_tools.dart' show nextReceiptNumber, safeName;
import 'package:cuita_school/portals/validators.dart';
import 'package:cuita_school/widgets/common.dart' show formatInr, formatDateIn, formatTime12;

Map<String, dynamic> student(Map<String, dynamic> over) => {
      'application_fee': 0, 'admission_fee': 0, 'tuition_fee': 0, 'van_fee': 0, 'hostel_fee': 0, 'sports_fee': 0,
      'examination_fee': 0, 'uniform_fee': 0, 'cultural_activities_fee': 0, 'annual_day_fee': 0, 'books_fee': 0,
      'development_fee': 0, 'previous_year_pending': 0, 'other_fee': 0, 'fees_paid': 0, ...over,
    };

TextEditingValue type(List<TextInputFormatter> f, String text) {
  var v = const TextEditingValue();
  for (final c in text.split('')) {
    final next = TextEditingValue(text: v.text + c, selection: TextSelection.collapsed(offset: v.text.length + 1));
    var out = next;
    for (final x in f) {
      out = x.formatEditUpdate(v, out);
    }
    v = out;
  }
  return v;
}

void main() {
  messageTests();
  timeTests();
  setUpAll(() => initializeDateFormatting('en_IN'));

  group('fees (same rules as the web calcStudentTotalFee)', () {
    test('plain student: sum of net fees', () {
      final s = student({'tuition_fee': 5000, 'sports_fee': 1000, 'tuition_fee_discount': 500});
      expect(totalFee(s), 5500);
    });
    test('RTE students pay no tuition, development or previous-year fee', () {
      final s = student({'is_rto': 1, 'tuition_fee': 5000, 'development_fee': 800, 'previous_year_pending': 300, 'application_fee': 100, 'van_fee': 400});
      expect(totalFee(s), 500);
    });
    test('hostel fee counts only for hostel students', () {
      expect(totalFee(student({'hostel_fee': 9000})), 0);
      expect(totalFee(student({'hostel_fee': 9000, 'has_hostel': 1})), 9000);
    });
    test('custom fees add their net amount, never below zero', () {
      final s = student({'tuition_fee': 1000, 'custom_fees': [{'name': 'Trip', 'amount': 500, 'discount': 100}, {'name': 'Bad', 'amount': 10, 'discount': 50}]});
      expect(totalFee(s), 1400);
    });
    test('a negative base total is clamped to zero', () => expect(totalFee(student({'tuition_fee': 100, 'tuition_fee_discount': 500})), 0));
    test('pending and old dues', () {
      final s = student({'tuition_fee': 5000, 'fees_paid': 2000, 'previous_year_pending': 700, 'previous_year_pending_discount': 200});
      expect(pendingOf(s), 3500);
      expect(oldDues(s), 500);
      expect(pendingOf(student({'tuition_fee': 100, 'fees_paid': 500})), 0); // over-paid is not negative
    });
    test('string numbers from the server are read as numbers', () => expect(totalFee(student({'tuition_fee': '1200.50'})), 1200.5));
  });

  group('grades', () {
    test('web numeric grade scale A1..E', () {
      final cases = <num, String>{95: 'A1', 91: 'A1', 90.9: 'A2', 81: 'A2', 80: 'B1', 71: 'B1', 70: 'B2', 61: 'B2', 60: 'C1', 51: 'C1', 50: 'C2', 41: 'C2', 40: 'D', 33: 'D', 32.9: 'E', 0: 'E'};
      cases.forEach((pct, g) => expect(webGrade(pct), g, reason: '$pct%'));
      expect(gradeLegend.length, 8);
    });
    test('per-subject grade scale A+..C', () {
      final cases = <num, String>{100: 'A+', 90: 'A+', 89.9: 'A', 70: 'A', 69: 'B+', 50: 'B+', 49: 'B', 30: 'B', 29.9: 'C'};
      cases.forEach((pct, g) => expect(subjectGrade(pct), g, reason: '$pct%'));
      expect(subjectGrades, ['A+', 'A', 'B+', 'B', 'C+', 'C']);
    });

    test('25-mark (FA) papers: 23-25 A+, 20-22 A, 17-19 B+, 14-16 B, 11-13 C+, 0-10 C; others by percentage', () {
      final cases = <num, String>{0: 'C', 10: 'C', 11: 'C+', 13: 'C+', 14: 'B', 16: 'B', 17: 'B+', 19: 'B+', 20: 'A', 22: 'A', 23: 'A+', 25: 'A+'};
      cases.forEach((m, g) => expect(subjectGradeFor(m, 25), g, reason: '$m/25'));
      expect(subjectGradeFor(36, 40), 'A+');   // 90%: the percentage scale
    });

    test('marks entry: Ab for absent, digits otherwise', () {
      for (final v in ['a', 'ab', 'AB', ' Ab ']) {
        expect(cleanMark(v, 25), 'Ab', reason: v);
      }
      expect(cleanMark('30', 25), '25');
      expect(cleanMark('', 25), '');
    });
  });

  group('marks entry text', () {
    test('only digits and one dot, two decimals, capped at the maximum', () {
      expect(cleanMark('abc', 100), '');
      expect(cleanMark('12a3', 100), '100');
      expect(cleanMark('45.678', 100), '45.67');
      expect(cleanMark('1.2.3', 100), '1.23');
      expect(cleanMark('99', 25), '25');
      expect(cleanMark('.', 25), '');
      expect(cleanMark('12.5', 15), '12.5');
      expect(cleanMark('20', 17.5), '17.5');
    });
  });

  group('receipts and names', () {
    test('next receipt number follows the highest', () {
      expect(nextReceiptNumber([], '2025-26'), 'RCP/1001/2025-26');
      expect(nextReceiptNumber(['RCP/1005/2025-26', 'RCP/1002/2025-26', 'junk'], '2025-26'), 'RCP/1006/2025-26');
    });
    test('file names are safe', () {
      expect(safeName('Ravi Kumar / Jr.'), 'Ravi_Kumar_Jr');
      expect(safeName('  --x--  '), '--x--');
    });
    test('snake_case rows to camelCase save bodies, with the isRTO alias', () {
      final c = snakeToCamel({'father_name': 'A', 'is_rto': 1, 'class': '3', 'tuition_fee_discount': 5});
      expect(c['fatherName'], 'A');
      expect(c['tuitionFeeDiscount'], 5);
      expect(c['isRTO'], 1);
      expect(c['isRto'], 1);
    });
    test('rupee and date formatting like the website', () {
      expect(formatInr(1234567), '₹12,34,567');
      expect(formatInr(0), '₹0');
      expect(formatDateIn('2026-04-09'), '9/4/2026');
      expect(formatDateIn('not a date'), 'not a date');
    });
  });

  group('input rules', () {
    test('phone: exactly 10 digits', () {
      expect(phone10('9876543210'), isNull);
      expect(phone10(''), isNull);
      expect(phone10('98765'), isNotNull);
      expect(phone10Required(''), isNotNull);
      expect(phone10('98765432101'), isNotNull);
    });
    test('e-mail', () {
      expect(emailOk('a@b.co'), isNull);
      expect(emailOk(''), isNull);
      expect(emailOk('a@b'), isNotNull);
      expect(emailOk('a b@c.com'), isNotNull);
    });
    test('aadhaar 12 digits, pincode 6 digits', () {
      expect(aadhaar12('1234-5678-9012'), isNull);
      expect(aadhaar12('1234'), isNotNull);
      expect(pincode6('000000'), isNull);
      expect(pincode6('5831'), isNotNull);
    });
    test('date of birth range', () {
      expect(dobRange(''), isNotNull);
      expect(dobRange('2015-06-01'), isNull);
      expect(dobRange('1800-01-01'), isNotNull);
      expect(dobRange('2999-01-01'), isNotNull);
      expect(dobRange('xx'), isNotNull);
    });
    test('min length and positive number', () {
      expect(minLen(3, 'Name')('ab'), isNotNull);
      expect(minLen(3, 'Name')('abc'), isNull);
      expect(positiveNumber('Salary')('0'), isNotNull);
      expect(positiveNumber('Salary')('10'), isNull);
    });
    test('typing filters', () {
      expect(type(digitsMax(10), '98a76-5432109999').text, '9876543210');
      expect(type(nameFilter(), 'Ravi 123 K.').text, 'Ravi  K.');
      expect(type(codeFilter(), 'AB-12/x y!').text, 'AB-12/xy');
      expect(type(moneyDigits(), '1,234.5').text, '12345');
      expect(type(alnumMax(5), 'ab c-d1234').text, 'abcd1');
      expect(type(alnumMax(10, hyphen: true), 'RT-001 x').text, 'RT-001x');
      expect(type([AadhaarFormatter()], '123456789012345').text, '1234-5678-9012');
    });
  });
}

void timeTests() {
  group('12-hour times', () {
    test('24-hour values are shown with AM / PM', () {
      expect(formatTime12('00:00'), '12:00 AM');
      expect(formatTime12('09:05'), '9:05 AM');
      expect(formatTime12('12:00'), '12:00 PM');
      expect(formatTime12('13:30'), '1:30 PM');
      expect(formatTime12('23:59:59'), '11:59 PM');
      expect(formatTime12('10:00:00'), '10:00 AM');
    });
    test('a value already written with AM / PM is kept, blanks and other text are left alone', () {
      expect(formatTime12('10:00 AM'), '10:00 AM');
      expect(formatTime12('2:15 pm'), '2:15 PM');
      expect(formatTime12('12:05 am'), '12:05 AM');
      expect(formatTime12(''), '');
      expect(formatTime12(null), '');
      expect(formatTime12('--:--'), '--:--');
      expect(formatTime12('25:00'), '25:00');
    });
  });
}

void messageTests() {
  group('parent messages: a remark written by the class teacher', () {
    test('is told apart from a parent message and carries the parent response', () {
      final m = ParentMessage.fromJson({
        'id': 7, 'subject': 'Late', 'message': 'He was late', 'status': 'responded', 'created_at': '2026-01-02T10:00:00',
        'sender': 'teacher', 'teacher_name': 'Mrs Rao', 'parent_response': 'Will talk to him', 'parent_responded_at': '2026-01-03T09:00:00',
      });
      expect(m.fromTeacher, isTrue);
      expect(m.teacherName, 'Mrs Rao');
      expect(m.parentResponse, 'Will talk to him');
      expect(m.responded, isTrue);
    });
    test('an old message without the new fields is still a parent message', () {
      final m = ParentMessage.fromJson({'id': 1, 'subject': 'Doubt', 'message': 'Help', 'status': 'pending', 'created_at': '2026-01-02T10:00:00', 'teacher_reply': ''});
      expect(m.fromTeacher, isFalse);
      expect(m.parentResponse, isNull);
      expect(m.teacherReply, isNull);
    });
  });
}
