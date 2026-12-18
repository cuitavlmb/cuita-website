import 'dart:typed_data';

import 'package:file_saver/file_saver.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';

import '../theme/app_theme.dart';
import '../widgets/common.dart';

/// Stores a file in the phone's Downloads folder; returns where it went (null if it could not be saved).
/// Replaced in tests with a fake.
typedef DownloadSaver = Future<String?> Function(Uint8List bytes, String name, String ext);

DownloadSaver downloadSaver = (bytes, name, ext) => FileSaver.instance.saveFile(
      name: name,
      bytes: bytes,
      fileExtension: ext,
      mimeType: ext == 'pdf' ? MimeType.pdf : (ext == 'csv' ? MimeType.csv : MimeType.other),
    );

/// The website's "Download": the file lands in Downloads and a message says so, with an Open button.
Future<bool> saveToDownloads(BuildContext context, Uint8List bytes, String filename) async {
  final dot = filename.lastIndexOf('.');
  final name = dot > 0 ? filename.substring(0, dot) : filename;
  final ext = dot > 0 ? filename.substring(dot + 1) : '';
  final messenger = ScaffoldMessenger.maybeOf(context);
  try {
    final path = await downloadSaver(bytes, name, ext);
    if (path == null) throw Exception('not saved');
    messenger
      ?..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        backgroundColor: AppColors.emerald600,
        duration: const Duration(seconds: 6),
        content: Text('Saved to Downloads — $filename'),
        action: SnackBarAction(
          label: 'Open',
          textColor: Colors.white,
          onPressed: () async {
            try {
              await OpenFilex.open(path);
            } catch (_) {}
          },
        ),
      ));
    return true;
  } catch (e) {
    if (context.mounted) showSnack(context, 'Could not save the file. Please try again.', error: true);
    return false;
  }
}
