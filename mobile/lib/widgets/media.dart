import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

/// Swipeable photos (+ video) of a post; tap a photo to see it full screen with zoom.
class MediaGallery extends StatefulWidget {
  final List<String> photos;
  final String? video;
  const MediaGallery({super.key, required this.photos, this.video});
  @override
  State<MediaGallery> createState() => _MediaGalleryState();
}

class _MediaGalleryState extends State<MediaGallery> {
  int page = 0;
  @override
  Widget build(BuildContext context) {
    final pages = <Widget>[
      for (final p in widget.photos) GestureDetector(onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => _FullPhoto(p))),
          child: CachedNetworkImage(imageUrl: p, fit: BoxFit.cover, placeholder: (_, __) => Container(color: Colors.black12))),
      if (widget.video != null) VideoBox(url: widget.video!),
    ];
    return AspectRatio(aspectRatio: 4 / 3, child: Stack(children: [
      PageView(onPageChanged: (i) => setState(() => page = i), children: pages),
      if (pages.length > 1) Positioned(bottom: 10, left: 0, right: 0, child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        for (var i = 0; i < pages.length; i++) Container(margin: const EdgeInsets.all(3), width: i == page ? 22 : 9, height: 9,
            decoration: BoxDecoration(color: i == page ? Colors.white : Colors.white54, borderRadius: BorderRadius.circular(5))),
      ])),
    ]));
  }
}

class _FullPhoto extends StatelessWidget {
  final String url;
  const _FullPhoto(this.url);
  @override
  Widget build(BuildContext context) => Scaffold(backgroundColor: Colors.black, appBar: AppBar(backgroundColor: Colors.black),
      body: InteractiveViewer(maxScale: 5, child: Center(child: CachedNetworkImage(imageUrl: url))));
}

/// Video that starts when tapped (saves data on slow networks).
class VideoBox extends StatefulWidget {
  final String url;
  const VideoBox({super.key, required this.url});
  @override
  State<VideoBox> createState() => _VideoBoxState();
}

class _VideoBoxState extends State<VideoBox> {
  VideoPlayerController? c;
  bool loading = false;
  @override
  void dispose() { c?.dispose(); super.dispose(); }
  Future<void> _start() async {
    setState(() => loading = true);
    final ctl = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    try { await ctl.initialize(); await ctl.play(); ctl.addListener(() { if (mounted) setState(() {}); }); setState(() { c = ctl; loading = false; }); }
    catch (_) { ctl.dispose(); if (mounted) setState(() => loading = false); }
  }
  @override
  Widget build(BuildContext context) {
    final ctl = c;
    if (ctl == null) {
      return GestureDetector(onTap: loading ? null : _start, child: Container(color: Colors.black87, child: Center(child: loading
          ? const CircularProgressIndicator(color: Colors.white) : const Icon(Icons.play_circle_fill, color: Colors.white, size: 80))));
    }
    return GestureDetector(onTap: () => ctl.value.isPlaying ? ctl.pause() : ctl.play(), child: Container(color: Colors.black, child: Stack(alignment: Alignment.center, children: [
      AspectRatio(aspectRatio: ctl.value.aspectRatio, child: VideoPlayer(ctl)),
      if (!ctl.value.isPlaying) const Icon(Icons.play_circle_fill, color: Colors.white70, size: 72),
      Positioned(left: 0, right: 0, bottom: 0, child: VideoProgressIndicator(ctl, allowScrubbing: true)),
    ])));
  }
}

/// Play button for a voice note (video_player plays audio files too).
class AudioBubble extends StatefulWidget {
  final String url;
  final Color color;
  const AudioBubble({super.key, required this.url, required this.color});
  @override
  State<AudioBubble> createState() => _AudioBubbleState();
}

class _AudioBubbleState extends State<AudioBubble> {
  VideoPlayerController? c;
  bool loading = false;
  @override
  void dispose() { c?.dispose(); super.dispose(); }
  Future<void> _toggle() async {
    if (c == null) {
      setState(() => loading = true);
      final ctl = VideoPlayerController.networkUrl(Uri.parse(widget.url));
      try { await ctl.initialize(); ctl.addListener(() { if (mounted) setState(() {}); }); c = ctl; } catch (_) { ctl.dispose(); }
      if (mounted) setState(() => loading = false);
    }
    final ctl = c;
    if (ctl == null) return;
    if (ctl.value.isPlaying) { await ctl.pause(); }
    else { if (ctl.value.position >= ctl.value.duration) await ctl.seekTo(Duration.zero); await ctl.play(); }
  }
  String _fmt(Duration d) => '${d.inMinutes}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';
  @override
  Widget build(BuildContext context) {
    final v = c?.value;
    final playing = v?.isPlaying ?? false;
    final progress = v == null || v.duration.inMilliseconds == 0 ? 0.0 : v.position.inMilliseconds / v.duration.inMilliseconds;
    return SizedBox(width: 220, child: Row(children: [
      IconButton(iconSize: 36, onPressed: _toggle, icon: loading ? const SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3)) : Icon(playing ? Icons.pause_circle : Icons.play_circle, color: widget.color)),
      Expanded(child: LinearProgressIndicator(value: progress.clamp(0, 1), color: widget.color, backgroundColor: widget.color.withValues(alpha: 0.2))),
      const SizedBox(width: 8),
      Text(v == null ? '🎤' : _fmt(playing ? v.position : v.duration), style: const TextStyle(fontSize: 14)),
    ]));
  }
}
