// "Designed & built by": the company that built the app (same details as BUILT_BY in web/src/config/school.config.ts).
import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/app_theme.dart';

class BuiltBy {
  BuiltBy._();
  static const company = 'CUITA TECH SOLUTIONS';
  static const logo = 'assets/team/cuita-logo.jpg';
  static const phone = '+91-9110258028';
  static const email = 'cuita.vlmb@gmail.com';
  static const websiteLabel = 'CUITA Tech Solutions';
  static const websiteUrl = 'https://CUITATechSolutions.com';
}

Future<void> _open(String url) async {
  try {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {/* no app for it on this phone */}
}

/// Logo, company name, and tappable phone / email / website. [large] for the full Built-by screen, otherwise the
/// compact footer version.
class BuiltByCompany extends StatelessWidget {
  final bool large;
  const BuiltByCompany({super.key, this.large = false});

  @override
  Widget build(BuildContext context) {
    final logoSize = large ? 140.0 : 56.0;
    final fs = large ? 15.0 : 12.0;
    Widget link(IconData icon, String text, String url, {bool underline = false}) => GestureDetector(
          onTap: () => _open(url),
          child: Padding(
            padding: EdgeInsets.only(top: large ? 6 : 3),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(icon, size: fs, color: AppColors.teal300),
              const SizedBox(width: 6),
              Flexible(
                child: Text(text,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                        color: AppColors.teal300,
                        fontSize: fs,
                        decoration: underline ? TextDecoration.underline : null,
                        decorationColor: AppColors.teal300)),
              ),
            ]),
          ),
        );
    final logo = Container(
      width: logoSize,
      height: logoSize,
      padding: EdgeInsets.all(large ? 8 : 3),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(large ? 24 : 12),
        border: Border.all(color: AppColors.teal500, width: large ? 3 : 2),
      ),
      child: ClipRRect(borderRadius: BorderRadius.circular(large ? 16 : 8), child: Image.asset(BuiltBy.logo, fit: BoxFit.contain)),
    );
    final details = [
      Text(BuiltBy.company,
          textAlign: large ? TextAlign.center : TextAlign.start,
          style: TextStyle(color: Colors.white, fontSize: large ? 20 : 13, fontWeight: FontWeight.w900, letterSpacing: .5)),
      SizedBox(height: large ? 6 : 2),
      link(LucideIcons.phone, BuiltBy.phone, 'tel:${BuiltBy.phone.replaceAll(RegExp(r'[^+\d]'), '')}'),
      link(LucideIcons.mail, BuiltBy.email, 'mailto:${BuiltBy.email}'),
      link(LucideIcons.globe, BuiltBy.websiteLabel, BuiltBy.websiteUrl, underline: true),
    ];
    if (large) {
      return Column(mainAxisSize: MainAxisSize.min, children: [logo, const SizedBox(height: 16), ...details]);
    }
    return Row(mainAxisSize: MainAxisSize.min, children: [
      logo,
      const SizedBox(width: 12),
      Flexible(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: details)),
    ]);
  }
}
