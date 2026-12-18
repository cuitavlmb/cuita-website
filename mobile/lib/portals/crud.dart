import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'forms.dart';
import 'portal_kit.dart';

/// snake_case column names (as the server sends them) to camelCase keys (as the save routes read them).
Json snakeToCamel(Json row) {
  String conv(String k) => k.replaceAllMapped(RegExp(r'_([a-z0-9])'), (m) => m[1]!.toUpperCase());
  final out = {for (final e in row.entries) conv(e.key): e.value};
  if (row.containsKey('is_rto')) out['isRTO'] = row['is_rto']; // the save route reads isRTO
  return out;
}

/// A list of records with search, Add, Edit and Delete driven by field definitions. Used by many admin sections.
class CrudScreen extends StatefulWidget {
  final String listPath;
  final String listKey;
  final String Function(Json row) title;
  final String Function(Json row) subtitle;
  final List<FieldDef> fields;
  final String createPath;
  final String Function(Json row)? itemPath; // PUT / DELETE target; null = no edit/delete
  final Json Function(Json values, Json? old)? toBody; // shape the save body
  final Json Function(Json row)? toInitial;
  final bool canCreate;
  final bool canDelete;
  final String addLabel;
  final String? Function(Json row)? badge;
  final List<Widget> Function(BuildContext context, Json row, Future<void> Function() reload)? rowActions;
  final bool useCamelRows; // the list already has camelCase keys
  final Json Function(Json row)? deleteBody; // some routes want the id in the body
  final String? Function(Json values, Json? old)? validate; // cross-field rule before saving
  final String? Function(Json values, Json? old)? confirmSave; // the website's "Save changes to X?" text
  final String Function(Json row)? deleteMessage;
  final void Function(BuildContext context, Json row, Future<void> Function() reload)? onOpen; // tap a card (detail view)
  final bool Function(Json row)? filter; // extra list filter (e.g. staff role)
  final Widget Function(Json row)? leading; // a photo on the card
  final List<Widget> Function(BuildContext context, Json row, Future<void> Function() reload)? iconActions; // small icons beside Edit / Delete
  final Widget? Function(BuildContext context, Json row)? footer; // at the bottom of the card (for example the edit history)
  final Json? newInitial; // starting values of the Add form
  /// When given, the card shows these (label, value) pairs in a two-column grid under a full-width name, and the action icons sit in a row
  /// at the bottom of the card (Teachers and Staffs); without it the card keeps its simple look.
  final List<(String, String)> Function(Json row)? details;

  const CrudScreen({
    super.key,
    required this.listPath,
    required this.listKey,
    required this.title,
    required this.subtitle,
    required this.fields,
    required this.createPath,
    this.itemPath,
    this.toBody,
    this.toInitial,
    this.canCreate = true,
    this.canDelete = true,
    this.addLabel = 'Add',
    this.badge,
    this.rowActions,
    this.useCamelRows = false,
    this.deleteBody,
    this.validate,
    this.confirmSave,
    this.deleteMessage,
    this.onOpen,
    this.filter,
    this.leading,
    this.iconActions,
    this.footer,
    this.newInitial,
    this.details,
  });

  @override
  State<CrudScreen> createState() => _CrudScreenState();
}

class _CrudScreenState extends State<CrudScreen> {
  String _q = '';
  int _reloadTick = 0;

  Future<void> _open(Json? row, Future<void> Function() reload) async {
    final ok = await showFormSheet(
      context,
      title: row == null ? widget.addLabel : 'Edit',
      fields: widget.fields,
      initial: row == null ? (widget.newInitial ?? const {}) : (widget.toInitial?.call(row) ?? snakeToCamel(row)),
      validate: widget.validate == null ? null : (v) => widget.validate!(v, row),
      confirmBuilder: widget.confirmSave == null ? null : (v) => widget.confirmSave!(v, row),
      onSave: (v) async {
        final body = widget.toBody?.call(v, row) ?? v;
        if (row == null) {
          await apiOf(context).post(widget.createPath, body);
        } else {
          await apiOf(context).put(widget.itemPath!(row), body);
        }
      },
    );
    if (ok) await reload();
  }

  Future<void> _delete(Json row, Future<void> Function() reload) async {
    if (!await confirmDialog(context, widget.deleteMessage?.call(row) ?? 'Delete "${widget.title(row)}"? This cannot be undone.', yes: 'Delete', danger: true)) return;
    try {
      await apiOf(context).delete(widget.itemPath!(row), widget.deleteBody?.call(row));
      await reload();
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  /// Photo + full-width name, details in two columns, then one row of action icons (photo, password, edit, delete) and the edit history.
  Widget _detailedCard(BuildContext context, Json r, Future<void> Function() again) {
    final rows = widget.details!(r).where((d) => d.$2.trim().isNotEmpty).toList();
    final actions = <Widget>[
      if (widget.iconActions != null) ...widget.iconActions!(context, r, again),
      if (widget.itemPath != null) IconButton(tooltip: 'Edit', visualDensity: VisualDensity.compact, icon: const Icon(LucideIcons.pencil, size: 20, color: AppColors.teal700), onPressed: () => _open(r, again)),
      if (widget.itemPath != null && widget.canDelete) IconButton(tooltip: 'Delete', visualDensity: VisualDensity.compact, icon: const Icon(LucideIcons.trash2, size: 20, color: AppColors.rose600), onPressed: () => _delete(r, again)),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        if (widget.leading != null) Padding(padding: const EdgeInsets.only(right: 12), child: widget.leading!(r)),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(widget.title(r), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5)),
            if (widget.badge?.call(r) != null) Padding(padding: const EdgeInsets.only(top: 4), child: miniPill(widget.badge!(r)!)),
          ]),
        ),
      ]),
      if (rows.isNotEmpty) ...[
        const SizedBox(height: 10),
        LayoutBuilder(builder: (context, c) {
          final w = (c.maxWidth - 12) / 2;
          return Wrap(spacing: 12, runSpacing: 8, children: [
            for (final d in rows)
              SizedBox(
                width: d.$1 == 'Classes' || d.$1 == 'Subjects' || d.$1 == 'Address' ? c.maxWidth : w,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(d.$1, style: const TextStyle(color: AppColors.gray400, fontSize: 11, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 1),
                  Text(d.$2, style: const TextStyle(color: AppColors.gray800, fontSize: 13.5, fontWeight: FontWeight.w600)),
                ]),
              ),
          ]);
        }),
      ],
      const SizedBox(height: 6),
      const Divider(height: 14),
      Row(mainAxisAlignment: MainAxisAlignment.end, children: actions),
      if (widget.rowActions != null && widget.rowActions!(context, r, again).isNotEmpty) Wrap(spacing: 8, runSpacing: 8, children: widget.rowActions!(context, r, again)),
      ?widget.footer?.call(context, r),
    ]);
  }

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        key: ValueKey(_reloadTick),
        load: () async => listOf(await apiOf(context).get(widget.listPath), widget.listKey),
        builder: (context, rows, reload) {
          Future<void> again() async => setState(() => _reloadTick++);
          final q = _q.trim().toLowerCase();
          final base = widget.filter == null ? rows : rows.where(widget.filter!).toList();
          final shown = q.isEmpty ? base : base.where((r) => '${widget.title(r)} ${widget.subtitle(r)}'.toLowerCase().contains(q)).toList();
          return pageList([
            Row(children: [
              Expanded(
                child: SearchBox(value: _q, hint: 'Search', onChanged: (v) => setState(() => _q = v)),
              ),
              if (widget.canCreate) ...[
                const SizedBox(width: 10),
                ElevatedButton.icon(
                  onPressed: () => _open(null, again),
                  style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48), padding: const EdgeInsets.symmetric(horizontal: 14)),
                  icon: const Icon(LucideIcons.plus, size: 16),
                  label: Text(widget.addLabel),
                ),
              ],
            ]),
            const SizedBox(height: 10),
            Text('${shown.length} records', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
            const SizedBox(height: 6),
            if (shown.isEmpty) const EmptyNote('Nothing here yet.'),
            for (final r in shown)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: InkWell(
                  onTap: widget.onOpen == null ? null : () => widget.onOpen!(context, r, again),
                  borderRadius: BorderRadius.circular(18),
                  child: AppCard(
                  padding: const EdgeInsets.all(14),
                  child: widget.details != null ? _detailedCard(context, r, again) : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      if (widget.leading != null) Padding(padding: const EdgeInsets.only(right: 12), child: widget.leading!(r)),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(widget.title(r), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
                          if (widget.badge?.call(r) != null) Padding(padding: const EdgeInsets.only(top: 4), child: miniPill(widget.badge!(r)!)),
                          if (widget.subtitle(r).isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(widget.subtitle(r), style: const TextStyle(color: AppColors.gray500, fontSize: 12.5, height: 1.45)),
                          ],
                        ]),
                      ),
                      // Edit and Delete always sit here, top right, with any other icon actions (photo, password)
                      if (widget.iconActions != null) ...widget.iconActions!(context, r, again),
                      if (widget.itemPath != null) IconButton(tooltip: 'Edit', visualDensity: VisualDensity.compact, icon: const Icon(LucideIcons.pencil, size: 19, color: AppColors.teal700), onPressed: () => _open(r, again)),
                      if (widget.itemPath != null && widget.canDelete) IconButton(tooltip: 'Delete', visualDensity: VisualDensity.compact, icon: const Icon(LucideIcons.trash2, size: 19, color: AppColors.rose600), onPressed: () => _delete(r, again)),
                    ]),
                    if (widget.rowActions != null && widget.rowActions!(context, r, again).isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Wrap(spacing: 8, runSpacing: 8, children: widget.rowActions!(context, r, again)),
                    ],
                    ?widget.footer?.call(context, r),
                  ]),
                ),
                ),
              ),
          ]);
        },
      );
}
