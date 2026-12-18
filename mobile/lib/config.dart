/// Server the app talks to — the same Next.js server (and school.db) as the website.
///
/// The address is NOT stored in the code: give it when you build or run.
///   flutter run --dart-define=API_BASE_URL=http://192.168.1.10:3000
///   flutter build apk --release --dart-define=API_BASE_URL=https://your-server
/// (10.0.2.2 is the Android emulator's alias for the host PC.)
///
/// The school's own values (name, academic year, grading, limits...) come from the server: see config/school_config.dart.
class AppConfig {
  static const String apiBaseUrl = String.fromEnvironment('API_BASE_URL');

  /// Turns a relative path stored in the DB ("/images/x.png",
  /// "/api/content/uploads/y.jpg") into a full URL. Absolute URLs pass through.
  static String? resolveUrl(String? path) {
    if (path == null || path.isEmpty) return null;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return '$apiBaseUrl${path.startsWith('/') ? '' : '/'}$path';
  }

  /// Shown only before the school's own name has been downloaded.
  static const String fallbackSchoolName = 'School';
}
