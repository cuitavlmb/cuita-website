import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../config.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';

/// First-launch welcome: logo, school name, tagline, photo slider, "Get Started".
class GetStartedScreen extends StatefulWidget {
  const GetStartedScreen({super.key});
  @override
  State<GetStartedScreen> createState() => _GetStartedScreenState();
}

class _GetStartedScreenState extends State<GetStartedScreen> {
  final _page = PageController();
  int _index = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    context.read<AppState>().loadSchool().catchError((_) => SchoolContent({}));
    _timer = Timer.periodic(const Duration(seconds: 4), (_) {
      final n = _photos.length;
      if (n < 2 || !_page.hasClients) return;
      _page.animateToPage((_index + 1) % n, duration: const Duration(milliseconds: 500), curve: Curves.easeInOut);
    });
  }

  List<String> get _photos {
    final p = context.read<AppState>().school?.photos ?? [];
    return p.isNotEmpty ? p : ['/images/hero-1.png', '/images/hero-2.png', '/images/hero-3.png'];
  }

  @override
  void dispose() {
    _timer?.cancel();
    _page.dispose();
    super.dispose();
  }

  // Don't navigate here: the root widget swaps to SchoolDetailsScreen once the
  // flag flips. Replacing the root route would break "pop to root" after login.
  Future<void> _start() => context.read<AppState>().markGetStartedSeen();

  @override
  Widget build(BuildContext context) {
    final school = context.watch<AppState>().school;
    final photos = _photos;
    final name = (school?.schoolName.isNotEmpty ?? false) ? school!.schoolName : AppConfig.fallbackSchoolName;
    final tagline = (school?.tagline.isNotEmpty ?? false) ? school!.tagline : 'Education is Key to Progress';

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: AppGradients.login),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 20),
            child: Column(children: [
              SchoolLogo(logo: school?.logo, size: 96, ring: AppColors.teal500),
              const SizedBox(height: 18),
              Text(name.toUpperCase(),
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900, height: 1.3)),
              const SizedBox(height: 6),
              Text(tagline, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.teal300, fontSize: 14)),
              const SizedBox(height: 24),
              Expanded(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(20),
                  child: PageView.builder(
                    controller: _page,
                    itemCount: photos.length,
                    onPageChanged: (i) => setState(() => _index = i),
                    itemBuilder: (_, i) => NetImage(photos[i]),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                for (var i = 0; i < photos.length; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 250),
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    height: 8,
                    width: i == _index ? 24 : 8,
                    decoration: BoxDecoration(
                      color: i == _index ? AppColors.teal500 : Colors.white24,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
              ]),
              const SizedBox(height: 20),
              const Text('Parent Portal',
                  style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
              const SizedBox(height: 6),
              const Text("Track your child's attendance, fees, marks, transport and more.",
                  textAlign: TextAlign.center, style: TextStyle(color: Colors.white70, fontSize: 14)),
              const SizedBox(height: 22),
              ElevatedButton(
                onPressed: _start,
                child: const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text('Get Started'),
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
