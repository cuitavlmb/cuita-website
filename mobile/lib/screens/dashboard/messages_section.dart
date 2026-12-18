import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../api/api_client.dart';
import '../../api/models.dart';
import '../../state/app_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import 'section_loader.dart';

/// Remarks & Complaints — "All Messages" and "My Messages" tabs, as on the web.
class MessagesSection extends StatefulWidget {
  final Child child;
  const MessagesSection({super.key, required this.child});
  @override
  State<MessagesSection> createState() => _MessagesSectionState();
}

class _MessagesSectionState extends State<MessagesSection> {
  int _tab = 0;
  final _subject = TextEditingController();
  final _body = TextEditingController();
  bool _sending = false;

  @override
  void dispose() {
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _send(Future<void> Function() reload) async {
    if (_subject.text.trim().isEmpty || _body.text.trim().isEmpty) {
      showSnack(context, 'Please enter a subject and message', error: true);
      return;
    }
    setState(() => _sending = true);
    try {
      await context.read<AppState>().api.post('/api/mobile/children/${widget.child.id}/messages', {
        'subject': _subject.text.trim(),
        'message': _body.text.trim(),
      });
      _subject.clear();
      _body.clear();
      await reload();
      if (mounted) showSnack(context, 'Message sent to class teacher');
    } on ApiException catch (e) {
      if (mounted) showSnack(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<AppState>().api;
    return SectionLoader<List<ParentMessage>>(
      loadingText: 'Loading messages…',
      load: () async {
        final j = await api.get('/api/mobile/children/${widget.child.id}/messages');
        final list = ((j['messages'] as List?) ?? [])
            .map((m) => ParentMessage.fromJson(Map<String, dynamic>.from(m as Map)))
            .toList()
          ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
        return list;
      },
      builder: (context, messages, reload) => Column(children: [
        SegmentTabs(labels: const ['All Messages', 'My Messages'], index: _tab, onChanged: (i) => setState(() => _tab = i)),
        const SizedBox(height: 16),
        if (_tab == 0) ...[
          if (messages.isEmpty)
            const AppCard(padding: EdgeInsets.all(40), child: EmptyNote('No messages yet'))
          else
            for (final m in messages) Padding(padding: const EdgeInsets.only(bottom: 14), child: _MessageCard(m, childId: widget.child.id, onResponded: reload)),
        ] else ...[
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const CardTitle('Send Message to Teacher'),
              if (!widget.child.hasClassTeacher)
                const NoticeBox('Class teacher is not assigned for the class.')
              else ...[
                const Text('Subject', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
                const SizedBox(height: 8),
                TextField(controller: _subject, decoration: const InputDecoration(hintText: 'Enter subject')),
                const SizedBox(height: 14),
                const Text('Message', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
                const SizedBox(height: 8),
                TextField(
                  controller: _body,
                  maxLines: 5,
                  maxLength: 500,
                  decoration: const InputDecoration(hintText: 'Write your message…'),
                ),
                const SizedBox(height: 8),
                ElevatedButton.icon(
                  onPressed: _sending ? null : () => _send(reload),
                  icon: const Icon(LucideIcons.send, size: 18),
                  label: Text(_sending ? 'Sending…' : 'Send Message'),
                ),
              ],
            ]),
          ),
          const SizedBox(height: 16),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const CardTitle('Your Messages'),
              if (messages.isEmpty) const EmptyNote('No messages sent yet'),
              for (final m in messages)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(border: Border.all(color: AppColors.gray200), borderRadius: BorderRadius.circular(10)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(m.subject, style: kValue)),
                      _statusPill(m),
                    ]),
                    const SizedBox(height: 4),
                    Text(formatDateIn(m.createdAt), style: kLabel),
                    const SizedBox(height: 6),
                    Text(m.fromTeacher ? '${m.teacherName ?? 'Class teacher'}: ${m.message}' : m.message, style: const TextStyle(color: AppColors.gray600, fontSize: 14)),
                    _ResponseBox(m, childId: widget.child.id, onResponded: reload),
                  ]),
                ),
            ]),
          ),
        ],
      ]),
    );
  }
}

Widget _statusPill(ParentMessage m) => m.responded
    ? const Pill('Responded', bg: AppColors.emerald100, fg: AppColors.emerald700)
    : const Pill('Pending', bg: AppColors.amber100, fg: AppColors.amber700);

/// The parent's one response to a remark / complaint written by the class teacher.
class _ResponseBox extends StatefulWidget {
  final ParentMessage m;
  final int childId;
  final Future<void> Function() onResponded;
  const _ResponseBox(this.m, {required this.childId, required this.onResponded});
  @override
  State<_ResponseBox> createState() => _ResponseBoxState();
}

class _ResponseBoxState extends State<_ResponseBox> {
  final _text = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _respond() async {
    if (_text.text.trim().isEmpty) {
      showSnack(context, 'Write your response first', error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await context.read<AppState>().api.patch('/api/mobile/children/${widget.childId}/messages/${widget.m.id}', {'response': _text.text.trim()});
      if (mounted) showSnack(context, 'Response sent');
      await widget.onResponded();
    } on ApiException catch (e) {
      if (mounted) showSnack(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = widget.m;
    if (!m.fromTeacher) return const SizedBox.shrink();
    if (m.parentResponse != null) {
      return Container(
        width: double.infinity,
        margin: const EdgeInsets.only(top: 10),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: AppColors.teal50, border: Border.all(color: AppColors.teal100), borderRadius: BorderRadius.circular(10)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Your response:${m.parentRespondedAt != null ? ' (${formatDateIn(m.parentRespondedAt!)})' : ''}',
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.teal700)),
          const SizedBox(height: 4),
          Text(m.parentResponse!, style: const TextStyle(color: AppColors.gray700, fontSize: 14)),
        ]),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TextField(controller: _text, maxLines: 3, maxLength: 5000, decoration: const InputDecoration(hintText: 'Write your response…')),
        ElevatedButton(onPressed: _busy ? null : _respond, child: Text(_busy ? 'Sending…' : 'Respond')),
      ]),
    );
  }
}

class _MessageCard extends StatelessWidget {
  final ParentMessage m;
  final int childId;
  final Future<void> Function() onResponded;
  const _MessageCard(this.m, {required this.childId, required this.onResponded});

  @override
  Widget build(BuildContext context) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  Text(m.subject, style: kHeading),
                  if (m.fromTeacher) const Pill('Teacher', bg: AppColors.blue100, fg: AppColors.blue700) else const Pill('Parent', bg: AppColors.teal100, fg: AppColors.teal700),
                ]),
                const SizedBox(height: 2),
                Text(formatDateIn(m.createdAt), style: kLabel),
              ]),
            ),
            _statusPill(m),
          ]),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: m.fromTeacher ? AppColors.blue50 : AppColors.teal50,
              border: Border.all(color: m.fromTeacher ? AppColors.blue100 : AppColors.teal100),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(m.fromTeacher ? '${m.teacherName ?? 'Class teacher'} wrote:' : 'You wrote:',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: m.fromTeacher ? AppColors.blue700 : AppColors.teal700)),
              const SizedBox(height: 4),
              Text(m.message, style: const TextStyle(color: AppColors.gray700, fontSize: 14)),
            ]),
          ),
          _ResponseBox(m, childId: childId, onResponded: onResponded),
          if (m.teacherReply != null) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.blue50,
                border: Border.all(color: AppColors.blue100),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Teacher replied:${m.repliedAt != null ? ' (${formatDateIn(m.repliedAt!)})' : ''}',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.blue700)),
                const SizedBox(height: 4),
                Text(m.teacherReply!, style: const TextStyle(color: AppColors.gray700, fontSize: 14)),
              ]),
            ),
          ],
        ]),
      );
}
