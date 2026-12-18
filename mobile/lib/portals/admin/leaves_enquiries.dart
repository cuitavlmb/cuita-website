import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/staff_attendance.dart';
import '../../state/staff_state.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../portal_kit.dart';
import 'admin_extras.dart' show AdminMyLeave;

String _s(dynamic v) => '${v ?? ''}';

Widget _status(String label, Color fg, Color bg, Color border, IconData icon) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12), border: Border.all(color: border)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 13, color: fg), const SizedBox(width: 5), Text(label, style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w700))]),
    );

Widget _counter(String label, String value, Color bg, Color fg) => Expanded(
      child: Container(
        margin: const EdgeInsets.only(right: 8),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(value, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: fg)), Text(label, style: const TextStyle(color: AppColors.gray500, fontSize: 11.5))]),
      ),
    );

/// Leaves: the super admin reviews teacher and staff requests; the accountant only gets the apply form (like the website).
class AdminLeaves extends StatefulWidget {
  const AdminLeaves({super.key});
  @override
  State<AdminLeaves> createState() => _AdminLeavesState();
}

class _AdminLeavesState extends State<AdminLeaves> {
  String _filter = 'All', _q = '';
  int _tick = 0;

  Future<void> _act(Json l, String action) async {
    if (!await confirmDialog(context, '${action == 'Approved' ? 'Approve' : 'Reject'} this leave application?')) return;
    try {
      final me = context.read<StaffState>().name;
      await apiOf(context).put('/api/super-admin/leaves/${l['id']}', {'status': action, 'reviewedBy': me, 'remarks': '$action by $me'});
      if (mounted) setState(() => _tick++);
    } catch (e) {
      if (mounted) showSnack(context, friendly(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (context.read<StaffState>().role == StaffRole.admin) return const AdminMyLeave();
    return Loader<(List<Json>, List<Json>)>(
      key: ValueKey(_tick),
      load: () async {
        final api = apiOf(context);
        final r = await Future.wait([api.get('/api/super-admin/leaves'), api.get('/api/super-admin/staff')]);
        return (listOf(r[0], 'leaves').where((l) => l['applicant_type'] == 'Teacher' || l['applicant_type'] == 'Staff').toList(), listOf(r[1], 'staffs'));
      },
      builder: (context, d, reload) {
        final (all, staffs) = d;
        final q = _q.trim().toLowerCase();
        final rows = all.where((l) {
          if (_filter != 'All' && _s(l['status']) != _filter) return false;
          if (q.isNotEmpty) return _s(l['applicant_name']).toLowerCase().contains(q) || _s(l['reason']).toLowerCase().contains(q);
          return true;
        }).toList();
        String roleLabel(Json l) => _s(l['applicant_type']) == 'Teacher' ? 'Teacher' : (staffs.where((s) => '${s['id']}' == '${l['applicant_id']}').map((s) => _s(s['role'])).firstOrNull ?? 'Staff');
        return RefreshIndicator(
          onRefresh: () async => setState(() => _tick++),
          child: pageList([
            Row(children: [
              _counter('Pending', '${all.where((l) => l['status'] == 'Pending').length}', AppColors.amber50, AppColors.amber800),
              _counter('Approved', '${all.where((l) => l['status'] == 'Approved').length}', AppColors.emerald50, AppColors.emerald700),
              _counter('Total', '${all.length}', const Color(0xFFEFF6FF), const Color(0xFF1D4ED8)),
            ]),
            const SizedBox(height: 12),
            SearchBox(value: _q, hint: 'Search applicant, reason…', onChanged: (v) => setState(() => _q = v)),
            const SizedBox(height: 8),
            DropdownField(value: _filter, items: const [('All', 'All Status'), ('Pending', 'Pending'), ('Approved', 'Approved'), ('Rejected', 'Rejected')], onChanged: (v) => setState(() => _filter = v ?? 'All')),
            const SizedBox(height: 10),
            if (rows.isEmpty) const EmptyNote('No leave requests found'),
            for (final l in rows)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AppCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [Text(_s(l['applicant_name']), style: const TextStyle(fontWeight: FontWeight.w900)), miniPill(roleLabel(l))]),
                    const SizedBox(height: 4),
                    Text(_s(l['reason'])),
                    Text('${_s(l['from_date']).split('T').first} · ${leaveSessionLabel(_s(l['leave_session']))} · Applied: ${_s(l['applied_at']).split('T').first}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                    const SizedBox(height: 8),
                    Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                      switch (_s(l['status'])) {
                        'Approved' => _status('Approved', AppColors.emerald700, AppColors.emerald50, AppColors.emerald100, LucideIcons.circleCheck),
                        'Rejected' => _status('Rejected', AppColors.rose700, AppColors.rose50, AppColors.rose100, LucideIcons.circleX),
                        _ => _status('Pending', AppColors.amber800, AppColors.amber50, AppColors.amber200, LucideIcons.clock),
                      },
                      if (l['status'] == 'Pending') ...[
                        ElevatedButton.icon(onPressed: () => _act(l, 'Approved'), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 36), backgroundColor: AppColors.emerald600), icon: const Icon(LucideIcons.circleCheck, size: 14), label: const Text('Approve')),
                        ElevatedButton.icon(onPressed: () => _act(l, 'Rejected'), style: ElevatedButton.styleFrom(minimumSize: const Size(0, 36), backgroundColor: AppColors.rose600), icon: const Icon(LucideIcons.circleX, size: 14), label: const Text('Reject')),
                      ],
                    ]),
                  ]),
                ),
              ),
          ]),
        );
      },
    );
  }
}

/// Admission enquiries from the website's form: counters, search, status filter, mark contacted and delete.
class AdminEnquiries extends StatefulWidget {
  const AdminEnquiries({super.key});
  @override
  State<AdminEnquiries> createState() => _AdminEnquiriesState();
}

class _AdminEnquiriesState extends State<AdminEnquiries> {
  int _tick = 0;
  String _filter = 'All', _q = '';

  @override
  Widget build(BuildContext context) => Loader<List<Json>>(
        key: ValueKey(_tick),
        load: () async => listOf(await apiOf(context).get('/api/super-admin/enquiries'), 'enquiries'),
        builder: (context, all, reload) {
          final q = _q.trim().toLowerCase();
          final rows = all.where((e) {
            if (_filter != 'All' && _s(e['status']) != _filter) return false;
            if (q.isNotEmpty) return _s(e['student_name']).toLowerCase().contains(q) || _s(e['parent_name']).toLowerCase().contains(q) || _s(e['phone']).contains(_q.trim());
            return true;
          }).toList();
          return RefreshIndicator(
            onRefresh: () async => setState(() => _tick++),
            child: pageList([
              const Text('Admission Enquiries', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18)),
              const Text("Submissions from the website's Admission Enquiry form", style: TextStyle(color: AppColors.gray500, fontSize: 12.5)),
              const SizedBox(height: 10),
              Row(children: [
                _counter('New', '${all.where((e) => _s(e['status']) == 'New').length}', AppColors.amber50, AppColors.amber800),
                _counter('Contacted', '${all.where((e) => _s(e['status']) == 'Contacted').length}', AppColors.emerald50, AppColors.emerald700),
                _counter('Total', '${all.length}', const Color(0xFFEFF6FF), const Color(0xFF1D4ED8)),
              ]),
              const SizedBox(height: 12),
              SearchBox(value: _q, hint: 'Search student, parent, phone…', onChanged: (v) => setState(() => _q = v)),
              const SizedBox(height: 8),
              DropdownField(value: _filter, items: const [('All', 'All Status'), ('New', 'New'), ('Contacted', 'Contacted')], onChanged: (v) => setState(() => _filter = v ?? 'All')),
              const SizedBox(height: 10),
              if (rows.isEmpty) const EmptyNote('No enquiries found'),
              for (final e in rows)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: AppCard(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [Text(_s(e['student_name']), style: const TextStyle(fontWeight: FontWeight.w900)), if (_s(e['class_applying_for']).isNotEmpty) miniPill(_s(e['class_applying_for']))]),
                      Text('Parent: ${_s(e['parent_name'])}', style: const TextStyle(color: AppColors.gray600)),
                      InkWell(
                        onTap: () => launchUrl(Uri.parse('tel:${_s(e['phone']).replaceAll(RegExp(r'\s+'), '')}')),
                        child: Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(LucideIcons.phone, size: 14, color: Color(0xFF2563EB)), const SizedBox(width: 6), Text(_s(e['phone']), style: const TextStyle(color: Color(0xFF2563EB), fontWeight: FontWeight.w600))])),
                      ),
                      Text('Submitted: ${_s(e['created_at']).split('T').first}', style: const TextStyle(color: AppColors.gray400, fontSize: 12)),
                      const SizedBox(height: 6),
                      Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                        _s(e['status']) == 'Contacted' ? _status('Contacted', AppColors.emerald700, AppColors.emerald50, AppColors.emerald100, LucideIcons.circleCheck) : _status('New', AppColors.amber800, AppColors.amber50, AppColors.amber200, LucideIcons.clock),
                        if (_s(e['status']) == 'New')
                          ElevatedButton.icon(
                            onPressed: () async {
                              if (!await confirmDialog(context, 'Mark this enquiry as contacted?')) return;
                              try {
                                await apiOf(context).put('/api/super-admin/enquiries/${e['id']}', {'status': 'Contacted'});
                                if (mounted) setState(() => _tick++);
                              } catch (x) {
                                if (mounted) showSnack(context, friendly(x), error: true);
                              }
                            },
                            style: ElevatedButton.styleFrom(minimumSize: const Size(0, 36), backgroundColor: AppColors.emerald600),
                            icon: const Icon(LucideIcons.circleCheck, size: 14),
                            label: const Text('Mark Contacted'),
                          ),
                        IconButton(
                          icon: const Icon(LucideIcons.trash2, size: 18, color: AppColors.rose600),
                          onPressed: () async {
                            if (!await confirmDialog(context, 'Delete this enquiry?', yes: 'Delete', danger: true)) return;
                            try {
                              await apiOf(context).delete('/api/super-admin/enquiries/${e['id']}');
                              if (mounted) setState(() => _tick++);
                            } catch (x) {
                              if (mounted) showSnack(context, friendly(x), error: true);
                            }
                          },
                        ),
                      ]),
                    ]),
                  ),
                ),
            ]),
          );
        },
      );
}
