import 'package:flutter_test/flutter_test.dart';
import 'package:raitha_santhe/api/models.dart';
import 'package:raitha_santhe/l10n.dart';

void main() {
  test('every text has Kannada and English', () {
    expect(trKey('sell', true), 'ಮಾರಾಟ');
    expect(trKey('sell', false), 'Sell');
    expect(trKey('u_quintal', true), 'ಕ್ವಿಂಟಾಲ್');
    expect(trKey('missing_key', true), 'missing_key');
  });

  test('post parses server JSON', () {
    final p = Post.fromJson({
      'id': 1, 'itemId': 2, 'marketId': 1, 'item': {'en': 'Tomato', 'kn': 'ಟೊಮೆಟೊ', 'emoji': '🍅', 'image': null},
      'quantity': 500, 'unit': 'kg', 'price': 18, 'pricePerKg': 18, 'description': 'Fresh', 'availableFrom': null, 'organic': false,
      'village': 'Hunsur', 'district': 'mysuru', 'districtEn': 'Mysuru', 'districtKn': 'ಮೈಸೂರು', 'km': 4.2, 'status': 'active',
      'views': 3, 'calls': 1, 'expiresAt': '2027-01-20 23:59:59', 'createdAt': '2026-12-20 10:00:00',
      'farmer': {'id': 9, 'name': 'Ramesh', 'verified': true}, 'photos': ['/api/files/a.jpg'], 'video': null, 'media': [],
    });
    expect(p.item.name(true), 'ಟೊಮೆಟೊ');
    expect(p.place(false), 'Hunsur, Mysuru');
    expect(p.photos.first, endsWith('/api/files/a.jpg'));
    expect(p.farmer.verified, true);
  });
}
