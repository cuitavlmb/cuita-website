import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart' show Geolocator;
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:video_player/video_player.dart';

import '../l10n.dart';
import '../theme.dart';
import 'common.dart';
import 'media.dart';

/// Start a voice recording (AAC, small files for slow networks). Returns false when the microphone is not allowed;
/// then the person is told and the app settings are opened.
Future<bool> startVoiceRecording(BuildContext context, AudioRecorder recorder) async {
  try {
    if (!await recorder.hasPermission()) {
      if (context.mounted) snack(context, context.tr('mic_denied'), error: true);
      await Geolocator.openAppSettings();   // opens this app's settings page (any permission)
      return false;
    }
    final dir = await getTemporaryDirectory();
    await recorder.start(const RecordConfig(encoder: AudioEncoder.aacLc, bitRate: 48000, sampleRate: 22050, numChannels: 1),
        path: '${dir.path}/voice_${DateTime.now().millisecondsSinceEpoch}.m4a');
    return true;
  } catch (e) {
    if (context.mounted) snack(context, '$e', error: true);
    return false;
  }
}

/// Voice description for a post: record (max 2 minutes, any language) → listen → delete / record again.
/// [file] is a new recording on the phone; [url] an existing one (editing a post).
class VoiceRecorderBox extends StatefulWidget {
  final File? file;
  final String? url;
  final ValueChanged<File?> onFile;     // new recording, or null when deleted
  const VoiceRecorderBox({super.key, this.file, this.url, required this.onFile});
  @override
  State<VoiceRecorderBox> createState() => _VoiceRecorderBoxState();
}

class _VoiceRecorderBoxState extends State<VoiceRecorderBox> {
  static const maxSeconds = 120;
  final recorder = AudioRecorder();
  bool recording = false;
  int seconds = 0;
  Timer? timer;

  @override
  void dispose() { timer?.cancel(); recorder.dispose(); super.dispose(); }

  Future<void> _start() async {
    if (!await startVoiceRecording(context, recorder)) return;
    setState(() { recording = true; seconds = 0; });
    timer = Timer.periodic(const Duration(seconds: 1), (_) {
      setState(() => seconds++);
      if (seconds >= maxSeconds) _stop();
    });
  }

  Future<void> _stop() async {
    timer?.cancel();
    final path = await recorder.stop();
    if (!mounted) return;
    setState(() => recording = false);
    if (path != null && seconds >= 1) widget.onFile(File(path));
  }

  @override
  Widget build(BuildContext context) {
    final has = widget.file != null || widget.url != null;
    return Card(color: const Color(0xFFFFF8E1), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('🎤 ${context.tr('voice_desc')}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
      const SizedBox(height: 4),
      Text(context.tr('voice_desc_hint'), style: const TextStyle(fontSize: 15, color: Colors.black54)),
      const SizedBox(height: 10),
      if (recording)
        Row(children: [
          const Icon(Icons.fiber_manual_record, color: Colors.red), const SizedBox(width: 8),
          Expanded(child: Text('${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')} / 2:00', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold))),
          FilledButton.icon(style: FilledButton.styleFrom(backgroundColor: Colors.red, minimumSize: const Size(120, 52)), onPressed: _stop, icon: const Icon(Icons.stop), label: Text(context.tr('stop'))),
        ])
      else if (has)
        Row(children: [
          Expanded(child: widget.file != null ? _LocalAudio(file: widget.file!) : AudioBubble(url: widget.url!, color: AppTheme.green)),
          IconButton(iconSize: 30, tooltip: context.tr('delete'), icon: const Icon(Icons.delete_outline, color: Colors.red), onPressed: () => widget.onFile(null)),
          IconButton(iconSize: 30, tooltip: context.tr('record_again'), icon: const Icon(Icons.mic, color: AppTheme.green), onPressed: _start),
        ])
      else
        ElevatedButton.icon(onPressed: _start, icon: const Icon(Icons.mic, size: 28), label: Text(context.tr('record_voice'))),
    ])));
  }
}

/// Play a recording that is still on the phone.
class _LocalAudio extends StatefulWidget {
  final File file;
  const _LocalAudio({required this.file});
  @override
  State<_LocalAudio> createState() => _LocalAudioState();
}

class _LocalAudioState extends State<_LocalAudio> {
  VideoPlayerController? c;
  @override
  void initState() { super.initState(); _init(); }
  @override
  void didUpdateWidget(covariant _LocalAudio old) { super.didUpdateWidget(old); if (old.file.path != widget.file.path) { c?.dispose(); c = null; _init(); } }
  Future<void> _init() async {
    final ctl = VideoPlayerController.file(widget.file);
    try { await ctl.initialize(); ctl.addListener(() { if (mounted) setState(() {}); }); if (mounted) setState(() => c = ctl); } catch (_) { ctl.dispose(); }
  }
  @override
  void dispose() { c?.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final v = c?.value;
    final playing = v?.isPlaying ?? false;
    final d = v?.duration ?? Duration.zero;
    return Row(children: [
      IconButton(iconSize: 40, icon: Icon(playing ? Icons.pause_circle : Icons.play_circle, color: AppTheme.green), onPressed: c == null ? null : () async {
        if (playing) { await c!.pause(); } else { if (v!.position >= d) await c!.seekTo(Duration.zero); await c!.play(); }
      }),
      Expanded(child: LinearProgressIndicator(value: d.inMilliseconds == 0 ? 0 : (v!.position.inMilliseconds / d.inMilliseconds).clamp(0, 1), color: AppTheme.green)),
      const SizedBox(width: 8),
      Text('${d.inMinutes}:${(d.inSeconds % 60).toString().padLeft(2, '0')}'),
    ]);
  }
}
