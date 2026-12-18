import 'portal_kit.dart';

/// The fee heads of a student, in the order of the web's fee breakdown. (label, camelKey, column)
const feeHeads = <(String, String, String)>[
  ('Application Fee', 'applicationFee', 'application_fee'),
  ('Admission Fee', 'admissionFee', 'admission_fee'),
  ('Tuition Fee', 'tuitionFee', 'tuition_fee'),
  ('Sports Fee', 'sportsFee', 'sports_fee'),
  ('Examination Fee', 'examinationFee', 'examination_fee'),
  ('Uniform Fee', 'uniformFee', 'uniform_fee'),
  ('Cultural Activities', 'culturalActivitiesFee', 'cultural_activities_fee'),
  ('Annual Day', 'annualDayFee', 'annual_day_fee'),
  ('Books Fee', 'booksFee', 'books_fee'),
  ('Van Fee', 'vanFee', 'van_fee'),
  ('Hostel Fee', 'hostelFee', 'hostel_fee'),
  ('Development Fee', 'developmentFee', 'development_fee'),
  ('Previous Year Pending', 'previousYearPending', 'previous_year_pending'),
  ('Other Fee', 'otherFee', 'other_fee'),
];

num _num(dynamic v) => v is num ? v : (num.tryParse('${v ?? 0}') ?? 0);
bool _on(dynamic v) => v == true || v == 1 || v == '1';

num feeOf(Json s, String column) => _num(s[column]);
num discountOf(Json s, String column) => _num(s['${column}_discount']);
num netOf(Json s, String column) => feeOf(s, column) - discountOf(s, column);

/// Same rules as the web's calcStudentTotalFee: RTE students pay no tuition, development or previous-year fee;
/// hostel fee only for hostel students; custom fees add their net amount.
num totalFee(Json s) {
  final rte = _on(s['is_rto']);
  final hostel = _on(s['has_hostel']);
  num t = netOf(s, 'application_fee') +
      netOf(s, 'admission_fee') +
      (rte ? 0 : netOf(s, 'tuition_fee')) +
      netOf(s, 'van_fee') +
      (hostel ? netOf(s, 'hostel_fee') : 0) +
      netOf(s, 'sports_fee') +
      netOf(s, 'examination_fee') +
      netOf(s, 'uniform_fee') +
      netOf(s, 'cultural_activities_fee') +
      netOf(s, 'annual_day_fee') +
      netOf(s, 'books_fee') +
      (rte ? 0 : netOf(s, 'development_fee')) +
      (rte ? 0 : netOf(s, 'previous_year_pending')) +
      netOf(s, 'other_fee');
  if (t < 0) t = 0;
  final custom = s['custom_fees'];
  if (custom is List) {
    for (final c in custom.whereType<Map>()) {
      final v = _num(c['amount']) - _num(c['discount']);
      if (v > 0) t += v;
    }
  }
  return t;
}

num feesPaid(Json s) => _num(s['fees_paid']);
num pendingOf(Json s) {
  final p = totalFee(s) - feesPaid(s);
  return p > 0 ? p : 0;
}

num oldDues(Json s) {
  final v = netOf(s, 'previous_year_pending');
  return v > 0 ? v : 0;
}
