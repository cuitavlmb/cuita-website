import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cuita_school/notifications/notification_check.dart';

void main() {
  test('Autostart steps by phone brand (older phones stop apps in the background)', () {
    expect(autostartSteps('Xiaomi'), contains('Autostart'));
    expect(autostartSteps('vivo'), contains('Background power consumption'));
    expect(autostartSteps('OPPO'), contains('Auto launch'));
    expect(autostartSteps('realme'), contains('Auto launch'));
    expect(autostartSteps('samsung'), contains('Unrestricted'));
    expect(autostartSteps('Google'), isNull);
  });

  testWidgets('Notifications check: not registered shows the fix; Send a test calls the server', (t) async {
    var tests = 0;
    await t.pumpWidget(MaterialApp(
      home: NotificationCheckScreen(
        api: NotificationCheckApi(isRegistered: (_) async => false, sendTest: () async => tests++),
        probe: NotificationProbe(alertsEnabled: () async => true, token: () => null, manufacturer: () async => 'Google', firebaseReady: () => false, lastError: () => null),
      ),
    ));
    await t.pumpAndSettle();
    expect(find.text('Notifications allowed'), findsOneWidget);
    expect(find.text('Registered with the school'), findsOneWidget);
    expect(find.text('Update Google Play services'), findsOneWidget);   // no token in a test: shown as not registered
    expect(find.text('Battery saver'), findsOneWidget);
    expect(find.textContaining('Google Play services is missing'), findsOneWidget);
    await t.tap(find.text('Send a test notification'));
    await t.pumpAndSettle();
    expect(tests, 1);
    expect(find.textContaining('Sent.'), findsOneWidget);
  });

  testWidgets('Notifications check: a server refusal is shown', (t) async {
    await t.pumpWidget(MaterialApp(
      home: NotificationCheckScreen(
        api: NotificationCheckApi(isRegistered: (_) async => false, sendTest: () async => throw Exception('This phone is not registered for notifications yet.')),
        probe: NotificationProbe(alertsEnabled: () async => true, token: () => null, manufacturer: () async => 'Google', firebaseReady: () => false, lastError: () => null),
      ),
    ));
    await t.pumpAndSettle();
    await t.tap(find.text('Send a test notification'));
    await t.pumpAndSettle();
    expect(find.textContaining('not registered'), findsWidgets);
  });
}
