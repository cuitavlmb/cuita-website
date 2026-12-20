import 'package:cached_network_image/cached_network_image.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../l10n.dart';
import '../services/cache.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'ads_screen.dart';
import 'buy_screens.dart';

/// Market tab: big picture grid of markets (vegetables, fruits, animals...), an ad banner on top.
class MarketsScreen extends StatefulWidget {
  const MarketsScreen({super.key});
  @override
  State<MarketsScreen> createState() => _MarketsScreenState();
}

class _MarketsScreenState extends State<MarketsScreen> {
  List<Market>? markets;
  Map<String, dynamic>? banner;
  String? error;
  bool offline = false;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    try {
      final r = await Api.instance.get('/api/markets');
      Cache.write('markets', r);
      setState(() { markets = _parse(r); offline = false; error = null; });
    } on ApiException catch (e) {
      final c = await Cache.read('markets');
      setState(() { if (c != null) { markets = _parse(Map<String, dynamic>.from(c)); offline = true; } else { error = e.message; } });
    }
    try { final a = await Api.instance.get('/api/ads'); final l = (a['ads'] as List); setState(() => banner = l.isEmpty ? null : Map<String, dynamic>.from(l.first)); } catch (_) {}
  }
  List<Market> _parse(Map<String, dynamic> r) => (r['markets'] as List).map((e) => Market.fromJson(Map<String, dynamic>.from(e))).toList();

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    final list = markets;
    if (error != null && list == null) return ErrorView(error!, onRetry: _load);
    if (list == null) return const LoadingView();
    return RefreshIndicator(onRefresh: _load, child: CustomScrollView(slivers: [
      if (offline) const SliverToBoxAdapter(child: OfflineBanner()),
      if (banner != null) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(12, 12, 12, 0), child: AdCard(ad: banner!, compact: true))),
      SliverPadding(padding: const EdgeInsets.all(12), sliver: SliverGrid.count(crossAxisCount: 2, mainAxisSpacing: 12, crossAxisSpacing: 12, childAspectRatio: 1.15, children: [
        for (final m in list) Card(clipBehavior: Clip.antiAlias, child: InkWell(
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ItemsScreen(market: m))),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            m.names.image != null ? CachedNetworkImage(imageUrl: m.names.image!, height: 70) : Text(m.names.emoji ?? '🧺', style: const TextStyle(fontSize: 58)),
            const SizedBox(height: 8),
            Text(m.names.name(kn), textAlign: TextAlign.center, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
            Text('${m.items}', style: const TextStyle(color: Colors.black45)),
          ]),
        )),
      ])),
    ]));
  }
}

/// Items of one market, each with today's Karnataka mandi price range.
class ItemsScreen extends StatefulWidget {
  final Market market;
  const ItemsScreen({super.key, required this.market});
  @override
  State<ItemsScreen> createState() => _ItemsScreenState();
}

class _ItemsScreenState extends State<ItemsScreen> {
  List<Item>? items;
  String? error;
  bool offline = false;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    final key = 'items:${widget.market.id}';
    try {
      final r = await Api.instance.get('/api/markets/${widget.market.id}/items');
      Cache.write(key, r);
      setState(() { items = _parse(r); offline = false; error = null; });
    } on ApiException catch (e) {
      final c = await Cache.read(key);
      setState(() { if (c != null) { items = _parse(Map<String, dynamic>.from(c)); offline = true; } else { error = e.message; } });
    }
  }
  List<Item> _parse(Map<String, dynamic> r) => (r['items'] as List).map((e) => Item.fromJson(Map<String, dynamic>.from(e))).toList();

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    return Scaffold(
      appBar: AppBar(title: Text('${widget.market.names.emoji ?? ''} ${widget.market.names.name(kn)}')),
      body: error != null && items == null ? ErrorView(error!, onRetry: _load) : items == null ? const LoadingView() : RefreshIndicator(onRefresh: _load, child: ListView.separated(
        padding: const EdgeInsets.all(12), itemCount: items!.length + (offline ? 1 : 0), separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (c, i) {
          if (offline && i == 0) return const OfflineBanner();
          final it = items![i - (offline ? 1 : 0)];
          final m = it.mandi;
          return Card(child: InkWell(borderRadius: BorderRadius.circular(16), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ItemPriceScreen(itemId: it.id))),
            child: Padding(padding: const EdgeInsets.all(12), child: Row(children: [
              ItemAvatar(it.names, size: 64),
              const SizedBox(width: 14),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(it.names.name(kn), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                if (m != null) ...[
                  Text(m.perKg ? '${rupees(m.minKg!)} – ${rupees(m.maxKg!)} / ${context.unit('kg')}' : '${rupees(m.min)} – ${rupees(m.max)} ${context.tr(m.basisKey)}',
                      style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: Color(0xFF1B5E20))),
                  Text(m.perKg ? '${rupees(m.min)} – ${rupees(m.max)} ${context.tr('per_quintal')} · ${m.date}' : m.date, style: const TextStyle(fontSize: 14, color: Colors.black54)),
                ] else if (it.app != null)
                  Text('${context.tr('app_price')}: ${rupees(it.app!.min)} – ${rupees(it.app!.max)} / ${context.unit(it.app!.unit)}', style: const TextStyle(fontSize: 16, color: AppTheme.orange, fontWeight: FontWeight.w600))
                else
                  Text(context.tr('no_mandi_price'), style: const TextStyle(fontSize: 15, color: Colors.black45)),
              ])),
              const Icon(Icons.chevron_right, size: 30),
            ]))));
        },
      )),
    );
  }
}

/// One item's prices: Karnataka range, your district, 30-day trend, nearest mandis, app asking prices.
class ItemPriceScreen extends StatefulWidget {
  final int itemId;
  const ItemPriceScreen({super.key, required this.itemId});
  @override
  State<ItemPriceScreen> createState() => _ItemPriceScreenState();
}

class _ItemPriceScreenState extends State<ItemPriceScreen> {
  Map<String, dynamic>? d;
  String? error;
  bool offline = false;
  final tts = FlutterTts();

  @override
  void initState() { super.initState(); _load(); }
  @override
  void dispose() { tts.stop(); super.dispose(); }

  Future<void> _load() async {
    final key = 'price:${widget.itemId}';
    try { final r = await Api.instance.get('/api/items/${widget.itemId}'); Cache.write(key, r); setState(() { d = r; offline = false; error = null; }); }
    on ApiException catch (e) { final c = await Cache.read(key); setState(() { if (c != null) { d = Map<String, dynamic>.from(c); offline = true; } else { error = e.message; } }); }
  }

  /// Reads the price aloud (for people who find reading hard).
  Future<void> _speak(Item item, PriceSummary m) async {
    final kn = context.knRead;
    final name = item.names.name(kn);
    final lo = (m.minKg ?? m.min).round(), hi = (m.maxKg ?? m.max).round(), avg = (m.modalKg ?? m.modal).round();
    final per = m.perKg ? (kn ? 'ಕಿಲೋಗೆ' : 'per kilo') : (m.basis == 'head' ? (kn ? 'ಒಂದು ಪಶುವಿಗೆ' : 'per animal') : '');
    final text = kn
        ? 'ಇಂದು $name ಬೆಲೆ, $per $lo ರಿಂದ $hi ರೂಪಾಯಿ. ಸರಾಸರಿ $avg ರೂಪಾಯಿ.'
        : 'Today $name price is $lo to $hi rupees $per. Average $avg rupees.';
    // Phones without a Kannada voice: speak the English sentence instead of staying silent.
    var useKn = kn;
    if (kn) { try { useKn = (await tts.isLanguageAvailable('kn-IN')) == true; } catch (_) { useKn = false; } }
    final en = 'Today ${item.names.en} price is $lo to $hi rupees ${m.perKg ? 'per kilo' : m.basis == 'head' ? 'per animal' : ''}. Average $avg rupees.';
    await tts.setLanguage(useKn ? 'kn-IN' : 'en-IN');
    await tts.setSpeechRate(0.42);
    await tts.speak(useKn ? text : en);
  }

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    final data = d;
    if (data == null) return Scaffold(appBar: AppBar(), body: error != null ? ErrorView(error!, onRetry: _load) : const LoadingView());
    final item = Item.fromJson(Map<String, dynamic>.from(data['item']));
    final m = PriceSummary.maybe(data['mandi']);
    final app = AppRange.maybe(data['app']);
    final nearKg = (data['nearYouKg'] as num?)?.toDouble();
    final mandis = ((data['mandis'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e)).toList();
    final trend = ((data['trend'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e)).toList();
    final buyer = !context.read<AppState>().user!.isFarmer;
    return Scaffold(
      appBar: AppBar(title: Text(item.names.name(kn)), actions: [
        if (item.hasMandiPrice && item.priceBasis == 'quintal') IconButton(iconSize: 28, tooltip: context.tr('price_alert'), icon: const Icon(Icons.notifications_active_outlined), onPressed: () => showPriceAlertSheet(context, item, m)),
      ]),
      body: RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(14), children: [
        if (offline) const OfflineBanner(),
        Row(children: [ItemAvatar(item.names, size: 72), const SizedBox(width: 14), Expanded(child: Text(item.names.name(kn), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold)))]),
        const SizedBox(height: 14),
        if (m != null) Card(color: AppTheme.greenLight, child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(context.tr('karnataka_price'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
            FilledButton.tonalIcon(onPressed: () => _speak(item, m), icon: const Icon(Icons.volume_up), label: Text(context.tr('listen_price'))),
          ]),
          const SizedBox(height: 10),
          Row(children: [
            _priceBox(context.tr('min'), m.minKg ?? m.min, Colors.orange.shade800),
            _priceBox(context.tr('modal'), m.modalKg ?? m.modal, AppTheme.green),
            _priceBox(context.tr('max'), m.maxKg ?? m.max, Colors.blue.shade800),
          ]),
          const SizedBox(height: 6),
          Center(child: Text(context.tr(m.perKg ? 'per_kg' : m.basisKey), style: const TextStyle(fontSize: 15))),
          const Divider(height: 22),
          if (m.perKg) Text('${rupees(m.min)} – ${rupees(m.max)} ${context.tr('per_quintal')}', style: const TextStyle(fontSize: 17)),
          Text('${m.mandis} ${context.tr('mandis')} · ${m.date}', style: const TextStyle(color: Colors.black54)),
          if (nearKg != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('📍 ${context.tr('near_you_price')}: ${rupees(nearKg)} / ${context.unit('kg')}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600))),
        ]))) else Card(child: Padding(padding: const EdgeInsets.all(16), child: Text(context.tr('no_mandi_price'), style: const TextStyle(fontSize: 18)))),
        if (app != null) ...[const SizedBox(height: 12), Card(child: ListTile(
          leading: const Text('📱', style: TextStyle(fontSize: 30)),
          title: Text(context.tr('app_price'), style: const TextStyle(fontWeight: FontWeight.bold)),
          subtitle: Text('${rupees(app.min)} – ${rupees(app.max)} / ${context.unit(app.unit)} · ${app.posts} ${context.tr('posts_count')}', style: const TextStyle(fontSize: 17)),
        ))],
        if (buyer) Padding(padding: const EdgeInsets.only(top: 12), child: ElevatedButton.icon(icon: const Icon(Icons.storefront), label: Text(context.tr('see_sellers')),
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => FeedScreen(itemId: item.id, title: item.names.name(kn)))))),
        if (trend.length >= 2) ...[const SizedBox(height: 18), Text(context.tr('trend_30'), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)), const SizedBox(height: 8), _TrendChart(trend)],
        if (mandis.isNotEmpty) ...[
          const SizedBox(height: 18),
          Text(context.tr('nearest_mandis'), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          for (final x in mandis.take(25)) Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
            title: Text('${x['mandi']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
            subtitle: Text('${kn ? x['districtKn'] : x['districtEn']}${x['km'] != null ? ' · ${x['km']} km' : ''}${x['variety'] != null ? ' · ${x['variety']}' : ''} · ${x['date']}'),
            trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(x['modalKg'] != null ? '${rupees((x['modalKg'] as num))}/${context.unit('kg')}' : rupees(x['modal'] as num), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Color(0xFF1B5E20))),
              Text(x['modalKg'] != null ? '${rupees((x['modal'] as num))}/q' : context.tr(m?.basisKey ?? 'mandi_rate'), style: const TextStyle(fontSize: 13, color: Colors.black54)),
            ]),
          )),
        ],
        const SizedBox(height: 10),
        Text(context.tr('price_source'), style: const TextStyle(fontSize: 13, color: Colors.black45)),
        const SizedBox(height: 20),
      ])),
    );
  }

  Widget _priceBox(String label, double v, Color c) => Expanded(child: Column(children: [
        Text(label, style: TextStyle(color: c, fontWeight: FontWeight.w600)),
        FittedBox(child: Text(rupees(v), style: TextStyle(fontSize: 28, fontWeight: FontWeight.w900, color: c))),
      ]));
}

class _TrendChart extends StatelessWidget {
  final List<Map<String, dynamic>> rows;
  const _TrendChart(this.rows);
  @override
  Widget build(BuildContext context) {
    final spots = [for (var i = 0; i < rows.length; i++) FlSpot(i.toDouble(), (rows[i]['modal'] as num).toDouble() / 100)];
    final ys = spots.map((s) => s.y);
    final lo = ys.reduce((a, b) => a < b ? a : b), hi = ys.reduce((a, b) => a > b ? a : b);
    final pad = ((hi - lo) * 0.2).clamp(1, double.infinity);
    return SizedBox(height: 200, child: Card(child: Padding(padding: const EdgeInsets.fromLTRB(8, 16, 16, 8), child: LineChart(LineChartData(
      minY: (lo - pad).clamp(0, double.infinity).toDouble(), maxY: hi + pad,
      gridData: const FlGridData(drawVerticalLine: false),
      borderData: FlBorderData(show: false),
      titlesData: FlTitlesData(
        topTitles: const AxisTitles(), rightTitles: const AxisTitles(),
        leftTitles: AxisTitles(sideTitles: SideTitles(showTitles: true, reservedSize: 44, getTitlesWidget: (v, _) => Text('₹${v.round()}', style: const TextStyle(fontSize: 12)))),
        bottomTitles: AxisTitles(sideTitles: SideTitles(showTitles: true, reservedSize: 24, interval: (rows.length / 4).ceilToDouble().clamp(1, 100),
            getTitlesWidget: (v, _) { final i = v.toInt(); if (i < 0 || i >= rows.length) return const SizedBox.shrink(); final dt = '${rows[i]['date']}'; return Text(dt.substring(5), style: const TextStyle(fontSize: 11)); })),
      ),
      lineTouchData: LineTouchData(touchTooltipData: LineTouchTooltipData(getTooltipItems: (ts) => ts.map((t) => LineTooltipItem('${rows[t.x.toInt()]['date']}\n${rupees(t.y)}/kg', const TextStyle(color: Colors.white))).toList())),
      lineBarsData: [LineChartBarData(spots: spots, isCurved: true, color: AppTheme.green, barWidth: 3, dotData: FlDotData(show: rows.length < 15),
          belowBarData: BarAreaData(show: true, color: AppTheme.green.withValues(alpha: 0.12)))],
    )))));
  }
}

/// "Tell me when the price goes above/below ₹X per kg."
Future<void> showPriceAlertSheet(BuildContext context, Item item, PriceSummary? m) async {
  final priceC = TextEditingController(text: m?.modalKg == null ? '' : m!.modalKg!.round().toString());
  var dir = 'above';
  await showModalBottomSheet(context: context, isScrollControlled: true, builder: (c) => StatefulBuilder(builder: (c, set) => Padding(
    padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(c).viewInsets.bottom + 20),
    child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('🔔 ${trKey('price_alert', context.knRead)} · ${item.names.name(context.knRead)}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
      const SizedBox(height: 6),
      Text(trKey('price_alert_sub', context.knRead), style: const TextStyle(fontSize: 16)),
      const SizedBox(height: 12),
      SegmentedButton<String>(segments: [
        ButtonSegment(value: 'above', label: Text(trKey('above', context.knRead)), icon: const Icon(Icons.trending_up)),
        ButtonSegment(value: 'below', label: Text(trKey('below', context.knRead)), icon: const Icon(Icons.trending_down)),
      ], selected: {dir}, onSelectionChanged: (v) => set(() => dir = v.first)),
      const SizedBox(height: 12),
      TextField(controller: priceC, keyboardType: TextInputType.number, style: const TextStyle(fontSize: 22),
          decoration: InputDecoration(prefixText: '₹ ', suffixText: trKey('per_kg', context.knRead))),
      const SizedBox(height: 16),
      ElevatedButton(onPressed: () async {
        try {
          await Api.instance.post('/api/alerts', {'itemId': item.id, 'direction': dir, 'pricePerKg': double.tryParse(priceC.text)});
          if (c.mounted) { Navigator.pop(c); snack(context, trKey('alert_saved', context.knRead)); }
        } on ApiException catch (e) { if (c.mounted) snack(c, e.message, error: true); }
      }, child: Text(trKey('save', context.knRead))),
    ]),
  )));
}
