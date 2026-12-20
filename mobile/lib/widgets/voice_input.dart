import 'package:flutter/material.dart';
import 'package:speech_to_text/speech_to_text.dart';

import '../l10n.dart';
import 'common.dart';

/// Microphone button: speaks into a text field (Kannada or English), for people who find typing hard.
class VoiceInputButton extends StatefulWidget {
  final TextEditingController controller;
  final bool replace;        // search box: replace text; description: add to it
  final VoidCallback? onDone;
  const VoiceInputButton({super.key, required this.controller, this.replace = false, this.onDone});
  @override
  State<VoiceInputButton> createState() => _VoiceInputButtonState();
}

class _VoiceInputButtonState extends State<VoiceInputButton> {
  static final _speech = SpeechToText();
  static bool _ok = false;
  bool _listening = false;
  String _before = '';

  Future<void> _toggle() async {
    final locale = context.knRead ? 'kn_IN' : 'en_IN';
    final listeningText = context.tr('listening');
    if (_listening) { await _speech.stop(); setState(() => _listening = false); return; }
    if (!_ok) _ok = await _speech.initialize(onStatus: (s) { if (s == 'done' || s == 'notListening') { if (mounted) setState(() => _listening = false); widget.onDone?.call(); } });
    if (!_ok) { if (mounted) snack(context, 'Voice typing is not available on this phone.', error: true); return; }
    _before = widget.replace ? '' : widget.controller.text.trim();
    setState(() => _listening = true);
    if (mounted) snack(context, listeningText);
    await _speech.listen(
      onResult: (r) {
        final t = r.recognizedWords;
        widget.controller.text = _before.isEmpty ? t : '$_before $t';
        widget.controller.selection = TextSelection.collapsed(offset: widget.controller.text.length);
      },
      listenOptions: SpeechListenOptions(localeId: locale, partialResults: true, listenMode: ListenMode.dictation,
          listenFor: const Duration(seconds: 40), pauseFor: const Duration(seconds: 4)),
    );
  }

  @override
  Widget build(BuildContext context) => IconButton.filledTonal(
        iconSize: 28, tooltip: context.tr('speak'),
        style: IconButton.styleFrom(backgroundColor: _listening ? Colors.red.shade100 : null),
        icon: Icon(_listening ? Icons.stop : Icons.mic, color: _listening ? Colors.red : null),
        onPressed: _toggle);
}
