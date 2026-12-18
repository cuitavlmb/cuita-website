import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:provider/provider.dart';

import 'notifications/notifications_screen.dart';
import 'notifications/push_service.dart';
import 'config/school_config.dart';
import 'portals/portal_kit.dart' show portalGoto;
import 'screens/dashboard/dashboard_shell.dart';
import 'screens/built_by_screen.dart';
import 'screens/get_started_screen.dart';
import 'screens/school_details_screen.dart';
import 'screens/select_child_screen.dart';
import 'screens/staff/staff_shell.dart';
import 'state/staff_state.dart';
import 'state/app_state.dart';
import 'theme/app_theme.dart';
import 'widgets/common.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('en_IN');
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  await SchoolConfig.restore();   // the remembered school values, applied before the first screen
  final app = AppState();
  final staff = StaffState();
  PushService.instance.onOpen = (data) {
    // a staff member (teacher, accountant, super admin) has no parent login: open the section the notification is about
    if (staff.isLoggedIn) {
      final link = '${data['link'] ?? ''}';
      if (link.isNotEmpty) portalGoto.value = link;
      return;
    }
    navigatorKey.currentState?.push(MaterialPageRoute(builder: (_) => const NotificationsScreen()));
  };
  runApp(MultiProvider(
    providers: [
      ChangeNotifierProvider.value(value: app),
      ChangeNotifierProvider.value(value: staff),
    ],
    child: const ParentApp(),
  ));
  app.init();
  staff.init();
  // Firebase and the notification channel are set up after the first screen is on its way (never waited for)
  unawaited(PushService.instance.init());
}

final navigatorKey = GlobalKey<NavigatorState>();

class ParentApp extends StatelessWidget {
  const ParentApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: SchoolConfig.appName,
        debugShowCheckedModeBanner: false,
        navigatorKey: navigatorKey,
        theme: buildAppTheme(),
        // Android draws the app behind the navigation bar: keep everything above it
        builder: (context, child) => SafeArea(top: false, left: false, right: false, child: child ?? const SizedBox()),
        home: const _Root(),
      );
}

/// Picks the screen from session state:
/// first launch → Get Started → School Details → Login;
/// logged out → School Details; logged in → child picker (siblings) or dashboard.
class _Root extends StatefulWidget {
  const _Root();
  @override
  State<_Root> createState() => _RootState();
}

class _RootState extends State<_Root> {
  int _epoch = 0;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppState>();
    final staff = context.watch<StaffState>();

    // Logged out (or token expired) while deeper screens were open → back to root.
    final epochNow = app.sessionEpoch * 1000 + staff.epoch;
    if (epochNow != _epoch) {
      _epoch = epochNow;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        navigatorKey.currentState?.popUntil((r) => r.isFirst);
      });
    }

    if (!app.initialized || !staff.initialized) return const _Splash();
    if (staff.isLoggedIn) return const StaffShell();
    if (!app.isLoggedIn) {
      if (!app.seenGetStarted) return const GetStartedScreen();
      if (!app.seenBuiltBy) return const BuiltByScreen();
      return const SchoolDetailsScreen();
    }
    if (app.selectedChild == null) return const SelectChildScreen();
    return const DashboardShell();
  }
}

class _Splash extends StatelessWidget {
  const _Splash();
  @override
  Widget build(BuildContext context) => const Scaffold(
        body: DecoratedBox(
          decoration: BoxDecoration(gradient: AppGradients.login),
          child: Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              SchoolLogo(logo: null, size: 96),
              SizedBox(height: 18),
              Text('Parent Portal', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
              SizedBox(height: 20),
              SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2.5, color: AppColors.teal400)),
            ]),
          ),
        ),
      );
}
