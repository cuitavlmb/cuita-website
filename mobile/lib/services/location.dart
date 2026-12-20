import 'package:flutter/widgets.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';

/// Why the position could not be found (shown to the person in simple words).
enum LocationProblem { off, denied, failed }

/// Address of a GPS point, from the phone's own geocoder (free, no key). Any part may be missing.
class PlaceAddress {
  final String? street, village, town, district, state, pin;
  const PlaceAddress({this.street, this.village, this.town, this.district, this.state, this.pin});

  /// "Main Road, Kallahalli, Hunsur, Mysuru, Karnataka 571105"
  String get full {
    final parts = <String>[];
    for (final p in [street, village, town, district]) {
      if (p != null && p.isNotEmpty && !parts.contains(p)) parts.add(p);
    }
    final tail = [state, pin].where((x) => x != null && x.isNotEmpty).join(' ');
    if (tail.isNotEmpty) parts.add(tail);
    return parts.join(', ');
  }
}

class LocationResult {
  final Position? position;
  final LocationProblem? problem;
  final PlaceAddress? address;
  const LocationResult(this.position, [this.problem, this.address]);
  /// Full address, or the coordinates when the phone could not find one.
  String get label => address?.full.isNotEmpty == true ? address!.full
      : position == null ? '' : '${position!.latitude.toStringAsFixed(5)}, ${position!.longitude.toStringAsFixed(5)}';
}

final _geo = Geocoding(locale: const Locale('en', 'IN'));

/// Address for a point; null without internet or when the phone has no geocoder.
Future<PlaceAddress?> addressOf(double lat, double lng) async {
  try {
    final list = await _geo.placemarkFromCoordinates(lat, lng).timeout(const Duration(seconds: 12));
    if (list.isEmpty) return null;
    final p = list.first;
    String? clean(String? s) => s == null || s.trim().isEmpty || RegExp(r'^[0-9A-Z]{4}\+').hasMatch(s) ? null : s.trim();
    final town = clean(p.locality);
    final village = clean(p.subLocality) ?? town;
    final street = clean(p.thoroughfare) ?? clean(p.street);
    return PlaceAddress(
      street: street != village && street != town ? street : null,
      village: village,
      town: town,
      district: clean(p.subAdministrativeArea),
      state: clean(p.administrativeArea),
      pin: clean(p.postalCode),
    );
  } catch (_) {
    return null;
  }
}

/// The phone's position and its address. When GPS is off it opens the phone's location settings; when permission
/// was refused for good it opens the app's settings, so the person can fix it and tap again.
Future<LocationResult> findLocation({bool withAddress = true}) async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) {
      await Geolocator.openLocationSettings();
      return const LocationResult(null, LocationProblem.off);
    }
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.deniedForever) {
      await Geolocator.openAppSettings();
      return const LocationResult(null, LocationProblem.denied);
    }
    if (perm == LocationPermission.denied) return const LocationResult(null, LocationProblem.denied);
    Position? pos;
    try {
      pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 25)));
    } catch (_) {
      pos = await Geolocator.getLastKnownPosition();
    }
    if (pos == null) return const LocationResult(null, LocationProblem.failed);
    return LocationResult(pos, null, withAddress ? await addressOf(pos.latitude, pos.longitude) : null);
  } catch (_) {
    return const LocationResult(null, LocationProblem.failed);
  }
}

/// Text key for a problem (see l10n.dart).
String locationProblemKey(LocationProblem? p) => switch (p) { LocationProblem.off => 'gps_off', LocationProblem.denied => 'gps_denied', _ => 'location_failed' };

/// Position or null (for places that only need the point).
Future<Position?> currentPosition() async => (await findLocation(withAddress: false)).position;

/// Google Maps links (open in the Maps app when installed).
Uri mapsPoint(double lat, double lng) => Uri.parse('https://www.google.com/maps/search/?api=1&query=$lat,$lng');
Uri mapsDirections(double lat, double lng) => Uri.parse('https://www.google.com/maps/dir/?api=1&destination=$lat,$lng');
Uri mapsSearch(String place) => Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(place)}');
