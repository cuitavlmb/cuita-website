import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../l10n.dart';
import '../services/location.dart';
import '../services/push.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Language switch shown on the first screens.
class LangSwitch extends StatelessWidget {
  const LangSwitch({super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    return SegmentedButton<String>(
      segments: const [ButtonSegment(value: 'kn', label: Text('ಕನ್ನಡ', style: TextStyle(fontSize: 17))), ButtonSegment(value: 'en', label: Text('English', style: TextStyle(fontSize: 17)))],
      selected: {s.lang}, showSelectedIcon: false, onSelectionChanged: (v) => s.setLang(v.first));
  }
}

/// First screen: two big picture cards, "I am a Farmer" / "I am a Buyer".
class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.read<AppState>();
    Widget card(String role, String emoji, String title, String sub, Color color) => Card(
      color: color, clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: () => s.chooseRole(role), child: Padding(padding: const EdgeInsets.all(22), child: Row(children: [
        Text(emoji, style: const TextStyle(fontSize: 64)),
        const SizedBox(width: 18),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          Text(sub, style: const TextStyle(fontSize: 16, color: Colors.black87)),
        ])),
        const Icon(Icons.arrow_forward_ios, size: 28),
      ]))));
    return Scaffold(body: SafeArea(child: ListView(padding: const EdgeInsets.all(20), children: [
      const Align(alignment: Alignment.centerRight, child: LangSwitch()),
      const SizedBox(height: 20),
      Center(child: ClipRRect(borderRadius: BorderRadius.circular(34), child: Image.asset('assets/logo.png', width: 150, height: 150))),
      const SizedBox(height: 12),
      Center(child: Text(context.tr('app_name'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w900, color: AppTheme.green))),
      const SizedBox(height: 6),
      Center(child: Text(context.tr('tagline'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, color: Colors.black54))),
      const SizedBox(height: 36),
      card('farmer', '👨‍🌾', context.tr('i_am_farmer'), context.tr('i_am_farmer_sub'), const Color(0xFFE8F5E9)),
      const SizedBox(height: 18),
      card('buyer', '🛒', context.tr('i_am_buyer'), context.tr('i_am_buyer_sub'), const Color(0xFFFFF3E0)),
    ])));
  }
}

/// Header with the chosen role and a way back to the role cards.
class _RoleHeader extends StatelessWidget {
  const _RoleHeader();
  @override
  Widget build(BuildContext context) {
    final s = context.read<AppState>();
    final farmer = s.chosenRole == 'farmer';
    return Row(children: [
      IconButton(icon: const Icon(Icons.arrow_back, size: 28), onPressed: s.clearRole),
      Text(farmer ? '👨‍🌾' : '🛒', style: const TextStyle(fontSize: 34)),
      const SizedBox(width: 8),
      Expanded(child: Text(context.tr(farmer ? 'i_am_farmer' : 'i_am_buyer'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold))),
      const LangSwitch(),
    ]);
  }
}

class _GoogleButton extends StatefulWidget {
  const _GoogleButton();
  @override
  State<_GoogleButton> createState() => _GoogleButtonState();
}

class _GoogleButtonState extends State<_GoogleButton> {
  bool busy = false;
  Future<void> _go() async {
    setState(() => busy = true);
    try {
      final r = await PushService.instance.googleSignIn();
      if (r != null && mounted) await context.read<AppState>().loginWithGoogle(r.$1, r.$2);
    } catch (e) {
      if (mounted) snack(context, e is ApiException ? e.message : '$e'.replaceFirst('Exception: ', ''), error: true);
    } finally { if (mounted) setState(() => busy = false); }
  }
  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
      onPressed: busy ? null : _go,
      icon: busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('G', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: Colors.blue)),
      label: Text(context.tr('continue_google')),
      style: OutlinedButton.styleFrom(foregroundColor: Colors.black87, side: const BorderSide(color: Colors.black26), minimumSize: const Size.fromHeight(58)));
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final phone = TextEditingController(), pass = TextEditingController();
  bool busy = false, hide = true;

  Future<void> _login() async {
    setState(() => busy = true);
    try { await context.read<AppState>().login(phone.text, pass.text); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
    finally { if (mounted) setState(() => busy = false); }
  }

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    return Scaffold(body: SafeArea(child: ListView(padding: const EdgeInsets.all(20), children: [
      const _RoleHeader(),
      const SizedBox(height: 28),
      Text(context.tr('login'), style: Theme.of(context).textTheme.titleLarge),
      const SizedBox(height: 16),
      if (s.googleSignIn) ...[const _GoogleButton(), const SizedBox(height: 14), Center(child: Text(context.tr('or'), style: const TextStyle(color: Colors.black54))), const SizedBox(height: 14)],
      TextField(controller: phone, keyboardType: TextInputType.phone, maxLength: 13, style: const TextStyle(fontSize: 22, letterSpacing: 1.5),
          decoration: InputDecoration(labelText: context.tr('phone'), prefixIcon: const Icon(Icons.phone_android), prefixText: '+91 ', counterText: '')),
      const SizedBox(height: 14),
      TextField(controller: pass, obscureText: hide, style: const TextStyle(fontSize: 20), onSubmitted: (_) => _login(),
          decoration: InputDecoration(labelText: context.tr('password'), prefixIcon: const Icon(Icons.lock), suffixIcon: IconButton(icon: Icon(hide ? Icons.visibility : Icons.visibility_off), onPressed: () => setState(() => hide = !hide)))),
      const SizedBox(height: 22),
      ElevatedButton(onPressed: busy ? null : _login, child: busy ? const CircularProgressIndicator(color: Colors.white) : Text(context.tr('login'))),
      const SizedBox(height: 18),
      TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SignupScreen())),
          child: Text(context.tr('no_account'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600))),
    ])));
  }
}

/// Place fields used by sign-up and the profile editor: district (required), taluk, village, GPS.
class PlaceFields extends StatefulWidget {
  final TextEditingController village, taluk;
  final String? district;
  final ValueChanged<String> onDistrict;
  final void Function(double lat, double lng) onGps;
  const PlaceFields({super.key, required this.village, required this.taluk, required this.district, required this.onDistrict, required this.onGps});
  @override
  State<PlaceFields> createState() => _PlaceFieldsState();
}

class _PlaceFieldsState extends State<PlaceFields> {
  bool locating = false, located = false;
  String? address;

  /// GPS → full address → fill district, taluk and village (the person can still change them).
  Future<void> _useLocation() async {
    final s = context.read<AppState>();
    setState(() => locating = true);
    final r = await findLocation();
    final p = r.position;
    if (!mounted) return;
    setState(() { locating = false; located = p != null; address = p == null ? null : r.label; });
    if (p == null) { snack(context, context.tr(locationProblemKey(r.problem)), error: true); return; }
    widget.onGps(p.latitude, p.longitude);
    if (s.districts.isEmpty) await s.loadMeta();
    if (!mounted) return;
    final a = r.address;
    // district: by the name in the address, else the nearest district centre
    if (s.districts.isNotEmpty) {
      final byName = a?.district == null ? null : s.districts.where((d) => d.matches(a!.district!)).firstOrNull;
      final near = [...s.districts]..sort((x, y) => ((x.lat - p.latitude).abs() + (x.lng - p.longitude).abs()).compareTo((y.lat - p.latitude).abs() + (y.lng - p.longitude).abs()));
      widget.onDistrict((byName ?? near.first).key);
    }
    if (a != null) {
      if (a.town != null && a.town != a.village) widget.taluk.text = a.town!;
      if (a.village != null) widget.village.text = a.village!;
    }
    snack(context, context.tr('location_saved'));
  }

  @override
  Widget build(BuildContext context) {
    final s = context.read<AppState>();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      // first: one tap fills everything below
      OutlinedButton.icon(
        onPressed: locating ? null : _useLocation,
        icon: locating ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : Icon(located ? Icons.check_circle : Icons.my_location),
        label: Text(context.tr(located ? 'location_saved' : 'use_location')),
      ),
      if (address != null) Container(
        margin: const EdgeInsets.only(top: 8), padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: AppTheme.greenLight, borderRadius: BorderRadius.circular(12)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('📍', style: TextStyle(fontSize: 20)), const SizedBox(width: 8),
          Expanded(child: Text(address!, style: const TextStyle(fontSize: 16))),
        ])),
      const SizedBox(height: 14),
      InkWell(onTap: () async { final d = await pickDistrict(context); if (d != null) widget.onDistrict(d); }, child: InputDecorator(
          decoration: InputDecoration(labelText: context.tr('district'), prefixIcon: const Icon(Icons.map), suffixIcon: const Icon(Icons.arrow_drop_down, size: 32)),
          child: Text(widget.district == null ? context.tr('choose_district') : s.districtName(widget.district), style: TextStyle(fontSize: 19, color: widget.district == null ? Colors.black45 : Colors.black)))),
      const SizedBox(height: 14),
      TextField(controller: widget.taluk, textCapitalization: TextCapitalization.words, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('taluk'), prefixIcon: const Icon(Icons.location_city))),
      const SizedBox(height: 14),
      TextField(controller: widget.village, textCapitalization: TextCapitalization.words, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('village'), prefixIcon: const Icon(Icons.home))),
    ]);
  }
}

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});
  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final name = TextEditingController(), phone = TextEditingController(), pass = TextEditingController(), village = TextEditingController(), taluk = TextEditingController();
  String? district;
  double? lat, lng;
  bool busy = false;

  Future<void> _submit() async {
    if (name.text.trim().isEmpty) { snack(context, context.tr('name'), error: true); return; }
    if (district == null) { snack(context, context.tr('choose_district'), error: true); return; }
    setState(() => busy = true);
    try {
      await context.read<AppState>().signup({'name': name.text, 'phone': phone.text, 'password': pass.text, 'village': village.text, 'taluk': taluk.text, 'district': district, 'lat': lat, 'lng': lng});
      if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    } on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
    finally { if (mounted) setState(() => busy = false); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('signup'))),
    body: SafeArea(child: ListView(padding: const EdgeInsets.all(20), children: [
      TextField(controller: name, textCapitalization: TextCapitalization.words, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('name'), prefixIcon: const Icon(Icons.person))),
      const SizedBox(height: 14),
      TextField(controller: phone, keyboardType: TextInputType.phone, maxLength: 13, style: const TextStyle(fontSize: 21, letterSpacing: 1.5),
          decoration: InputDecoration(labelText: context.tr('phone'), prefixIcon: const Icon(Icons.phone_android), prefixText: '+91 ', counterText: '')),
      const SizedBox(height: 14),
      TextField(controller: pass, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('password'), helperText: context.tr('password_hint'), prefixIcon: const Icon(Icons.lock))),
      const SizedBox(height: 14),
      PlaceFields(village: village, taluk: taluk, district: district, onDistrict: (d) => setState(() => district = d), onGps: (a, b) { lat = a; lng = b; }),
      const SizedBox(height: 24),
      ElevatedButton(onPressed: busy ? null : _submit, child: busy ? const CircularProgressIndicator(color: Colors.white) : Text(context.tr('signup'))),
      TextButton(onPressed: () => Navigator.pop(context), child: Text(context.tr('have_account'), style: const TextStyle(fontSize: 17))),
    ])),
  );
}

/// After a Google sign-in (or an old account without them): phone and district are required before using the app.
class CompleteProfileScreen extends StatefulWidget {
  const CompleteProfileScreen({super.key});
  @override
  State<CompleteProfileScreen> createState() => _CompleteProfileScreenState();
}

class _CompleteProfileScreenState extends State<CompleteProfileScreen> {
  late final AppState s = context.read<AppState>();
  late final name = TextEditingController(text: s.user?.name), phone = TextEditingController(text: s.user?.phone), village = TextEditingController(text: s.user?.village), taluk = TextEditingController(text: s.user?.taluk);
  late String? district = s.user?.district;
  double? lat, lng;
  bool busy = false;

  Future<void> _save() async {
    if (district == null) { snack(context, context.tr('choose_district'), error: true); return; }
    setState(() => busy = true);
    try { await s.updateProfile({'name': name.text, 'phone': phone.text, 'village': village.text, 'taluk': taluk.text, 'district': district, if (lat != null) 'lat': lat, if (lng != null) 'lng': lng}); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
    finally { if (mounted) setState(() => busy = false); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('complete_profile')), actions: [IconButton(icon: const Icon(Icons.logout), onPressed: () => s.logout())]),
    body: SafeArea(child: ListView(padding: const EdgeInsets.all(20), children: [
      Text(context.tr('complete_profile_sub'), style: const TextStyle(fontSize: 17)),
      const SizedBox(height: 16),
      TextField(controller: name, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('name'), prefixIcon: const Icon(Icons.person))),
      const SizedBox(height: 14),
      TextField(controller: phone, keyboardType: TextInputType.phone, maxLength: 13, style: const TextStyle(fontSize: 21, letterSpacing: 1.5),
          decoration: InputDecoration(labelText: context.tr('phone'), prefixIcon: const Icon(Icons.phone_android), prefixText: '+91 ', counterText: '')),
      const SizedBox(height: 14),
      PlaceFields(village: village, taluk: taluk, district: district, onDistrict: (d) => setState(() => district = d), onGps: (a, b) { lat = a; lng = b; }),
      const SizedBox(height: 24),
      ElevatedButton(onPressed: busy ? null : _save, child: busy ? const CircularProgressIndicator(color: Colors.white) : Text(context.tr('save'))),
    ])),
  );
}
