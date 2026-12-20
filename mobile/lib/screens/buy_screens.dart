import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../l10n.dart';
import '../services/cache.dart';
import '../services/location.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/media.dart';
import '../widgets/post_card.dart';
import 'chat_screens.dart';
import 'insights_screen.dart';
import 'sell_screens.dart';

/// Buyer's Buy tab: all farmers' active posts, nearest first, with search and simple filters.
class FeedScreen extends StatefulWidget {
  final int? itemId;          // opened from a price page: only this item
  final String? title;
  const FeedScreen({super.key, this.itemId, this.title});
  @override
  State<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends State<FeedScreen> {
  final api = Api.instance;
  final searchC = TextEditingController();
  final scroll = ScrollController();
  List<Market> markets = [];
  int? marketId;
  int? maxKm;
  String sort = 'near';
  bool organic = false;
  double? lat, lng;
  List<Post>? posts;
  bool hasMore = false, loadingMore = false, offline = false;
  String? error;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _loadMarkets();
    _load();
    scroll.addListener(() { if (scroll.position.pixels > scroll.position.maxScrollExtent - 600) _more(); });
  }

  @override
  void dispose() { _debounce?.cancel(); scroll.dispose(); super.dispose(); }

  Future<void> _loadMarkets() async {
    try { final r = await api.get('/api/markets'); setState(() => markets = (r['markets'] as List).map((e) => Market.fromJson(Map<String, dynamic>.from(e))).toList()); } catch (_) {}
  }

  Map<String, dynamic> _query(int offset) => {
        'q': searchC.text.trim(), 'market': marketId, 'item': widget.itemId, 'maxKm': maxKm, 'sort': sort, 'organic': organic ? 1 : null,
        'lat': lat, 'lng': lng, 'offset': offset, 'limit': 20,
      };
  String get _cacheKey => 'feed:${widget.itemId ?? ''}';
  bool get _plain => searchC.text.isEmpty && marketId == null && maxKm == null && sort == 'near' && !organic;

  Future<void> _load() async {
    setState(() { error = null; });
    try {
      final r = await api.get('/api/posts', _query(0));
      if (_plain) Cache.write(_cacheKey, r);
      setState(() { posts = _parse(r); hasMore = r['hasMore'] == true; offline = false; });
    } on ApiException catch (e) {
      final c = _plain ? await Cache.read(_cacheKey) : null;
      setState(() { if (c != null) { posts = _parse(Map<String, dynamic>.from(c)); offline = true; hasMore = false; } else { error = e.message; } });
    }
  }

  Future<void> _more() async {
    if (!hasMore || loadingMore || posts == null) return;
    loadingMore = true;
    try {
      final r = await api.get('/api/posts', _query(posts!.length));
      setState(() { posts = [...posts!, ..._parse(r)]; hasMore = r['hasMore'] == true; });
    } catch (_) {} finally { loadingMore = false; }
  }

  List<Post> _parse(Map<String, dynamic> r) => ((r['posts'] as List?) ?? []).map((e) => Post.fromJson(Map<String, dynamic>.from(e))).toList();

  void _searchChanged(String _) { _debounce?.cancel(); _debounce = Timer(const Duration(milliseconds: 600), _load); }

  Future<void> _filters() async {
    await showModalBottomSheet(context: context, isScrollControlled: true, builder: (c) => StatefulBuilder(builder: (c, set) {
      void upd(VoidCallback f) { set(f); setState(f); }
      return SafeArea(child: Padding(padding: const EdgeInsets.all(20), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(context.tr('distance'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        Wrap(spacing: 8, children: [for (final k in [10, 25, 50, 100, null]) ChoiceChip(label: Text(k == null ? context.tr('any_distance') : '$k km', style: const TextStyle(fontSize: 17)), selected: maxKm == k, onSelected: (_) => upd(() => maxKm = k))]),
        const SizedBox(height: 14),
        Text(context.tr('sort'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        Wrap(spacing: 8, children: [for (final s in ['near', 'new', 'cheap']) ChoiceChip(label: Text(context.tr('sort_$s'), style: const TextStyle(fontSize: 17)), selected: sort == s, onSelected: (_) => upd(() => sort = s))]),
        SwitchListTile(contentPadding: EdgeInsets.zero, title: Text('🌿 ${context.tr('organic_only')}', style: const TextStyle(fontSize: 18)), value: organic, onChanged: (v) => upd(() => organic = v)),
        OutlinedButton.icon(icon: Icon(lat != null ? Icons.check_circle : Icons.my_location), label: Text(context.tr(lat != null ? 'location_saved' : 'use_location')), onPressed: () async {
          final r = await findLocation(withAddress: false);
          final p = r.position;
          if (p != null) { upd(() { lat = p.latitude; lng = p.longitude; }); } else if (c.mounted) { snack(c, trKey(locationProblemKey(r.problem), context.knRead), error: true); }
        }),
        const SizedBox(height: 12),
        ElevatedButton(onPressed: () => Navigator.pop(c), child: Text(context.tr('done'))),
      ])));
    }));
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    final list = posts;
    final body = Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(12, 12, 12, 6), child: Row(children: [
        Expanded(child: TextField(controller: searchC, onChanged: _searchChanged, textInputAction: TextInputAction.search, onSubmitted: (_) => _load(), style: const TextStyle(fontSize: 18),
            decoration: InputDecoration(hintText: context.tr('search_hint'), prefixIcon: const Icon(Icons.search), contentPadding: const EdgeInsets.symmetric(vertical: 12),
                suffixIcon: searchC.text.isEmpty ? null : IconButton(icon: const Icon(Icons.clear), onPressed: () { searchC.clear(); _load(); })))),
        const SizedBox(width: 6),
        IconButton.filledTonal(iconSize: 28, onPressed: _filters, icon: Badge(isLabelVisible: maxKm != null || sort != 'near' || organic, child: const Icon(Icons.tune))),
      ])),
      if (widget.itemId == null && markets.isNotEmpty) SizedBox(height: 50, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
        Padding(padding: const EdgeInsets.only(right: 8), child: ChoiceChip(label: Text(context.tr('all'), style: const TextStyle(fontSize: 16)), selected: marketId == null, onSelected: (_) { setState(() => marketId = null); _load(); })),
        for (final m in markets) Padding(padding: const EdgeInsets.only(right: 8), child: ChoiceChip(
            label: Text('${m.names.emoji ?? ''} ${m.names.name(kn)}', style: const TextStyle(fontSize: 16)), selected: marketId == m.id, onSelected: (_) { setState(() => marketId = marketId == m.id ? null : m.id); _load(); })),
      ])),
      if (offline) const OfflineBanner(),
      Expanded(child: error != null && list == null ? ErrorView(error!, onRetry: _load) : list == null ? const LoadingView() : RefreshIndicator(onRefresh: _load, child: ListView.builder(
        controller: scroll, padding: const EdgeInsets.all(12), itemCount: list.length + 2,
        itemBuilder: (c, i) {
          if (i == 0) {
            if (widget.itemId != null) return const SizedBox.shrink();
            return Padding(padding: const EdgeInsets.only(bottom: 12), child: Card(color: const Color(0xFFFFF8E1), child: ListTile(
                leading: const Text('📊', style: TextStyle(fontSize: 30)), title: Text(context.tr('analyze_plan'), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                subtitle: Text('${context.tr('available_near')} · ${context.tr('coming_soon')}'), trailing: const Icon(Icons.arrow_forward_ios),
                onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const InsightsScreen())))));
          }
          if (i == list.length + 1) {
            if (list.isEmpty) return Padding(padding: const EdgeInsets.only(top: 40), child: EmptyView(emoji: '🔍', text: context.tr('no_results')));
            return hasMore ? const LoadingView() : const SizedBox(height: 40);
          }
          final p = list[i - 1];
          return Padding(padding: const EdgeInsets.only(bottom: 14), child: PostCard(post: p, onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: p.id)))));
        },
      ))),
    ]);
    if (widget.itemId == null) return body;
    return Scaffold(appBar: AppBar(title: Text(widget.title ?? context.tr('see_sellers'))), body: body);
  }
}

/// One post. Buyers: photos, details, Chat / Call / Save / Report. The farmer who owns it: Sold / Renew / Edit / Delete.
class PostDetailScreen extends StatefulWidget {
  final int postId;
  const PostDetailScreen({super.key, required this.postId});
  @override
  State<PostDetailScreen> createState() => _PostDetailScreenState();
}

class _PostDetailScreenState extends State<PostDetailScreen> {
  final api = Api.instance;
  Map<String, dynamic>? data;
  Post? post;
  String? error;
  bool busy = false;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    try { final r = await api.get('/api/posts/${widget.postId}'); setState(() { data = r; post = Post.fromJson(Map<String, dynamic>.from(r['post'])); error = null; }); }
    on ApiException catch (e) { setState(() => error = e.message); }
  }

  Future<void> _run(Future<void> Function() f) async {
    setState(() => busy = true);
    try { await f(); } on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); } finally { if (mounted) setState(() => busy = false); }
  }

  Future<void> _call() => _run(() async {
        final r = await api.post('/api/posts/${widget.postId}/call');
        await launchUrl(Uri(scheme: 'tel', path: r['phone']));
      });

  Future<void> _chat() => _run(() async {
        final r = await api.post('/api/chats', {'postId': widget.postId});
        if (mounted) await Navigator.push(context, MaterialPageRoute(builder: (_) => ChatScreen(chatId: (r['chatId'] as num).toInt())));
      });

  Future<void> _report() async {
    final reason = await showModalBottomSheet<String>(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
      Padding(padding: const EdgeInsets.all(16), child: Text(context.tr('report'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold))),
      for (final r in ['r_fake', 'r_wrong', 'r_rude', 'r_other']) ListTile(title: Text(context.tr(r), style: const TextStyle(fontSize: 18)), onTap: () => Navigator.pop(c, trKey(r, false))),
    ])));
    if (reason == null) return;
    await _run(() async { await api.post('/api/reports', {'postId': widget.postId, 'reason': reason}); if (mounted) snack(context, context.tr('report_sent')); });
  }

  Future<void> _block() async {
    if (!await confirm(context, context.tr('block_confirm'))) return;
    await _run(() async { await api.post('/api/blocks', {'userId': post!.farmer.id}); if (mounted) Navigator.pop(context); });
  }

  @override
  Widget build(BuildContext context) {
    final p = post;
    final kn = context.kn;
    final me = context.read<AppState>().user!;
    final owner = p != null && p.farmer.id == me.id;
    return Scaffold(
      appBar: AppBar(title: Text(p == null ? '' : p.item.name(kn)), actions: [
        if (p != null && !owner) PopupMenuButton<String>(onSelected: (v) => v == 'report' ? _report() : _block(), itemBuilder: (_) => [
          PopupMenuItem(value: 'report', child: Text('🚩 ${context.tr('report')}', style: const TextStyle(fontSize: 17))),
          PopupMenuItem(value: 'block', child: Text('⛔ ${context.tr('block')}', style: const TextStyle(fontSize: 17))),
        ]),
      ]),
      body: error != null ? ErrorView(error!, onRetry: _load) : p == null ? const LoadingView() : ListView(padding: EdgeInsets.zero, children: [
        if (p.photos.isNotEmpty || p.video != null) MediaGallery(photos: p.photos, video: p.video),
        Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            ItemAvatar(p.item, size: 44), const SizedBox(width: 10),
            Expanded(child: Text(p.item.name(kn), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold))),
            if (owner || p.status != 'active') StatusChip(p.status),
          ]),
          const SizedBox(height: 10),
          Text(priceText(context, p.price, p.unit), style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w900, color: Color(0xFF1B5E20))),
          Text('${qty(p.quantity)} ${context.unit(p.unit)}', style: const TextStyle(fontSize: 20)),
          _mandiCompare(p),
          const SizedBox(height: 12),
          if (p.organic) _line('🌿', context.tr('organic')),
          _line('📅', p.availableFrom == null ? context.tr('available_now') : '${context.tr('ready_on')}: ${p.availableFrom}'),
          _line('📍', [p.place(kn), if (p.km != null) '${p.km!.round()} ${context.tr('km_away')}'].join(' · ')),
          // the village area only: the farmer's exact GPS point is never shown (ask in chat to share the location)
          Align(alignment: Alignment.centerLeft, child: TextButton.icon(
            icon: const Icon(Icons.map), label: Text(context.tr('view_on_map'), style: const TextStyle(fontSize: 17)),
            onPressed: () => launchUrl(mapsSearch([p.village, p.taluk, p.districtEn, 'Karnataka'].where((x) => x != null && x.isNotEmpty).join(', ')), mode: LaunchMode.externalApplication))),
          if (p.voice != null) Card(color: const Color(0xFFFFF8E1), margin: const EdgeInsets.only(top: 6), child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('🎤 ${context.tr(owner ? 'voice_desc' : 'listen_farmer')}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
            AudioBubble(url: p.voice!, color: AppTheme.green),
          ]))),
          if (p.description != null && p.description!.isNotEmpty) ...[const SizedBox(height: 10), Text(p.description!, style: const TextStyle(fontSize: 18, height: 1.4))],
          const Divider(height: 32),
          if (!owner) Row(children: [
            const CircleAvatar(radius: 26, backgroundColor: AppTheme.greenLight, child: Text('👨‍🌾', style: TextStyle(fontSize: 28))),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Flexible(child: Text(p.farmer.name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold))), if (p.farmer.verified) const Padding(padding: EdgeInsets.only(left: 6), child: VerifiedBadge())]),
              Text('${context.tr('farmer')} · ${data?['farmerPosts'] ?? 1} ${context.tr('posts_count')}', style: const TextStyle(color: Colors.black54, fontSize: 15)),
            ])),
          ]),
          if (owner) Row(children: [
            _stat(Icons.visibility, context.tr('views'), p.views), _stat(Icons.call, context.tr('calls'), p.calls), _stat(Icons.chat, context.tr('chats'), (data?['chats'] as num?)?.toInt() ?? 0),
          ]),
          if (owner && p.status == 'active') Padding(padding: const EdgeInsets.only(top: 8), child: Text('${context.tr('ends_on')}: ${p.expiresAt.length >= 10 ? p.expiresAt.substring(0, 10) : ''}', style: const TextStyle(color: Colors.black54))),
          const SizedBox(height: 100),
        ])),
      ]),
      bottomNavigationBar: p == null ? null : SafeArea(child: Padding(padding: const EdgeInsets.all(12), child: owner ? _ownerActions(p) : _buyerActions(p))),
    );
  }

  Widget _mandiCompare(Post p) {
    final m = PriceSummary.maybe(data?['mandi']);
    if (m == null) return const SizedBox.shrink();
    return Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFFF8E1), borderRadius: BorderRadius.circular(12)),
        child: Row(children: [
          const Text('📈', style: TextStyle(fontSize: 22)), const SizedBox(width: 10),
          Expanded(child: Text('${context.tr('mandi_today')}: ${m.perKg ? '${rupees(m.minKg!)}–${rupees(m.maxKg!)} / ${context.unit('kg')}' : '${rupees(m.min)}–${rupees(m.max)} ${context.tr(m.basisKey)}'}${m.perKg && p.pricePerKg != null ? '\n${context.tr('your_price').replaceAll(' (₹)', '')}: ${rupees(p.pricePerKg!)} / ${context.unit('kg')}' : ''}', style: const TextStyle(fontSize: 16))),
        ]));
  }

  Widget _line(String emoji, String text) => Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(emoji, style: const TextStyle(fontSize: 20)), const SizedBox(width: 10), Expanded(child: Text(text, style: const TextStyle(fontSize: 18))),
      ]));

  Widget _stat(IconData i, String label, int n) => Expanded(child: Column(children: [Icon(i, color: AppTheme.green), Text('$n', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold)), Text(label, style: const TextStyle(color: Colors.black54))]));

  Widget _buyerActions(Post p) {
    final saved = data?['saved'] == true;
    return Row(children: [
      IconButton.outlined(iconSize: 30, padding: const EdgeInsets.all(12), icon: Icon(saved ? Icons.bookmark : Icons.bookmark_border, color: AppTheme.orange), tooltip: context.tr('save_post'),
          onPressed: busy ? null : () => _run(() async { final r = await api.post('/api/posts/${widget.postId}/save'); setState(() => data!['saved'] = r['saved']); })),
      const SizedBox(width: 10),
      Expanded(child: OutlinedButton.icon(onPressed: busy ? null : _chat, icon: const Icon(Icons.chat, size: 26), label: Text(context.tr('chat')))),
      const SizedBox(width: 10),
      Expanded(child: ElevatedButton.icon(onPressed: busy ? null : _call, icon: const Icon(Icons.call, size: 26), label: Text(context.tr('call')))),
    ]);
  }

  Widget _ownerActions(Post p) {
    Future<void> patch(Map<String, dynamic> b) => _run(() async { await api.patch('/api/posts/${widget.postId}', b); await _load(); });
    final main = switch (p.status) {
      'active' => ElevatedButton.icon(onPressed: busy ? null : () => patch({'status': 'sold'}), icon: const Icon(Icons.check_circle), label: Text(context.tr('mark_sold'))),
      'sold' => ElevatedButton.icon(onPressed: busy ? null : () => patch({'status': 'active'}), icon: const Icon(Icons.replay), label: Text(context.tr('mark_available'))),
      'expired' => ElevatedButton.icon(onPressed: busy ? null : () => patch({'renew': true}), icon: const Icon(Icons.autorenew), label: Text(context.tr('renew'))),
      _ => const SizedBox.shrink(),
    };
    return Row(children: [
      if (p.status != 'removed') ...[Expanded(flex: 2, child: main), const SizedBox(width: 8)],
      PopupMenuButton<String>(
        icon: const Icon(Icons.more_vert, size: 32),
        onSelected: (v) async {
          if (v == 'edit') {
            final ok = await Navigator.push<bool>(context, MaterialPageRoute(builder: (_) => AddPostScreen(edit: p)));
            if (ok == true) _load();
          } else if (v == 'renew') { patch({'renew': true}); }
          else if (v == 'delete' && await confirm(context, context.tr('delete_confirm'))) {
            await _run(() async { await api.delete('/api/posts/${widget.postId}'); if (mounted) Navigator.pop(context); });
          }
        },
        itemBuilder: (_) => [
          if (p.status != 'removed') PopupMenuItem(value: 'edit', child: Text('✏️ ${context.tr('edit')}', style: const TextStyle(fontSize: 18))),
          if (p.status == 'active') PopupMenuItem(value: 'renew', child: Text('🔄 ${context.tr('renew')}', style: const TextStyle(fontSize: 18))),
          PopupMenuItem(value: 'delete', child: Text('🗑️ ${context.tr('delete')}', style: const TextStyle(fontSize: 18))),
        ],
      ),
    ]);
  }
}

/// Buyer's saved posts.
class SavedScreen extends StatefulWidget {
  const SavedScreen({super.key});
  @override
  State<SavedScreen> createState() => _SavedScreenState();
}

class _SavedScreenState extends State<SavedScreen> {
  List<Post>? posts;
  String? error;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final r = await Api.instance.get('/api/saved'); setState(() => posts = (r['posts'] as List).map((e) => Post.fromJson(Map<String, dynamic>.from(e))).toList()); }
    on ApiException catch (e) { setState(() => error = e.message); }
  }
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('saved'))),
    body: error != null ? ErrorView(error!, onRetry: _load) : posts == null ? const LoadingView() : posts!.isEmpty ? EmptyView(emoji: '🔖', text: context.tr('nothing_yet'))
        : ListView(padding: const EdgeInsets.all(12), children: [for (final p in posts!) Padding(padding: const EdgeInsets.only(bottom: 14),
            child: PostCard(post: p, onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: p.id))).then((_) => _load())))]),
  );
}
