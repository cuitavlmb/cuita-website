import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/api.dart';
import '../l10n.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'auth_screens.dart';
import 'buy_screens.dart';
import 'insights_screen.dart';
import 'market_screens.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final u = s.user!;
    Widget tile(IconData icon, String label, VoidCallback onTap, {Widget? trailing, Color? color}) => Card(margin: const EdgeInsets.only(bottom: 10), child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        leading: Icon(icon, size: 30, color: color ?? AppTheme.green), title: Text(label, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: color)),
        trailing: trailing ?? const Icon(Icons.chevron_right, size: 28), onTap: onTap));
    void open(Widget w) => Navigator.push(context, MaterialPageRoute(builder: (_) => w));
    return ListView(padding: const EdgeInsets.all(14), children: [
      Card(color: AppTheme.greenLight, child: Padding(padding: const EdgeInsets.all(16), child: Row(children: [
        CircleAvatar(radius: 34, backgroundColor: Colors.white, child: Text(u.isFarmer ? '👨‍🌾' : '🛒', style: const TextStyle(fontSize: 36))),
        const SizedBox(width: 14),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Flexible(child: Text(u.name, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold))), if (u.verified) const Padding(padding: EdgeInsets.only(left: 6), child: VerifiedBadge())]),
          Text(context.tr(u.isFarmer ? 'farmer' : 'buyer'), style: const TextStyle(fontSize: 16, color: AppTheme.green, fontWeight: FontWeight.w600)),
          if (u.phone != null) Text('📞 ${u.phone}', style: const TextStyle(fontSize: 16)),
          if (u.email != null) Text('✉️ ${u.email}', style: const TextStyle(fontSize: 15)),
          Text('📍 ${[u.village, u.taluk, s.districtName(u.district)].where((x) => x != null && x.isNotEmpty).join(', ')}', style: const TextStyle(fontSize: 16)),
        ])),
      ]))),
      const SizedBox(height: 14),
      Card(margin: const EdgeInsets.only(bottom: 10), child: Padding(padding: const EdgeInsets.all(14), child: Row(children: [
        const Icon(Icons.translate, size: 30, color: AppTheme.green), const SizedBox(width: 16),
        Expanded(child: Text(context.tr('language'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600))),
        const LangSwitch(),
      ]))),
      tile(Icons.edit, context.tr('edit_profile'), () => open(const EditProfileScreen())),
      tile(Icons.insights, context.tr('analyze_plan'), () => open(const InsightsScreen())),
      if (!u.isFarmer) tile(Icons.bookmark, context.tr('saved'), () => open(const SavedScreen())),
      tile(Icons.notifications_active, context.tr('my_alerts'), () => open(const AlertsScreen())),
      tile(Icons.notifications, context.tr('notifications'), () => open(const NotificationsScreen()), trailing: s.unreadNotifications > 0 ? Badge(label: Text('${s.unreadNotifications}')) : null),
      tile(Icons.block, context.tr('blocked_people'), () => open(const BlockedScreen())),
      tile(Icons.help, context.tr('how_to_use'), () => showDialog(context: context, builder: (c) => AlertDialog(
          title: Text(context.tr('how_to_use')), content: SingleChildScrollView(child: Text(context.tr(u.isFarmer ? 'help_farmer' : 'help_buyer'), style: const TextStyle(fontSize: 17, height: 1.5))),
          actions: [FilledButton(onPressed: () => Navigator.pop(c), child: Text(context.tr('done')))]))),
      if (s.helpline != null) tile(Icons.support_agent, '${context.tr('call_helpline')} (${s.helpline})', () => launchUrl(Uri(scheme: 'tel', path: s.helpline))),
      tile(Icons.lock, context.tr(u.hasPassword ? 'change_password' : 'set_password'), () => open(const PasswordScreen())),
      tile(Icons.logout, context.tr('logout'), () async { if (await confirm(context, context.tr('logout_confirm'))) s.logout(); }, color: Colors.red.shade700, trailing: const SizedBox.shrink()),
    ]);
  }
}

class EditProfileScreen extends StatefulWidget {
  const EditProfileScreen({super.key});
  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  late final s = context.read<AppState>();
  late final name = TextEditingController(text: s.user!.name), phone = TextEditingController(text: s.user!.phone), village = TextEditingController(text: s.user!.village), taluk = TextEditingController(text: s.user!.taluk);
  late String? district = s.user!.district;
  double? lat, lng;
  bool busy = false;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('edit_profile'))),
    body: ListView(padding: const EdgeInsets.all(20), children: [
      TextField(controller: name, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('name'), prefixIcon: const Icon(Icons.person))),
      const SizedBox(height: 14),
      TextField(controller: phone, keyboardType: TextInputType.phone, style: const TextStyle(fontSize: 20), decoration: InputDecoration(labelText: context.tr('phone'), prefixIcon: const Icon(Icons.phone_android), prefixText: '+91 ')),
      const SizedBox(height: 14),
      PlaceFields(village: village, taluk: taluk, district: district, onDistrict: (d) => setState(() => district = d), onGps: (a, b) { lat = a; lng = b; }),
      const SizedBox(height: 24),
      ElevatedButton(onPressed: busy ? null : () async {
        setState(() => busy = true);
        try {
          await s.updateProfile({'name': name.text, 'phone': phone.text, 'village': village.text, 'taluk': taluk.text, 'district': district, if (lat != null) 'lat': lat, if (lng != null) 'lng': lng});
          if (mounted) Navigator.pop(context);
        } on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
        finally { if (mounted) setState(() => busy = false); }
      }, child: Text(context.tr('save'))),
    ]),
  );
}

class PasswordScreen extends StatefulWidget {
  const PasswordScreen({super.key});
  @override
  State<PasswordScreen> createState() => _PasswordScreenState();
}

class _PasswordScreenState extends State<PasswordScreen> {
  final oldC = TextEditingController(), newC = TextEditingController();
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final s = context.read<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(context.tr(s.user!.hasPassword ? 'change_password' : 'set_password'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        if (s.user!.hasPassword) ...[TextField(controller: oldC, obscureText: true, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('old_password'))), const SizedBox(height: 14)],
        TextField(controller: newC, style: const TextStyle(fontSize: 19), decoration: InputDecoration(labelText: context.tr('new_password'), helperText: context.tr('password_hint'))),
        const SizedBox(height: 24),
        ElevatedButton(onPressed: busy ? null : () async {
          setState(() => busy = true);
          try {
            await Api.instance.post('/api/me/password', {'oldPassword': oldC.text, 'newPassword': newC.text});
            await s.refreshUser();
            if (mounted) { snack(context, context.tr('save')); Navigator.pop(context); }
          } on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
          finally { if (mounted) setState(() => busy = false); }
        }, child: Text(context.tr('save'))),
      ]),
    );
  }
}

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<Map<String, dynamic>>? items;
  String? error;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try {
      final r = await Api.instance.get('/api/notifications');
      setState(() => items = (r['notifications'] as List).map((e) => Map<String, dynamic>.from(e)).toList());
      await Api.instance.post('/api/notifications');
      if (mounted) context.read<AppState>().refreshBadges();
    } on ApiException catch (e) { setState(() => error = e.message); }
  }
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('notifications'))),
    body: error != null ? ErrorView(error!, onRetry: _load) : items == null ? const LoadingView() : items!.isEmpty ? EmptyView(emoji: '🔔', text: context.tr('nothing_yet'))
        : ListView.separated(itemCount: items!.length, separatorBuilder: (_, __) => const Divider(height: 1), itemBuilder: (c, i) {
            final n = items![i];
            final data = n['data'] as Map?;
            final type = data?['type'];
            return ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              tileColor: n['read_at'] == null ? AppTheme.greenLight : null,
              leading: Text(switch (type) { 'price' => '📈', 'post' => '🧺', _ => '📢' }, style: const TextStyle(fontSize: 30)),
              title: Text('${n['title']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
              subtitle: Text('${n['body']}\n${'${n['created_at']}'.substring(0, 16)}', style: const TextStyle(fontSize: 16)),
              onTap: () {
                final id = int.tryParse('${data?['itemId'] ?? data?['postId'] ?? ''}');
                if (type == 'price' && id != null) Navigator.push(context, MaterialPageRoute(builder: (_) => ItemPriceScreen(itemId: id)));
                if (type == 'post' && id != null) Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: id)));
              },
            );
          }),
  );
}

class AlertsScreen extends StatefulWidget {
  const AlertsScreen({super.key});
  @override
  State<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends State<AlertsScreen> {
  List<Map<String, dynamic>>? alerts;
  String? error;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final r = await Api.instance.get('/api/alerts'); setState(() => alerts = (r['alerts'] as List).map((e) => Map<String, dynamic>.from(e)).toList()); }
    on ApiException catch (e) { setState(() => error = e.message); }
  }
  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('my_alerts'))),
      body: error != null ? ErrorView(error!, onRetry: _load) : alerts == null ? const LoadingView() : alerts!.isEmpty
          ? EmptyView(emoji: '🔔', text: context.tr('nothing_yet'), hint: '${context.tr('market')} → 🔔')
          : ListView(children: [for (final a in alerts!) ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              leading: Text('${a['emoji'] ?? '🌱'}', style: const TextStyle(fontSize: 32)),
              title: Text('${kn ? a['name_kn'] : a['name_en']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600)),
              subtitle: Text('${context.tr(a['direction'])} ${rupees(a['pricePerKg'] as num)} / ${context.unit('kg')} · ${context.read<AppState>().districtName(a['district'])}', style: const TextStyle(fontSize: 16)),
              trailing: IconButton(iconSize: 28, icon: const Icon(Icons.delete_outline, color: Colors.red), onPressed: () async { await Api.instance.delete('/api/alerts/${a['id']}'); _load(); }),
            )]),
    );
  }
}

class BlockedScreen extends StatefulWidget {
  const BlockedScreen({super.key});
  @override
  State<BlockedScreen> createState() => _BlockedScreenState();
}

class _BlockedScreenState extends State<BlockedScreen> {
  List<Map<String, dynamic>>? list;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final r = await Api.instance.get('/api/blocks'); setState(() => list = (r['blocked'] as List).map((e) => Map<String, dynamic>.from(e)).toList()); } catch (_) { setState(() => list = []); }
  }
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('blocked_people'))),
    body: list == null ? const LoadingView() : list!.isEmpty ? EmptyView(emoji: '✅', text: context.tr('nothing_yet'))
        : ListView(children: [for (final b in list!) ListTile(
            leading: const Icon(Icons.person_off, size: 30), title: Text('${b['name']}', style: const TextStyle(fontSize: 18)), subtitle: Text('${b['village'] ?? ''}'),
            trailing: OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(100, 44)), onPressed: () async { await Api.instance.post('/api/blocks', {'userId': b['id'], 'block': false}); _load(); }, child: Text(context.tr('unblock'))),
          )]),
  );
}
