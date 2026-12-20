import 'package:geolocator/geolocator.dart';

/// The phone's position, or null (GPS off / permission refused / too slow).
Future<Position?> currentPosition() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var p = await Geolocator.checkPermission();
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    if (p == LocationPermission.denied || p == LocationPermission.deniedForever) return null;
    return await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 20)));
  } catch (_) {
    try { return await Geolocator.getLastKnownPosition(); } catch (_) { return null; }
  }
}
