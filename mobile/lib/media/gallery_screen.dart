import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../config.dart';
import '../portals/downloads.dart' show saveToDownloads;
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'media_net.dart';
import 'media_widgets.dart';

/// How the Gallery talks to the server: the staff app (cookie login, /api/gallery) or the parent app (/api/mobile/gallery).
class GalleryApi {
  const GalleryApi({required this.get, required this.auth, this.post, this.patch, this.delete, required this.base});
  final Future<dynamic> Function(String path) get;
  final Future<dynamic> Function(String path, Map<String, dynamic> body)? post;
  final Future<dynamic> Function(String path, Map<String, dynamic> body)? patch;
  final Future<dynamic> Function(String path)? delete;
  final Map<String, String> auth;
  final String base; // /api/gallery or /api/mobile/gallery
}

/// The school Gallery (the website's Gallery): albums of photos and videos. [manage] = the office (super admin and
/// accountant): create / rename / delete albums, add photos and videos, delete items. Otherwise view and download only.
class GalleryScreen extends StatefulWidget {
  const GalleryScreen({super.key, required this.api, this.manage = false});
  final GalleryApi api;
  final bool manage;
  @override
  State<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends State<GalleryScreen> {
  List<Map<String, dynamic>>? _albums;
  Map<String, dynamic>? _usage;
  String? _error;
  int? _open;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await widget.api.get('${widget.api.base}/albums');
      if (!mounted) return;
      setState(() {
        _albums = ((d['albums'] as List?) ?? []).whereType<Map>().map((a) => Map<String, dynamic>.from(a)).toList();
        _usage = d['usage'] is Map ? Map<String, dynamic>.from(d['usage'] as Map) : null;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() { _albums = []; _error = '$e'; });
    }
  }

  Future<void> _create() async {
    final name = await _askName(context, 'New album', '');
    if (name == null || widget.api.post == null) return;
    try {
      final d = await widget.api.post!('${widget.api.base}/albums', {'name': name});
      await _load();
      if (mounted) setState(() => _open = (d['id'] as num?)?.toInt());
    } catch (e) {
      if (mounted) showSnack(context, '$e', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_open != null) return _AlbumView(id: _open!, api: widget.api, manage: widget.manage, onBack: () { setState(() => _open = null); _load(); });
    final albums = _albums;
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(padding: const EdgeInsets.all(16), children: [
        Row(children: [
          const Expanded(child: Text('Gallery', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
          if (widget.manage) ElevatedButton.icon(onPressed: _create, style: ElevatedButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14)), icon: const Icon(LucideIcons.folderPlus, size: 16), label: const Text('New Album')),
        ]),
        if (widget.manage && _usage != null) _StorageBar(usage: _usage!),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: const TextStyle(color: AppColors.rose700))),
        const SizedBox(height: 10),
        if (albums == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
        if (albums != null && albums.isEmpty) const EmptyNote('No albums yet'),
        for (final a in albums ?? <Map<String, dynamic>>[])
          Card(
            key: ValueKey('album-${a['id']}'),
            margin: const EdgeInsets.only(bottom: 10),
            child: ListTile(
              onTap: () => setState(() => _open = (a['id'] as num).toInt()),
              leading: ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: SizedBox(
                  width: 56,
                  height: 56,
                  child: a['coverUrl'] != null
                      ? Image.network('${AppConfig.apiBaseUrl}${a['coverUrl']}', headers: widget.api.auth, fit: BoxFit.cover, errorBuilder: (_, _, _) => const Icon(LucideIcons.images))
                      : Container(color: AppColors.rose50, child: const Icon(LucideIcons.images, color: AppColors.rose600)),
                ),
              ),
              title: Row(children: [
                if (a['permanent'] == true) const Padding(padding: EdgeInsets.only(right: 4), child: Icon(LucideIcons.lock, size: 14, color: AppColors.amber700)),
                Expanded(child: Text('${a['name']}', style: const TextStyle(fontWeight: FontWeight.w800))),
              ]),
              subtitle: Text('${a['photos'] ?? 0} photos · ${a['videos'] ?? 0} videos'),
              trailing: const Icon(LucideIcons.chevronRight),
            ),
          ),
      ]),
    );
  }
}

class _StorageBar extends StatelessWidget {
  const _StorageBar({required this.usage});
  final Map<String, dynamic> usage;
  @override
  Widget build(BuildContext context) {
    Widget bar(String label, num used, num limit) {
      final p = limit > 0 ? (used / limit).clamp(0.0, 1.0).toDouble() : 0.0;
      return Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('$label: ${usedPercentLabel(used, limit)}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
          const SizedBox(height: 4),
          LinearProgressIndicator(value: p, color: p > 0.9 ? AppColors.rose600 : (p > 0.7 ? AppColors.amber600 : AppColors.emerald600), backgroundColor: AppColors.gray200),
        ]),
      );
    }

    return Column(children: [
      bar('All photos & videos', (usage['used'] as num?) ?? 0, (usage['limit'] as num?) ?? 1),
      bar('Permanent Album', (usage['permanentUsed'] as num?) ?? 0, (usage['permanentLimit'] as num?) ?? 1),
    ]);
  }
}

/// "12% used" for the storage bars; "Less than 1% used" for a tiny non-zero amount. Sizes are not shown, only the %.
String usedPercentLabel(num used, num limit) {
  if (limit <= 0) return '0% used';
  final p = used / limit * 100;
  if (p > 0 && p < 1) return 'Less than 1% used';
  return '${p.clamp(0, 100).round()}% used';
}

Future<String?> _askName(BuildContext context, String title, String initial) async {
  final c = TextEditingController(text: initial);
  final r = await showDialog<String>(
    context: context,
    builder: (d) => AlertDialog(
      title: Text(title),
      content: TextField(controller: c, autofocus: true, maxLength: 80, decoration: const InputDecoration(hintText: 'Album name')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(d), child: const Text('Cancel')),
        TextButton(onPressed: () => Navigator.pop(d, c.text.trim()), child: const Text('Save')),
      ],
    ),
  );
  return (r == null || r.isEmpty) ? null : r;
}

class _AlbumView extends StatefulWidget {
  const _AlbumView({required this.id, required this.api, required this.manage, required this.onBack});
  final int id;
  final GalleryApi api;
  final bool manage;
  final VoidCallback onBack;
  @override
  State<_AlbumView> createState() => _AlbumViewState();
}

class _AlbumViewState extends State<_AlbumView> {
  Map<String, dynamic>? _album;
  List<MediaItem>? _items;
  String? _error;
  final List<(String, double, String?)> _uploads = []; // name, progress, error

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await widget.api.get('${widget.api.base}/albums/${widget.id}');
      if (!mounted) return;
      setState(() {
        _album = Map<String, dynamic>.from(d['album'] as Map);
        _items = ((d['items'] as List?) ?? []).map(MediaItem.fromJson).whereType<MediaItem>().toList();
      });
    } catch (e) {
      if (mounted) setState(() { _items = []; _error = '$e'; });
    }
  }

  Future<void> _add() async {
    final files = await ImagePicker().pickMultipleMedia();
    if (files.isEmpty) return;
    for (final x in files) {
      final f = File(x.path);
      final lower = x.path.toLowerCase();
      final kind = (lower.endsWith('.mp4') || lower.endsWith('.mov') || (x.mimeType ?? '').startsWith('video/')) ? 'video' : 'photo';
      final idx = _uploads.length;
      setState(() => _uploads.add((x.name, 0, null)));
      void set(double p, [String? err]) { if (mounted) setState(() => _uploads[idx] = (x.name, p, err)); }
      final size = await f.length();
      final max = kind == 'video' ? MediaLimits.videoBytes : MediaLimits.photoBytes;
      if (size > max) { set(0, 'too big (max ${fmtBytes(max)})'); continue; }
      try {
        await uploadMediaFile(file: f, owner: 'gallery', kind: kind, auth: widget.api.auth, albumId: widget.id, onProgress: (p) => set(p));
        set(1);
      } catch (e) {
        set(0, '$e');
      }
    }
    await _load();
    if (mounted) setState(() => _uploads.removeWhere((u) => u.$3 == null));
  }

  Future<bool> _sure(String text) async =>
      await showDialog<bool>(
        context: context,
        builder: (d) => AlertDialog(content: Text(text), actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('Delete', style: TextStyle(color: AppColors.rose600))),
        ]),
      ) ==
      true;

  Future<void> _deleteItem(MediaItem m) async {
    if (!await _sure('Delete this ${m.kind}? It cannot be brought back.')) return;
    try {
      await widget.api.delete!('/api/media/${m.id}');
      await _load();
    } catch (e) {
      if (mounted) showSnack(context, '$e', error: true);
    }
  }

  Future<void> _rename() async {
    final name = await _askName(context, 'Rename album', '${_album?['name'] ?? ''}');
    if (name == null) return;
    try {
      await widget.api.patch!('${widget.api.base}/albums/${widget.id}', {'name': name});
      await _load();
    } catch (e) {
      if (mounted) showSnack(context, '$e', error: true);
    }
  }

  Future<void> _deleteAlbum() async {
    if (!await _sure('Delete the album "${_album?['name']}" and all ${_items?.length ?? 0} photos and videos in it?')) return;
    try {
      await widget.api.delete!('${widget.api.base}/albums/${widget.id}');
      widget.onBack();
    } catch (e) {
      if (mounted) showSnack(context, '$e', error: true);
    }
  }

  Future<void> _downloadPhoto(MediaItem m) async {
    try {
      final bytes = await downloadMediaBytes(m, widget.api.auth);
      if (mounted) await saveToDownloads(context, bytes, m.name);
    } catch (_) {
      if (mounted) showSnack(context, 'Could not download it. Please try again.', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final permanent = _album?['permanent'] == true;
    final items = _items;
    return ListView(padding: const EdgeInsets.all(16), children: [
      Row(children: [
        IconButton(onPressed: widget.onBack, tooltip: 'Back to albums', icon: const Icon(LucideIcons.arrowLeft)),
        Expanded(child: Text('${_album?['name'] ?? 'Album'}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
        if (widget.manage) ...[
          IconButton(onPressed: _rename, tooltip: 'Rename', icon: const Icon(LucideIcons.pencil, size: 18)),
          if (!permanent) IconButton(onPressed: _deleteAlbum, tooltip: 'Delete album', icon: const Icon(LucideIcons.trash2, size: 18, color: AppColors.rose600)),
        ],
      ]),
      Text(permanent ? 'Kept permanently.' : 'Each photo and video is kept for 30 days.', style: const TextStyle(color: AppColors.gray500, fontSize: 12.5)),
      if (widget.manage) ...[
        const SizedBox(height: 8),
        ElevatedButton.icon(onPressed: _add, icon: const Icon(LucideIcons.upload, size: 16), label: const Text('Add photos / videos')),
        const Text('Videos: up to 10 minutes and 60 MB each. Photos: JPEG or PNG up to 10 MB.', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
      ],
      for (final u in _uploads)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: u.$3 != null
              ? Text('${u.$1}: ${u.$3}', style: const TextStyle(color: AppColors.rose700, fontSize: 12))
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${u.$1} · ${(u.$2 * 100).round()}%', style: const TextStyle(fontSize: 12)), LinearProgressIndicator(value: u.$2)]),
        ),
      if (_error != null) Text(_error!, style: const TextStyle(color: AppColors.rose700)),
      const SizedBox(height: 10),
      if (items == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator())),
      if (items != null && items.isEmpty) const EmptyNote('No photos or videos in this album yet'),
      for (final m in items ?? <MediaItem>[])
        if (m.kind == 'photo')
          Card(
            key: ValueKey('gallery-photo-${m.id}'),
            margin: const EdgeInsets.only(bottom: 10),
            clipBehavior: Clip.antiAlias,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Image.network(m.fullUrl, headers: widget.api.auth, height: 220, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox(height: 80, child: Icon(LucideIcons.imageOff))),
              Row(children: [
                Expanded(child: Padding(padding: const EdgeInsets.only(left: 12), child: Text(m.removeOn != null ? 'Removed on ${m.removeOn}' : '', style: const TextStyle(fontSize: 12, color: AppColors.gray500)))),
                TextButton.icon(onPressed: () => _downloadPhoto(m), icon: const Icon(LucideIcons.download, size: 16), label: const Text('Download')),
                if (widget.manage) IconButton(onPressed: () => _deleteItem(m), tooltip: 'Delete', icon: const Icon(LucideIcons.trash2, size: 18, color: AppColors.rose600)),
              ]),
            ]),
          )
        else
          MediaCard(key: ValueKey('gallery-video-${m.id}'), media: m, auth: widget.api.auth, onDelete: widget.manage ? () => _deleteItem(m) : null),
    ]);
  }
}
