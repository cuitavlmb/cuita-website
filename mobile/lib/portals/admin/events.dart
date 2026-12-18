import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../content/content_screens.dart' show pickAndUpload;
import '../portal_kit.dart';
import '../../media/media_net.dart';
import '../../media/media_widgets.dart';

String _s(dynamic v) => '${v ?? ''}';
bool _on(dynamic v) => v == true || v == 1 || v == '1';
const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const _typeColors = {
  'Cultural': (Color(0xFFF3E8FF), Color(0xFF7E22CE)),
  'Academic': (Color(0xFFDBEAFE), Color(0xFF1D4ED8)),
  'Sports': (Color(0xFFDCFCE7), Color(0xFF15803D)),
  'Examination': (Color(0xFFFEE2E2), Color(0xFFB91C1C)),
  'Holiday': (Color(0xFFFEF3C7), Color(0xFFB45309)),
  'Meeting': (Color(0xFFCCFBF1), Color(0xFF0F766E)),
  'Workshop': (Color(0xFFE0E7FF), Color(0xFF4338CA)),
};

/// Who the event is for: [] = All (every parent); otherwise the class-sections picked.
List<(String, String)> _audience(Json? e) => ((e?['audience'] as List?) ?? [])
    .whereType<Map>()
    .map((a) => ('${a['classId'] ?? ''}', '${a['section'] ?? ''}'))
    .where((a) => a.$1.isNotEmpty && a.$2.isNotEmpty)
    .toList();

String _className(String id) => RegExp(r'^\d+$').hasMatch(id) ? 'Class $id' : (id == 'navodaya' ? 'Navodaya' : id);
const _staffOnlyLabel = 'Teachers/Staff only';

/// Teachers/Staff only: no parent sees the event (the server sends audienceType 'staff').
bool _isStaffOnly(Json? e) => '${e?['audienceType'] ?? e?['audience_type'] ?? ''}' == 'staff';

String _audienceLabel(List<(String, String)> a, {bool staffOnly = false}) =>
    staffOnly ? _staffOnlyLabel : a.isEmpty ? 'All' : a.map((x) => '${_className(x.$1)} ${x.$2}').join(', ');

String _longDate(String d) {
  final t = DateTime.tryParse(d);
  if (t == null) return d;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return '${days[t.weekday - 1]}, ${t.day.toString().padLeft(2, '0')} ${_months[t.month - 1]} ${t.year}';
}

/// Events & Academic Calendar for the office ([readOnly] false) and the teacher ([readOnly] true).
class EventsScreen extends StatefulWidget {
  final bool readOnly;
  const EventsScreen({super.key, this.readOnly = false});
  @override
  State<EventsScreen> createState() => _EventsScreenState();
}

class _EventsScreenState extends State<EventsScreen> {
  int _tick = 0;
  int _view = 0; // 0 upcoming, 1 all, 2 completed
  String _type = 'All';

  Future<void> _edit(Json? ev, List<String> types) async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => _EventForm(event: ev, types: types)));
    if (saved == true && mounted) setState(() => _tick++);
  }

  Future<void> _delete(Json e) async {
    if (!await confirmDialog(context, 'Delete this event?', yes: 'Delete', danger: true)) return;
    if (!mounted) return;
    try {
      await apiOf(context).delete('/api/super-admin/events/${e['id']}');
      if (mounted) setState(() => _tick++);
    } catch (x) {
      if (mounted) showSnack(context, friendly(x), error: true);
    }
  }

  /// The compact event card: a small square photo (tap = full screen) or the date on a coloured square, the details on
  /// the right, a small "▶ Video" button, and Edit / Delete in a ⋮ menu (office only).
  Widget _card(Json e, String day, List<String> types) {
    final c = _typeColors[_s(e['event_type'])] ?? (const Color(0xFFF3F4F6), const Color(0xFF374151));
    final image = _s(e['invitation_image']);
    final video = MediaItem.fromJson(e['video']);
    return Opacity(
      key: ValueKey('event-card-${e['id']}'),
      opacity: _on(e['is_completed']) ? .7 : 1,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: AppCard(
          padding: const EdgeInsets.all(10),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                width: 84,
                height: 84,
                child: image.isNotEmpty
                    ? TapToViewImage(image, title: _s(e['title']))
                    : Container(
                        color: const Color(0xFFEDE9FE),
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Text(day.length >= 10 ? day.substring(8, 10) : '', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: Color(0xFF6D28D9), height: 1)),
                          Text(day.length >= 7 ? _months[int.parse(day.substring(5, 7)) - 1] : '', style: const TextStyle(fontSize: 12, color: Color(0xFF8B5CF6), fontWeight: FontWeight.w700)),
                        ]),
                      ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(_s(e['title']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14.5)),
                const SizedBox(height: 2),
                Text('${_longDate(day)}${_s(e['venue']).isEmpty ? '' : ' · ${_s(e['venue'])}'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                const SizedBox(height: 5),
                Wrap(spacing: 6, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: c.$1, borderRadius: BorderRadius.circular(20)), child: Text(_s(e['event_type']), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: c.$2))),
                  if (!widget.readOnly || _audience(e).isNotEmpty || _isStaffOnly(e)) miniPill('For: ${_audienceLabel(_audience(e), staffOnly: _isStaffOnly(e))}'),
                  if (_on(e['is_completed'])) miniPill('✓ Done'),
                ]),
                if (_s(e['description']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_s(e['description']), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray600, fontSize: 12.5))),
                if (video != null) Padding(padding: const EdgeInsets.only(top: 4), child: VideoButton(media: video, auth: apiOf(context).authHeaders)),
              ]),
            ),
            if (!widget.readOnly)
              PopupMenuButton<String>(
                key: ValueKey('event-menu-${e['id']}'),
                tooltip: 'Edit or delete',
                icon: const Icon(LucideIcons.ellipsisVertical, size: 18, color: AppColors.gray500),
                padding: EdgeInsets.zero,
                onSelected: (v) => v == 'edit' ? _edit(e, types) : _delete(e),
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'edit', child: Row(children: [Icon(LucideIcons.pencil, size: 16, color: AppColors.emerald600), SizedBox(width: 8), Text('Edit')])),
                  PopupMenuItem(value: 'delete', child: Row(children: [Icon(LucideIcons.trash2, size: 16, color: AppColors.rose600), SizedBox(width: 8), Text('Delete', style: TextStyle(color: AppColors.rose600))])),
                ],
              ),
          ]),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Loader<(List<Json>, List<String>)>(
        key: ValueKey(_tick),
        load: () async {
          final api = apiOf(context);
          final r = await Future.wait([api.get('/api/super-admin/events'), api.get('/api/super-admin/event-types').catchError((_) => <String, dynamic>{})]);
          return (listOf(r[0], 'events'), (((r[1] as Map)['eventTypes']) as List? ?? []).map((e) => '$e').toList());
        },
        builder: (context, d, reload) {
          final (events, types) = d;
          final today = todayIso();
          String date(Json e) => _s(e['event_date']).split('T').first;
          final upcoming = events.where((e) => date(e).compareTo(today) >= 0 && !_on(e['is_completed'])).toList()..sort((a, b) => date(a).compareTo(date(b)));
          final shown = events.where((e) {
            if (_type != 'All' && _s(e['event_type']) != _type) return false;
            if (_view == 0) return date(e).compareTo(today) >= 0 && !_on(e['is_completed']);
            if (_view == 2) return _on(e['is_completed']);
            return true;
          }).toList()
            ..sort((a, b) => date(a).compareTo(date(b)));
          return RefreshIndicator(
            onRefresh: () async => setState(() => _tick++),
            child: pageList([
              const Text('Events & Academic Calendar', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
              Text('${events.length} events · ${upcoming.length} upcoming', style: const TextStyle(color: AppColors.gray500, fontSize: 12.5)),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: DropdownField(value: _type, items: [('All', 'All Types'), for (final t in types) (t, t)], onChanged: (v) => setState(() => _type = v ?? 'All'))),
                if (!widget.readOnly) ...[
                  const SizedBox(width: 8),
                  ElevatedButton.icon(onPressed: () => _edit(null, types), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48)), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add Event')),
                ],
              ]),
              const SizedBox(height: 10),
              SegmentTabs(labels: ['Upcoming (${upcoming.length})', 'All Events (${events.length})', 'Completed'], index: _view, onChanged: (i) => setState(() => _view = i)),
              const SizedBox(height: 10),
              if (_view == 0 && upcoming.isNotEmpty) ...[
                const Text('Next Event', style: TextStyle(color: Color(0xFF8B5CF6), fontWeight: FontWeight.w700, fontSize: 12)),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: AspectRatio(
                    aspectRatio: 16 / 9,
                    child: Stack(fit: StackFit.expand, children: [
                      _s(upcoming.first['invitation_image']).isNotEmpty
                          ? TapToViewImage(_s(upcoming.first['invitation_image']), title: _s(upcoming.first['title']))
                          : Container(decoration: const BoxDecoration(gradient: LinearGradient(colors: [Color(0xFF7C3AED), Color(0xFF7E22CE)])), child: const Icon(LucideIcons.calendar, color: Colors.white70, size: 40)),
                      Align(
                        alignment: Alignment.bottomLeft,
                        child: Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Colors.black87, Colors.transparent])),
                          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(_s(upcoming.first['title']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900)),
                            Text('${_longDate(date(upcoming.first))}${_s(upcoming.first['venue']).isEmpty ? '' : ' · ${_s(upcoming.first['venue'])}'}', style: const TextStyle(color: Colors.white70, fontSize: 12)),
                          ]),
                        ),
                      ),
                    ]),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (shown.isEmpty) const EmptyNote('No events for this view'),
              for (final e in shown) _card(e, date(e), types),
            ]),
          );
        },
      );
}

class _EventForm extends StatefulWidget {
  final Json? event;
  final List<String> types;
  const _EventForm({required this.event, required this.types});
  @override
  State<_EventForm> createState() => _EventFormState();
}

class _EventFormState extends State<_EventForm> {
  late final _title = TextEditingController(text: _s(widget.event?['title']));
  late final _venue = TextEditingController(text: _s(widget.event?['venue']));
  late final _desc = TextEditingController(text: _s(widget.event?['description']));
  late String _date = _s(widget.event?['event_date']).isEmpty ? todayIso() : _s(widget.event?['event_date']).split('T').first;
  late String? _type = _s(widget.event?['event_type']).isNotEmpty ? _s(widget.event?['event_type']) : widget.types.firstOrNull;
  late bool _done = _on(widget.event?['is_completed']);
  late String _image = _s(widget.event?['invitation_image']);
  late MediaItem? _video = MediaItem.fromJson(widget.event?['video']);   // one video (optional)
  late List<(String, String)> _aud = _audience(widget.event);   // [] = All
  late bool _staffOnly = _isStaffOnly(widget.event);
  bool _busy = false, _uploading = false, _videoBusy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_title, _venue, _desc]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty) return setState(() => _error = 'Event title is required.');
    if (_date.isEmpty) return setState(() => _error = 'Date is required.');
    final ev = widget.event;
    if (!await confirmDialog(context, ev == null ? 'Add new event "${_title.text.trim()}"?' : 'Save changes to "${_s(ev['title'])}"?', yes: ev == null ? 'Add' : 'Save')) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final body = {
        'title': _title.text.trim(),
        'description': _desc.text.trim(),
        'eventDate': _date,
        'eventType': _type ?? '',
        'venue': _venue.text.trim(),
        'isCompleted': _done,
        'audience': [if (!_staffOnly) for (final a in _aud) {'classId': a.$1, 'section': a.$2}],
        'audienceType': _staffOnly ? 'staff' : (_aud.isEmpty ? 'all' : 'classes'),
        if (_image.isNotEmpty) 'invitationImage': _image,
        'videoId': _video?.id,
        'messagesSent': _on(ev?['messages_sent']),
        'createdBy': _s(ev?['created_by']).isEmpty ? context.read<StaffState>().name : _s(ev?['created_by']),
      };
      if (ev == null) {
        await apiOf(context).post('/api/super-admin/events', body);
      } else {
        await apiOf(context).put('/api/super-admin/events/${ev['id']}', body);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = friendly(e);
        });
      }
    }
  }

  /// "All", "Teachers/Staff only" and every class-section, as checkboxes. Ticking a class turns the other two off;
  /// clearing every class turns "All" back on.
  Future<void> _pickAudience() async {
    List<Json> classes;
    try {
      classes = listOf(await apiOf(context).get('/api/super-admin/classes'), 'classes');
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
      return;
    }
    if (!mounted) return;
    final picked = [..._aud];
    var staffOnly = _staffOnly;
    final result = await showModalBottomSheet<(List<(String, String)>, bool)>(
      context: context,
      isScrollControlled: true,
      builder: (sheet) => StatefulBuilder(builder: (sheet, setSheet) {
        bool has(String c, String s) => picked.any((a) => a.$1 == c && a.$2 == s);
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.of(sheet).size.height * .8),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Padding(padding: EdgeInsets.all(14), child: Text('Visible to', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
              Flexible(
                child: ListView(shrinkWrap: true, children: [
                  CheckboxListTile(
                      title: const Text('All', style: TextStyle(fontWeight: FontWeight.w700)),
                      value: picked.isEmpty && !staffOnly,
                      onChanged: (_) => setSheet(() {
                            picked.clear();
                            staffOnly = false;
                          })),
                  CheckboxListTile(
                      title: const Text(_staffOnlyLabel, style: TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: const Text('Only teachers, accountants and the office; no parent'),
                      value: staffOnly,
                      onChanged: (on) => setSheet(() {
                            picked.clear();
                            staffOnly = on == true;
                          })),
                  const Divider(height: 1),
                  for (final c in classes)
                    for (final sec in ((c['sections'] as List?) ?? []).map((x) => '$x'))
                      CheckboxListTile(
                        dense: true,
                        title: Text('${_s(c['name'])} $sec'),
                        value: has('${c['id']}', sec),
                        onChanged: (on) => setSheet(() {
                          if (on == true) {
                            staffOnly = false;
                            picked.add(('${c['id']}', sec));
                          } else {
                            picked.removeWhere((a) => a.$1 == '${c['id']}' && a.$2 == sec);
                          }
                        }),
                      ),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.all(12),
                child: ElevatedButton(onPressed: () => Navigator.pop(sheet, (picked, staffOnly)), style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(46)), child: const Text('Done')),
              ),
            ]),
          ),
        );
      }),
    );
    if (result != null && mounted) {
      setState(() {
        _aud = result.$1;
        _staffOnly = result.$2;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(widget.event == null ? 'Add New Event' : 'Edit Event')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          if (_error != null) infoBanner(_error!, bg: AppColors.rose50, fg: AppColors.rose700),
          const FieldLabel('Event Title *'),
          TextField(controller: _title, decoration: const InputDecoration(hintText: 'Annual Day 2025-26…')),
          const FieldLabel('Event Type'),
          DropdownField(value: _type, items: [for (final t in widget.types) (t, t)], onChanged: (v) => setState(() => _type = v)),
          const FieldLabel('Date *'),
          DateField(value: _date, onChanged: (v) => setState(() => _date = v)),
          const FieldLabel('Visible to'),
          OutlinedButton.icon(
            onPressed: _pickAudience,
            style: OutlinedButton.styleFrom(alignment: Alignment.centerLeft, minimumSize: const Size.fromHeight(48)),
            icon: const Icon(LucideIcons.users, size: 16),
            label: Text(_audienceLabel(_aud, staffOnly: _staffOnly), maxLines: 2, overflow: TextOverflow.ellipsis),
          ),
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
                _staffOnly
                    ? 'Only teachers, accountants and the office see this event; parents do not.'
                    : _aud.isEmpty
                        ? 'Every parent, teacher and accountant sees this event.'
                        : 'Teachers and accountants see it; only parents of the selected classes do.',
                style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
          ),
          const FieldLabel('Venue'),
          TextField(controller: _venue, decoration: const InputDecoration(hintText: 'School Auditorium…')),
          const FieldLabel('Description'),
          TextField(controller: _desc, minLines: 3, maxLines: 6),
          const FieldLabel('Invitation Photo'),
          Row(children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _uploading
                    ? null
                    : () async {
                        setState(() => _uploading = true);
                        final url = await pickAndUpload(context);
                        if (mounted) {
                          setState(() {
                            _uploading = false;
                            if (url != null) _image = url;
                          });
                        }
                      },
                icon: const Icon(LucideIcons.image, size: 16),
                label: Text(_uploading ? 'Uploading...' : 'Upload photo (JPEG/PNG)'),
              ),
            ),
            if (_image.isNotEmpty) ...[
              const SizedBox(width: 10),
              Stack(clipBehavior: Clip.none, children: [
                ClipRRect(borderRadius: BorderRadius.circular(10), child: SizedBox(width: 64, height: 64, child: NetImage(_image))),
                Positioned(right: -8, top: -8, child: InkWell(onTap: () => setState(() => _image = ''), child: Container(padding: const EdgeInsets.all(4), decoration: const BoxDecoration(color: AppColors.rose600, shape: BoxShape.circle), child: const Icon(LucideIcons.x, size: 12, color: Colors.white)))),
              ]),
            ],
          ]),
          const SizedBox(height: 12),
          MediaPickerField(
            kind: 'video',
            owner: 'event',
            value: _video,
            onChanged: (m) => setState(() => _video = m),
            auth: apiOf(context).authHeaders,
            deleteOnServer: (id) async => apiOf(context).delete('/api/media/$id'),
            canDelete: context.read<StaffState>().role == StaffRole.superAdmin,
            onBusy: (b) { if (mounted) setState(() => _videoBusy = b); },
          ),
          const Text('The video is removed automatically 7 days after the event is marked Completed.', style: TextStyle(color: AppColors.gray400, fontSize: 12)),
          SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('Mark as Completed'), value: _done, activeThumbColor: AppColors.teal600, onChanged: (v) => setState(() => _done = v)),
          const SizedBox(height: 12),
          ElevatedButton(onPressed: _busy || _videoBusy ? null : _save, child: Text(_busy ? 'Saving…' : (_videoBusy ? 'Uploading…' : (widget.event == null ? 'Add Event' : 'Update')))),
        ]),
      );
}

/// The next few upcoming events, shown at the top of the staff home screens (right under the welcome banner).
/// "View all" opens the Events section.
class UpcomingEventsCard extends StatelessWidget {
  final int max;
  const UpcomingEventsCard({super.key, this.max = 3});

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        load: () async => listOf(await apiOf(context).get('/api/super-admin/events'), 'events'),
        builder: (context, events, _) {
          final today = todayIso();
          String date(Json e) => _s(e['event_date']).split('T').first;
          final next = events.where((e) => date(e).compareTo(today) >= 0 && !_on(e['is_completed'])).toList()
            ..sort((a, b) => date(a).compareTo(date(b)));
          final shown = next.take(max).toList();
          if (shown.isEmpty) return const SizedBox.shrink();   // nothing coming up: no card at all
          return Padding(padding: const EdgeInsets.only(top: 12), child: AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const Icon(LucideIcons.calendarDays, size: 18, color: Color(0xFF8B5CF6)),
                const SizedBox(width: 6),
                const Expanded(child: Text('Upcoming Events', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15))),
                TextButton(onPressed: () => portalGoto.value = 'Events', child: const Text('View all')),
              ]),
              for (final e in shown)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Row(children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: SizedBox(
                        width: 72,
                        height: 54,
                        child: _s(e['invitation_image']).isNotEmpty
                            ? TapToViewImage(_s(e['invitation_image']), title: _s(e['title']))
                            : Container(color: const Color(0xFFEDE9FE), child: const Icon(LucideIcons.calendar, color: Color(0xFF8B5CF6))),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_s(e['title']), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('${_longDate(date(e))}${_s(e['venue']).isEmpty ? '' : ' · ${_s(e['venue'])}'}',
                            maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                      ]),
                    ),
                  ]),
                ),
            ]),
          ));
        },
      );
}
