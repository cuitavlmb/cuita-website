import 'dart:math' as math;
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../api/api_client.dart';
import '../config.dart';
import '../theme/app_theme.dart';

final _inr = NumberFormat.decimalPattern('en_IN');

/// ₹12,34,567 — same as the web's `₹${n.toLocaleString("en-IN")}`.
String formatInr(num n) => '₹${_inr.format(n)}';

/// dd/mm/yyyy, like `toLocaleDateString("en-IN")`.
String formatDateIn(String iso) {
  final d = DateTime.tryParse(iso.contains(' ') && !iso.contains('T') ? '${iso.replaceFirst(' ', 'T')}Z' : iso);
  if (d == null) return iso;
  final l = d.toLocal();
  return '${l.day}/${l.month}/${l.year}';
}

/// Reads an edit-history stamp as an exact moment:
///  - "YYYY-MM-DD HH:MM:SS" (server SQLite CURRENT_TIMESTAMP) is UTC
///  - a stamp ending in Z or +hh:mm is taken as is
///  - "YYYY-MM-DDTHH:MM:SS" with no zone (older phone stamps) is school time (+05:30)
DateTime? parseStamp(dynamic v) {
  final raw = '${v ?? ''}'.trim();
  if (raw.isEmpty) return null;
  var iso = raw;
  if (RegExp(r'^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$').hasMatch(raw)) {
    iso = '${raw.replaceFirst(' ', 'T')}Z';
  } else if (RegExp(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$').hasMatch(raw)) {
    iso = '$raw+05:30';
  }
  return DateTime.tryParse(iso);
}

/// "10 Nov 2026, 07:51 PM" in the PHONE's own time zone (never the server's).
String formatStamp(dynamic v) {
  final d = parseStamp(v);
  if (d == null) return '${v ?? ''}';
  return DateFormat('dd MMM yyyy, hh:mm a').format(d.toLocal());
}

/// White rounded card — the web's `bg-white rounded-2xl shadow-sm border border-gray-100`.
class AppCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color color;
  final Color borderColor;
  const AppCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(20),
    this.color = Colors.white,
    this.borderColor = AppColors.gray100,
  });

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: padding,
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: borderColor),
          boxShadow: const [BoxShadow(color: Color(0x0D000000), blurRadius: 2, offset: Offset(0, 1))],
        ),
        child: child,
      );
}

class CardTitle extends StatelessWidget {
  final String text;
  final IconData? icon;
  final Color iconColor;
  const CardTitle(this.text, {super.key, this.icon, this.iconColor = AppColors.teal600});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Row(children: [
          if (icon != null) ...[Icon(icon, size: 20, color: iconColor), const SizedBox(width: 8)],
          Expanded(child: Text(text, style: kHeading)),
        ]),
      );
}

/// Rounded status pill.
class Pill extends StatelessWidget {
  final String text;
  final Color bg, fg;
  final IconData? icon;
  const Pill(this.text, {super.key, required this.bg, required this.fg, this.icon});

  factory Pill.leaveStatus(String status) {
    switch (status) {
      case 'Approved':
        return Pill(status, bg: AppColors.emerald100, fg: AppColors.emerald700, icon: LucideIcons.circleCheck);
      case 'Rejected':
        return Pill(status, bg: AppColors.red100, fg: AppColors.red700, icon: LucideIcons.circleX);
      default:
        return Pill(status, bg: AppColors.amber100, fg: AppColors.amber700, icon: LucideIcons.clock);
    }
  }

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[Icon(icon, size: 12, color: fg), const SizedBox(width: 4)],
          Flexible(child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg))),
        ]),
      );
}

/// Network image with the server base URL applied and a soft placeholder.
class NetImage extends StatelessWidget {
  final String? path;
  final BoxFit fit;
  final Widget? fallback;
  const NetImage(this.path, {super.key, this.fit = BoxFit.cover, this.fallback});

  @override
  Widget build(BuildContext context) {
    final url = AppConfig.resolveUrl(path);
    final fb = fallback ?? Container(color: AppColors.gray100);
    if (url == null) return fb;
    return CachedNetworkImage(
      imageUrl: url,
      fit: fit,
      placeholder: (_, _) => Container(color: AppColors.gray100),
      errorWidget: (_, _, _) => fb,
    );
  }
}

/// Full-screen photo viewer: the whole image, uncropped, pinch to zoom. Tap the X (or Back) to close.
Future<void> showImageViewer(BuildContext context, String? path, {String? title}) {
  return showDialog<void>(
    context: context,
    barrierColor: Colors.black,
    useSafeArea: false,
    builder: (d) => Dialog.fullscreen(
      backgroundColor: Colors.black,
      child: Stack(children: [
        Positioned.fill(
          child: InteractiveViewer(
            minScale: 1,
            maxScale: 5,
            child: Center(child: NetImage(path, fit: BoxFit.contain, fallback: const SizedBox.shrink())),
          ),
        ),
        SafeArea(
          child: Row(children: [
            IconButton(icon: const Icon(Icons.close, color: Colors.white), tooltip: 'Close', onPressed: () => Navigator.of(d).pop()),
            if (title != null && title.isNotEmpty)
              Expanded(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
          ]),
        ),
      ]),
    ),
  );
}

/// An image that opens [showImageViewer] when tapped.
class TapToViewImage extends StatelessWidget {
  final String? path;
  final String? title;
  final BoxFit fit;
  const TapToViewImage(this.path, {super.key, this.title, this.fit = BoxFit.cover});

  @override
  Widget build(BuildContext context) => GestureDetector(
        onTap: () => showImageViewer(context, path, title: title),
        child: NetImage(path, fit: fit),
      );
}

/// School logo in a white circle (the web's `rounded-full bg-white` logo).
class SchoolLogo extends StatelessWidget {
  final String? logo;
  final double size;
  final Color ring;
  const SchoolLogo({super.key, required this.logo, this.size = 72, this.ring = Colors.white});

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        padding: EdgeInsets.all(size * 0.06),
        decoration: BoxDecoration(color: ring, shape: BoxShape.circle),
        child: ClipOval(
          child: Container(
            color: Colors.white,
            child: NetImage(
              logo ?? '/images/school-logo.png',
              fit: BoxFit.cover,
              fallback: Icon(LucideIcons.graduationCap, color: AppColors.navy, size: size * 0.5),
            ),
          ),
        ),
      );
}

/// "To be updated" -> "KB"; one word -> its first letter; empty -> "?".
String initialsOf(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  return (parts.length == 1 ? parts.first[0] : '${parts.first[0]}${parts.last[0]}').toUpperCase();
}

/// Shown instead of a missing or broken photo: the person's initials on a soft background.
/// Shown for a leader whose photo is not uploaded yet (or is the website's animated "photo to be updated" picture,
/// which is an SVG the app cannot draw): a person in a circle with a gentle pulsing ring and a sweeping shimmer.
class AnimatedPersonPlaceholder extends StatefulWidget {
  final double size;
  const AnimatedPersonPlaceholder({super.key, this.size = 64});
  /// true when [photo] means "no real photo yet"
  static bool isPlaceholder(String? photo) => photo == null || photo.trim().isEmpty || photo.endsWith('leader-placeholder.svg');
  @override
  State<AnimatedPersonPlaceholder> createState() => _AnimatedPersonPlaceholderState();
}

class _AnimatedPersonPlaceholderState extends State<AnimatedPersonPlaceholder> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2600))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.size;
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final t = _c.value;
        final pulse = 0.5 - 0.5 * math.cos(t * 2 * math.pi); // 0..1..0
        return Container(
          width: s,
          height: s,
          decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFFDBEAFE), Color(0xFFBFDBFE)])),
          child: Stack(alignment: Alignment.center, children: [
            Container(
              width: s * (0.72 + 0.14 * pulse),
              height: s * (0.72 + 0.14 * pulse),
              decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: const Color(0xFF3B82F6).withValues(alpha: 0.45 - 0.35 * pulse), width: 2)),
            ),
            Transform.translate(offset: Offset(0, -s * 0.03 * pulse), child: Icon(Icons.person_rounded, size: s * 0.62, color: const Color(0xFF93C5FD))),
            Positioned.fill(
              child: FractionalTranslation(
                translation: Offset(-1.2 + 2.4 * t, 0),
                child: Container(decoration: BoxDecoration(gradient: LinearGradient(colors: [Colors.white.withValues(alpha: 0), Colors.white.withValues(alpha: 0.5), Colors.white.withValues(alpha: 0)]))),
              ),
            ),
          ]),
        );
      },
    );
  }
}

class InitialsTile extends StatelessWidget {
  final String name;
  final double size;
  const InitialsTile(this.name, {super.key, this.size = 64});
  @override
  Widget build(BuildContext context) => Container(
        color: AppColors.blue100,
        alignment: Alignment.center,
        child: Text(initialsOf(name), style: TextStyle(color: AppColors.blue600, fontWeight: FontWeight.w800, fontSize: size * 0.36)),
      );
}

/// Student photo from /api/people/photo/{studentId}, else initials coloured by gender.
/// Bumped every time a screen re-reads its data (open, pull-to-refresh, every 30 s), so photos are fetched fresh then.
int photoVersion = DateTime.now().millisecondsSinceEpoch;

class PersonAvatar extends StatelessWidget {
  final String name;
  final String studentId;
  final String gender;
  final double size;
  const PersonAvatar({super.key, required this.name, required this.studentId, required this.gender, this.size = 40});

  @override
  Widget build(BuildContext context) {
    final g = gender.toLowerCase();
    final bg = g == 'male' ? AppColors.blue600 : (g == 'female' ? AppColors.rose600 : AppColors.gray500);
    final initials = initialsOf(name);
    final fallback = Container(
      color: bg,
      alignment: Alignment.center,
      child: Text(initials, style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: size * 0.38)),
    );
    return SizedBox(
      width: size,
      height: size,
      child: ClipOval(
        child: studentId.isEmpty
            ? fallback
            : CachedNetworkImage(
                imageUrl: '${AppConfig.apiBaseUrl}/api/people/photo/${Uri.encodeComponent(studentId)}',
                // the server sends no-store but the image cache keeps files for weeks: the key changes whenever the screen
                // reloads its data, so a photo changed on the website shows up right at the next refresh
                cacheKey: '$studentId-$photoVersion',
                fit: BoxFit.cover,
                placeholder: (_, _) => fallback,
                errorWidget: (_, _, _) => fallback,
              ),
      ),
    );
  }
}

class LoadingView extends StatelessWidget {
  final String text;
  const LoadingView(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 80),
        child: Column(children: [
          const SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3, color: AppColors.teal500)),
          const SizedBox(height: 14),
          Text(text, style: const TextStyle(color: AppColors.gray400, fontSize: 14)),
        ]),
      );
}

class ErrorRetry extends StatelessWidget {
  final Object error;
  final VoidCallback onRetry;
  const ErrorRetry({super.key, required this.error, required this.onRetry});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 60, horizontal: 8),
        child: AppCard(
          color: AppColors.rose50,
          borderColor: AppColors.rose100,
          child: Column(children: [
            const Icon(LucideIcons.circleAlert, color: AppColors.rose600, size: 32),
            const SizedBox(height: 10),
            Text(error is ApiException ? error.toString() : 'Something went wrong. Please try again.',
                textAlign: TextAlign.center, style: const TextStyle(color: AppColors.rose700)),
            const SizedBox(height: 14),
            OutlinedButton.icon(
              onPressed: onRetry,
              icon: const Icon(LucideIcons.refreshCw, size: 16),
              label: const Text('Retry'),
              style: OutlinedButton.styleFrom(foregroundColor: AppColors.rose700),
            ),
          ]),
        ),
      );
}

class EmptyNote extends StatelessWidget {
  final String text;
  const EmptyNote(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 16),
        child: Center(child: Text(text, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.gray500, fontSize: 14))),
      );
}

/// Amber info box, e.g. "Class teacher is not assigned for the class."
class NoticeBox extends StatelessWidget {
  final String text;
  const NoticeBox(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: AppColors.amber50,
          border: Border.all(color: AppColors.amber200),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Padding(padding: EdgeInsets.only(top: 2), child: Icon(LucideIcons.info, size: 16, color: AppColors.amber800)),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(color: AppColors.amber800, fontSize: 14))),
        ]),
      );
}

/// Two-button segmented tab bar (web: `bg-teal-600 text-white` active tab).
class SegmentTabs extends StatelessWidget {
  final List<String> labels;
  final int index;
  final ValueChanged<int> onChanged;
  const SegmentTabs({super.key, required this.labels, required this.index, required this.onChanged});

  Widget _tab(int i, {required bool stretch}) {
    final item = Material(
      color: i == index ? AppColors.teal600 : Colors.transparent,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: () => onChanged(i),
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 10, horizontal: stretch ? 4 : 16),
          child: Text(labels[i],
              textAlign: TextAlign.center,
              maxLines: 1,
              style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14, color: i == index ? Colors.white : AppColors.gray600)),
        ),
      ),
    );
    return stretch ? Expanded(child: item) : item;
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        // up to three tabs share the width; more tabs (or no width limit, as inside a scroll view) scroll sideways
        final stretch = labels.length <= 3 && c.maxWidth.isFinite;
        final row = Row(
          mainAxisSize: stretch ? MainAxisSize.max : MainAxisSize.min,
          children: [
            for (var i = 0; i < labels.length; i++) ...[
              if (i > 0) const SizedBox(width: 6),
              _tab(i, stretch: stretch),
            ],
          ],
        );
        return AppCard(
          padding: const EdgeInsets.all(6),
          child: stretch ? row : SingleChildScrollView(scrollDirection: Axis.horizontal, child: row),
        );
      });
}

/// Label + value cell used in info grids.
class InfoCell extends StatelessWidget {
  final String label;
  final Widget value;
  const InfoCell(this.label, this.value, {super.key});
  factory InfoCell.text(String label, String value, {Color? color}) =>
      InfoCell(label, Text(value.isEmpty ? '—' : value, style: kValue.copyWith(color: color)));

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: kLabel),
        const SizedBox(height: 3),
        value,
      ]);
}

/// Simple 2-column grid for InfoCells.
class InfoGrid extends StatelessWidget {
  final List<Widget> cells;
  const InfoGrid(this.cells, {super.key});
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        final w = (c.maxWidth - 16) / 2;
        return Wrap(
          spacing: 16,
          runSpacing: 16,
          children: [for (final cell in cells) SizedBox(width: w, child: cell)],
        );
      });
}

void showSnack(BuildContext context, String text, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(text),
      backgroundColor: error ? AppColors.rose600 : AppColors.gray800,
      behavior: SnackBarBehavior.floating,
    ));
}

/// A time of day for display, always 12-hour: "14:30" / "14:30:00" -> "2:30 PM", "09:05" -> "9:05 AM". Times are stored as
/// 24-hour text; only what is shown is converted. A value already written with AM/PM is tidied, anything else is returned as is.
String formatTime12(String? t) {
  final raw = (t ?? '').trim();
  if (raw.isEmpty) return '';
  final ap = RegExp(r'^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp])\.?[Mm]\.?$').firstMatch(raw);
  if (ap != null) return '${int.parse(ap.group(1)!)}:${ap.group(2)} ${ap.group(3)!.toUpperCase()}M';
  final m = RegExp(r'^(\d{1,2}):(\d{2})(?::\d{2})?$').firstMatch(raw);
  if (m == null) return raw;
  final h = int.parse(m.group(1)!);
  if (h > 23) return raw;
  final h12 = h % 12 == 0 ? 12 : h % 12;
  return '$h12:${m.group(2)} ${h >= 12 ? 'PM' : 'AM'}';
}

/// The system time picker, forced to the 12-hour clock with AM/PM whatever the phone's own setting is. Returns "HH:mm" (24-hour,
/// as stored) or null when cancelled.
Future<String?> pickTime12(BuildContext context, {required String current, int fallbackHour = 9}) async {
  final p = current.split(':');
  final t = await showTimePicker(
    context: context,
    initialTime: TimeOfDay(hour: int.tryParse(p.first) ?? fallbackHour, minute: p.length > 1 ? int.tryParse(p[1]) ?? 0 : 0),
    builder: (c, child) => MediaQuery(data: MediaQuery.of(c).copyWith(alwaysUse24HourFormat: false), child: child!),
  );
  return t == null ? null : '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
}
