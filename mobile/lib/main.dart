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
      home = Scaffold(body: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
        ClipRRect(borderRadius: BorderRadius.circular(36), child: Image.asset('assets/logo.png', width: 160, height: 160)),
        const SizedBox(height: 18),
        const Text('ನಮ್ಮ ರೈತರ ಮಾರುಕಟ್ಟೆ', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: Color(0xFF2E7D32))),
        const SizedBox(height: 18),
        const CircularProgressIndicator(),
      ])));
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
      title: 'Namma Raithara Marukatte',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.theme,
      // A language change rebuilds every screen with the new words.
      home: KeyedSubtree(key: ValueKey('${s.lang}-${s.user?.id}-${s.chosenRole}-${s.user?.needsProfile}'), child: home),
    );
  }
}
