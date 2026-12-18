import 'package:flutter/services.dart';

/// Input rules copied from the website, so a phone refuses the same things the browser refuses.

// ---- live character filters (what may be typed) -----------------------------------------------------------
List<TextInputFormatter> digitsMax(int n) => [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(n)];

/// Letters (any language), marks, space and . ' - up to [n] characters: person names.
List<TextInputFormatter> nameFilter([int n = 72]) => [
      FilteringTextInputFormatter.allow(RegExp(r"[\p{L}\p{M} .'\-]", unicode: true)),
      LengthLimitingTextInputFormatter(n),
    ];

/// Letters, digits, - / _ . up to [n]: roll, registration and admission numbers.
List<TextInputFormatter> codeFilter([int n = 50]) => [FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9\-/_.]')), LengthLimitingTextInputFormatter(n)];

/// Letters, digits and spaces: caste category, route numbers need no spaces (see alnumMax).
List<TextInputFormatter> lettersDigitsSpace([int n = 50]) => [FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9 ]')), LengthLimitingTextInputFormatter(n)];

List<TextInputFormatter> alnumMax(int n, {bool hyphen = false}) =>
    [FilteringTextInputFormatter.allow(RegExp(hyphen ? r'[A-Za-z0-9\-]' : r'[A-Za-z0-9]')), LengthLimitingTextInputFormatter(n)];

List<TextInputFormatter> moneyDigits([int n = 12]) => digitsMax(n);

/// Village, taluk, city, address lines: letters, digits, space and . , ' - (the website's address rule).
List<TextInputFormatter> addressFilter([int n = 50]) => [FilteringTextInputFormatter.allow(RegExp(r"[A-Za-z0-9\s.,'\-]")), LengthLimitingTextInputFormatter(n)];

/// Letters of any language, marks, digits and spaces up to [n]: staff and teacher names.
List<TextInputFormatter> alphaNumSpace([int n = 50]) => [FilteringTextInputFormatter.allow(RegExp(r'[\p{L}\p{M}0-9 ]', unicode: true)), LengthLimitingTextInputFormatter(n)];

/// Aadhaar typed as 12 digits is shown as XXXX-XXXX-XXXX.
class AadhaarFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    final d = newValue.text.replaceAll(RegExp(r'\D'), '');
    final cut = d.length > 12 ? d.substring(0, 12) : d;
    final parts = <String>[for (var i = 0; i < cut.length; i += 4) cut.substring(i, i + 4 > cut.length ? cut.length : i + 4)];
    final text = parts.join('-');
    return TextEditingValue(text: text, selection: TextSelection.collapsed(offset: text.length));
  }
}

// ---- checks (what must be true on save) -------------------------------------------------------------------
typedef Check = String? Function(String value);

String? phone10(String v) => v.isEmpty || RegExp(r'^\d{10}$').hasMatch(v) ? null : 'Enter a 10-digit mobile number';
String? phone10Required(String v) => v.isEmpty ? 'Phone number is required' : phone10(v);
String? emailOk(String v) => v.isEmpty || RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v) ? null : 'Enter a valid email';
String? aadhaar12(String v) {
  final d = v.replaceAll(RegExp(r'\D'), '');
  return d.isEmpty || d.length == 12 ? null : 'Aadhaar must be 12 digits';
}

String? pincode6(String v) => v.isEmpty || RegExp(r'^\d{6}$').hasMatch(v) ? null : 'Pincode must be 6 digits';

/// Date of birth: between 1900-01-01 and today.
String? dobRange(String v) {
  if (v.isEmpty) return 'Date of birth is required';
  final d = DateTime.tryParse(v);
  if (d == null) return 'Enter a valid date';
  if (d.isBefore(DateTime(1900)) || d.isAfter(DateTime.now())) return 'Date of birth must be between 1900 and today';
  return null;
}

Check minLen(int n, String what) => (v) => v.length >= n ? null : '$what needs at least $n characters';
Check positiveNumber(String what) => (v) => (num.tryParse(v) ?? 0) > 0 ? null : '$what must be greater than 0';
