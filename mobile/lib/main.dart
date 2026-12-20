import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import 'screens/auth_screens.dart';
import 'screens/home_shell.dart';
import 'services/push.dart';
import 'state/app_state.dart';
import 'theme.dart';

final navigatorKey = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  await PushService.instance.init();
  final state = AppState();
  runApp(ChangeNotifierProvider.value(value: state, child: const RaithaApp()));
  state.init();
}

class RaithaApp extends StatelessWidget {
  const RaithaApp({super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    Widget home;
    if (!s.ready) {
      home = const Scaffold(body: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text('🌾', style: TextStyle(fontSize: 80)), SizedBox(height: 16), CircularProgressIndicator()])));
    } else if (!s.loggedIn) {
      home = s.chosenRole == null ? const WelcomeScreen() : const LoginScreen();
      // logged out (or the login expired) while a screen like a chat was open: close it, show login
      WidgetsBinding.instance.addPostFrameCallback((_) => navigatorKey.currentState?.popUntil((r) => r.isFirst));
    } else if (s.user!.needsProfile) {
      home = const CompleteProfileScreen();
    } else {
      home = const HomeShell();
    }
    return MaterialApp(
      navigatorKey: navigatorKey,
      title: 'Raitha Santhe',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.theme,
      // A language change rebuilds every screen with the new words.
      home: KeyedSubtree(key: ValueKey('${s.lang}-${s.user?.id}-${s.chosenRole}-${s.user?.needsProfile}'), child: home),
    );
  }
}
