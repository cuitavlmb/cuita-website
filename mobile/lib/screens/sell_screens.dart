import 'dart:io';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../api/api.dart';
import '../api/models.dart';
import '../config.dart';
import '../l10n.dart';
import '../services/cache.dart';
import '../services/location.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/post_card.dart';
import '../widgets/voice_recorder.dart';
import 'buy_screens.dart';
import 'insights_screen.dart';

/// Farmer's Sell tab: only their own posts, and a big "Add new post" button.
class MyPostsScreen extends StatefulWidget {
  const MyPostsScreen({super.key});
  @override
  State<MyPostsScreen> createState() => _MyPostsScreenState();
}

class _MyPostsScreenState extends State<MyPostsScreen> {
  List<Post>? posts;
  String? error;
  bool offline = false;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    try {
      final r = await Api.instance.get('/api/posts/mine');
      await Cache.write('mine', r);
      setState(() { posts = _parse(r); error = null; offline = false; });
    } on ApiException catch (e) {
      final c = await Cache.read('mine');
      setState(() { if (c != null) { posts = _parse(Map<String, dynamic>.from(c)); offline = true; } else { error = e.message; } });
    }
  }
  List<Post> _parse(Map<String, dynamic> r) => ((r['posts'] as List?) ?? []).map((e) => Post.fromJson(Map<String, dynamic>.from(e))).toList();

  Future<void> _add() async {
    final ok = await Navigator.push<bool>(context, MaterialPageRoute(builder: (_) => const AddPostScreen()));
    if (ok == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    final list = posts;
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(onPressed: _add, icon: const Icon(Icons.add_a_photo, size: 28),
          label: Text(context.tr('add_post'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
      floatingActionButtonLocation: FloatingActionButtonLocation.centerFloat,
      body: error != null && list == null ? ErrorView(error!, onRetry: _load) : list == null ? const LoadingView() : RefreshIndicator(onRefresh: _load, child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 100),
        children: [
          if (offline) const OfflineBanner(),
          Card(color: const Color(0xFFFFF8E1), child: ListTile(
            leading: const Text('📊', style: TextStyle(fontSize: 34)),
            title: Text(context.tr('analyze_plan'), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
            subtitle: Text(context.tr('buyers_want')),
            trailing: const Icon(Icons.arrow_forward_ios),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const InsightsScreen())))),
          const SizedBox(height: 14),
          if (list.isEmpty) EmptyView(emoji: '🧺', text: context.tr('no_posts_yet'), hint: context.tr('no_posts_hint')),
          for (final p in list) Padding(padding: const EdgeInsets.only(bottom: 14), child: PostCard(
            post: p, showStatus: true,
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: p.id))).then((_) => _load()),
            footer: Row(children: [
              _stat(Icons.visibility, '${p.views}'), _stat(Icons.call, '${p.calls}'), _stat(Icons.chat, '${p.chats}'),
              const Spacer(),
              if (p.status == 'active') Text('${context.tr('ends_on')}: ${p.expiresAt.length >= 10 ? p.expiresAt.substring(0, 10) : p.expiresAt}', style: const TextStyle(color: Colors.black54, fontSize: 14)),
            ]),
          )),
        ],
      )),
    );
  }

  Widget _stat(IconData i, String v) => Padding(padding: const EdgeInsets.only(right: 14), child: Row(children: [Icon(i, size: 18, color: Colors.black54), const SizedBox(width: 4), Text(v, style: const TextStyle(fontSize: 15))]));
}

/// A photo/video in the post being written: already on the server (editing) or a new file on the phone.
class _Media {
  final String kind;      // image | video
  final int? uploadId;    // set once uploaded
  final String? url;      // existing media
  final File? file;       // new media
  _Media({required this.kind, this.uploadId, this.url, this.file});
  _Media uploaded(int id) => _Media(kind: kind, uploadId: id, url: url, file: file);
}

/// Add (or edit) a post in simple steps, one per screen.
class AddPostScreen extends StatefulWidget {
  final Post? edit;
  const AddPostScreen({super.key, this.edit});
  @override
  State<AddPostScreen> createState() => _AddPostScreenState();
}

class _AddPostScreenState extends State<AddPostScreen> {
  final api = Api.instance;
  final picker = ImagePicker();
  int step = 0;
  List<Market>? markets;
  Market? market;
  List<Item>? items;
  Item? item;
  final media = <_Media>[];
  final qtyC = TextEditingController(), priceC = TextEditingController(), descC = TextEditingController();
  String unit = 'kg';
  String? availableFrom;
  bool organic = false, busy = false;
  double? lat, lng;
  String? placeLabel;              // full address of the GPS point, when taken
  bool locating = false;
  // voice description: an existing one (editing) and/or a new recording
  int? voiceUploadId;
  String? voiceUrl;
  File? voiceFile;
  String progress = '';
  List<String> units = const ['kg', 'quintal', 'ton', 'count', 'litre', 'dozen', 'bunch', 'acre'];

  bool get editing => widget.edit != null;

  @override
  void initState() {
    super.initState();
    final e = widget.edit;
    if (e != null) {
      step = 2;
      qtyC.text = qty(e.quantity).replaceAll(',', '');
      priceC.text = qty(e.price).replaceAll(',', '');
      descC.text = e.description ?? '';
      unit = e.unit;
      availableFrom = e.availableFrom;
      organic = e.organic;
      for (final m in e.media) {
        if (m['kind'] == 'audio') { voiceUploadId = m['id']; voiceUrl = m['url']; }
        else { media.add(_Media(kind: m['kind'], uploadId: m['id'], url: m['url'])); }
      }
      _loadItemForEdit(e);
    }
    _loadMarkets();
  }

  Future<void> _loadMarkets() async {
    try { final r = await api.get('/api/markets'); setState(() => markets = ((r['markets'] as List).map((e) => Market.fromJson(Map<String, dynamic>.from(e)))).toList()); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
  }

  Future<void> _loadItems(Market m) async {
    setState(() { market = m; items = null; step = 1; });
    try { final r = await api.get('/api/markets/${m.id}/items'); setState(() => items = ((r['items'] as List).map((e) => Item.fromJson(Map<String, dynamic>.from(e)))).toList()); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
  }

  Future<void> _loadItemForEdit(Post p) async {
    try {
      final r = await api.get('/api/items/${p.itemId}');
      final it = Item.fromJson({...Map<String, dynamic>.from(r['item']), 'mandi': r['mandi']});
      setState(() => item = it);
    } catch (_) {}
  }

  int get photoCount => media.where((m) => m.kind == 'image').length;
  bool get hasVideo => media.any((m) => m.kind == 'video');

  Future<void> _pickPhoto(ImageSource src) async {
    if (photoCount >= 6) return;
    try {
      if (src == ImageSource.gallery) {
        final xs = await picker.pickMultiImage(maxWidth: 1600, imageQuality: 70, limit: 6 - photoCount);
        setState(() { for (final x in xs.take(6 - photoCount)) { media.add(_Media(kind: 'image', file: File(x.path))); } });
      } else {
        final x = await picker.pickImage(source: src, maxWidth: 1600, imageQuality: 70);
        if (x != null) setState(() => media.add(_Media(kind: 'image', file: File(x.path))));
      }
    } catch (e) { if (mounted) snack(context, '$e', error: true); }
  }

  Future<void> _pickVideo() async {
    final src = await showModalBottomSheet<ImageSource>(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
      ListTile(leading: const Icon(Icons.videocam, size: 30), title: Text(context.tr('add_video'), style: const TextStyle(fontSize: 18)), onTap: () => Navigator.pop(c, ImageSource.camera)),
      ListTile(leading: const Icon(Icons.video_library, size: 30), title: Text(context.tr('from_gallery'), style: const TextStyle(fontSize: 18)), onTap: () => Navigator.pop(c, ImageSource.gallery)),
    ])));
    if (src == null) return;
    try {
      final x = await picker.pickVideo(source: src, maxDuration: const Duration(seconds: 60));
      if (x == null) return;
      final f = File(x.path);
      if (await f.length() > 60 * 1024 * 1024) { if (mounted) snack(context, 'Video is too big (max 60 MB). Record a shorter one.', error: true); return; }
      setState(() => media.add(_Media(kind: 'video', file: f)));
    } catch (e) { if (mounted) snack(context, '$e', error: true); }
  }

  /// Today's mandi price converted to the chosen unit, as a hint next to the price box.
  String? _mandiHint() {
    final m = item?.mandi;
    if (m == null) return null;
    if (!m.perKg) return '${context.tr('mandi_today')}: ${rupees(m.min)}–${rupees(m.max)} ${context.tr(m.basisKey)}  (${context.tr('modal')} ${rupees(m.modal)})';
    final kg = m.modalKg!;
    final perUnit = switch (unit) { 'kg' => kg, 'quintal' => m.modal, 'ton' => m.modal * 10, _ => null };
    if (perUnit == null) return '${context.tr('mandi_today')}: ${rupees(kg)} / ${context.unit('kg')}';
    return '${context.tr('mandi_today')}: ${rupees(perUnit)} / ${context.unit(unit)}  (${rupees(m.minKg! * (perUnit / kg))}–${rupees(m.maxKg! * (perUnit / kg))})';
  }

  bool _canNext() => switch (step) {
        0 => market != null, 1 => item != null, 2 => photoCount > 0,
        3 => (double.tryParse(qtyC.text) ?? 0) > 0 && (double.tryParse(priceC.text) ?? 0) > 0,
        _ => true,
      };

  void _next() {
    if (!_canNext()) { snack(context, step == 2 ? context.tr('need_photo') : context.tr(step == 3 ? 'step_details' : 'step_item'), error: true); return; }
    setState(() => step++);
  }

  Future<void> _submit() async {
    setState(() => busy = true);
    try {
      // upload new files one by one (already uploaded ones are kept if a retry is needed)
      for (var i = 0; i < media.length; i++) {
        final m = media[i];
        if (m.uploadId != null) continue;
        setState(() => progress = '${context.tr('uploading')} ${i + 1}/${media.length}');
        final r = await api.upload(m.file!);
        media[i] = m.uploaded((r['id'] as num).toInt());
      }
      if (voiceFile != null) {
        setState(() => progress = context.tr('uploading'));
        final r = await api.upload(voiceFile!, asAudio: true);
        voiceUploadId = (r['id'] as num).toInt();
        voiceFile = null;
        voiceUrl = AppConfig.url(r['url'] as String?);
      }
      setState(() => progress = '');
      final body = {
        'itemId': item!.id, 'quantity': double.parse(qtyC.text), 'unit': unit, 'price': double.parse(priceC.text),
        'description': descC.text, 'availableFrom': availableFrom, 'organic': organic,
        'mediaIds': [...media.map((m) => m.uploadId), if (voiceUploadId != null) voiceUploadId],
        if (lat != null) 'lat': lat, if (lng != null) 'lng': lng,
      };
      if (editing) { await api.patch('/api/posts/${widget.edit!.id}', body); }
      else { await api.post('/api/posts', body); }
      if (!mounted) return;
      snack(context, editing ? context.tr('save') : context.tr('posted'));
      Navigator.pop(context, true);
    } on ApiException catch (e) {
      if (mounted) snack(context, e.message, error: true);
    } finally { if (mounted) setState(() { busy = false; progress = ''; }); }
  }

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    final titles = ['step_market', 'step_item', 'step_photos', 'step_details', 'step_desc'];
    final first = editing ? 2 : 0;
    return Scaffold(
      appBar: AppBar(title: Text(context.tr(editing ? 'edit' : 'add_post'))),
      body: SafeArea(child: Column(children: [
        LinearProgressIndicator(value: (step - first + 1) / (5 - first), minHeight: 6, color: AppTheme.orange),
        Padding(padding: const EdgeInsets.fromLTRB(16, 14, 16, 6), child: Row(children: [
          if (item != null && step > 1) ...[ItemAvatar(item!.names, size: 40), const SizedBox(width: 10)],
          Expanded(child: Text(context.tr(titles[step]), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold))),
        ])),
        Expanded(child: switch (step) {
          0 => _grid(markets, (Market m) => _tile(m.names, kn, () => _loadItems(m), selected: market?.id == m.id)),
          1 => _grid(items, (Item it) => _tile(it.names, kn, () { setState(() { item = it; unit = it.defaultUnit; step = 2; }); }, selected: item?.id == it.id)),
          2 => _photosStep(),
          3 => _detailsStep(),
          _ => _descStep(),
        }),
        if (step >= 2) Padding(padding: const EdgeInsets.all(14), child: Row(children: [
          if (step > first) Expanded(child: OutlinedButton(onPressed: busy ? null : () => setState(() => step--), child: Text(context.tr('back')))),
          if (step > first) const SizedBox(width: 12),
          Expanded(flex: 2, child: ElevatedButton(
            onPressed: busy ? null : (step == 4 ? _submit : _next),
            child: busy ? Row(mainAxisAlignment: MainAxisAlignment.center, children: [const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 3)), const SizedBox(width: 12), Flexible(child: Text(progress, style: const TextStyle(fontSize: 15)))])
                : Text(context.tr(step == 4 ? (editing ? 'save' : 'post_now') : 'next')))),
        ])),
        if (step == 1) Padding(padding: const EdgeInsets.all(14), child: OutlinedButton(onPressed: () => setState(() => step = 0), child: Text(context.tr('back')))),
      ])),
    );
  }

  Widget _grid<T>(List<T>? list, Widget Function(T) tile) => list == null ? const LoadingView() : GridView.count(
      crossAxisCount: 3, padding: const EdgeInsets.all(12), mainAxisSpacing: 12, crossAxisSpacing: 12, childAspectRatio: 0.82,
      children: [for (final x in list) tile(x)]);

  Widget _tile(Named n, bool kn, VoidCallback onTap, {bool selected = false}) => Card(
      color: selected ? AppTheme.greenLight : null,
      child: InkWell(onTap: onTap, borderRadius: BorderRadius.circular(16), child: Padding(padding: const EdgeInsets.all(8), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        ItemAvatar(n, size: 60), const SizedBox(height: 8),
        Text(n.name(kn), textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
      ]))));

  Widget _photosStep() => ListView(padding: const EdgeInsets.all(16), children: [
    Text(context.tr('step_photos_hint'), style: const TextStyle(fontSize: 16, color: Colors.black54)),
    const SizedBox(height: 14),
    Row(children: [
      Expanded(child: _bigAction(Icons.photo_camera, context.tr('take_photo'), () => _pickPhoto(ImageSource.camera), enabled: photoCount < 6)),
      const SizedBox(width: 10),
      Expanded(child: _bigAction(Icons.photo_library, context.tr('from_gallery'), () => _pickPhoto(ImageSource.gallery), enabled: photoCount < 6)),
      const SizedBox(width: 10),
      Expanded(child: _bigAction(Icons.videocam, context.tr('add_video'), _pickVideo, enabled: !hasVideo)),
    ]),
    const SizedBox(height: 16),
    Wrap(spacing: 10, runSpacing: 10, children: [
      for (var i = 0; i < media.length; i++) Stack(children: [
        ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 104, height: 104, child: media[i].kind == 'video'
            ? Container(color: Colors.black87, child: const Icon(Icons.play_circle, color: Colors.white, size: 48))
            : media[i].file != null ? Image.file(media[i].file!, fit: BoxFit.cover, cacheWidth: 300) : CachedNetworkImage(imageUrl: media[i].url!, fit: BoxFit.cover))),
        Positioned(right: 0, top: 0, child: IconButton.filled(style: IconButton.styleFrom(backgroundColor: Colors.black54), iconSize: 20, icon: const Icon(Icons.close), onPressed: () => setState(() => media.removeAt(i)))),
        if (i == 0 && media[i].kind == 'image') Positioned(left: 6, bottom: 6, child: Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2), color: Colors.black54, child: const Text('⭐', style: TextStyle(color: Colors.white)))),
      ]),
    ]),
    const SizedBox(height: 10),
    Text('📷 $photoCount / 6   ${hasVideo ? "🎬 1 / 1" : ""}', style: const TextStyle(fontSize: 16)),
  ]);

  Widget _bigAction(IconData icon, String label, VoidCallback onTap, {bool enabled = true}) => Opacity(opacity: enabled ? 1 : 0.4, child: Card(
      color: AppTheme.greenLight,
      child: InkWell(onTap: enabled ? onTap : null, borderRadius: BorderRadius.circular(16), child: Padding(padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 6), child: Column(children: [
        Icon(icon, size: 40, color: AppTheme.green), const SizedBox(height: 6),
        Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
      ])))));

  Widget _detailsStep() {
    final hint = _mandiHint();
    return ListView(padding: const EdgeInsets.all(16), children: [
      Text(context.tr('unit'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [for (final u in units) ChoiceChip(label: Text(context.unit(u), style: const TextStyle(fontSize: 17)), selected: unit == u, onSelected: (_) => setState(() => unit = u))]),
      const SizedBox(height: 18),
      TextField(controller: qtyC, keyboardType: const TextInputType.numberWithOptions(decimal: true), style: const TextStyle(fontSize: 22), onChanged: (_) => setState(() {}),
          decoration: InputDecoration(labelText: context.tr('quantity'), suffixText: context.unit(unit), prefixIcon: const Icon(Icons.scale))),
      const SizedBox(height: 16),
      TextField(controller: priceC, keyboardType: const TextInputType.numberWithOptions(decimal: true), style: const TextStyle(fontSize: 22), onChanged: (_) => setState(() {}),
          decoration: InputDecoration(labelText: context.tr('your_price'), prefixText: '₹ ', suffixText: '/ ${context.unit(unit)}', prefixIcon: const Icon(Icons.currency_rupee))),
      if (hint != null) Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFFF8E1), borderRadius: BorderRadius.circular(12)),
          child: Row(children: [const Text('📈', style: TextStyle(fontSize: 24)), const SizedBox(width: 10), Expanded(child: Text(hint, style: const TextStyle(fontSize: 16)))])),
      const SizedBox(height: 18),
      Text(context.tr('available_from'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
      const SizedBox(height: 8),
      Wrap(spacing: 8, children: [
        ChoiceChip(label: Text(context.tr('available_now'), style: const TextStyle(fontSize: 17)), selected: availableFrom == null, onSelected: (_) => setState(() => availableFrom = null)),
        ChoiceChip(label: Text(availableFrom ?? context.tr('pick_date'), style: const TextStyle(fontSize: 17)), selected: availableFrom != null, avatar: const Icon(Icons.calendar_month),
            onSelected: (_) async {
              final now = DateTime.now();
              final d = await showDatePicker(context: context, firstDate: now, lastDate: now.add(const Duration(days: 180)), initialDate: now.add(const Duration(days: 7)));
              if (d != null) setState(() => availableFrom = '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}');
            }),
      ]),
      const SizedBox(height: 10),
      SwitchListTile(contentPadding: EdgeInsets.zero, value: organic, onChanged: (v) => setState(() => organic = v), title: Text('🌿 ${context.tr('organic')}', style: const TextStyle(fontSize: 18))),
    ]);
  }

  Widget _descStep() {
    final s = context.read<AppState>();
    final u = s.user!;
    return ListView(padding: const EdgeInsets.all(16), children: [
      // speak in any language: works on every phone (it is a recording, not speech-to-text)
      VoiceRecorderBox(file: voiceFile, url: voiceFile == null ? voiceUrl : null, onFile: (f) => setState(() {
        voiceFile = f;
        if (f == null) { voiceUploadId = null; voiceUrl = null; }
      })),
      const SizedBox(height: 12),
      TextField(controller: descC, minLines: 3, maxLines: 8, maxLength: 1500, style: const TextStyle(fontSize: 18), decoration: InputDecoration(labelText: context.tr('description'), alignLabelWithHint: true)),
      const SizedBox(height: 6),
      Card(child: ListTile(
        leading: locating ? const SizedBox(width: 30, height: 30, child: CircularProgressIndicator(strokeWidth: 3)) : const Icon(Icons.place, color: AppTheme.green, size: 30),
        title: Text(placeLabel ?? [u.village, u.taluk, s.districtName(u.district)].where((x) => x != null && x.isNotEmpty).join(', '), style: const TextStyle(fontSize: 17)),
        subtitle: Text(context.tr(locating ? 'getting_location' : lat != null ? 'location_saved' : 'use_location')),
        trailing: const Icon(Icons.my_location),
        onTap: locating ? null : () async {
          setState(() => locating = true);
          final r = await findLocation();
          if (!mounted) return;
          setState(() => locating = false);
          final p = r.position;
          if (p == null) { snack(context, context.tr(locationProblemKey(r.problem)), error: true); return; }
          setState(() { lat = p.latitude; lng = p.longitude; placeLabel = r.label; });
          snack(context, context.tr('location_saved'));
        },
      )),
      const SizedBox(height: 16),
      // summary before posting
      Card(color: AppTheme.greenLight, child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (item != null) Text('${item!.names.emoji ?? ''} ${item!.names.name(context.kn)}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
        Text('${qtyC.text} ${context.unit(unit)} · ${rupees(double.tryParse(priceC.text) ?? 0)} / ${context.unit(unit)}', style: const TextStyle(fontSize: 18)),
        Text('📷 $photoCount  ${hasVideo ? "🎬 1" : ""}  ${voiceFile != null || voiceUrl != null ? "🎤 1" : ""}  ${organic ? "🌿" : ""}  ${availableFrom != null ? "📅 $availableFrom" : ""}', style: const TextStyle(fontSize: 16)),
      ]))),
    ]);
  }
}
