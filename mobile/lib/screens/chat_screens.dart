import 'dart:async';
import 'dart:io';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:record/record.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/api.dart';
import '../config.dart';
import '../l10n.dart';
import '../state/app_state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/media.dart';
import '../widgets/voice_recorder.dart';
import '../services/location.dart';
import 'buy_screens.dart';

/// All chats of the user, newest first, with unread counts.
class ChatListScreen extends StatefulWidget {
  const ChatListScreen({super.key});
  @override
  State<ChatListScreen> createState() => _ChatListScreenState();
}

class _ChatListScreenState extends State<ChatListScreen> {
  List<Map<String, dynamic>>? chats;
  String? error;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final r = await Api.instance.get('/api/chats'); setState(() { chats = (r['chats'] as List).map((e) => Map<String, dynamic>.from(e)).toList(); error = null; }); }
    on ApiException catch (e) { setState(() => error = e.message); }
  }

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('chats'))),
      body: error != null && chats == null ? ErrorView(error!, onRetry: _load) : chats == null ? const LoadingView() : chats!.isEmpty
          ? EmptyView(emoji: '💬', text: context.tr('no_chats'))
          : RefreshIndicator(onRefresh: _load, child: ListView.separated(
              itemCount: chats!.length, separatorBuilder: (_, __) => const Divider(height: 1),
              itemBuilder: (c, i) {
                final ch = chats![i];
                final other = ch['other'] as Map, post = ch['post'] as Map, item = post['item'] as Map, last = ch['last'] as Map?;
                final unread = (ch['unread'] as num).toInt();
                final photo = AppConfig.url(post['photo'] as String?);
                final lastText = last == null ? '' : switch (last['type']) {
                  'text' => '${last['text']}', 'image' => '📷 ${context.tr('photo')}', 'location' => '📍 ${context.tr('location_msg')}', _ => '🎤 ${context.tr('voice_message')}' };
                return ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  leading: ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 56, height: 56, child: photo != null
                      ? CachedNetworkImage(imageUrl: photo, fit: BoxFit.cover)
                      : Container(color: AppTheme.greenLight, alignment: Alignment.center, child: Text('${item['emoji'] ?? '🌱'}', style: const TextStyle(fontSize: 30))))),
                  title: Row(children: [
                    Flexible(child: Text('${other['name']}', style: TextStyle(fontSize: 18, fontWeight: unread > 0 ? FontWeight.w800 : FontWeight.w600), overflow: TextOverflow.ellipsis)),
                    if (other['verified'] == true) const Padding(padding: EdgeInsets.only(left: 4), child: VerifiedBadge()),
                  ]),
                  subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${item['emoji'] ?? ''} ${kn ? item['kn'] : item['en']}', style: const TextStyle(fontSize: 15, color: AppTheme.green)),
                    Text('${last?['mine'] == true ? '${context.tr('you')}: ' : ''}$lastText', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 15, color: unread > 0 ? Colors.black : Colors.black54)),
                  ]),
                  trailing: unread > 0 ? CircleAvatar(radius: 14, backgroundColor: AppTheme.green, child: Text('$unread', style: const TextStyle(color: Colors.white, fontSize: 13))) : null,
                  onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ChatScreen(chatId: (ch['id'] as num).toInt()))).then((_) => _load()),
                );
              },
            )),
    );
  }
}

/// One conversation: text, photo, voice note (tap the mic, then send), Call button. Checks for new messages every 4 seconds while open.
class ChatScreen extends StatefulWidget {
  final int chatId;
  const ChatScreen({super.key, required this.chatId});
  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final api = Api.instance;
  final textC = TextEditingController();
  final scroll = ScrollController();
  final recorder = AudioRecorder();
  Map<String, dynamic>? chat;
  final messages = <Map<String, dynamic>>[];
  int? seenUpTo;
  String? error;
  Timer? poll;
  bool sending = false, recording = false;
  DateTime? recStart;

  @override
  void initState() {
    super.initState();
    _load();
    poll = Timer.periodic(const Duration(seconds: 4), (_) => _load(newer: true));
  }

  @override
  void dispose() { poll?.cancel(); recorder.dispose(); super.dispose(); }

  Future<void> _load({bool newer = false}) async {
    try {
      final after = newer && messages.isNotEmpty ? messages.last['id'] : null;
      final r = await api.get('/api/chats/${widget.chatId}/messages', {'after': after});
      final list = (r['messages'] as List).map((e) => Map<String, dynamic>.from(e)).toList();
      if (!mounted) return;
      final had = messages.length;
      setState(() {
        chat = Map<String, dynamic>.from(r['chat']);
        seenUpTo = (r['seenUpTo'] as num?)?.toInt();
        if (after == null) messages..clear()..addAll(list);
        else { for (final m in list) { if (!messages.any((x) => x['id'] == m['id'])) messages.add(m); } }
        error = null;
      });
      if (messages.length != had) _toBottom();
    } on ApiException catch (e) { if (mounted && chat == null) setState(() => error = e.message); }
  }

  void _toBottom() => WidgetsBinding.instance.addPostFrameCallback((_) { if (scroll.hasClients) scroll.animateTo(scroll.position.maxScrollExtent + 200, duration: const Duration(milliseconds: 250), curve: Curves.easeOut); });

  Future<void> _send(Map<String, dynamic> body) async {
    setState(() => sending = true);
    try {
      final r = await api.post('/api/chats/${widget.chatId}/messages', body);
      setState(() => messages.add(Map<String, dynamic>.from(r['message'])));
      _toBottom();
    } on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
    finally { if (mounted) setState(() => sending = false); }
  }

  Future<void> _sendText() async {
    final t = textC.text.trim();
    if (t.isEmpty) return;
    textC.clear();
    await _send({'type': 'text', 'text': t});
  }

  /// 📎: photo from camera / gallery, or the current location.
  Future<void> _attach() async {
    final pick = await showModalBottomSheet<String>(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
      ListTile(leading: const Icon(Icons.photo_camera, size: 30, color: AppTheme.green), title: Text(context.tr('take_photo'), style: const TextStyle(fontSize: 18)), onTap: () => Navigator.pop(c, 'camera')),
      ListTile(leading: const Icon(Icons.photo_library, size: 30, color: AppTheme.green), title: Text(context.tr('from_gallery'), style: const TextStyle(fontSize: 18)), onTap: () => Navigator.pop(c, 'gallery')),
      ListTile(leading: const Icon(Icons.location_on, size: 30, color: Colors.red), title: Text(context.tr('share_location'), style: const TextStyle(fontSize: 18)), onTap: () => Navigator.pop(c, 'location')),
    ])));
    if (pick == 'location') { await _sendLocation(); return; }
    if (pick != null) await _sendPhoto(pick == 'camera' ? ImageSource.camera : ImageSource.gallery);
  }

  Future<void> _sendLocation() async {
    final name = '${(chat?['other'] as Map?)?['name'] ?? ''}';
    if (!await confirm(context, '${context.tr('share_location_confirm')} $name?')) return;
    if (!mounted) return;
    setState(() => sending = true);
    snack(context, context.tr('getting_location'));
    final r = await findLocation();
    if (!mounted) return;
    final p = r.position;
    if (p == null) { setState(() => sending = false); snack(context, context.tr(locationProblemKey(r.problem)), error: true); return; }
    await _send({'type': 'location', 'lat': p.latitude, 'lng': p.longitude, 'text': r.address?.full});
  }

  Future<void> _sendPhoto(ImageSource src) async {
    final x = await ImagePicker().pickImage(source: src, maxWidth: 1400, imageQuality: 70);
    if (x == null) return;
    setState(() => sending = true);
    try { final up = await api.upload(File(x.path)); await _send({'type': 'image', 'uploadId': up['id']}); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
    finally { if (mounted) setState(() => sending = false); }
  }

  Future<void> _startRec() async {
    if (!await startVoiceRecording(context, recorder)) return;
    if (mounted) setState(() { recording = true; recStart = DateTime.now(); });
  }

  Future<void> _stopRec({bool cancel = false}) async {
    if (!recording) return;
    final path = await recorder.stop();
    final long = recStart != null && DateTime.now().difference(recStart!) > const Duration(milliseconds: 800);
    setState(() => recording = false);
    if (cancel || path == null || !long) return;
    setState(() => sending = true);
    try { final up = await api.upload(File(path), asAudio: true); await _send({'type': 'audio', 'uploadId': up['id']}); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
    finally { if (mounted) setState(() => sending = false); }
  }

  Future<void> _call() async {
    try { final r = await api.post('/api/chats/${widget.chatId}/call'); await launchUrl(Uri(scheme: 'tel', path: r['phone'])); }
    on ApiException catch (e) { if (mounted) snack(context, e.message, error: true); }
  }

  @override
  Widget build(BuildContext context) {
    final me = context.read<AppState>().user!;
    final other = chat?['other'] as Map?;
    final blocked = chat?['blocked'] == true;
    return Scaffold(
      appBar: AppBar(
        title: other == null ? null : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${other['name']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
          Text(context.tr(me.isFarmer ? 'buyer' : 'farmer'), style: const TextStyle(fontSize: 14, color: Colors.white70)),
        ]),
        actions: [
          if (chat != null) IconButton(iconSize: 26, tooltip: context.tr('about_post'), icon: const Icon(Icons.info_outline),
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => PostDetailScreen(postId: (chat!['postId'] as num).toInt())))),
          if (!blocked) IconButton(iconSize: 28, tooltip: context.tr('call'), icon: const Icon(Icons.call), onPressed: _call),
        ],
      ),
      body: error != null ? ErrorView(error!, onRetry: _load) : chat == null ? const LoadingView() : Column(children: [
        Expanded(child: ListView.builder(
          controller: scroll, padding: const EdgeInsets.all(12), itemCount: messages.length,
          itemBuilder: (c, i) {
            final m = messages[i];
            final mine = m['senderId'] == me.id;
            final isLastMine = mine && seenUpTo != null && m['id'] == seenUpTo;
            return Align(alignment: mine ? Alignment.centerRight : Alignment.centerLeft, child: Container(
              margin: const EdgeInsets.symmetric(vertical: 4),
              padding: EdgeInsets.all(m['type'] == 'image' ? 4 : 12),
              constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
              decoration: BoxDecoration(color: mine ? const Color(0xFFDCF8C6) : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: Colors.black12)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                switch (m['type']) {
                  'image' => GestureDetector(onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => Scaffold(backgroundColor: Colors.black, appBar: AppBar(backgroundColor: Colors.black),
                      body: InteractiveViewer(child: Center(child: CachedNetworkImage(imageUrl: AppConfig.url(m['url'])!)))))),
                      child: ClipRRect(borderRadius: BorderRadius.circular(10), child: CachedNetworkImage(imageUrl: AppConfig.url(m['url'])!, width: 220, fit: BoxFit.cover))),
                  'audio' => AudioBubble(url: AppConfig.url(m['url'])!, color: AppTheme.green),
                  'location' => _LocationCard(lat: (m['lat'] as num).toDouble(), lng: (m['lng'] as num).toDouble(), address: m['text'] as String?),
                  _ => Text('${m['text']}', style: const TextStyle(fontSize: 18)),
                },
                const SizedBox(height: 2),
                Text('${_time(m['createdAt'])}${isLastMine ? ' · ✓✓ ${context.tr('seen')}' : ''}', style: const TextStyle(fontSize: 12, color: Colors.black45)),
              ]),
            ));
          },
        )),
        if (blocked) Container(width: double.infinity, color: Colors.red.shade50, padding: const EdgeInsets.all(14), child: Text(context.tr('chat_blocked'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 17)))
        else SafeArea(child: Container(color: Colors.white, padding: const EdgeInsets.fromLTRB(6, 6, 6, 6), child: recording
            ? Row(children: [
                const SizedBox(width: 12), const Icon(Icons.fiber_manual_record, color: Colors.red), const SizedBox(width: 8),
                Expanded(child: Text(context.tr('recording'), style: const TextStyle(fontSize: 17))),
                IconButton(iconSize: 30, icon: const Icon(Icons.delete, color: Colors.red), onPressed: () => _stopRec(cancel: true)),
                IconButton.filled(iconSize: 30, icon: const Icon(Icons.send), onPressed: () => _stopRec()),
              ])
            : Row(children: [
                IconButton(iconSize: 30, icon: const Icon(Icons.add_circle, color: AppTheme.green), tooltip: context.tr('photo'), onPressed: sending ? null : _attach),
                Expanded(child: TextField(controller: textC, minLines: 1, maxLines: 4, style: const TextStyle(fontSize: 18), textCapitalization: TextCapitalization.sentences, onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(hintText: context.tr('type_message'), contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12), border: OutlineInputBorder(borderRadius: BorderRadius.circular(24))))),
                const SizedBox(width: 4),
                if (sending) const Padding(padding: EdgeInsets.all(12), child: SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 3)))
                else if (textC.text.trim().isNotEmpty) IconButton.filled(iconSize: 30, icon: const Icon(Icons.send), onPressed: _sendText)
                else Tooltip(message: context.tr('hold_to_record'), child: GestureDetector(
                    onTap: _startRec,
                    child: const CircleAvatar(radius: 26, backgroundColor: AppTheme.green, child: Icon(Icons.mic, color: Colors.white, size: 30)))),
              ]))),
      ]),
    );
  }

  String _time(dynamic s) {
    final d = DateTime.tryParse('${s}Z'.replaceFirst(' ', 'T'))?.toLocal();
    if (d == null) return '';
    final now = DateTime.now();
    final hm = '${d.hour % 12 == 0 ? 12 : d.hour % 12}:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'AM' : 'PM'}';
    return d.day == now.day && d.month == now.month && d.year == now.year ? hm : '${d.day}/${d.month} $hm';
  }
}

/// A shared location in chat: full address + open in Google Maps / start directions.
class _LocationCard extends StatelessWidget {
  final double lat, lng;
  final String? address;
  const _LocationCard({required this.lat, required this.lng, this.address});
  @override
  Widget build(BuildContext context) => SizedBox(width: 250, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        InkWell(onTap: () => launchUrl(mapsPoint(lat, lng), mode: LaunchMode.externalApplication), child: Container(
          height: 90, width: double.infinity,
          decoration: BoxDecoration(color: const Color(0xFFE3F2FD), borderRadius: BorderRadius.circular(10)),
          child: const Center(child: Icon(Icons.location_on, color: Colors.red, size: 54)),
        )),
        const SizedBox(height: 6),
        Text('📍 ${context.tr('location_msg')}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
        Text(address?.isNotEmpty == true ? address! : '${lat.toStringAsFixed(5)}, ${lng.toStringAsFixed(5)}', style: const TextStyle(fontSize: 15)),
        const SizedBox(height: 6),
        Row(children: [
          Expanded(child: OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42), padding: EdgeInsets.zero),
              onPressed: () => launchUrl(mapsPoint(lat, lng), mode: LaunchMode.externalApplication), child: Text(context.tr('open_map'), style: const TextStyle(fontSize: 14)))),
          const SizedBox(width: 6),
          Expanded(child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 42), padding: EdgeInsets.zero),
              onPressed: () => launchUrl(mapsDirections(lat, lng), mode: LaunchMode.externalApplication), child: Text(context.tr('directions'), style: const TextStyle(fontSize: 14)))),
        ]),
      ]));
}
