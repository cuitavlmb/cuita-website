// Transport: a student is assigned to a drop-point village, and the village decides the route (and so the bus and driver).
// A village is a stop on at most one route, so moving a village to another route moves all of its students with it.

type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

export type ResolvedTransport =
  | { ok: true; routeId: number | null; dropPoint: string | null; villageId: number | null }
  | { ok: false; error: string };

/**
 * Works out the student's route from the drop point they chose. New clients send `dropVillageId`;
 * older app builds send only the `dropPoint` name (and maybe a route), which is looked up by name.
 */
export async function resolveTransport(client: Client, b: any): Promise<ResolvedTransport> {
  let village: { id: number; name: string } | undefined;
  const vid = Number(b.dropVillageId);
  if (vid) {
    village = (await client.query(`SELECT id, name FROM villages WHERE id=$1`, [vid])).rows[0];
    if (!village) return { ok: false, error: "The chosen drop point no longer exists." };
  } else if (b.dropPoint) {
    village = (await client.query(
      `SELECT v.id, v.name FROM villages v LEFT JOIN route_villages rv ON rv.village_id = v.id
       WHERE v.name = $1 ORDER BY (rv.route_id = $2) DESC, v.id LIMIT 1`,
      [String(b.dropPoint), Number(b.transportRouteId) || 0]
    )).rows[0];
  }

  if (!b.hasTransport) {
    // Not using transport: keep what was sent, as before, so nothing else changes.
    return { ok: true, routeId: b.transportRouteId || null, dropPoint: b.dropPoint || null, villageId: village?.id ?? null };
  }
  if (!village) {
    if (b.dropPoint) return { ok: false, error: `Drop point "${b.dropPoint}" was not found.` };
    return { ok: true, routeId: b.transportRouteId || null, dropPoint: null, villageId: null };
  }
  const rv = (await client.query(`SELECT route_id FROM route_villages WHERE village_id=$1 ORDER BY route_id LIMIT 1`, [village.id])).rows[0];
  if (!rv) return { ok: false, error: `${village.name} is not a stop on any route yet. Add it to a route in Transport first.` };
  return { ok: true, routeId: Number(rv.route_id), dropPoint: village.name, villageId: village.id };
}

/**
 * Makes `routeId` the only route for this village and moves every student who uses that drop point onto it.
 * Call inside a transaction. Returns the number of students moved and the route the village came from, if any.
 */
export async function moveVillageToRoute(client: Client, villageId: number, routeId: number): Promise<{ moved: number; fromRouteIds: number[] }> {
  const from = (await client.query(`SELECT route_id FROM route_villages WHERE village_id=$1 AND route_id<>$2`, [villageId, routeId])).rows
    .map((r: any) => Number(r.route_id));
  await client.query(`DELETE FROM route_villages WHERE village_id=$1 AND route_id<>$2`, [villageId, routeId]);
  await client.query(`INSERT INTO route_villages (route_id, village_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [routeId, villageId]);
  const cnt = (await client.query(
    `SELECT COUNT(*) AS n FROM students WHERE drop_village_id=$1 AND has_transport=1 AND (transport_route_id IS NULL OR transport_route_id<>$2)`,
    [villageId, routeId]
  )).rows[0];
  await client.query(`UPDATE students SET transport_route_id=$2 WHERE drop_village_id=$1 AND has_transport=1`, [villageId, routeId]);
  return { moved: parseInt(String(cnt?.n ?? 0), 10), fromRouteIds: from };
}
