import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/built_by.dart';
import '../widgets/common.dart';

/// Shown once after "Get Started": the company that designed and built the app. "Next" goes on to the school page.
class BuiltByScreen extends StatelessWidget {
  const BuiltByScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final school = context.watch<AppState>().school;
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: AppGradients.login),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 20),
            child: Column(children: [
              SchoolLogo(logo: school?.logo, size: 72, ring: AppColors.teal500),
              const Spacer(),
              const Text('DESIGNED & BUILT BY',
                  style: TextStyle(color: AppColors.teal300, fontSize: 17, letterSpacing: 3, fontWeight: FontWeight.w800)),
              const SizedBox(height: 28),
              const BuiltByCompany(large: true),
              const Spacer(),
              ElevatedButton(
                onPressed: () => context.read<AppState>().markBuiltBySeen(),
                child: const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text('Next'),
                  SizedBox(width: 8),
                  Icon(LucideIcons.arrowRight, size: 20),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
