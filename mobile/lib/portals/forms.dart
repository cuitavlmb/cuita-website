import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/app_theme.dart';
import '../widgets/common.dart';
import 'portal_kit.dart';
import 'validators.dart';

enum FieldType { text, multiline, number, phone, date, select, toggle, email, multi, time }

/// One input of a generic form.
class FieldDef {
  final String key;
  final String label;
  final FieldType type;
  final List<(String, String)> options; // for select: (value, label)
  final bool required;
  final int? maxLength;
  final String? hint;
  final List<TextInputFormatter>? filter; // live character rules
  final Check? check; // rule checked on blur and on save
  final bool readOnly;
  final bool obscure;
  final String? helper;
  final String? minDate; // yyyy-MM-dd, for date boxes
  final String? maxDate;
  const FieldDef(this.key, this.label,
      {this.type = FieldType.text,
      this.options = const [],
      this.required = false,
      this.maxLength,
      this.hint,
      this.filter,
      this.check,
      this.readOnly = false,
      this.obscure = false,
      this.helper,
      this.minDate,
      this.maxDate});
}

/// A drop-down that lets several things be ticked: shows "Maths, Science +2" in the box, opens a list with a search box and Done.
class MultiDropdownField extends StatelessWidget {
  final List<(String, String)> options; // (value, label)
  final List<String> chosen;
  final String hint;
  final String title;
  final ValueChanged<List<String>> onChanged;
  const MultiDropdownField({super.key, required this.options, required this.chosen, required this.onChanged, this.hint = 'Select', this.title = ''});

  String get _summary {
    final labels = [for (final o in options) if (chosen.contains(o.$1)) o.$2];
    if (labels.isEmpty) return hint;
    if (labels.length <= 2) return labels.join(', ');
    return '${labels.take(2).join(', ')} +${labels.length - 2}';
  }

  Future<void> _open(BuildContext context) async {
    final picked = {...chosen};
    var query = '';
    final done = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setSheet) {
          final shown = [for (final o in options) if (query.isEmpty || o.$2.toLowerCase().contains(query.toLowerCase())) o];
          return Padding(
            padding: EdgeInsets.only(bottom: MediaQuery.of(sheet).viewInsets.bottom),
            child: SizedBox(
              height: MediaQuery.of(sheet).size.height * 0.75,
              child: Column(children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 16, 20, 4),
                  child: Row(children: [
                    Expanded(child: Text(title.isEmpty ? 'Select' : title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900))),
                    Text('${picked.length} selected', style: const TextStyle(color: AppColors.gray500, fontSize: 12)),
                  ]),
                ),
                if (options.length > 6)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
                    child: TextField(
                      decoration: const InputDecoration(hintText: 'Search', prefixIcon: Icon(LucideIcons.search, size: 18), isDense: true),
                      onChanged: (v) => setSheet(() => query = v.trim()),
                    ),
                  ),
                Expanded(
                  child: ListView(children: [
                    for (final o in shown)
                      CheckboxListTile(
                        dense: true,
                        value: picked.contains(o.$1),
                        activeColor: AppColors.teal600,
                        title: Text(o.$2),
                        controlAffinity: ListTileControlAffinity.leading,
                        onChanged: (on) => setSheet(() => on == true ? picked.add(o.$1) : picked.remove(o.$1)),
                      ),
                    if (shown.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Text('Nothing found', style: TextStyle(color: AppColors.gray500))),
                  ]),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                  child: Row(children: [
                    TextButton(onPressed: () => setSheet(picked.clear), child: const Text('Clear')),
                    const Spacer(),
                    ElevatedButton(onPressed: () => Navigator.pop(sheet, true), style: ElevatedButton.styleFrom(minimumSize: const Size(120, 44)), child: const Text('Done')),
                  ]),
                ),
              ]),
            ),
          );
        },
      ),
    );
    if (done == true) onChanged([for (final o in options) if (picked.contains(o.$1)) o.$1]);   // keeps the list's own order
  }

  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => _open(context),
        child: InputDecorator(
          decoration: const InputDecoration(suffixIcon: Icon(LucideIcons.chevronDown, size: 18, color: AppColors.gray400)),
          child: Text(_summary, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: chosen.isEmpty ? AppColors.gray400 : AppColors.gray800)),
        ),
      );
}

/// Builds the boxes for [fields], keeps their values, shows each box's own error, and returns the values.
class FormFields extends StatefulWidget {
  final List<FieldDef> fields;
  final Json initial;
  final void Function(String key, dynamic value)? onChanged; // a box changed (for dependent boxes)
  const FormFields({super.key, required this.fields, this.initial = const {}, this.onChanged});

  @override
  State<FormFields> createState() => FormFieldsState();
}

class FormFieldsState extends State<FormFields> {
  final Map<String, TextEditingController> _c = {};
  final Map<String, dynamic> _v = {}; // select / date / toggle / multi values
  final Map<String, String?> _err = {};

  @override
  void initState() {
    super.initState();
    for (final f in widget.fields) {
      final init = widget.initial[f.key];
      switch (f.type) {
        case FieldType.select:
        case FieldType.date:
        case FieldType.time:
          _v[f.key] = init == null || '$init'.isEmpty ? null : '$init';
        case FieldType.toggle:
          _v[f.key] = init == true || init == 1 || init == '1';
        case FieldType.multi:
          _v[f.key] = init is List ? init.map((e) => '$e').toList() : <String>[];
        default:
          _c[f.key] = TextEditingController(text: init == null ? '' : '$init');
      }
    }
  }

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  /// Sets a box from outside (a dependent value changed).
  void setValue(String key, dynamic value) {
    setState(() {
      if (_c.containsKey(key)) {
        _c[key]!.text = value == null ? '' : '$value';
      } else {
        _v[key] = value;
      }
      _err[key] = null;
    });
  }

  dynamic valueOf(String key) => _c.containsKey(key) ? _c[key]!.text.trim() : _v[key];

  /// The entered values, keyed like the field definitions. Numbers come back as numbers.
  Json values() {
    final out = <String, dynamic>{};
    for (final f in widget.fields) {
      switch (f.type) {
        case FieldType.select:
        case FieldType.date:
        case FieldType.time:
        case FieldType.toggle:
        case FieldType.multi:
          out[f.key] = _v[f.key];
        case FieldType.number:
          final t = _c[f.key]!.text.trim();
          out[f.key] = t.isEmpty ? null : num.tryParse(t);
        default:
          out[f.key] = _c[f.key]!.text.trim();
      }
    }
    return out;
  }

  String? _errorOf(FieldDef f) {
    final raw = valueOf(f.key);
    final empty = raw == null || (raw is String && raw.isEmpty) || (raw is List && raw.isEmpty);
    if (f.required && empty) return '${f.label} is required';
    if (!empty && f.check != null && raw is String) return f.check!(raw);
    return null;
  }

  /// Checks one box (when the user leaves it) and shows its error under it.
  void validateField(FieldDef f) => setState(() => _err[f.key] = _errorOf(f));

  /// Checks every box, shows each error under its box and returns the first message, else null.
  String? firstMissing() {
    String? first;
    setState(() {
      for (final f in widget.fields) {
        final e = _errorOf(f);
        _err[f.key] = e;
        first ??= e;
      }
    });
    return first;
  }

  void _changed(String key, dynamic value) {
    if (_err[key] != null) setState(() => _err[key] = null);
    widget.onChanged?.call(key, value);
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final f in widget.fields) ...[
          if (f.type != FieldType.toggle) FieldLabel('${f.label}${f.required ? ' *' : ''}'),
          _input(f),
          if (_err[f.key] != null && !_hasOwnError(f)) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_err[f.key]!, style: const TextStyle(color: AppColors.rose700, fontSize: 12))),
        ],
      ]);

  bool _hasOwnError(FieldDef f) => const [FieldType.text, FieldType.number, FieldType.phone, FieldType.email, FieldType.multiline].contains(f.type);

  Widget _box(FieldDef f, {TextInputType? keyboard, List<TextInputFormatter>? formatters, int minLines = 1, int maxLines = 1, int? maxLength, bool counter = false}) => Focus(
        onFocusChange: (has) {
          if (!has) validateField(f);
        },
        child: TextField(
          controller: _c[f.key],
          keyboardType: keyboard,
          readOnly: f.readOnly,
          obscureText: f.obscure,
          minLines: minLines,
          maxLines: maxLines,
          maxLength: maxLength,
          inputFormatters: f.filter ?? formatters,
          onChanged: (v) => _changed(f.key, v),
          decoration: InputDecoration(hintText: f.hint, helperText: f.helper, errorText: _err[f.key], counterText: counter ? null : ''),
        ),
      );

  Widget _input(FieldDef f) {
    switch (f.type) {
      case FieldType.select:
        return DropdownField(
            value: _v[f.key] as String?,
            items: f.options,
            hint: f.hint ?? 'Select',
            onChanged: (x) {
              setState(() => _v[f.key] = x);
              _changed(f.key, x);
            });
      case FieldType.date:
        return DateField(
            value: (_v[f.key] as String?) ?? '',
            min: f.minDate,
            max: f.maxDate,
            onChanged: (x) {
              setState(() => _v[f.key] = x);
              _changed(f.key, x);
            });
      case FieldType.time:
        // a box that opens the 12-hour (AM/PM) clock; the value is kept as HH:MM
        return InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: () async {
            final t = await pickTime12(context, current: (_v[f.key] as String?) ?? '', fallbackHour: 9);
            if (t == null) return;
            setState(() => _v[f.key] = t);
            _changed(f.key, t);
          },
          child: InputDecorator(
            decoration: const InputDecoration(prefixIcon: Icon(LucideIcons.clock, size: 18, color: AppColors.gray400)),
            child: Text(((_v[f.key] as String?) ?? '').isEmpty ? (f.hint ?? 'Select time') : formatTime12(_v[f.key] as String)),
          ),
        );
      case FieldType.toggle:
        return SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(f.label, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.gray700, fontSize: 14)),
          value: _v[f.key] == true,
          activeThumbColor: AppColors.teal600,
          onChanged: f.readOnly
              ? null
              : (x) {
                  setState(() => _v[f.key] = x);
                  _changed(f.key, x);
                },
        );
      case FieldType.multi:
        // one box that shows what is chosen; a tap opens a list with search and check marks (a long list no longer fills the screen)
        return MultiDropdownField(
          options: f.options,
          chosen: (_v[f.key] as List<String>),
          hint: f.hint ?? 'Select',
          title: f.label,
          onChanged: (list) {
            setState(() => _v[f.key] = list);
            _changed(f.key, list);
          },
        );
      case FieldType.multiline:
        return _box(f, minLines: 3, maxLines: 8, maxLength: f.maxLength, counter: f.maxLength != null);
      case FieldType.number:
        return _box(f, keyboard: const TextInputType.numberWithOptions(decimal: true), formatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))]);
      case FieldType.phone:
        return _box(f, keyboard: TextInputType.phone, formatters: digitsMax(f.maxLength ?? 10));
      case FieldType.email:
        return _box(f, keyboard: TextInputType.emailAddress, maxLength: f.maxLength ?? 50);
      case FieldType.text:
        return _box(f, maxLength: f.maxLength, counter: false);
    }
  }
}

/// A reason box plus the confirmation text, used by edits that the website asks "why" for.
Future<String?> askReason(BuildContext context, String title, {String hint = 'Why is this changing?'}) async {
  final c = TextEditingController();
  String? err;
  final reason = await showDialog<String>(
    context: context,
    builder: (_) => StatefulBuilder(
      builder: (dialog, setDialog) => AlertDialog(
        title: Text(title),
        content: TextField(controller: c, autofocus: true, decoration: InputDecoration(hintText: hint, errorText: err)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('Cancel')),
          TextButton(
            onPressed: () {
              if (c.text.trim().isEmpty) return setDialog(() => err = 'A reason is required');
              Navigator.pop(dialog, c.text.trim());
            },
            child: const Text('Continue'),
          ),
        ],
      ),
    ),
  );
  c.dispose();
  return reason;
}

/// A red message shown inside a sheet or dialog (a snack bar would hide behind it).
class InlineError extends StatelessWidget {
  final String message;
  const InlineError(this.message, {super.key});

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 14),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: AppColors.rose50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.rose100)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.error_outline, size: 18, color: AppColors.rose700),
          const SizedBox(width: 8),
          Expanded(child: Text(message, key: const Key('inline-error'), style: const TextStyle(color: AppColors.rose700, fontSize: 13, fontWeight: FontWeight.w600))),
        ]),
      );
}

/// Bottom sheet holding a form; [onSave] gets the values and may throw (the message is shown).
/// [confirm] asks the website's "Save …?" question first; [reasonTitle] asks for a mandatory reason, passed as `_reason`.
Future<bool> showFormSheet(
  BuildContext context, {
  required String title,
  required List<FieldDef> fields,
  Json initial = const {},
  required Future<void> Function(Json values) onSave,
  String saveLabel = 'Save',
  String? confirm,
  String? Function(Json values)? confirmBuilder, // a confirm text that depends on the entered values
  String? Function(Json values)? validate, // cross-field rule: a message blocks the save
  String? reasonTitle,
  void Function(String key, dynamic value)? onChanged,
  GlobalKey<FormFieldsState>? formKey,
}) async {
  final key = formKey ?? GlobalKey<FormFieldsState>();
  var busy = false;
  String? error;
  final saved = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true, // a tall form must not slide under the status bar
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (sheet) => StatefulBuilder(
      builder: (sheet, setSheet) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(sheet).viewInsets.bottom),
        child: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: AppColors.gray800)),
              FormFields(
                  key: key,
                  fields: fields,
                  initial: initial,
                  onChanged: (k, v) {
                    if (error != null) setSheet(() => error = null);
                    onChanged?.call(k, v);
                  }),
              if (error != null) InlineError(error!),
              const SizedBox(height: 18),
              ElevatedButton(
                onPressed: busy
                    ? null
                    : () async {
                        final missing = key.currentState!.firstMissing();
                        if (missing != null) {
                          setSheet(() => error = missing);
                          return;
                        }
                        final vals = key.currentState!.values();
                        final blocked = validate?.call(vals);
                        if (blocked != null) {
                          setSheet(() => error = blocked);
                          return;
                        }
                        final ask = confirmBuilder?.call(vals) ?? confirm;
                        if (ask != null && !await confirmDialog(sheet, ask)) return;
                        String? reason;
                        if (reasonTitle != null) {
                          if (!sheet.mounted) return;
                          reason = await askReason(sheet, reasonTitle);
                          if (reason == null) return;
                        }
                        setSheet(() {
                          busy = true;
                          error = null;
                        });
                        try {
                          final v = key.currentState!.values();
                          if (reason != null) v['_reason'] = reason;
                          await onSave(v);
                          if (sheet.mounted) Navigator.pop(sheet, true);
                        } catch (e) {
                          if (sheet.mounted) {
                            setSheet(() {
                              busy = false;
                              error = friendly(e);
                            });
                          }
                        }
                      },
                child: Text(busy ? 'Saving…' : saveLabel),
              ),
            ]),
          ),
        ),
      ),
    ),
  );
  return saved == true;
}
