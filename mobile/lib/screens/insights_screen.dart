import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../l10n.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'buy_screens.dart';
import 'market_screens.dart';

/// "Analyze & plan". Buyers: what is on sale near them now / soon, asking vs mandi price.
/// Farmers: what buyers near them look for, and how their own posts are doing (never other farmers' posts).
class InsightsScreen extends StatefulWidget {
  const InsightsScreen({super.key});
  @override
  State<InsightsScreen> createState() => _InsightsScreenState();
}

class _InsightsScreenState extends State<InsightsScreen> {
  Map<String, dynamic>? d;
  String? error;
  int km = 50;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final r = await Api.instance.get('/api/insights', {'maxKm': km}); setState(() { d = r; error = null; }); }
    on ApiException catch (e) { setState(() => error = e.message); }
  }

  @override
  Widget build(BuildContext context) {
    final farmer = context.read<AppState>().user!.isFarmer;
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('analyze_plan'))),
      body: error != null ? ErrorView(error!, onRetry: _load) : d == null ? const LoadingView() : RefreshIndicator(onRefresh: _load, child: farmer ? _farmer() : _buyer()),
    );
  }

  List<Map<String, dynamic>> _list(String k) => ((d![k] as List?) ?? []).map((e) => Map<String, dynamic>.from(e)).toList();
  String _name(Map item) => '${item['emoji'] ?? ''} ${context.knRead ? item['kn'] : item['en']}';
  Widget _h(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 18, 4, 8), child: Text(t, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)));

  String _qty(Map x) {
    final parts = <String>[];
    final kg = (x['quantityKg'] as num?) ?? 0;
    if (kg > 0) parts.add(kg >= 1000 ? '${qty(kg / 1000)} ${context.unit('ton')}' : '${qty(kg)} ${context.unit('kg')}');
    ((x['quantityOther'] as Map?) ?? {}).forEach((u, v) => parts.add('${qty(v as num)} ${context.unit(u)}'));
    return parts.join(' + ');
  }

  Widget _buyer() {
    final now = _list('availableNow'), soon = _list('comingSoon');
    return ListView(padding: const EdgeInsets.all(14), children: [
      Wrap(spacing: 8, children: [for (final k in [10, 25, 50, 100, 200]) ChoiceChip(label: Text('$k km', style: const TextStyle(fontSize: 16)), selected: km == k, onSelected: (_) { setState(() => km = k); _load(); })]),
      _h('🟢 ${context.tr('available_near')}'),
      if (now.isEmpty) Text(context.tr('nothing_yet'), style: const TextStyle(fontSize: 17, color: Colors.black54)),
      for (final x in now) _buyerRow(x),
      _h('📅 ${context.tr('coming_soon')}'),
      if (soon.isEmpty) Text(context.tr('nothing_yet'), style: const TextStyle(fontSize: 17, color: Colors.black54)),
      for (final x in soon) _buyerRow(x, soon: true),
    ]);
  }

  Widget _buyerRow(Map<String, dynamic> x, {bool soon = false}) {
    final ask = (x['avgAskKg'] as num?)?.toDouble(), mandi = (x['mandiKg'] as num?)?.toDouble();
    return Card(margin: const EdgeInsets.only(bottom: 10), child: InkWell(borderRadius: BorderRadius.circular(16),
      onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => FeedScreen(itemId: (x['itemId'] as num).toInt(), title: _name(x['item'] as Map)))),
      child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(_name(x['item'] as Map), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold))),
          Text('${x['posts']} ${context.tr('posts_count')}', style: const TextStyle(fontSize: 16, color: AppTheme.green, fontWeight: FontWeight.w600)),
        ]),
        Text('${context.tr('total_qty')}: ${_qty(x)}', style: const TextStyle(fontSize: 17)),
        if (soon && x['earliest'] != null) Text('${context.tr('ready_on')}: ${x['earliest']}', style: const TextStyle(fontSize: 16, color: Colors.deepOrange, fontWeight: FontWeight.w600)),
        if (x['nearestKm'] != null) Text('📍 ${x['nearestKm']} ${context.tr('km_away')}', style: const TextStyle(fontSize: 16)),
        if (ask != null || mandi != null) Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [
          if (ask != null) Expanded(child: Text('${context.tr('avg_ask')}: ${rupees(ask)}/${context.unit('kg')}', style: const TextStyle(fontSize: 15))),
          if (mandi != null) Expanded(child: Text('${context.tr('mandi_today')}: ${rupees(mandi)}/${context.unit('kg')}', style: const TextStyle(fontSize: 15, color: Colors.black54))),
        ])),
      ]))));
  }

  Widget _farmer() {
    final want = _list('buyersWant'), mine = _list('myPosts');
    return ListView(padding: const EdgeInsets.all(14), children: [
      _h('🔎 ${context.tr('buyers_want')}'),
      if (want.isEmpty) Text(context.tr('nothing_yet'), style: const TextStyle(fontSize: 17, color: Colors.black54)),
      for (final w in want) Card(margin: const EdgeInsets.only(bottom: 10), child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        title: Text(_name(w['item'] as Map), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
        subtitle: Text('👥 ${w['buyers']} ${context.tr('buyers_count')} · 🧺 ${w['otherSellersNear']} ${context.tr('other_sellers')}'
            '${w['mandiKg'] != null ? '\n📈 ${context.tr('mandi_today')}: ${rupees(w['mandiKg'] as num)}/${context.unit('kg')}' : ''}', style: const TextStyle(fontSize: 16)),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ItemPriceScreen(itemId: (w['itemId'] as num).toInt()))),
      )),
      _h('📊 ${context.tr('my_posts_stats')}'),
      if (mine.isEmpty) Text(context.tr('no_posts_yet'), style: const TextStyle(fontSize: 17, color: Colors.black54)),
      for (final p in mine) _myRow(p),
    ]);
  }

  Widget _myRow(Map<String, dynamic> p) {
    final mk = (p['pricePerKg'] as num?)?.toDouble(), mandi = (p['mandiKg'] as num?)?.toDouble();
    String? cmp;
    Color? cmpColor;
    if (mk != null && mandi != null && mandi > 0) {
      final pct = ((mk - mandi) / mandi * 100).round();
      if (pct.abs() >= 10) { cmp = '${context.tr(pct > 0 ? 'price_higher' : 'price_lower')} (${pct > 0 ? '+' : ''}$pct%)'; cmpColor = pct > 0 ? Colors.deepOrange : Colors.green.shade800; }
    }
    return Card(margin: const EdgeInsets.only(bottom: 10), child: InkWell(borderRadius: BorderRadius.circular(16),
      onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: (p['postId'] as num).toInt()))),
      child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(_name(p['item'] as Map), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
        Text('${priceText(context, p['price'] as num, '${p['unit']}')}', style: const TextStyle(fontSize: 17)),
        const SizedBox(height: 4),
        Text('👁 ${p['views']}   📞 ${p['calls']}   💬 ${p['chats']}   🧺 ${p['otherSellersNear']} ${context.tr('other_sellers')}', style: const TextStyle(fontSize: 16)),
        if (cmp != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(cmp, style: TextStyle(fontSize: 16, color: cmpColor, fontWeight: FontWeight.w600))),
      ]))));
  }
}
