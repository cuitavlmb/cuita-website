import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../portal_kit.dart';

const defaultExamTypes = ['FA-1', 'FA-2', 'SA-1', 'FA-3', 'FA-4', 'SA-2'];

/// Manage Exams (super admin / admin): add, rename and delete exam names; default and in-use ones are locked.
class ExamTypes extends StatefulWidget {
  const ExamTypes({super.key});
  @override
  State<ExamTypes> createState() => _ExamTypesState();
}

class _ExamTypesState extends State<ExamTypes> {
  int _tick = 0;
  final _new = TextEditingController();
  final _edit = TextEditingController();
  String? _addError;
  bool _adding = false;
  String? _editing;
  ({String name, String msg})? _rowError;

  @override
  void dispose() {
    _new.dispose();
    _edit.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    final name = _new.text.trim();
    setState(() => _addError = null);
    if (name.isEmpty) return setState(() => _addError = 'Enter an exam name.');
    setState(() => _adding = true);
    try {
      await apiOf(context).post('/api/super-admin/exam-types', {'name': name});
      if (mounted) {
        _new.clear();
        setState(() => _tick++);
      }
    } catch (e) {
      if (mounted) setState(() => _addError = friendly(e));
    } finally {
      if (mounted) setState(() => _adding = false);
    }
  }

  Future<void> _saveEdit(String old) async {
    final name = _edit.text.trim();
    setState(() => _rowError = null);
    if (name.isEmpty) return setState(() => _rowError = (name: old, msg: 'Name cannot be empty.'));
    if (name == old) return setState(() => _editing = null);
    try {
      await apiOf(context).put('/api/super-admin/exam-types', {'oldName': old, 'newName': name});
      if (mounted) {
        setState(() {
          _editing = null;
          _tick++;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _rowError = (name: old, msg: friendly(e)));
    }
  }

  Future<void> _delete(String name) async {
    setState(() => _rowError = null);
    if (!await confirmDialog(context, 'Delete exam "$name"?', yes: 'Delete', danger: true)) return;
    try {
      await apiOf(context).delete('/api/super-admin/exam-types', {'name': name});
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) setState(() => _rowError = (name: name, msg: friendly(e)));
    }
  }

  @override
  Widget build(BuildContext context) => Loader<(List<String>, List<Json>)>(
        key: ValueKey(_tick),
        load: () async {
          final api = apiOf(context);
          final r = await Future.wait([api.get('/api/super-admin/exam-types'), api.get('/api/super-admin/exam-timetables')]);
          final names = (((r[0] as Map)['examTypes']) as List? ?? []).map((e) => e is Map ? '${e['name']}' : '$e').toList();
          return (names, listOf(r[1], 'timetables'));
        },
        builder: (context, d, reload) {
          final (names, tts) = d;
          return pageList([
            const Text('Manage Exams', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            const Text('Add, rename or remove exams. An exam that a timetable already uses cannot be edited or deleted.', style: TextStyle(color: AppColors.gray500, fontSize: 12.5)),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: TextField(controller: _new, onChanged: (_) => setState(() => _addError = null), onSubmitted: (_) => _add(), decoration: const InputDecoration(hintText: 'New exam name (e.g. FA-5)'))),
              const SizedBox(width: 8),
              ElevatedButton.icon(onPressed: _adding ? null : _add, style: ElevatedButton.styleFrom(minimumSize: const Size(0, 48)), icon: const Icon(LucideIcons.plus, size: 16), label: const Text('Add Exam')),
            ]),
            if (_addError != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_addError!, style: const TextStyle(color: AppColors.rose700, fontSize: 12))),
            const SizedBox(height: 14),
            Text('All Exams (${names.length})', style: const TextStyle(color: AppColors.gray500, fontWeight: FontWeight.w700, fontSize: 12)),
            if (names.isEmpty) const EmptyNote('No exams configured yet. Add one above.'),
            for (final n in names)
              Builder(builder: (context) {
                final count = tts.where((t) => '${t['exam_name']}' == n).length;
                final isDefault = defaultExamTypes.contains(n);
                final locked = count > 0 || isDefault;
                return Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: AppCard(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      if (_editing == n)
                        Row(children: [
                          Expanded(child: TextField(controller: _edit, autofocus: true, onSubmitted: (_) => _saveEdit(n))),
                          IconButton(icon: const Icon(LucideIcons.check, size: 18, color: AppColors.emerald600), onPressed: () => _saveEdit(n)),
                          IconButton(icon: const Icon(LucideIcons.x, size: 18), onPressed: () => setState(() => _editing = null)),
                        ])
                      else
                        Row(children: [
                          Expanded(
                            child: Wrap(spacing: 6, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                              Text(n, style: const TextStyle(fontWeight: FontWeight.w800)),
                              if (isDefault) miniPill('🔒 Default'),
                              if (count > 0) miniPill('🔒 In use · $count timetable${count > 1 ? 's' : ''}'),
                            ]),
                          ),
                          IconButton(
                            icon: const Icon(LucideIcons.pencil, size: 18),
                            onPressed: locked
                                ? null
                                : () => setState(() {
                                      _rowError = null;
                                      _editing = n;
                                      _edit.text = n;
                                    }),
                          ),
                          IconButton(icon: Icon(LucideIcons.trash2, size: 18, color: locked ? null : AppColors.rose600), onPressed: locked ? null : () => _delete(n)),
                        ]),
                      if (_rowError?.name == n) Text(_rowError!.msg, style: const TextStyle(color: AppColors.rose700, fontSize: 12)),
                    ]),
                  ),
                );
              }),
          ]);
        },
      );
}
