import '../config.dart';

int? _int(dynamic v) => v == null ? null : (v is int ? v : (v is num ? v.toInt() : int.tryParse('$v')));
double? _dbl(dynamic v) => v == null ? null : (v is num ? v.toDouble() : double.tryParse('$v'));
bool _bool(dynamic v) => v == true || v == 1;

class User {
  final int id;
  final String role, name, lang;
  final String? phone, email, village, taluk, district;
  final double? lat, lng;
  final bool verified, hasPassword, googleLinked;
  User.fromJson(Map<String, dynamic> j)
      : id = _int(j['id'])!, role = j['role'], name = j['name'] ?? '', lang = j['lang'] ?? 'kn',
        phone = j['phone'], email = j['email'], village = j['village'], taluk = j['taluk'], district = j['district'],
        lat = _dbl(j['lat']), lng = _dbl(j['lng']), verified = _bool(j['verified']), hasPassword = _bool(j['has_password']), googleLinked = _bool(j['google_linked']);
  bool get isFarmer => role == 'farmer';
  bool get needsProfile => phone == null || district == null;
}

class District {
  final String key, en, kn;
  final double lat, lng;
  final List<String> aliases;      // old spellings, e.g. "mysore", "belgaum"
  District.fromJson(Map<String, dynamic> j)
      : key = j['key'], en = j['en'], kn = j['kn'], lat = _dbl(j['lat'])!, lng = _dbl(j['lng'])!,
        aliases = ((j['aliases'] as List?) ?? []).map((e) => '$e').toList();
  bool matches(String name) {
    final n = name.toLowerCase().replaceAll(RegExp(r'\s+district$'), '').trim();
    return n == en.toLowerCase() || n == kn || n == key.replaceAll('_', ' ') || aliases.contains(n);
  }
}

/// Names in both languages + emoji/picture (items, markets, post items).
class Named {
  final String en, kn;
  final String? emoji, image;
  Named.fromJson(Map<String, dynamic> j, {String enKey = 'en', String knKey = 'kn'})
      : en = j[enKey] ?? '', kn = j[knKey] ?? '', emoji = j['emoji'], image = AppConfig.url(j['image']);
  String name(bool kannada) => kannada ? kn : en;
}

class Market {
  final int id, items;
  final String key;
  final Named names;
  Market.fromJson(Map<String, dynamic> j) : id = _int(j['id'])!, items = _int(j['items']) ?? 0, key = j['key'], names = Named.fromJson(j, enKey: 'name_en', knKey: 'name_kn');
}

class PriceSummary {
  final String date, basis;      // basis: quintal | head (per animal) | other (the mandi's own unit)
  final int mandis;
  final double min, max, modal;
  final double? minKg, maxKg, modalKg;   // only for crops priced per quintal
  PriceSummary.fromJson(Map<String, dynamic> j)
      : date = j['date'], basis = j['basis'] ?? 'quintal', mandis = _int(j['mandis']) ?? 0, min = _dbl(j['min'])!, max = _dbl(j['max'])!, modal = _dbl(j['modal'])!,
        minKg = _dbl(j['minKg']), maxKg = _dbl(j['maxKg']), modalKg = _dbl(j['modalKg']);
  bool get perKg => modalKg != null;
  /// Words for prices that are not per kg: "per animal" / "mandi rate".
  String get basisKey => basis == 'head' ? 'per_animal' : 'mandi_rate';
  static PriceSummary? maybe(dynamic j) => j is Map<String, dynamic> ? PriceSummary.fromJson(j) : null;
}

class AppRange {
  final double min, max, avg;
  final String unit;
  final int posts;
  AppRange.fromJson(Map<String, dynamic> j) : min = _dbl(j['min'])!, max = _dbl(j['max'])!, avg = _dbl(j['avg'])!, unit = j['unit'], posts = _int(j['posts']) ?? 0;
  static AppRange? maybe(dynamic j) => j is Map<String, dynamic> ? AppRange.fromJson(j) : null;
}

class Item {
  final int id, marketId;
  final String key, defaultUnit, priceBasis;
  final Named names;
  final bool hasMandiPrice;
  final PriceSummary? mandi;
  final AppRange? app;
  Item.fromJson(Map<String, dynamic> j)
      : id = _int(j['id'])!, marketId = _int(j['market_id']) ?? 0, key = j['key'] ?? '', defaultUnit = j['default_unit'] ?? 'kg', priceBasis = j['price_basis'] ?? 'quintal',
        names = Named.fromJson(j, enKey: 'name_en', knKey: 'name_kn'), hasMandiPrice = _bool(j['has_mandi_price']),
        mandi = PriceSummary.maybe(j['mandi']), app = AppRange.maybe(j['app']);
}

class Farmer {
  final int id;
  final String name;
  final String? village, district;
  final bool verified;
  Farmer.fromJson(Map<String, dynamic> j) : id = _int(j['id'])!, name = j['name'] ?? '', village = j['village'], district = j['district'], verified = _bool(j['verified']);
}

class Post {
  final int id, itemId, views, calls, chats;
  final int? marketId;
  final Named item;
  final double quantity, price;
  final double? pricePerKg, km;
  final String unit, status, expiresAt, createdAt;
  final String? description, availableFrom, village, taluk, district, districtEn, districtKn, video, voice;
  final bool organic;
  final Farmer farmer;
  final List<String> photos;
  final List<Map<String, dynamic>> media;
  Post.fromJson(Map<String, dynamic> j)
      : id = _int(j['id'])!, itemId = _int(j['itemId'])!, marketId = _int(j['marketId']), views = _int(j['views']) ?? 0, calls = _int(j['calls']) ?? 0, chats = _int(j['chats']) ?? 0,
        item = Named.fromJson(Map<String, dynamic>.from(j['item'])), quantity = _dbl(j['quantity'])!, price = _dbl(j['price'])!,
        pricePerKg = _dbl(j['pricePerKg']), km = _dbl(j['km']), unit = j['unit'], status = j['status'], expiresAt = j['expiresAt'] ?? '', createdAt = j['createdAt'] ?? '',
        description = j['description'], availableFrom = j['availableFrom'], village = j['village'], taluk = j['taluk'], district = j['district'],
        districtEn = j['districtEn'], districtKn = j['districtKn'], video = AppConfig.url(j['video']), voice = AppConfig.url(j['voice']), organic = _bool(j['organic']),
        farmer = Farmer.fromJson(Map<String, dynamic>.from(j['farmer'])),
        photos = ((j['photos'] as List?) ?? []).map((e) => AppConfig.url('$e')!).toList(),
        media = ((j['media'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e)).toList();
  String place(bool kn) => [village, kn ? districtKn : districtEn].where((s) => s != null && s.isNotEmpty).join(', ');
}
