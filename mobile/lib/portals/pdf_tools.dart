import 'package:flutter/material.dart';
import 'package:printing/printing.dart';

import '../widgets/common.dart';
import 'downloads.dart';
import 'portal_kit.dart';

/// Asks the school server for a PDF (it draws it with the same code as the website) and opens the phone's
/// share / save / print sheet with the finished file.
Future<void> downloadPdf(BuildContext context, String path, String filename) async {
  final api = apiOf(context);
  showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => const PopScope(canPop: false, child: Center(child: Card(child: Padding(padding: EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [CircularProgressIndicator(), SizedBox(height: 14), Text('Preparing the PDF…')]))))),
  );
  try {
    final bytes = await api.getBytes(path);
    if (context.mounted) Navigator.of(context).pop();
    if (context.mounted) await saveToDownloads(context, bytes, filename);
  } catch (e) {
    if (context.mounted) {
      Navigator.of(context).pop();
      showSnack(context, friendly(e), error: true);
    }
  }
}

/// The website's Preview: the same PDF opened on screen first, with Download (share) and Print inside it.
Future<void> previewPdf(BuildContext context, String path, String filename, {String title = 'Preview'}) async {
  final api = apiOf(context);
  showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => const PopScope(canPop: false, child: Center(child: Card(child: Padding(padding: EdgeInsets.all(24), child: Column(mainAxisSize: MainAxisSize.min, children: [CircularProgressIndicator(), SizedBox(height: 14), Text('Preparing the preview…')]))))),
  );
  try {
    final bytes = await api.getBytes(path);
    if (!context.mounted) return;
    Navigator.of(context).pop();
    await Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => Scaffold(
        appBar: AppBar(title: Text(title)),
        body: PdfPreview(
          build: (_) async => bytes,
          pdfFileName: filename,
          allowPrinting: true,
          allowSharing: true,
          canChangeOrientation: false,
          canChangePageFormat: false,
          canDebug: false,
          maxPageWidth: 700,
        ),
      ),
    ));
  } catch (e) {
    if (context.mounted) {
      Navigator.of(context).pop();
      showSnack(context, friendly(e), error: true);
    }
  }
}

String safeName(String v) => v.trim().replaceAll(RegExp(r'[^A-Za-z0-9-]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');

/// Next receipt number: RCP/<highest + 1>/<academic year>.
String nextReceiptNumber(Iterable<String> existing, String academicYear) {
  var max = 1000;
  for (final r in existing) {
    final m = RegExp(r'RCP/(\d+)/').firstMatch(r);
    if (m != null) {
      final v = int.parse(m.group(1)!);
      if (v > max) max = v;
    }
  }
  return 'RCP/${max + 1}/$academicYear';
}
