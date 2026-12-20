import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api/api.dart';
import '../config.dart';
import '../l10n.dart';
import '../services/cache.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/media.dart';

/// Ads tab: only ads added by the admin (web panel). Everyone can see them; no one in the app can add them.
class AdsScreen extends StatefulWidget {
  const AdsScreen({super.key});
  @override
  State<AdsScreen> createState() => _AdsScreenState();
}

class _AdsScreenState extends State<AdsScreen> {
  List<Map<String, dynamic>>? ads;
  String? error;
  bool offline = false;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final r = await Api.instance.get('/api/ads'); Cache.write('ads', r); setState(() { ads = _parse(r); offline = false; error = null; }); }
    on ApiException catch (e) { final c = await Cache.read('ads'); setState(() { if (c != null) { ads = _parse(Map<String, dynamic>.from(c)); offline = true; } else { error = e.message; } }); }
  }
  List<Map<String, dynamic>> _parse(Map<String, dynamic> r) => ((r['ads'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e)).toList();

  @override
  Widget build(BuildContext context) {
    if (error != null && ads == null) return ErrorView(error!, onRetry: _load);
    if (ads == null) return const LoadingView();
    return RefreshIndicator(onRefresh: _load, child: ads!.isEmpty
        ? ListView(children: [const SizedBox(height: 80), EmptyView(emoji: '📢', text: context.tr('no_ads'))])
        : ListView(padding: const EdgeInsets.all(12), children: [
            if (offline) const OfflineBanner(),
            for (final a in ads!) Padding(padding: const EdgeInsets.only(bottom: 14), child: AdCard(ad: a)),
          ]));
  }
}

class AdCard extends StatelessWidget {
  final Map<String, dynamic> ad;
  final bool compact;
  const AdCard({super.key, required this.ad, this.compact = false});
  @override
  Widget build(BuildContext context) {
    final media = ad['media'] as Map?;
    final url = AppConfig.url(media?['url'] as String?);
    final link = ad['link'] as String?, phone = ad['phone'] as String?;
    return Card(color: const Color(0xFFFFFDF5), clipBehavior: Clip.antiAlias, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (url != null) media!['kind'] == 'video'
          ? AspectRatio(aspectRatio: 16 / 9, child: VideoBox(url: url))
          : CachedNetworkImage(imageUrl: url, fit: BoxFit.cover, height: compact ? 130 : null),
      Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2), decoration: BoxDecoration(color: AppTheme.orange, borderRadius: BorderRadius.circular(6)),
              child: Text(context.tr('ads'), style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold))),
          const SizedBox(width: 8),
          Expanded(child: Text('${ad['title']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold))),
        ]),
        if (!compact && ad['body'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${ad['body']}', style: const TextStyle(fontSize: 17))),
        if (link != null || phone != null) Padding(padding: const EdgeInsets.only(top: 10), child: Row(children: [
          if (phone != null) Expanded(child: OutlinedButton.icon(onPressed: () => launchUrl(Uri(scheme: 'tel', path: phone)), icon: const Icon(Icons.call), label: Text(context.tr('call')))),
          if (phone != null && link != null) const SizedBox(width: 10),
          if (link != null) Expanded(child: ElevatedButton.icon(onPressed: () => launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication), icon: const Icon(Icons.open_in_new), label: Text(context.tr('open_link')))),
        ])),
      ])),
    ]));
  }
}
