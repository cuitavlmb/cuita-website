import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cuita_school/portals/admin/accountants.dart';
import 'package:cuita_school/portals/forms.dart';
import 'package:cuita_school/portals/portal_kit.dart';
import 'package:cuita_school/portals/validators.dart';

String _apply(List<TextInputFormatter> f, String text) {
  var v = const TextEditingValue();
  for (final fmt in f) {
    v = fmt.formatEditUpdate(const TextEditingValue(), TextEditingValue(text: text));
    text = v.text;
  }
  return text;
}

Widget _host(Widget child) => MaterialApp(home: Scaffold(body: SingleChildScrollView(child: child)));

void main() {
  multiTests();
  group('app matches the web: input rules', () {
    test('PAR-1 address boxes (village, taluk, city) take letters, digits, space and . , \' - only, 50 at most', () {
      expect(_apply(addressFilter(50), "Main St., 5-A & Co @#"), "Main St., 5-A  Co ");
      expect(_apply(addressFilter(50), 'a' * 80).length, 50);
    });

    test('PAR-2 the e-mail message is the web wording', () {
      expect(emailOk('x'), 'Enter a valid email');
      expect(emailOk('a@b.co'), isNull);
    });

    test('PAR-3 the real accountants are the Accountant staff plus the logged-in user; other names group under Others', () {
      final real = realAccountants([
        {'name': 'Ravi', 'role': 'Accountant'},
        {'name': 'Mohan', 'role': 'Driver'},
      ], 'Boss');
      expect(real, {'Ravi', 'Boss'});
      expect(accountantOptions(['Ravi', 'Typed'], real).map((o) => o.$1), ['All', 'Boss', 'Ravi', othersValue]);
      expect(accountantOptions(['Ravi'], real).map((o) => o.$1), ['All', 'Boss', 'Ravi']);
      expect(matchesAccountant('Typed', othersValue, real), isTrue);
      expect(matchesAccountant('Ravi', othersValue, real), isFalse);
      expect(accountantGroup('Typed', real), othersLabel);
      expect(accountantGroup('Ravi', real), 'Ravi');
    });
  });

  group('app matches the web: boxes', () {
    testWidgets('PAR-4 an e-mail box stops at 50 characters', (t) async {
      final key = GlobalKey<FormFieldsState>();
      await t.pumpWidget(_host(FormFields(key: key, fields: const [FieldDef('email', 'E-mail', type: FieldType.email)])));
      await t.enterText(find.byType(TextField), '${'a' * 60}@x.com');
      expect((key.currentState!.valueOf('email') as String).length, lessThanOrEqualTo(50));
    });

    testWidgets('PAR-5 the date box opens a picker that reaches back to 1900 (not just 3 years)', (t) async {
      await t.pumpWidget(_host(DateField(value: '', onChanged: (_) {})));
      await t.tap(find.text('Select date'));
      await t.pumpAndSettle();
      final picker = t.widget<CalendarDatePicker>(find.byType(CalendarDatePicker));
      expect(picker.firstDate.year, 1900);
      expect(picker.lastDate.year, greaterThan(DateTime.now().year + 5));
    });

    testWidgets('PAR-6 a date box with a minimum or maximum passes them to the picker', (t) async {
      await t.pumpWidget(_host(DateField(value: '', min: '1900-01-01', max: todayIso(), onChanged: (_) {})));
      await t.tap(find.text('Select date'));
      await t.pumpAndSettle();
      final picker = t.widget<CalendarDatePicker>(find.byType(CalendarDatePicker));
      expect(picker.firstDate, DateTime(1900));
      expect(picker.lastDate.isAfter(DateTime.now().add(const Duration(days: 1))), isFalse);
    });

    testWidgets('PAR-7 the edit history is a collapsed line at the bottom of a card and opens in place', (t) async {
      await t.pumpWidget(_host(const HistoryFooter([
        {'timestamp': '2026-01-01T10:00:00', 'editedBy': 'Admin', 'changes': 'Salary changed'},
      ])));
      expect(find.text('Edit history (1)'), findsOneWidget);
      expect(find.text('Salary changed'), findsNothing);
      await t.tap(find.text('Edit history (1)'));
      await t.pumpAndSettle();
      expect(find.text('Salary changed'), findsOneWidget);
    });

    testWidgets('PAR-8 a time box shows the 12-hour clock text', (t) async {
      final key = GlobalKey<FormFieldsState>();
      await t.pumpWidget(_host(FormFields(key: key, fields: const [FieldDef('at', 'Time', type: FieldType.time)], initial: const {'at': '18:30'})));
      expect(find.text('6:30 PM'), findsOneWidget);
      expect(key.currentState!.values()['at'], '18:30');
    });
  });
}

void multiTests() {
  group('app: multi dropdown and start-up', () {
    testWidgets('PAR-9 a multi box shows what is chosen, opens a list, and Done returns the ticked ones in the list order', (t) async {
      List<String> got = ['b'];
      await t.pumpWidget(StatefulBuilder(builder: (c, set) => _host(MultiDropdownField(
            options: const [('a', 'Craft'), ('b', 'Maths'), ('c', 'Science'), ('d', 'Hindi')],
            chosen: got,
            hint: 'Pick subjects',
            title: 'Subjects',
            onChanged: (v) => set(() => got = v),
          ))));
      expect(find.text('Maths'), findsOneWidget);                     // the box says what is chosen
      await t.tap(find.text('Maths'));
      await t.pumpAndSettle();
      expect(find.text('1 selected'), findsOneWidget);
      await t.tap(find.text('Science'));
      await t.tap(find.text('Craft'));
      await t.pump();
      expect(find.text('3 selected'), findsOneWidget);
      await t.tap(find.text('Done'));
      await t.pumpAndSettle();
      expect(got, ['a', 'b', 'c']);                                   // list order, not tick order
      expect(find.text('Craft, Maths +1'), findsOneWidget);           // a long selection stays one short line
    });

    testWidgets('PAR-10 a multi box with nothing chosen shows the hint', (t) async {
      await t.pumpWidget(_host(MultiDropdownField(options: const [('a', 'Craft')], chosen: const [], hint: 'Pick subjects', onChanged: (_) {})));
      expect(find.text('Pick subjects'), findsOneWidget);
    });
  });
}
