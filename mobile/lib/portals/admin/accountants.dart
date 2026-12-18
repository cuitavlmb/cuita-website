import '../portal_kit.dart';

/// The Accountant drop-downs of Reports and Finance list the people who really are accountants (Staffs with the role
/// Accountant, plus the logged-in user). Names that only appear on old records are grouped under one "Others" choice,
/// so the totals still add up. Same rules as the website (web/src/lib/accountantNames.ts).
const othersValue = '__others__';
const othersLabel = 'Others (not in the staff list)';

/// Names are compared trimmed with inner spaces collapsed: "TO BE UPDATED " on a receipt is the staff member "TO BE UPDATED".
String normName(Object? n) => '${n ?? ''}'.trim().replaceAll(RegExp(r'\s+'), ' ');

Set<String> realAccountants(List<Json> staffs, String me) => {
      for (final s in staffs)
        if ('${s['role'] ?? ''}'.trim().toLowerCase() == 'accountant' && normName(s['name']).isNotEmpty) normName(s['name']),
      if (normName(me).isNotEmpty) normName(me),
    };

/// (value, label) choices: All, each real accountant, and Others when a record carries another name.
List<(String, String)> accountantOptions(Iterable<String> recorded, Set<String> real) => [
      ('All', 'All Accountants'),
      for (final n in (real.toList()..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase())))) (n, n),
      if (recorded.any((n) => normName(n).isNotEmpty && !real.contains(normName(n)))) (othersValue, othersLabel),
    ];

bool matchesAccountant(String name, String filter, Set<String> real) {
  if (filter == 'All') return true;
  final n = normName(name);
  if (filter == othersValue) return n.isNotEmpty && !real.contains(n);
  return n == normName(filter);
}

/// Row name of an accountant-wise table: a real name stays, everything else is one Others row.
String accountantGroup(String name, Set<String> real) {
  final n = normName(name);
  return n.isNotEmpty && real.contains(n) ? n : othersLabel;
}
