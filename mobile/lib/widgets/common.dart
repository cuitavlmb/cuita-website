import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../api/models.dart';
import '../l10n.dart';
import '../state/app_state.dart';
import '../theme.dart';

final _money = NumberFormat('#,##,##0.##', 'en_IN');
String rupees(num v) => '₹${_money.format(v)}';
String qty(num v) => _money.format(v);

/// Picture of an item: its photo if the admin added one, else its emoji on a soft circle.
class ItemAvatar extends StatelessWidget {
  final Named named;
  final double size;
  const ItemAvatar(this.named, {super.key, this.size = 56});
  @override
  Widget build(BuildContext context) {
    if (named.image != null) {
      return ClipRRect(borderRadius: BorderRadius.circular(size / 4), child: CachedNetworkImage(imageUrl: named.image!, width: size, height: size, fit: BoxFit.cover,
          errorWidget: (_, __, ___) => _emoji()));
    }
    return _emoji();
  }
  Widget _emoji() => Container(width: size, height: size, alignment: Alignment.center,
      decoration: BoxDecoration(color: AppTheme.greenLight, borderRadius: BorderRadius.circular(size / 4)),
      child: Text(named.emoji ?? '🌱', style: TextStyle(fontSize: size * 0.55)));
}

class LoadingView extends StatelessWidget {
  const LoadingView({super.key});
  @override
  Widget build(BuildContext context) => const Center(child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator()));
}

class ErrorView extends StatelessWidget {
  final String message;
  final VoidCallback? onRetry;
  const ErrorView(this.message, {super.key, this.onRetry});
  @override
  Widget build(BuildContext context) => Center(child: Padding(padding: const EdgeInsets.all(28), child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Text('📶', style: TextStyle(fontSize: 56)),
        const SizedBox(height: 12),
        Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 18)),
        if (onRetry != null) ...[const SizedBox(height: 16), SizedBox(width: 220, child: ElevatedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: Text(context.tr('retry'))))],
      ])));
}

class EmptyView extends StatelessWidget {
  final String emoji, text;
  final String? hint;
  final Widget? action;
  const EmptyView({super.key, required this.emoji, required this.text, this.hint, this.action});
  @override
  Widget build(BuildContext context) => Center(child: Padding(padding: const EdgeInsets.all(28), child: Column(mainAxisSize: MainAxisSize.min, children: [
        Text(emoji, style: const TextStyle(fontSize: 64)),
        const SizedBox(height: 12),
        Text(text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600)),
        if (hint != null) ...[const SizedBox(height: 8), Text(hint!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, color: Colors.black54))],
        if (action != null) ...[const SizedBox(height: 20), action!],
      ])));
}

class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key});
  @override
  Widget build(BuildContext context) => Container(width: double.infinity, color: Colors.amber.shade100, padding: const EdgeInsets.all(10),
      child: Row(children: [const Icon(Icons.wifi_off, size: 20), const SizedBox(width: 8), Expanded(child: Text(context.tr('offline_cached')))]));
}

void snack(BuildContext context, String msg, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg, style: const TextStyle(fontSize: 17)), backgroundColor: error ? Colors.red.shade700 : AppTheme.green, behavior: SnackBarBehavior.floating));
}

Future<bool> confirm(BuildContext context, String question) async =>
    await showDialog<bool>(context: context, builder: (c) => AlertDialog(
          content: Text(question, style: const TextStyle(fontSize: 19)),
          actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: Text(context.tr('no'), style: const TextStyle(fontSize: 18))),
            FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(context.tr('yes'), style: const TextStyle(fontSize: 18)))],
        )) ?? false;

/// Pick a district from a searchable list. Returns the key.
/// If the list could not be downloaded when the app opened (no internet then), it is downloaded again here.
Future<String?> pickDistrict(BuildContext context) async {
  final s = context.read<AppState>();
  if (s.districts.isEmpty && !await s.loadMeta()) {
    if (context.mounted) snack(context, trKey('no_districts', s.kannada), error: true);
    return null;
  }
  if (!context.mounted) return null;
  return showModalBottomSheet<String>(context: context, isScrollControlled: true, builder: (c) {
    var q = '';
    return StatefulBuilder(builder: (c, set) {
      final list = s.districts.where((d) => q.isEmpty || d.en.toLowerCase().contains(q.toLowerCase()) || d.kn.contains(q)).toList();
      return SizedBox(height: MediaQuery.of(c).size.height * 0.85, child: Column(children: [
        Padding(padding: const EdgeInsets.all(16), child: TextField(autofocus: false, decoration: InputDecoration(prefixIcon: const Icon(Icons.search), labelText: trKey('choose_district', s.kannada)), onChanged: (v) => set(() => q = v))),
        Expanded(child: ListView(children: [for (final d in list) ListTile(title: Text(s.kannada ? d.kn : d.en, style: const TextStyle(fontSize: 19)), subtitle: Text(s.kannada ? d.en : d.kn), onTap: () => Navigator.pop(c, d.key))])),
      ]));
    });
  });
}

/// Status chip of a post.
class StatusChip extends StatelessWidget {
  final String status;
  const StatusChip(this.status, {super.key});
  @override
  Widget build(BuildContext context) {
    final c = switch (status) { 'active' => Colors.green, 'sold' => Colors.blue, 'removed' => Colors.red, _ => Colors.grey };
    return Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
        child: Text(context.tr('status_$status'), style: TextStyle(color: c.shade800, fontWeight: FontWeight.w600, fontSize: 14)));
  }
}

class VerifiedBadge extends StatelessWidget {
  const VerifiedBadge({super.key});
  @override
  Widget build(BuildContext context) => Tooltip(message: context.tr('verified'), child: const Icon(Icons.verified, color: Colors.blue, size: 20));
}

/// Price per unit text, e.g. "₹18 / ಕೆ.ಜಿ."
String priceText(BuildContext context, num price, String unit) => '${rupees(price)} / ${context.unit(unit)}';
