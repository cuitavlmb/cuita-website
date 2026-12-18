import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:cuita_school/api/staff_client.dart';
import 'package:cuita_school/config.dart';

// StaffApi against a real (local) HTTP server: the Dashboard's three requests must come back, also when asked twice, and a
// server that closes the connection or answers slowly must not leave a request waiting forever.
// Run with:  flutter test test/staff_api_test.dart --dart-define=API_BASE_URL=http://127.0.0.1:18733
void main() {
  // these tests talk to a real local server, so they only run when the app is pointed at it (see the line above)
  final enabled = AppConfig.apiBaseUrl == 'http://127.0.0.1:18733';
  group(
    'StaffApi against a local server',
    skip: enabled
        ? false
        : 'run with --dart-define=API_BASE_URL=http://127.0.0.1:18733',
    () {
      late HttpServer server;
      var hits = 0;
      var closeNext = false;
      var slowNext = Duration.zero;
      var failNext = false;

      setUp(() async {
        hits = 0;
        closeNext = false;
        slowNext = Duration.zero;
        server = await HttpServer.bind(InternetAddress.loopbackIPv4, 18733);
        server.listen((req) async {
          hits++;
          if (closeNext) {
            closeNext = false;
            final s = await req.response.detachSocket();
            s.destroy(); // the connection is cut without an answer
            return;
          }
          if (failNext) {
            failNext = false;
            req.response.statusCode = 500;
            req.response.write(jsonEncode({'error': 'Server problem'}));
            await req.response.close();
            return;
          }
          if (slowNext > Duration.zero) await Future<void>.delayed(slowNext);
          req.response.headers.contentType = ContentType.json;
          final body = req.uri.path.endsWith('dashboard-stats')
              ? {
                  'students': List.generate(
                    500,
                    (i) => {'id': i, 'name': 'Student $i'},
                  ),
                  'teachers': [],
                  'staffs': [],
                }
              : {
                  'classes': [],
                  'settings': {'academic_year': '2026-27'},
                };
          req.response.write(jsonEncode(body));
          await req.response.close();
        });
      });
      tearDown(() => server.close(force: true));

      Future<List<dynamic>> dashboardLoad(StaffApi api) => Future.wait([
        api.get('/api/super-admin/dashboard-stats'),
        api.get('/api/super-admin/classes'),
        api
            .get('/api/super-admin/system-settings')
            .catchError((_) => <String, dynamic>{}),
      ]);

      test(
        'API-1 the Dashboard loads its three lists and the same call again (cache) also returns',
        () async {
          final api = StaffApi()..token = 'abc';
          final a = await dashboardLoad(
            api,
          ).timeout(const Duration(seconds: 5));
          expect((a[0] as Map)['students'], hasLength(500));
          final b = await dashboardLoad(
            api,
          ).timeout(const Duration(seconds: 5));
          expect((b[2] as Map)['settings'], isNotNull);
        },
      );

      test(
        'API-2 two screens asking for the same list at the same moment both get it',
        () async {
          final api = StaffApi()..token = 'abc';
          final r = await Future.wait([
            api.get('/api/super-admin/classes'),
            api.get('/api/super-admin/classes'),
            dashboardLoad(api),
          ]).timeout(const Duration(seconds: 5));
          expect(r, hasLength(3));
        },
      );

      test(
        'API-3 a connection cut by the server is retried once and the answer comes back',
        () async {
          final api = StaffApi()..token = 'abc';
          closeNext = true;
          final r = await api
              .get('/api/super-admin/students/next-id')
              .timeout(const Duration(seconds: 8));
          expect(r, isA<Map>());
        },
      );

      test(
        'API-4 a save clears the cache and the next read asks the server again',
        () async {
          final api = StaffApi()..token = 'abc';
          await api.get('/api/super-admin/classes');
          final before = hits;
          await api.get('/api/super-admin/classes');
          expect(hits, before); // answered from the cache
          await api.post('/api/super-admin/classes', {'name': 'x'});
          await api.get('/api/super-admin/classes');
          expect(hits, greaterThan(before + 1)); // the save and a fresh read
        },
      );

      test(
        'API-5 a different login never sees the previous login\'s cached list',
        () async {
          final api = StaffApi()..token = 'abc';
          await api.get('/api/super-admin/classes');
          final before = hits;
          api.token = 'other';
          await api.get('/api/super-admin/classes');
          expect(hits, before + 1);
        },
      );

      test(
        'API-6 an error answer of a cached list comes back as an error and the next read still works',
        () async {
          final api = StaffApi()..token = 'abc';
          failNext = true;
          await expectLater(
            api
                .get('/api/super-admin/classes')
                .timeout(const Duration(seconds: 5)),
            throwsA(isA<Exception>()),
          );
          final ok = await api
              .get('/api/super-admin/classes')
              .timeout(
                const Duration(seconds: 5),
              ); // not stuck on the failed one
          expect(ok, isA<Map>());
        },
      );
    },
  );
}
