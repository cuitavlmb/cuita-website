import { getDb, todayIST } from "./db";
import { fileUrl } from "./media";

export function shapeAd(r: any) {
  return { id: r.id, title: r.title, body: r.body, link: r.link, phone: r.phone, district: r.district, audience: r.audience,
    startsOn: r.starts_on, endsOn: r.ends_on, active: !!r.active, sort: r.sort, createdAt: r.created_at,
    media: r.filename ? { kind: r.kind, url: fileUrl(r.filename) } : null, uploadId: r.upload_id };
}

export const AD_SELECT = `SELECT a.*, up.filename, up.kind FROM ads a LEFT JOIN uploads up ON up.id=a.upload_id`;

/** Ads a user should see today: active, in date range, for their role and district (or everyone). */
export function adsFor(role: string, district: string | null) {
  const t = todayIST();
  return (getDb().prepare(`${AD_SELECT} WHERE a.active=1 AND (a.starts_on IS NULL OR a.starts_on<=?) AND (a.ends_on IS NULL OR a.ends_on>=?)
    AND (a.audience='all' OR a.audience=?) AND (a.district IS NULL OR a.district=?) ORDER BY a.sort, a.id DESC`).all(t, t, role, district ?? "") as any[]).map(shapeAd);
}
