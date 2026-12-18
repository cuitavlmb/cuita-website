import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../forms.dart';
import '../portal_kit.dart';
import '../validators.dart';

/// Loads the website content, hands the screen the content and a `save(action, payload)` that stores one change
/// (the server edits the document by action, exactly like the web Content Manager) and refreshes the screen.
/// The message of the last failed content save, so a sheet can show it inside itself.
String? lastContentError;

class ContentPage extends StatefulWidget {
  final List<Widget> Function(BuildContext context, Json content, Future<bool> Function(String action, Json payload) save) build;
  const ContentPage({super.key, required this.build});
  @override
  State<ContentPage> createState() => _ContentPageState();
}

class _ContentPageState extends State<ContentPage> {
  Json? _content;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await apiOf(context).get('/api/content/website-content') as Map;
      if (mounted) {
        setState(() {
          _content = (r['content'] as Map).cast<String, dynamic>();
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<bool> _save(String action, Json payload) async {
    final removal = RegExp(r'^(delete|remove)', caseSensitive: false).hasMatch(action);
    if (!removal && !await confirmDialog(context, 'Save these changes?', yes: 'Save')) return false;
    lastContentError = null;
    try {
      final r = await apiOf(context).put('/api/content/website-content', {'action': action, 'payload': payload}) as Map;
      if (mounted) {
        setState(() => _content = (r['content'] as Map).cast<String, dynamic>());
        showSnack(context, 'Saved');
      }
      return true;
    } catch (e) {
      lastContentError = friendly(e);
      if (mounted) showSnack(context, friendly(e), error: true);
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) {
      return Center(child: ErrorRetry(error: _error!, onRetry: () {
        setState(() => _error = null);
        _load();
      }));
    }
    final c = _content;
    if (c == null) return const Center(child: LoadingView('Loading…'));
    return RefreshIndicator(onRefresh: _load, child: pageList(widget.build(context, c, _save)));
  }
}

/// A card with a title, a form and its own Save button.
class EditCard extends StatefulWidget {
  final String title;
  final List<FieldDef> fields;
  final Json initial;
  final Future<bool> Function(Json values) onSave;
  const EditCard({super.key, required this.title, required this.fields, required this.initial, required this.onSave});
  @override
  State<EditCard> createState() => _EditCardState();
}

class _EditCardState extends State<EditCard> {
  final _key = GlobalKey<FormFieldsState>();
  bool _busy = false, _editing = false, _saved = false;

  String _show(FieldDef f) {
    final v = widget.initial[f.key];
    if (v == null || '$v'.isEmpty) return '—';
    if (v is bool) return v ? 'Yes' : 'No';
    return '$v';
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Expanded(child: CardTitle(widget.title)),
              if (!_editing) TextButton.icon(onPressed: () => setState(() {
                    _editing = true;
                    _saved = false;
                  }), icon: const Icon(LucideIcons.pencil, size: 14), label: const Text('Edit')),
            ]),
            if (_saved && !_editing) infoBanner('Saved successfully.', bg: AppColors.emerald50, fg: AppColors.emerald700),
            if (!_editing)
              for (final f in widget.fields)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 5),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(f.label, style: const TextStyle(color: AppColors.gray500, fontSize: 12)), Text(_show(f), style: const TextStyle(fontWeight: FontWeight.w600))]),
                )
            else ...[
              FormFields(key: _key, fields: widget.fields, initial: widget.initial),
              const SizedBox(height: 14),
              Row(children: [
                Expanded(child: OutlinedButton(onPressed: _busy ? null : () => setState(() => _editing = false), child: const Text('Cancel'))),
                const SizedBox(width: 10),
                Expanded(
                  child: ElevatedButton(
                    onPressed: _busy
                        ? null
                        : () async {
                            final miss = _key.currentState!.firstMissing();
                            if (miss != null) {
                              showSnack(context, miss, error: true);
                              return;
                            }
                            setState(() => _busy = true);
                            final ok = await widget.onSave(_key.currentState!.values());
                            if (mounted) {
                              setState(() {
                                _busy = false;
                                if (ok) {
                                  _editing = false;
                                  _saved = true;
                                }
                              });
                            }
                          },
                    child: Text(_busy ? 'Saving…' : 'Save'),
                  ),
                ),
              ]),
            ],
          ]),
        ),
      );
}

/// Picks a picture from the phone and uploads it; returns the stored path (like /api/content/uploads/x.jpg) or null.
Future<String?> pickAndUpload(BuildContext context, {String path = '/api/content/upload', void Function(String message)? onError}) async {
  void fail(String m) {
    if (onError != null) {
      onError(m);
    } else if (context.mounted) {
      showSnack(context, m, error: true);
    }
  }

  final api = apiOf(context);
  final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 2000, imageQuality: 85);
  if (x == null) return null;
  final bytes = await x.readAsBytes();
  if (bytes.length > 5 * 1024 * 1024) {
    fail('The picture must be 5 MB or smaller');
    return null;
  }
  final name = x.name.toLowerCase();
  final mime = name.endsWith('.png') ? 'image/png' : (name.endsWith('.webp') ? 'image/webp' : (name.endsWith('.gif') ? 'image/gif' : 'image/jpeg'));
  try {
    final r = await api.upload(path, bytes, x.name, mime) as Map;
    return r['url'] as String?;
  } catch (e) {
    fail(friendly(e));
    return null;
  }
}

/// With a [name] (people photos), a missing or broken photo shows the person's initials instead.
Widget _photoTile(BuildContext context, String? path, {double size = 96, String? name}) => ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: SizedBox(
        width: size,
        height: size,
        child: (path == null || path.isEmpty)
            ? (name != null ? InitialsTile(name, size: size) : Container(color: AppColors.gray100, child: const Icon(LucideIcons.image, color: AppColors.gray400)))
            : NetImage(path, fallback: name != null ? InitialsTile(name, size: size) : null),
      ),
    );

String _s(Json m, String k) => '${m[k] ?? ''}';

// ---------------------------------------------------------------------------------------------------------
// 1 Branding
// ---------------------------------------------------------------------------------------------------------

class ContentBranding extends StatelessWidget {
  const ContentBranding({super.key});
  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) {
        final b = (c['branding'] as Map).cast<String, dynamic>();
        final logo = ((c['assets'] as Map)['logo'] as String?);
        return [
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const CardTitle('School Logo'),
              if (logo != null && logo.isNotEmpty)
                Stack(children: [
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.gray200, width: 2)),
                    child: Center(child: _photoTile(context, logo, size: 96)),
                  ),
                  Positioned(
                    right: 6,
                    top: 6,
                    child: IconButton.filled(
                      style: IconButton.styleFrom(backgroundColor: AppColors.rose600),
                      icon: const Icon(LucideIcons.trash2, size: 16, color: Colors.white),
                      onPressed: () async {
                        if (await confirmDialog(context, 'Delete the school logo? The website will show no logo until a new one is uploaded.', yes: 'Delete', danger: true)) await save('updateLogo', {'logo': null});
                      },
                    ),
                  ),
                ])
              else
                Container(padding: const EdgeInsets.all(28), decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.gray300)), child: const Center(child: Text('No logo uploaded', style: TextStyle(color: AppColors.gray500)))),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: () async {
                  final url = await pickAndUpload(context);
                  if (url != null) await save('updateLogo', {'logo': url});
                },
                icon: const Icon(LucideIcons.upload, size: 16),
                label: Text(logo != null && logo.isNotEmpty ? 'Replace Logo' : 'Upload Logo'),
              ),
              const SizedBox(height: 6),
              const Text('Recommended: Square image, PNG format, 200x200px or larger', style: TextStyle(color: AppColors.gray500, fontSize: 12)),
            ]),
          ),
          const SizedBox(height: 14),
          EditCard(
            title: 'School Identity',
            initial: b,
            fields: const [
              FieldDef('schoolName', 'Full School Name'),
              FieldDef('schoolShortName', 'Short School Name'),
              FieldDef('tagline', 'Tagline'),
              FieldDef('establishedYear', 'Established Year'),
              FieldDef('headerAddress', 'Header Address', type: FieldType.multiline),
              FieldDef('footerLocation', 'Footer Location'),
            ],
            onSave: (v) => save('updateBranding', v),
          ),
        ];
      });
}

// ---------------------------------------------------------------------------------------------------------
// 2 Home page (hero)
// ---------------------------------------------------------------------------------------------------------

class ContentHero extends StatelessWidget {
  const ContentHero({super.key});
  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) {
        final hero = (c['hero'] as Map).cast<String, dynamic>();
        final stats = (hero['stats'] as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
        final photos = ((c['assets'] as Map)['photos'] as List).map((e) => '$e').toList();
        final captions = (c['heroCaptions'] as List).map((e) => '$e').toList();
        return [
          EditCard(
            title: 'Home page heading',
            initial: hero,
            fields: const [FieldDef('title', 'Heading')],
            onSave: (v) => save('updateHero', {'title': v['title']}),
          ),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                const Expanded(child: CardTitle('Numbers shown on the home page')),
                TextButton.icon(
                  onPressed: () => showFormSheet(context,
                      title: 'Add a number',
                      fields: const [FieldDef('label', 'Label', required: true), FieldDef('value', 'Value', required: true)],
                      onSave: (v) async {
                        if (!await save('addHeroStat', {'label': v['label'], 'value': v['value']})) throw Exception('save failed');
                      }),
                  icon: const Icon(LucideIcons.plus, size: 16),
                  label: const Text('Add'),
                ),
              ]),
              for (var i = 0; i < stats.length; i++)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(_s(stats[i], 'value'), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
                  subtitle: Text(_s(stats[i], 'label')),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    const Icon(LucideIcons.pencil, size: 18),
                    IconButton(
                      tooltip: 'Delete',
                      icon: const Icon(LucideIcons.trash2, size: 18, color: Colors.red),
                      onPressed: () async {
                        final ok = await showDialog<bool>(
                          context: context,
                          builder: (d) => AlertDialog(
                            title: const Text('Delete this number?'),
                            content: Text('"${_s(stats[i], 'value')} ${_s(stats[i], 'label')}" will no longer be shown on the home page.'),
                            actions: [
                              TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
                              TextButton(onPressed: () => Navigator.pop(d, true), child: const Text('Delete')),
                            ],
                          ),
                        );
                        if (ok == true) await save('deleteHeroStat', {'index': i});
                      },
                    ),
                  ]),
                  onTap: () => showFormSheet(context,
                      title: 'Edit number',
                      initial: stats[i],
                      fields: const [FieldDef('label', 'Label', required: true), FieldDef('value', 'Value', required: true)],
                      onSave: (v) async {
                        if (!await save('updateHeroStat', {'index': i, 'stat': {'label': v['label'], 'value': v['value']}})) throw Exception('save failed');
                      }),
                ),
            ]),
          ),
          const SizedBox(height: 14),
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const CardTitle('Website Photos (5 Photos)'),
              for (var i = 0; i < 5; i++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: SizedBox(
                        height: 150,
                        child: (i < photos.length && photos[i].isNotEmpty)
                            ? Stack(fit: StackFit.expand, children: [
                                NetImage(photos[i]),
                                Positioned(
                                  right: 6,
                                  top: 6,
                                  child: IconButton.filled(
                                    style: IconButton.styleFrom(backgroundColor: AppColors.rose600),
                                    icon: const Icon(LucideIcons.x, size: 16, color: Colors.white),
                                    onPressed: () async {
                                      if (await confirmDialog(context, 'Photo ${i + 1} will be removed from the website.', yes: 'Delete', danger: true)) await save('deletePhoto', {'index': i});
                                    },
                                  ),
                                ),
                                Positioned(left: 8, bottom: 8, child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(6)), child: Text('Photo ${i + 1}', style: const TextStyle(color: Colors.white, fontSize: 12)))),
                              ])
                            : Container(color: AppColors.gray100, child: Center(child: Text('Photo ${i + 1} - Empty', style: const TextStyle(color: AppColors.gray400)))),
                      ),
                    ),
                    TextButton(
                      onPressed: () async {
                        final has = i < photos.length && photos[i].isNotEmpty;
                        final url = await pickAndUpload(context);
                        if (url == null || !context.mounted) return;
                        if (!await confirmDialog(context, '${has ? 'Replace' : 'Upload'} Photo ${i + 1}?', yes: has ? 'Replace' : 'Upload')) return;
                        await save('updatePhoto', {'index': i, 'url': url});
                      },
                      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [const Icon(LucideIcons.upload, size: 15), const SizedBox(width: 6), Text((i < photos.length && photos[i].isNotEmpty) ? 'Replace' : 'Upload')]),
                    ),
                    Row(children: [
                      Expanded(child: Text(i < captions.length && captions[i].isNotEmpty ? 'Caption: ${captions[i]}' : 'Caption: —', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray600, fontSize: 12.5))),
                      TextButton(
                        onPressed: () => showFormSheet(context,
                            title: 'Photo ${i + 1} caption',
                            initial: {'caption': i < captions.length ? captions[i] : ''},
                            fields: const [FieldDef('caption', 'Caption')],
                            confirm: "Update the caption shown on Photo ${i + 1}'s slide?",
                            onSave: (v) async {
                              if (!await save('updateHeroCaption', {'index': i, 'caption': v['caption']})) throw Exception('save failed');
                            }),
                        child: const Text('Edit caption'),
                      ),
                    ]),
                  ]),
                ),
            ]),
          ),
        ];
      });
}

// ---------------------------------------------------------------------------------------------------------
// 3 About
// ---------------------------------------------------------------------------------------------------------

class ContentAbout extends StatelessWidget {
  const ContentAbout({super.key});
  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) => [
        EditCard(
          title: 'About the school',
          initial: {'title': c['aboutTitle'], 'text': c['aboutText']},
          fields: const [FieldDef('title', 'Title'), FieldDef('text', 'Text', type: FieldType.multiline)],
          onSave: (v) => save('updateAboutSection', {'title': v['title'], 'text': v['text']}),
        ),
      ]);
}

// ---------------------------------------------------------------------------------------------------------
// 4 Institutions
// ---------------------------------------------------------------------------------------------------------

class ContentInstitutions extends StatelessWidget {
  const ContentInstitutions({super.key});
  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) {
        final items = (c['institutions'] as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
        return [
          EditCard(
            title: 'Section heading',
            initial: {'title': c['institutionsTitle'], 'subtitle': c['institutionsSubtitle']},
            fields: const [FieldDef('title', 'Title'), FieldDef('subtitle', 'Subtitle', type: FieldType.multiline)],
            onSave: (v) => save('updateInstitutionsSection', {'title': v['title'], 'subtitle': v['subtitle']}),
          ),
          for (final it in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                child: InkWell(
                  onTap: () => showFormSheet(context,
                      title: 'Edit ${_s(it, 'title')}',
                      initial: it,
                      fields: const [
                        FieldDef('title', 'Title'),
                        FieldDef('ageRange', 'Age Range / Class', hint: 'e.g. Ages 2–3 or Class 1–5'),
                        FieldDef('description', 'Description', type: FieldType.multiline),
                      ],
                      onSave: (v) async {
                        if (!await save('updateInstitution', {'id': it['id'], 'data': v})) throw Exception('save failed');
                      }),
                  child: Row(children: [
                    Container(width: 40, height: 40, margin: const EdgeInsets.only(right: 12), decoration: BoxDecoration(color: AppColors.teal50, borderRadius: BorderRadius.circular(12)), child: Icon(_whyIcons[_s(it, 'icon')] ?? LucideIcons.bookOpen, size: 20, color: AppColors.teal700)),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_s(it, 'title'), style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text(_s(it, 'ageRange'), style: const TextStyle(color: AppColors.teal700, fontSize: 12)),
                        Text(_s(it, 'description'), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray600)),
                      ]),
                    ),
                    const Icon(LucideIcons.pencil, size: 18),
                  ]),
                ),
              ),
            ),
        ];
      });
}

// ---------------------------------------------------------------------------------------------------------
// 5 Leadership
// ---------------------------------------------------------------------------------------------------------

class ContentLeadership extends StatelessWidget {
  const ContentLeadership({super.key});

  /// The website's Add Member form: photo (JPEG/PNG), name, title, bio and phone.
  static Future<void> _addMember(BuildContext context, Future<bool> Function(String, Json) save) async {
    String? photo;
    var uploading = false;
    final key = GlobalKey<FormFieldsState>();
    String? formError;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, setSheet) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(sheet).viewInsets.bottom),
          child: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Text('Add Member', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                const SizedBox(height: 10),
                Center(child: _photoTile(sheet, photo, size: 96)),
                TextButton.icon(
                  onPressed: uploading
                      ? null
                      : () async {
                          setSheet(() => uploading = true);
                          final url = await pickAndUpload(sheet);
                          setSheet(() {
                            uploading = false;
                            if (url != null) photo = url;
                          });
                        },
                  icon: const Icon(LucideIcons.upload, size: 14),
                  label: Text(uploading ? 'Uploading…' : (photo != null ? 'Replace Photo' : 'Upload Photo')),
                ),
                FormFields(key: key, fields: _fields, onChanged: (_, __) {
                  if (formError != null) setSheet(() => formError = null);
                }),
                if (formError != null) InlineError(formError!),
                const SizedBox(height: 14),
                ElevatedButton(
                  onPressed: () async {
                    final miss = key.currentState!.firstMissing();
                    if (miss != null) return setSheet(() => formError = miss);
                    final v = key.currentState!.values();
                    if (!await confirmDialog(sheet, 'Add ${v['name']} as a member?', yes: 'Add')) return;
                    final ok = await save('addLeadershipMember', {'name': v['name'], 'title': v['title'], 'bio': v['bio'], 'phone': v['phone'], 'photo': photo});
                    if (ok && sheet.mounted) Navigator.pop(sheet);
                    if (!ok && sheet.mounted && lastContentError != null) setSheet(() => formError = lastContentError);
                  },
                  child: const Text('Add Member'),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }

  static const _fields = [
    FieldDef('name', 'Name', required: true, hint: 'e.g., Jane Doe'),
    FieldDef('title', 'Title / Designation', required: true, hint: 'e.g., President'),
    FieldDef('bio', 'Bio', type: FieldType.multiline),
    FieldDef('phone', 'Contact / Phone (optional)', type: FieldType.phone, maxLength: 15),
  ];

  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) {
        final members = (c['leadership'] as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
        return [
          EditCard(
            title: 'Section heading',
            initial: {'title': c['leadershipTitle'], 'subtitle': c['leadershipSubtitle']},
            fields: const [FieldDef('title', 'Title'), FieldDef('subtitle', 'Subtitle', type: FieldType.multiline)],
            onSave: (v) => save('updateLeadershipSection', {'title': v['title'], 'subtitle': v['subtitle']}),
          ),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              onPressed: () => _addMember(context, save),
              icon: const Icon(LucideIcons.plus, size: 16),
              label: const Text('Add Member'),
            ),
          ),
          for (final m in members)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  _photoTile(context, m['photo'] as String?, size: 64, name: _s(m, 'name')),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(_s(m, 'name'), style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text(_s(m, 'title'), style: const TextStyle(color: AppColors.teal700, fontSize: 12)),
                      Wrap(spacing: 4, children: [
                        TextButton(
                          onPressed: () async {
                            final url = await pickAndUpload(context);
                            if (url != null) await save('updateLeadershipMember', {'id': m['id'], 'data': {'photo': url}});
                          },
                          child: const Row(mainAxisSize: MainAxisSize.min, children: [Icon(LucideIcons.upload, size: 14), SizedBox(width: 4), Text('Upload photo')]),
                        ),
                        TextButton(
                          onPressed: () => showFormSheet(context,
                              title: 'Edit ${_s(m, 'name')}',
                              initial: m,
                              fields: _fields,
                              onSave: (v) async {
                                if (!await save('updateLeadershipMember', {'id': m['id'], 'data': v})) throw Exception('save failed');
                              }),
                          child: const Text('Edit'),
                        ),
                        TextButton(
                          onPressed: () async {
                            if (await confirmDialog(context, 'Remove ${_s(m, 'name')}?', yes: 'Remove', danger: true)) await save('deleteLeadershipMember', {'id': m['id']});
                          },
                          child: const Text('Remove', style: TextStyle(color: AppColors.rose600)),
                        ),
                      ]),
                    ]),
                  ),
                ]),
              ),
            ),
        ];
      });
}

// ---------------------------------------------------------------------------------------------------------
// 6 Why choose us
// ---------------------------------------------------------------------------------------------------------

const _whyIcons = <String, IconData>{
  'BookOpen': LucideIcons.bookOpen,
  'Users': LucideIcons.users,
  'Trophy': LucideIcons.trophy,
  'Bus': LucideIcons.bus,
  'Award': LucideIcons.award,
  'GraduationCap': LucideIcons.graduationCap,
  'Star': LucideIcons.star,
  'Heart': LucideIcons.heart,
  'Shield': LucideIcons.shield,
  'Music': LucideIcons.music,
};

class ContentWhyChooseUs extends StatelessWidget {
  const ContentWhyChooseUs({super.key});
  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) {
        final items = (c['whyChooseUs'] as List).whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
        return [
          EditCard(
            title: 'Section heading',
            initial: {'title': c['whyChooseUsTitle'], 'subtitle': c['whyChooseUsSubtitle']},
            fields: const [FieldDef('title', 'Title'), FieldDef('subtitle', 'Subtitle', type: FieldType.multiline)],
            onSave: (v) => save('updateWhyChooseUsSection', {'title': v['title'], 'subtitle': v['subtitle']}),
          ),
          for (final it in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                child: InkWell(
                  onTap: () => showFormSheet(context,
                      title: 'Edit ${_s(it, 'title')}',
                      initial: it,
                      fields: [
                        FieldDef('icon', 'Icon', type: FieldType.select, options: [for (final n in _whyIcons.keys) (n, n)]),
                        const FieldDef('title', 'Title', hint: 'e.g., Academic Excellence'),
                        const FieldDef('description', 'Description', type: FieldType.multiline, hint: 'Brief description...'),
                      ],
                      onSave: (v) async {
                        if (!await save('updateWhyChooseUsItem', {'id': it['id'], 'data': v})) throw Exception('save failed');
                      }),
                  child: Row(children: [
                    Container(width: 40, height: 40, margin: const EdgeInsets.only(right: 12), decoration: BoxDecoration(color: AppColors.teal50, borderRadius: BorderRadius.circular(12)), child: Icon(_whyIcons[_s(it, 'icon')] ?? LucideIcons.bookOpen, size: 20, color: AppColors.teal700)),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_s(it, 'title'), style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text(_s(it, 'description'), maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.gray600)),
                      ]),
                    ),
                    const Icon(LucideIcons.pencil, size: 18),
                  ]),
                ),
              ),
            ),
        ];
      });
}

// ---------------------------------------------------------------------------------------------------------
// 7 Contact
// ---------------------------------------------------------------------------------------------------------

class ContentContact extends StatelessWidget {
  const ContentContact({super.key});
  @override
  Widget build(BuildContext context) => ContentPage(build: (context, c, save) {
        final info = (c['contact'] as Map).cast<String, dynamic>();
        final emailList = (info['emails'] as List? ?? []).map((e) => '$e').toList();
        return [
          EditCard(
            title: 'Section Header',
            initial: {'title': c['contactTitle'], 'subtitle': c['contactSubtitle']},
            fields: const [FieldDef('title', 'Title'), FieldDef('subtitle', 'Subtitle', type: FieldType.multiline)],
            onSave: (v) => save('updateContactSection', {'title': v['title'], 'subtitle': v['subtitle']}),
          ),
          EditCard(
            title: 'Contact Details',
            initial: {'address': info['address'], 'phone': info['phone'], 'email1': emailList.isNotEmpty ? emailList[0] : '', 'email2': emailList.length > 1 ? emailList[1] : '', 'hours': info['hours']},
            fields: [
              const FieldDef('address', 'Address', type: FieldType.multiline, hint: 'Enter full address (use line breaks for multiple lines)'),
              FieldDef('phone', 'Phone Number', hint: 'e.g., 9876543210', filter: [FilteringTextInputFormatter.allow(RegExp(r'[0-9, ]')), LengthLimitingTextInputFormatter(60)]),
              FieldDef('email1', 'Email Addresses - Primary', type: FieldType.email, hint: 'Primary email', check: emailOk),
              FieldDef('email2', 'Email Addresses - Secondary', type: FieldType.email, hint: 'Secondary email', check: emailOk),
              const FieldDef('hours', 'School Hours', type: FieldType.multiline, hint: 'e.g., Monday – Saturday\n8:00 AM – 6:00 PM'),
            ],
            onSave: (v) => save('updateContactInfo', {
              ...info,
              'address': v['address'],
              'phone': v['phone'],
              'emails': [v['email1'], v['email2']].map((e) => '$e'.trim()).where((e) => e.isNotEmpty).toList(),
              'hours': v['hours'],
            }),
          ),
          EditCard(
            title: 'Footer Information',
            initial: {'footerTagline': info['footerTagline'], 'copyright': info['copyright']},
            fields: const [
              FieldDef('footerTagline', 'Footer Tagline', type: FieldType.multiline, hint: 'Brief description for footer...'),
              FieldDef('copyright', 'Copyright Text', hint: 'e.g., © 2026 CUITA School...'),
            ],
            onSave: (v) => save('updateContactInfo', {...info, 'footerTagline': v['footerTagline'], 'copyright': v['copyright']}),
          ),
        ];
      });
}
