// Transport, drop point first: the admin picks the student's village, and the village decides the route
// (a village is a stop on one route only), so the route, bus and driver are shown read-only.
import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';
import '../portal_kit.dart';

/// The village by id, or by its name for students saved before villages had ids.
Json? findVillage(List<Json> villages, {Object? id, String? name}) {
  final byId = id == null ? null : villages.where((v) => '${v['id']}' == '$id').firstOrNull;
  if (byId != null) return byId;
  if (name == null || name.isEmpty) return null;
  return villages.where((v) => '${v['name']}' == name).firstOrNull;
}

/// The route a village is on (route_ids from GET /villages holds at most one id).
Json? routeOfVillage(List<Json> routes, Json? village) {
  if (village == null) return null;
  final id = '${village['route_ids'] ?? ''}'.split(',').where((s) => s.trim().isNotEmpty).firstOrNull;
  if (id == null) return null;
  return routes.where((r) => '${r['id']}' == id.trim()).firstOrNull;
}

/// Dropdown items: every village that is on a route, "Village (3 km) — R1 · North".
List<(String, String)> dropPointItems(List<Json> villages, List<Json> routes) {
  final rows = <(String, String)>[];
  final sorted = [...villages]..sort((a, b) => '${a['name']}'.toLowerCase().compareTo('${b['name']}'.toLowerCase()));
  for (final v in sorted) {
    final r = routeOfVillage(routes, v);
    if (r == null) continue;   // not on any route yet: it cannot be chosen
    rows.add(('${v['id']}', '${v['name']} (${v['distance_km']} km) — ${r['route_no']} · ${r['route_name']}'));
  }
  return rows;
}

/// Read-only route, bus and driver for the chosen drop point.
class RouteInfoBox extends StatelessWidget {
  final Json? route;
  const RouteInfoBox({super.key, required this.route});

  @override
  Widget build(BuildContext context) {
    final r = route;
    Widget row(String k, String v) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 2),
          child: Row(children: [
            SizedBox(width: 120, child: Text(k, style: const TextStyle(fontSize: 12, color: AppColors.gray500))),
            Expanded(child: Text(v.isEmpty ? '—' : v, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
          ]),
        );
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: AppColors.gray50, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.gray200)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        row('Route (set by drop point)', r == null ? '' : '${r['route_no']} · ${r['route_name']}'),
        row('Bus Number', r == null ? '' : pick(r, ['bus_number'])),
        row('Driver', r == null ? '' : [pick(r, ['driver_name']), pick(r, ['driver_phone'])].where((s) => s.isNotEmpty).join(' · ')),
      ]),
    );
  }
}
