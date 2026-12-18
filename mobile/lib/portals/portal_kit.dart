import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart' show ApiException;
import '../api/staff_client.dart';
import '../state/staff_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common.dart';

typedef Json = Map<String, dynamic>;

StaffApi apiOf(BuildContext context) => context.read<StaffState>().api;

/// Rows of a list returned either as `{key: [...]}` or as a bare list.
List<Json> listOf(dynamic body, String key) {
  final raw = body is Map ? body[key] : body;
  if (raw is! List) return [];
  return raw.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
}

/// First non-empty value among the given keys (the server sends snake_case, some routes camelCase).
String pick(Json m, List<String> keys, [String fallback = '']) {
  for (final k in keys) {
    final v = m[k];
    if (v != null && '$v'.trim().isNotEmpty) return '$v';
  }
  return fallback;
}

Widget miniPill(String text) => Pill(text, bg: AppColors.teal50, fg: AppColors.teal700);

String todayIso() => DateFormat('yyyy-MM-dd').format(DateTime.now());

String friendly(Object e) => e is ApiException ? e.message : 'Something went wrong. Please try again.';

Future<bool> confirmDialog(BuildContext context, String text, {String yes = 'Yes', bool danger = false}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (_) => AlertDialog(
      content: Text(text),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
        TextButton(
          onPressed: () => Navigator.pop(context, true),
          child: Text(yes, style: TextStyle(color: danger ? AppColors.rose600 : AppColors.teal700)),
        ),
      ],
    ),
  );
  return ok == true;
}

class FieldLabel extends StatelessWidget {
  final String text;
  const FieldLabel(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6, top: 12),
        child: Text(text, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 13)),
      );
}

/// A box that opens a date picker; the value is kept as yyyy-MM-dd.
class DateField extends StatelessWidget {
  final String value;
  final ValueChanged<String> onChanged;
  final String? min;
  final String? max;
  const DateField({super.key, required this.value, required this.onChanged, this.min, this.max});

  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () async {
          final now = DateTime.now();
          // the website's date boxes have no practical limit unless a form sets one
          final first = DateTime.tryParse(min ?? '') ?? DateTime(1900);
          final last = DateTime.tryParse(max ?? '') ?? DateTime(now.year + 10, 12, 31);
          var initial = DateTime.tryParse(value) ?? now;
          if (initial.isBefore(first)) initial = first;
          if (initial.isAfter(last)) initial = last;
          final picked = await showDatePicker(context: context, initialDate: initial, firstDate: first, lastDate: last);
          if (picked != null) onChanged(DateFormat('yyyy-MM-dd').format(picked));
        },
        child: InputDecorator(
          decoration: const InputDecoration(prefixIcon: Icon(LucideIcons.calendar, size: 18, color: AppColors.gray400)),
          child: Text(value.isEmpty ? 'Select date' : formatDateIn(value)),
        ),
      );
}

class DropdownField extends StatelessWidget {
  final String? value;
  final List<(String, String)> items; // (value, label)
  final ValueChanged<String?> onChanged;
  final String hint;
  const DropdownField({super.key, required this.value, required this.items, required this.onChanged, this.hint = 'Select'});

  @override
  Widget build(BuildContext context) => DropdownButtonFormField<String>(
        initialValue: items.any((i) => i.$1 == value) ? value : null,
        isExpanded: true,
        hint: Text(hint),
        items: [for (final i in items) DropdownMenuItem(value: i.$1, child: Text(i.$2, overflow: TextOverflow.ellipsis))],
        onChanged: onChanged,
      );
}

/// A notification asks the menu to open a section by its name ("Leaves", "Events", "Finance" ...).
final ValueNotifier<String?> portalGoto = ValueNotifier<String?>(null);

/// A section of a role's portal: its drawer entry and the screen it shows.
class PortalSection {
  final String label;
  final IconData icon;
  final WidgetBuilder builder;
  const PortalSection(this.label, this.icon, this.builder);
}

/// Drawer + app bar for every role. [sections] is the role's menu.
class PortalShell extends StatefulWidget {
  final List<PortalSection> sections;
  final List<Widget> actions;
  const PortalShell({super.key, required this.sections, this.actions = const []});
  @override
  State<PortalShell> createState() => _PortalShellState();
}

class _PortalShellState extends State<PortalShell> {
  int _index = 0;
  String _search = ''; // the drawer's "Search module" box

  @override
  void initState() {
    super.initState();
    portalGoto.addListener(_goto);
    WidgetsBinding.instance.addPostFrameCallback((_) => _goto());   // a tap that arrived before this screen existed
  }

  @override
  void dispose() {
    portalGoto.removeListener(_goto);
    super.dispose();
  }

  void _goto() {
    final want = portalGoto.value;
    if (want == null) return;
    portalGoto.value = null;
    // a notification's link is the section's name; "Enquiries" etc. match the menu entries of every role
    final i = widget.sections.indexWhere((s) => s.label.toLowerCase() == want.toLowerCase());
    if (i >= 0 && mounted) setState(() => _index = i);
  }

  Future<void> _logout() async {
    if (await confirmDialog(context, 'Log out? You will need to sign in again.', yes: 'Log out')) {
      if (mounted) await context.read<StaffState>().logout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final staff = context.watch<StaffState>();
    final role = staff.role!;
    final section = widget.sections[_index];
    return PopScope(
      canPop: _index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _index = 0);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(section.label, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            Text('${role.title} Portal', style: const TextStyle(fontSize: 11, color: AppColors.gray500)),
          ]),
          actions: widget.actions,
        ),
        drawer: Drawer(
          child: Container(
            decoration: const BoxDecoration(gradient: AppGradients.sidebar),
            child: SafeArea(
              child: Column(children: [
                ListTile(
                  leading: Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(color: AppColors.teal500, borderRadius: BorderRadius.circular(12)),
                    child: Icon(role.icon, color: Colors.white),
                  ),
                  title: Text(staff.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                  subtitle: Text(role.title, style: const TextStyle(color: AppColors.teal300)),
                ),
                const Divider(color: Colors.white24),
                Padding(
                  padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
                  child: TextField(
                    onChanged: (v) => setState(() => _search = v.trim().toLowerCase()),
                    style: const TextStyle(color: Colors.white, fontSize: 14),
                    decoration: InputDecoration(
                      hintText: 'Search module…',
                      hintStyle: const TextStyle(color: Colors.white54),
                      prefixIcon: const Icon(LucideIcons.search, size: 16, color: Colors.white54),
                      isDense: true,
                      filled: true,
                      fillColor: Colors.white12,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                    ),
                  ),
                ),
                Expanded(
                  child: ListView(children: [
                    for (var i = 0; i < widget.sections.length; i++)
                      if (_search.isEmpty || widget.sections[i].label.toLowerCase().contains(_search))
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
                          child: Material(
                            // the highlight is painted here: the drawer's gradient hides the one ListTile would paint
                            color: i == _index ? Colors.white : Colors.transparent,
                            borderRadius: BorderRadius.circular(14),
                            child: ListTile(
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              contentPadding: const EdgeInsets.symmetric(horizontal: 14),
                              leading: Icon(widget.sections[i].icon, color: i == _index ? AppColors.navy : Colors.white70, size: 20),
                              title: Text(widget.sections[i].label, style: TextStyle(color: i == _index ? AppColors.navy : Colors.white, fontWeight: FontWeight.w700)),
                              onTap: () {
                                Navigator.of(context).pop();
                                setState(() => _index = i);
                              },
                            ),
                          ),
                        ),
                  ]),
                ),
                const Divider(color: Colors.white24),
                ListTile(
                  leading: const Icon(LucideIcons.logOut, color: Colors.white70, size: 20),
                  title: const Text('Logout', style: TextStyle(color: Colors.white)),
                  onTap: _logout,
                ),
              ]),
            ),
          ),
        ),
        body: KeyedSubtree(key: ValueKey('${role.name}-$_index'), child: section.builder(context)),
      ),
    );
  }
}

/// A search field for a list that is rebuilt by a Loader (a payment, a save or a refresh re-keys the Loader and builds a NEW
/// text field). It takes the current search text from the screen's state (`value`), so the box always shows what the list is
/// filtered by: it can no longer be empty while the list is still narrowed. The x button clears both.
class SearchBox extends StatefulWidget {
  final String value;
  final String hint;
  final ValueChanged<String> onChanged;
  const SearchBox({super.key, required this.value, required this.hint, required this.onChanged});
  @override
  State<SearchBox> createState() => _SearchBoxState();
}

class _SearchBoxState extends State<SearchBox> {
  late final TextEditingController _c = TextEditingController(text: widget.value);

  @override
  void didUpdateWidget(SearchBox old) {
    super.didUpdateWidget(old);
    // the screen changed the text itself (for example "Clear all"): show it
    if (widget.value != _c.text) _c.value = TextEditingValue(text: widget.value, selection: TextSelection.collapsed(offset: widget.value.length));
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(
        controller: _c,
        onChanged: widget.onChanged,
        decoration: InputDecoration(
          hintText: widget.hint,
          prefixIcon: const Icon(LucideIcons.search, size: 18),
          suffixIcon: widget.value.isEmpty
              ? null
              : IconButton(
                  tooltip: 'Clear search',
                  icon: const Icon(LucideIcons.x, size: 16),
                  onPressed: () {
                    _c.clear();
                    widget.onChanged('');
                  },
                ),
        ),
      );
}

/// Loads one request, shows loading / error-with-retry / data, supports pull-to-refresh.
class Loader<T> extends StatefulWidget {
  final Future<T> Function() load;
  final Widget Function(BuildContext, T, Future<void> Function()) builder;
  const Loader({super.key, required this.load, required this.builder});
  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? _data;
  Object? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    try {
      final d = await widget.load();
      if (!mounted) return;
      setState(() {
        _data = d;
        _error = null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: LoadingView('Loading…'));
    if (_error != null) {
      return Center(
          child: ErrorRetry(
              error: _error!,
              onRetry: () {
                setState(() => _loading = true);
                _reload();
              }));
    }
    return RefreshIndicator(color: AppColors.teal500, onRefresh: _reload, child: widget.builder(context, _data as T, _reload));
  }
}

/// Always-scrollable list wrapper so pull-to-refresh works on short pages too.
Widget pageList(List<Widget> children) => ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: children,
    );

// ---- shared pieces for the screens that mirror the website -----------------------------------------------

/// A credentials dialog with a Copy button (the website's "login created" box).
Future<void> showCredentials(BuildContext context, String who, Object? username, Object? password) => showDialog<void>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text('$who login'),
        content: SelectableText('Username: $username\nPassword: $password\n\nShown only once. Give it to the person.'),
        actions: [
          TextButton(
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: 'Username: $username\nPassword: $password'));
              if (dialog.mounted) showSnack(dialog, 'Copied');
            },
            child: const Text('Copy'),
          ),
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('Done')),
        ],
      ),
    );

/// A list of changes (who, when, what), newest first.
Future<void> showHistorySheet(BuildContext context, String title, List<Json> rows) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
            const SizedBox(height: 8),
            if (rows.isEmpty) const EmptyNote('No changes recorded yet.'),
            Flexible(
              child: ListView(shrinkWrap: true, children: [
                for (final r in rows.reversed)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      padding: const EdgeInsets.all(12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(pick(r, ['changes', 'field'], ''), style: const TextStyle(fontSize: 13)),
                        const SizedBox(height: 2),
                        Text('${pick(r, ['editedBy', 'edited_by'])} · ${formatStamp(pick(r, ['timestamp']))}', style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
                      ]),
                    ),
                  ),
              ]),
            ),
          ]),
        ),
      ),
    );

/// "Edit history (n)" at the bottom of a card: collapsed, opens in place.
class HistoryFooter extends StatelessWidget {
  final List<Json> rows;
  const HistoryFooter(this.rows, {super.key});
  @override
  Widget build(BuildContext context) => Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          tilePadding: EdgeInsets.zero,
          childrenPadding: EdgeInsets.zero,
          dense: true,
          visualDensity: VisualDensity.compact,
          title: Text('Edit history (${rows.length})', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.gray500)),
          leading: const Icon(LucideIcons.history, size: 15, color: AppColors.gray400),
          minTileHeight: 34,
          children: [
            for (final r in rows.reversed)
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(pick(r, ['changes', 'field'], ''), style: const TextStyle(fontSize: 12.5)),
                    Text('${pick(r, ['editedBy', 'edited_by'])} · ${formatStamp(pick(r, ['timestamp']))}', style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
                  ]),
                ),
              ),
          ],
        ),
      );
}

/// Scrolls the page so [key]'s widget is in view (used after a tap fills a section further down).
void scrollToKey(GlobalKey key) {
  WidgetsBinding.instance.addPostFrameCallback((_) {
    final ctx = key.currentContext;
    if (ctx == null) return;
    Scrollable.ensureVisible(ctx, duration: const Duration(milliseconds: 350), curve: Curves.easeOut, alignment: 0.02);
  });
}

/// A small coloured number card (label and value) used for the summary rows.
class SummaryTile extends StatelessWidget {
  final String label, value;
  final Color color;
  final VoidCallback? onTap;
  const SummaryTile(this.label, this.value, {super.key, this.color = AppColors.teal700, this.onTap});
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppColors.gray100)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: const TextStyle(color: AppColors.gray500, fontSize: 11.5)),
            const SizedBox(height: 4),
            FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: color))),
          ]),
        ),
      );
}

/// Several [SummaryTile]s in a wrap, two or three per row.
Widget summaryRow(List<Widget> tiles) => LayoutBuilder(builder: (context, c) {
      final w = (c.maxWidth - 10) / 2;
      return Wrap(spacing: 10, runSpacing: 10, children: [for (final t in tiles) SizedBox(width: w, child: t)]);
    });

/// A coloured status line under a form box (the website's fee-structure banners and the like).
Widget infoBanner(String text, {Color bg = AppColors.teal50, Color fg = AppColors.teal700}) => Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Text(text, style: TextStyle(color: fg, fontSize: 13)),
    );

/// One look for every "upload a picture" action: outlined button with the upload icon.
class UploadButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  const UploadButton({super.key, this.label = 'Upload photo', required this.onPressed, this.busy = false});
  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
        onPressed: busy ? null : onPressed,
        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 12), visualDensity: VisualDensity.compact),
        icon: busy ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(LucideIcons.upload, size: 15),
        label: Text(busy ? 'Uploading…' : label, style: const TextStyle(fontSize: 13)),
      );
}

/// A small outlined action on a list card (History, Reset Password, ...).
class MiniAction extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback onPressed;
  const MiniAction(this.label, this.icon, this.onPressed, {super.key});
  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 12), visualDensity: VisualDensity.compact),
        icon: Icon(icon, size: 15),
        label: Text(label, style: const TextStyle(fontSize: 13)),
      );
}
