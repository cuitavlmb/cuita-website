import 'dart:async';

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/models.dart';
import '../config.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/built_by.dart';
import '../widgets/common.dart';
import '../state/staff_state.dart';
import 'login_screen.dart';
import 'staff/staff_login_screen.dart';

/// The website landing page, as a mobile screen: hero carousel, stats, about,
/// leadership, institutions, why choose us, contact — then "Parent Login".
class SchoolDetailsScreen extends StatefulWidget {
  const SchoolDetailsScreen({super.key});
  @override
  State<SchoolDetailsScreen> createState() => _SchoolDetailsScreenState();
}

class _SchoolDetailsScreenState extends State<SchoolDetailsScreen> {
  Future<SchoolContent>? _future;
  final _loginPage = PageController();
  int _loginIndex = 0;

  @override
  void initState() {
    super.initState();
    _future = context.read<AppState>().loadSchool();
  }

  @override
  void dispose() {
    _loginPage.dispose();
    super.dispose();
  }

  void _reload() => setState(() => _future = context.read<AppState>().loadSchool(force: true));

  void _openLogin() => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const LoginScreen()));

  // Second page of the bottom bar: a popup with the four school logins.
  void _openSchoolLogins() => showModalBottomSheet<void>(
        context: context,
        backgroundColor: Colors.white,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
        builder: (sheet) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Center(
                child: Container(
                    width: 40, height: 4, decoration: BoxDecoration(color: AppColors.gray300, borderRadius: BorderRadius.circular(99))),
              ),
              const SizedBox(height: 16),
              const Text('School Login',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: AppColors.gray800)),
              const SizedBox(height: 4),
              const Text('Choose how you sign in',
                  textAlign: TextAlign.center, style: TextStyle(color: AppColors.gray500, fontSize: 13)),
              const SizedBox(height: 14),
              for (final r in StaffRole.values)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Material(
                    color: AppColors.teal50,
                    borderRadius: BorderRadius.circular(16),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(16),
                      onTap: () {
                        Navigator.of(sheet).pop();
                        Navigator.of(context).push(MaterialPageRoute(builder: (_) => StaffLoginScreen(role: r)));
                      },
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Row(children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(color: AppColors.teal500, borderRadius: BorderRadius.circular(12)),
                            child: Icon(r.icon, color: Colors.white, size: 22),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(r.title, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.gray800)),
                              Text(r.subtitle, style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                            ]),
                          ),
                          const Icon(LucideIcons.chevronRight, size: 18, color: AppColors.gray400),
                        ]),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: FutureBuilder<SchoolContent>(
        future: _future,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) {
            return const Center(child: LoadingView('Loading school details…'));
          }
          if (snap.hasError) {
            return SafeArea(child: Center(child: ErrorRetry(error: snap.error!, onRetry: _reload)));
          }
          final s = snap.data!;
          return RefreshIndicator(
            color: AppColors.teal500,
            onRefresh: () async => _reload(),
            child: CustomScrollView(slivers: [
              SliverToBoxAdapter(child: _Header(school: s)),
              SliverToBoxAdapter(child: _HeroCarousel(school: s)),
              if (s.stats.isNotEmpty) SliverToBoxAdapter(child: _Stats(stats: s.stats)),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                sliver: SliverList.list(children: [
                  if (s.aboutText.isNotEmpty) ...[
                    _SectionHeading(s.aboutTitle.isEmpty ? 'About Our School' : s.aboutTitle),
                    AppCard(child: Text(s.aboutText, style: const TextStyle(color: AppColors.gray600, height: 1.6))),
                    const SizedBox(height: 28),
                  ],
                  if (s.leadership.isNotEmpty) ...[
                    _SectionHeading(s.leadershipTitle, subtitle: s.leadershipSubtitle),
                    for (final m in s.leadership) _LeaderCard(m),
                    const SizedBox(height: 16),
                  ],
                  if (s.institutions.isNotEmpty) ...[
                    _SectionHeading(s.institutionsTitle, subtitle: s.institutionsSubtitle),
                    for (final i in s.institutions) _InstitutionCard(i),
                    const SizedBox(height: 16),
                  ],
                  if (s.whyChooseUs.isNotEmpty) ...[
                    _SectionHeading(s.whyChooseUsTitle, subtitle: s.whyChooseUsSubtitle),
                    _WhyChooseUs(items: s.whyChooseUs),
                    const SizedBox(height: 28),
                  ],
                  _SectionHeading(s.contactTitle.isEmpty ? 'Contact Us' : s.contactTitle, subtitle: s.contactSubtitle),
                  _ContactCard(contact: s.contact),
                  const SizedBox(height: 24),
                ]),
              ),
              SliverToBoxAdapter(child: _Footer(school: s)),
            ]),
          );
        },
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            SizedBox(
              height: 56,
              child: PageView(
                controller: _loginPage,
                onPageChanged: (i) => setState(() => _loginIndex = i),
                children: [
                  ElevatedButton.icon(
                    onPressed: _openLogin,
                    icon: const Icon(LucideIcons.user, size: 20),
                    label: const Text('Parent Login'),
                  ),
                  ElevatedButton.icon(
                    onPressed: _openSchoolLogins,
                    style: ElevatedButton.styleFrom(backgroundColor: AppColors.navy),
                    icon: const Icon(LucideIcons.school, size: 20),
                    label: const Text('School Login'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (var i = 0; i < 2; i++)
                AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  height: 6,
                  width: i == _loginIndex ? 20 : 6,
                  decoration: BoxDecoration(
                    color: i == _loginIndex ? AppColors.teal500 : AppColors.gray300,
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
            ]),
          ]),
        ),
      ),
    );
  }
}

Future<void> _launch(String url) async {
  final uri = Uri.parse(url);
  try {
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  } catch (_) {}
}

class _Header extends StatelessWidget {
  final SchoolContent school;
  const _Header({required this.school});

  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
          color: AppColors.navy,
          border: Border(bottom: BorderSide(color: AppColors.teal500, width: 4)),
        ),
        padding: EdgeInsets.fromLTRB(16, MediaQuery.of(context).padding.top + 12, 12, 14),
        child: Row(children: [
          SchoolLogo(logo: school.logo, size: 52, ring: AppColors.teal500),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text((school.schoolName.isEmpty ? AppConfig.fallbackSchoolName : school.schoolName).toUpperCase(),
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 13, height: 1.25)),
              if (school.tagline.isNotEmpty)
                Text(school.tagline, style: const TextStyle(color: AppColors.teal300, fontSize: 11)),
              if (school.establishedYear.isNotEmpty)
                Text('Estd. ${school.establishedYear}', style: const TextStyle(color: Colors.white60, fontSize: 10)),
            ]),
          ),
        ]),
      );
}

class _HeroCarousel extends StatefulWidget {
  final SchoolContent school;
  const _HeroCarousel({required this.school});
  @override
  State<_HeroCarousel> createState() => _HeroCarouselState();
}

class _HeroCarouselState extends State<_HeroCarousel> {
  final _page = PageController();
  int _index = 0;
  Timer? _timer;

  List<String> get _photos =>
      widget.school.photos.isNotEmpty ? widget.school.photos : ['/images/hero-1.png', '/images/hero-2.png'];

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (_photos.length < 2 || !_page.hasClients) return;
      _page.animateToPage((_index + 1) % _photos.length,
          duration: const Duration(milliseconds: 500), curve: Curves.easeInOut);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final photos = _photos;
    final captions = widget.school.heroCaptions;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(20),
        child: SizedBox(
          height: 240,
          child: Stack(children: [
            PageView.builder(
              controller: _page,
              itemCount: photos.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (_, i) => Stack(fit: StackFit.expand, children: [
                NetImage(photos[i]),
                const DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.bottomCenter,
                      end: Alignment.center,
                      colors: [Color(0xCC000000), Colors.transparent],
                    ),
                  ),
                ),
                if (i < captions.length && captions[i].isNotEmpty)
                  Positioned(
                    left: 16,
                    right: 16,
                    bottom: 30,
                    child: Text(captions[i],
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18)),
                  ),
              ]),
            ),
            Positioned(
              right: 12,
              top: 12,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: Colors.black45, borderRadius: BorderRadius.circular(99)),
                child: Text('${_index + 1} / ${photos.length}', style: const TextStyle(color: Colors.white, fontSize: 11)),
              ),
            ),
            Positioned(
              bottom: 10,
              left: 0,
              right: 0,
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                for (var i = 0; i < photos.length; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 250),
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    height: 6,
                    width: i == _index ? 20 : 6,
                    decoration: BoxDecoration(
                      color: i == _index ? AppColors.teal400 : Colors.white54,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class _Stats extends StatelessWidget {
  final List<Map<String, dynamic>> stats;
  const _Stats({required this.stats});
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.fromLTRB(16, 16, 16, 0),
        padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 8),
        decoration: BoxDecoration(color: AppColors.navy, borderRadius: BorderRadius.circular(16)),
        child: Wrap(
          alignment: WrapAlignment.spaceAround,
          runSpacing: 14,
          children: [
            for (final s in stats)
              SizedBox(
                width: 140,
                child: Column(children: [
                  Text('${s['value'] ?? ''}',
                      style: const TextStyle(color: AppColors.teal400, fontSize: 24, fontWeight: FontWeight.w900)),
                  const SizedBox(height: 2),
                  Text('${s['label'] ?? ''}',
                      textAlign: TextAlign.center, style: const TextStyle(color: Colors.white70, fontSize: 12)),
                ]),
              ),
          ],
        ),
      );
}

class _SectionHeading extends StatelessWidget {
  final String title;
  final String subtitle;
  const _SectionHeading(this.title, {this.subtitle = ''});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(children: [
          Text(title,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: AppColors.navy)),
          const SizedBox(height: 8),
          Container(width: 64, height: 4, color: AppColors.teal500),
          if (subtitle.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(subtitle, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.gray500, fontSize: 13)),
          ],
        ]),
      );
}

class _LeaderCard extends StatelessWidget {
  final Map<String, dynamic> m;
  const _LeaderCard(this.m);
  @override
  Widget build(BuildContext context) {
    final phone = (m['phone'] ?? '').toString().trim();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: AppCard(
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          ClipOval(
            child: SizedBox(
              width: 64,
              height: 64,
              child: AnimatedPersonPlaceholder.isPlaceholder(m['photo'] as String?)
                  ? const AnimatedPersonPlaceholder(size: 64)
                  : NetImage(m['photo'] as String?, fallback: const AnimatedPersonPlaceholder(size: 64)),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${m['name'] ?? ''}', style: kHeading),
              Text('${m['title'] ?? ''}',
                  style: const TextStyle(color: AppColors.teal600, fontWeight: FontWeight.w600, fontSize: 13)),
              const SizedBox(height: 6),
              Text('${m['bio'] ?? ''}', style: const TextStyle(color: AppColors.gray600, fontSize: 13, height: 1.5)),
              if (phone.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: OutlinedButton.icon(
                    onPressed: () => _launch('tel:$phone'),
                    icon: const Icon(LucideIcons.phone, size: 16),
                    label: Text(phone),
                    style: OutlinedButton.styleFrom(foregroundColor: AppColors.teal600),
                  ),
                ),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _InstitutionCard extends StatelessWidget {
  final Map<String, dynamic> i;
  const _InstitutionCard(this.i);

  static const _styles = {
    'pre-nursery': (LucideIcons.baby, AppColors.pink100, AppColors.pink600),
    'primary': (LucideIcons.users, AppColors.green100, AppColors.green700),
    'kindergarten': (LucideIcons.graduationCap, AppColors.amber100, AppColors.amber600),
    'navodaya': (LucideIcons.trophy, AppColors.purple100, AppColors.purple600),
  };

  @override
  Widget build(BuildContext context) {
    final st = _styles[i['id']] ?? (LucideIcons.award, AppColors.gray100, AppColors.gray600);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: AppCard(
        borderColor: st.$2,
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(color: st.$2, borderRadius: BorderRadius.circular(14)),
            child: Icon(st.$1, color: st.$3, size: 26),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${i['title'] ?? ''}', style: kHeading),
              if ((i['ageRange'] ?? '').toString().isNotEmpty)
                Text('${i['ageRange']}', style: TextStyle(color: st.$3, fontWeight: FontWeight.w600, fontSize: 12)),
              const SizedBox(height: 6),
              Text('${i['description'] ?? ''}',
                  style: const TextStyle(color: AppColors.gray600, fontSize: 13, height: 1.5)),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _WhyChooseUs extends StatelessWidget {
  final List<Map<String, dynamic>> items;
  const _WhyChooseUs({required this.items});

  static const _icons = {
    'BookOpen': LucideIcons.bookOpen,
    'Users': LucideIcons.users,
    'Trophy': LucideIcons.trophy,
    'Bus': LucideIcons.bus,
    'Award': LucideIcons.award,
    'GraduationCap': LucideIcons.graduationCap,
    'Star': LucideIcons.star,
    'Heart': LucideIcons.heart,
    'Shield': LucideIcons.shield,
    'Music': LucideIcons.music,
  };

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        final w = (c.maxWidth - 12) / 2;
        return Wrap(spacing: 12, runSpacing: 12, children: [
          for (final it in items)
            SizedBox(
              width: w,
              child: AppCard(
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(color: AppColors.teal50, borderRadius: BorderRadius.circular(12)),
                    child: Icon(_icons[it['icon']] ?? LucideIcons.star, color: AppColors.teal600),
                  ),
                  const SizedBox(height: 10),
                  Text('${it['title'] ?? ''}', style: kHeading.copyWith(fontSize: 14)),
                  const SizedBox(height: 4),
                  Text('${it['description'] ?? ''}',
                      style: const TextStyle(color: AppColors.gray600, fontSize: 12, height: 1.45)),
                ]),
              ),
            ),
        ]);
      });
}

class _ContactCard extends StatelessWidget {
  final Map<String, dynamic> contact;
  const _ContactCard({required this.contact});

  @override
  Widget build(BuildContext context) {
    final phones = '${contact['phone'] ?? ''}'.split(',').map((p) => p.trim()).where((p) => p.isNotEmpty).toList();
    final emails = ((contact['emails'] as List?) ?? []).map((e) => '$e').where((e) => e.isNotEmpty).toList();
    Widget row(IconData icon, String title, List<Widget> body) => Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(color: Colors.white10, borderRadius: BorderRadius.circular(10)),
              child: Icon(icon, color: AppColors.teal400, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                const SizedBox(height: 2),
                ...body,
              ]),
            ),
          ]),
        );
    Widget link(String text, String url) => InkWell(
          onTap: () => _launch(url),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: Text(text, style: const TextStyle(color: AppColors.teal300, fontSize: 13)),
          ),
        );
    const body = TextStyle(color: Colors.white70, fontSize: 13, height: 1.5);
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(color: AppColors.navy, borderRadius: BorderRadius.circular(16)),
      child: Column(children: [
        if ('${contact['address'] ?? ''}'.isNotEmpty)
          row(LucideIcons.mapPin, 'Address', [Text('${contact['address']}', style: body)]),
        if (phones.isNotEmpty) row(LucideIcons.phone, 'Phone', [for (final p in phones) link(p, 'tel:$p')]),
        if (emails.isNotEmpty) row(LucideIcons.mail, 'Email', [for (final e in emails) link(e, 'mailto:$e')]),
        if ('${contact['hours'] ?? ''}'.isNotEmpty)
          row(LucideIcons.clock, 'Office Hours', [Text('${contact['hours']}', style: body)]),
      ]),
    );
  }
}

class _Footer extends StatelessWidget {
  final SchoolContent school;
  const _Footer({required this.school});
  @override
  Widget build(BuildContext context) {
    final copyright = '${school.contact['copyright'] ?? ''}';
    final tagline = '${school.contact['footerTagline'] ?? ''}';
    return Container(
      color: AppColors.darkest,
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
      child: Column(children: [
        SchoolLogo(logo: school.logo, size: 48),
        const SizedBox(height: 10),
        Text(school.schoolName.isEmpty ? AppConfig.fallbackSchoolName : school.schoolName,
            textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
        if (tagline.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(tagline, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white54, fontSize: 12)),
        ],
        const SizedBox(height: 20),
        const Text('DESIGNED & BUILT BY',
            style: TextStyle(color: AppColors.teal300, fontSize: 14, letterSpacing: 2.5, fontWeight: FontWeight.w800)),
        const SizedBox(height: 12),
        const BuiltByCompany(),
        if (copyright.isNotEmpty) ...[
          const SizedBox(height: 18),
          Text(copyright, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white38, fontSize: 10)),
        ],
      ]),
    );
  }
}

