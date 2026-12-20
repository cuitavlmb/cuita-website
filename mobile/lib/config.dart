/// Server the app talks to. Give it when you build or run (it is not stored in the code):
///   flutter run --dart-define=API_BASE_URL=http://192.168.1.10:3000
///   flutter build apk --release --dart-define=API_BASE_URL=https://santhe.example.com --dart-define=GOOGLE_SERVER_CLIENT_ID=xxx.apps.googleusercontent.com
/// (10.0.2.2 is the Android emulator's name for the PC.)
class AppConfig {
  static const String apiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:3000');

  /// Web OAuth client ID from Google Cloud; Google gives the app an ID token for this client, which the server checks.
  static const String googleServerClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');

  static String? url(String? path) {
    if (path == null || path.isEmpty) return null;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return '$apiBaseUrl${path.startsWith('/') ? '' : '/'}$path';
  }
}
