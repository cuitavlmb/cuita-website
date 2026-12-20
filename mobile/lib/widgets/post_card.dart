import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../api/models.dart';
import '../l10n.dart';
import 'common.dart';

/// One post in the buyer feed / farmer's list: big photo, item, price, place, distance.
class PostCard extends StatelessWidget {
  final Post post;
  final VoidCallback onTap;
  final bool showStatus;
  final Widget? footer;
  const PostCard({super.key, required this.post, required this.onTap, this.showStatus = false, this.footer});

  @override
  Widget build(BuildContext context) {
    final kn = context.kn;
    final p = post;
    return Card(clipBehavior: Clip.antiAlias, child: InkWell(onTap: onTap, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      AspectRatio(aspectRatio: 16 / 10, child: Stack(fit: StackFit.expand, children: [
        p.photos.isEmpty ? Container(color: Colors.black12, child: Center(child: Text(p.item.emoji ?? '🌱', style: const TextStyle(fontSize: 64))))
            : CachedNetworkImage(imageUrl: p.photos.first, fit: BoxFit.cover, memCacheWidth: 900, placeholder: (_, __) => Container(color: Colors.black12),
                errorWidget: (_, __, ___) => Container(color: Colors.black12, child: const Icon(Icons.broken_image, size: 48))),
        if (p.video != null) const Positioned(right: 10, top: 10, child: CircleAvatar(backgroundColor: Colors.black54, child: Icon(Icons.play_arrow, color: Colors.white))),
        if (p.voice != null) Positioned(right: p.video != null ? 60 : 10, top: 10, child: const CircleAvatar(backgroundColor: Colors.black54, child: Icon(Icons.mic, color: Colors.white))),
        if (p.photos.length > 1) Positioned(left: 10, top: 10, child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(12)),
            child: Text('📷 ${p.photos.length}', style: const TextStyle(color: Colors.white)))),
        if (p.organic) Positioned(left: 10, bottom: 10, child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: Colors.green.shade700, borderRadius: BorderRadius.circular(12)),
            child: Text('🌿 ${kn ? "ಸಾವಯವ" : "Organic"}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)))),
      ])),
      Padding(padding: const EdgeInsets.fromLTRB(14, 12, 14, 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text('${p.item.emoji ?? ''} ${p.item.name(kn)}', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.bold), overflow: TextOverflow.ellipsis)),
          if (showStatus) StatusChip(p.status),
        ]),
        const SizedBox(height: 4),
        Text(priceText(context, p.price, p.unit), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Color(0xFF1B5E20))),
        Text('${qty(p.quantity)} ${context.unit(p.unit)}', style: const TextStyle(fontSize: 16, color: Colors.black87)),
        const SizedBox(height: 6),
        Row(children: [
          const Icon(Icons.place, size: 18, color: Colors.black54),
          const SizedBox(width: 4),
          Expanded(child: Text(p.place(kn), style: const TextStyle(color: Colors.black54, fontSize: 15), overflow: TextOverflow.ellipsis)),
          if (p.km != null) Text('${p.km!.round()} ${context.tr('km_away')}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
        ]),
        if (!showStatus) Row(children: [
          const Icon(Icons.person, size: 18, color: Colors.black54), const SizedBox(width: 4),
          Flexible(child: Text(p.farmer.name, style: const TextStyle(fontSize: 15), overflow: TextOverflow.ellipsis)),
          if (p.farmer.verified) const Padding(padding: EdgeInsets.only(left: 4), child: VerifiedBadge()),
        ]),
        if (p.availableFrom != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('📅 ${context.tr('ready_on')}: ${p.availableFrom}', style: const TextStyle(color: Colors.deepOrange, fontWeight: FontWeight.w600))),
        if (footer != null) ...[const SizedBox(height: 8), footer!],
      ])),
    ])));
  }
}
