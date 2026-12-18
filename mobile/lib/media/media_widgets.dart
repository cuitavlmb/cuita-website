import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:video_player/video_player.dart';

import '../portals/downloads.dart' show saveToDownloads;
import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'media_net.dart';

/// Saves a video, voice note or photo to the phone's Downloads, with a "Downloading…" note and a friendly error.
Future<void> downloadMedia(BuildContext context, MediaItem media, Map<String, String> auth) async {
  try {
    showSnack(context, 'Downloading ${media.label.toLowerCase()}…');
    final bytes = await downloadMediaBytes(media, auth);
    if (context.mounted) await saveToDownloads(context, bytes, media.name);
  } catch (e) {
    if (context.mounted) showSnack(context, 'Could not download it. Please try again.', error: true);
  }
}

/// A small "▶ Video 0:19" button plus a Download icon, for lists (e.g. event cards): no big black box.
class VideoButton extends StatelessWidget {
  const VideoButton({super.key, required this.media, required this.auth});
  final MediaItem media;
  final Map<String, String> auth;
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Flexible(
          child: TextButton.icon(
            key: ValueKey('video-button-${media.id}'),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => VideoScreen(media: media, auth: auth))),
            style: TextButton.styleFrom(minimumSize: const Size(0, 32), padding: const EdgeInsets.symmetric(horizontal: 10), backgroundColor: const Color(0xFFF5F3FF), foregroundColor: const Color(0xFF6D28D9), tapTargetSize: MaterialTapTargetSize.shrinkWrap),
            icon: const Icon(LucideIcons.play, size: 14),
            label: Text('Video${media.seconds != null ? ' ${fmtSeconds(media.seconds)}' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
          ),
        ),
        IconButton(
          tooltip: 'Download video',
          constraints: const BoxConstraints(minWidth: 36, minHeight: 36),
          padding: EdgeInsets.zero,
          onPressed: () => downloadMedia(context, media, auth),
          icon: const Icon(LucideIcons.download, size: 16, color: AppColors.gray500),
        ),
      ]);
}

/// A video or voice note: tap to play (a video opens full screen), Download to the phone, and Delete when allowed.
/// Nothing is loaded until it is played, so a list of many items stays light.
class MediaCard extends StatelessWidget {
  const MediaCard({super.key, required this.media, required this.auth, this.onDelete});
  final MediaItem media;
  final Map<String, String> auth;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final isVideo = media.kind == 'video';
    return Container(
      key: ValueKey('media-${media.id}'),
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.gray200)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (isVideo)
          InkWell(
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => VideoScreen(media: media, auth: auth))),
            child: Container(
              height: 150,
              decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(10)),
              alignment: Alignment.center,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Icon(LucideIcons.circlePlay, color: Colors.white, size: 44),
                const SizedBox(height: 4),
                Text('Play video${media.seconds != null ? ' · ${fmtSeconds(media.seconds)}' : ''}', style: const TextStyle(color: Colors.white)),
              ]),
            ),
          )
        else
          AudioPlayerBar(media: media, auth: auth),
        const SizedBox(height: 6),
        Row(children: [
          Expanded(child: Text('${media.label}${media.seconds != null ? ' · ${fmtSeconds(media.seconds)}' : ''} · ${fmtBytes(media.size)}', style: const TextStyle(color: AppColors.gray500, fontSize: 12))),
          TextButton.icon(onPressed: () => downloadMedia(context, media, auth), icon: const Icon(LucideIcons.download, size: 16), label: const Text('Download')),
          if (onDelete != null)
            TextButton.icon(onPressed: onDelete, icon: const Icon(LucideIcons.trash2, size: 16, color: AppColors.rose600), label: const Text('Delete', style: TextStyle(color: AppColors.rose600))),
        ]),
      ]),
    );
  }
}

/// A full-screen video player (the login goes in the request headers; the server answers byte ranges, so skipping works).
class VideoScreen extends StatefulWidget {
  const VideoScreen({super.key, required this.media, required this.auth});
  final MediaItem media;
  final Map<String, String> auth;
  @override
  State<VideoScreen> createState() => _VideoScreenState();
}

class _VideoScreenState extends State<VideoScreen> {
  late final VideoPlayerController _c = VideoPlayerController.networkUrl(Uri.parse(widget.media.fullUrl), httpHeaders: widget.auth);
  String? _error;

  @override
  void initState() {
    super.initState();
    _c.initialize().then((_) {
      if (mounted) setState(() {});
      _c.play();
    }).catchError((Object _) {
      if (mounted) setState(() => _error = 'Could not play this video.');
    });
    _c.addListener(() { if (mounted) setState(() {}); });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final v = _c.value;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(backgroundColor: Colors.black, foregroundColor: Colors.white, title: Text(widget.media.name, maxLines: 1, overflow: TextOverflow.ellipsis)),
      body: Center(
        child: _error != null
            ? Text(_error!, style: const TextStyle(color: Colors.white))
            : !v.isInitialized
                ? const CircularProgressIndicator()
                : Column(mainAxisSize: MainAxisSize.min, children: [
                    AspectRatio(aspectRatio: v.aspectRatio, child: VideoPlayer(_c)),
                    VideoProgressIndicator(_c, allowScrubbing: true, padding: const EdgeInsets.all(12)),
                    Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                      IconButton(
                        iconSize: 40,
                        color: Colors.white,
                        onPressed: () => v.isPlaying ? _c.pause() : _c.play(),
                        icon: Icon(v.isPlaying ? LucideIcons.circlePause : LucideIcons.circlePlay),
                      ),
                      Text('${fmtSeconds(v.position.inSeconds)} / ${fmtSeconds(v.duration.inSeconds)}', style: const TextStyle(color: Colors.white)),
                    ]),
                  ]),
      ),
    );
  }
}

/// Play / pause a voice note in place (loaded on the first tap).
class AudioPlayerBar extends StatefulWidget {
  const AudioPlayerBar({super.key, required this.media, required this.auth});
  final MediaItem media;
  final Map<String, String> auth;
  @override
  State<AudioPlayerBar> createState() => _AudioPlayerBarState();
}

class _AudioPlayerBarState extends State<AudioPlayerBar> {
  VideoPlayerController? _c;
  bool _loading = false;

  Future<void> _toggle() async {
    if (_c == null) {
      setState(() => _loading = true);
      final c = VideoPlayerController.networkUrl(Uri.parse(widget.media.fullUrl), httpHeaders: widget.auth);
      try {
        await c.initialize();
      } catch (_) {
        if (mounted) {
          setState(() => _loading = false);
          showSnack(context, 'Could not play this voice note.', error: true);
        }
        return;
      }
      c.addListener(() { if (mounted) setState(() {}); });
      _c = c;
      if (mounted) setState(() => _loading = false);
    }
    _c!.value.isPlaying ? await _c!.pause() : await _c!.play();
  }

  @override
  void dispose() {
    _c?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final v = _c?.value;
    final total = v?.duration.inMilliseconds ?? 0;
    return Row(children: [
      IconButton(
        onPressed: _loading ? null : _toggle,
        icon: _loading ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : Icon((v?.isPlaying ?? false) ? LucideIcons.circlePause : LucideIcons.circlePlay, color: AppColors.teal700, size: 30),
      ),
      Expanded(child: LinearProgressIndicator(value: total > 0 ? (v!.position.inMilliseconds / total).clamp(0, 1) : 0, color: AppColors.teal600, backgroundColor: AppColors.gray200)),
      const SizedBox(width: 8),
      Text(v == null ? fmtSeconds(widget.media.seconds) : '${fmtSeconds(v.position.inSeconds)} / ${fmtSeconds(v.duration.inSeconds)}', style: const TextStyle(fontSize: 12, color: AppColors.gray600)),
    ]);
  }
}

/// One video or voice note for a homework or event: pick a video (or record a voice note), upload it with progress, then
/// show it with Delete. [deleteOnServer] removes a file on the server (the uploader / super admin may; the server checks).
class MediaPickerField extends StatefulWidget {
  const MediaPickerField({
    super.key,
    required this.kind,
    required this.owner,
    required this.value,
    required this.onChanged,
    required this.auth,
    required this.deleteOnServer,
    this.canDelete = true,
    this.onBusy,
  });
  /// true while recording or uploading, so the form can keep Save off until the file is attached
  final ValueChanged<bool>? onBusy;
  final String kind; // video | audio
  final String owner; // homework | event
  final MediaItem? value;
  final ValueChanged<MediaItem?> onChanged;
  final Map<String, String> auth;
  final Future<void> Function(int id) deleteOnServer;
  final bool canDelete;
  @override
  State<MediaPickerField> createState() => _MediaPickerFieldState();
}

class _MediaPickerFieldState extends State<MediaPickerField> {
  double? _progress;
  String? _error;
  final _recorder = AudioRecorder();
  bool _recording = false;
  int _elapsed = 0;
  Timer? _timer;

  bool get _video => widget.kind == 'video';
  int get _maxBytes => _video ? MediaLimits.videoBytes : MediaLimits.audioBytes;
  int get _maxSeconds => _video ? MediaLimits.videoSeconds : MediaLimits.audioSeconds;

  bool _busyNow = false;
  void _busy(bool b) {
    if (_busyNow == b) return;
    _busyNow = b;
    widget.onBusy?.call(b);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _recorder.dispose();   // a recording still running is dropped: it never lands on another subject
    if (_busyNow) {
      final cb = widget.onBusy;
      if (cb != null) WidgetsBinding.instance.addPostFrameCallback((_) => cb(false));
    }
    super.dispose();
  }

  /// Checks the size and length on the phone, then uploads.
  Future<void> _send(File f) async {
    _busy(true);
    try {
      await _sendChecked(f);
    } finally {
      if (mounted) _busy(_recording);
    }
  }

  Future<void> _sendChecked(File f) async {
    setState(() => _error = null);
    final size = await f.length();
    if (size > _maxBytes) {
      setState(() => _error = 'A ${_video ? 'video' : 'voice note'} can be at most ${fmtBytes(_maxBytes)} (this one is ${fmtBytes(size)}).');
      return;
    }
    double? seconds;
    try {
      final c = VideoPlayerController.file(f);
      await c.initialize();
      seconds = c.value.duration.inMilliseconds / 1000;
      await c.dispose();
    } catch (_) {/* the server reads the length itself */}
    if (seconds != null && seconds > _maxSeconds + 0.5) {
      setState(() => _error = 'A ${_video ? 'video' : 'voice note'} can be at most ${_maxSeconds ~/ 60} minutes long (this one is ${fmtSeconds(seconds)}).');
      return;
    }
    setState(() => _progress = 0);
    try {
      final m = await uploadMediaFile(file: f, owner: widget.owner, kind: widget.kind, auth: widget.auth, seconds: seconds, onProgress: (p) { if (mounted) setState(() => _progress = p); });
      if (!mounted) return;   // the teacher moved to another subject meanwhile: do not attach it there
      final old = widget.value;
      if (old != null && widget.canDelete) {
        try { await widget.deleteOnServer(old.id); } catch (_) {}
      }
      widget.onChanged(m);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _progress = null);
    }
  }

  Future<void> _pickVideo() async {
    final x = await ImagePicker().pickVideo(source: ImageSource.gallery, maxDuration: Duration(seconds: _maxSeconds));
    if (x != null) await _send(File(x.path));
  }

  Future<void> _startRecording() async {
    if (!await _recorder.hasPermission()) {
      setState(() => _error = 'Microphone not allowed. Allow it in the phone settings.');
      return;
    }
    final dir = await getTemporaryDirectory();
    final path = '${dir.path}/voice-note-${DateTime.now().millisecondsSinceEpoch}.m4a';
    await _recorder.start(const RecordConfig(encoder: AudioEncoder.aacLc, bitRate: 64000), path: path);
    if (!mounted) return;
    _busy(true);
    setState(() {
      _recording = true;
      _elapsed = 0;
      _error = null;
    });
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() => _elapsed++);
      if (_elapsed >= _maxSeconds) _stopRecording();
    });
  }

  Future<void> _stopRecording() async {
    _timer?.cancel();
    final path = await _recorder.stop();
    if (!mounted) return;
    setState(() => _recording = false);
    if (path != null) {
      await _send(File(path));
    } else {
      _busy(false);
    }
  }

  Future<void> _delete() async {
    final v = widget.value;
    if (v == null) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        content: Text('Delete this ${_video ? 'video' : 'voice note'}? It cannot be brought back.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Delete', style: TextStyle(color: AppColors.rose600))),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await widget.deleteOnServer(v.id);
      widget.onChanged(null);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = widget.value;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('${_video ? 'Video' : 'Voice note'} (optional · max ${_maxSeconds ~/ 60} min, ${fmtBytes(_maxBytes)})',
          style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.gray600, fontSize: 13)),
      if (v != null)
        MediaCard(media: v, auth: widget.auth, onDelete: widget.canDelete ? _delete : null)
      else if (_progress != null)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Uploading… ${(_progress! * 100).round()}%', style: const TextStyle(fontSize: 12, color: AppColors.gray500)),
            const SizedBox(height: 4),
            LinearProgressIndicator(value: _progress),
          ]),
        )
      else
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: _video
              ? OutlinedButton.icon(onPressed: _pickVideo, icon: const Icon(LucideIcons.video, size: 16), label: const Text('Choose video'))
              : _recording
                  ? ElevatedButton.icon(
                      onPressed: _stopRecording,
                      style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600),
                      icon: const Icon(LucideIcons.square, size: 16),
                      label: Text('Stop · ${fmtSeconds(_elapsed)} / ${fmtSeconds(_maxSeconds)}'),
                    )
                  : OutlinedButton.icon(onPressed: _startRecording, icon: const Icon(LucideIcons.mic, size: 16), label: const Text('Record voice note')),
        ),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_error!, style: const TextStyle(color: AppColors.rose700, fontSize: 12))),
    ]);
  }
}
