import { getDb } from "@/lib/db";
import { districtKey, isDate, num, str, text } from "@/lib/validate";

export function adFields(b: Record<string, any>, creating: boolean): { cols: Record<string, unknown> } | { error: string } {
  const f: Record<string, unknown> = {};
  const has = (k: string) => creating || k in b;
  if (has("title")) { f.title = str(b.title, 120); if (!f.title) return { error: "Title is needed." }; }
  if (has("body")) f.body = text(b.body, 1000);
  if (has("link")) { const l = str(b.link, 500); if (l && !/^https?:\/\//i.test(l)) return { error: "Link must start with http:// or https://" }; f.link = l; }
  if (has("phone")) f.phone = str(b.phone, 20);
  if (has("district")) f.district = b.district ? districtKey(b.district) : null;
  if (has("audience")) f.audience = ["farmer", "buyer"].includes(b.audience) ? b.audience : "all";
  if (has("startsOn")) { if (b.startsOn && !isDate(b.startsOn)) return { error: "Bad start date." }; f.starts_on = b.startsOn || null; }
  if (has("endsOn")) { if (b.endsOn && !isDate(b.endsOn)) return { error: "Bad end date." }; f.ends_on = b.endsOn || null; }
  if (has("active")) f.active = b.active === false ? 0 : 1;
  if (has("sort")) f.sort = num(b.sort) ?? 0;
  if (has("uploadId")) {
    const id = b.uploadId ? Number(b.uploadId) : null;
    if (id && !getDb().prepare(`SELECT 1 FROM uploads WHERE id=? AND kind IN ('image','video')`).get(id)) return { error: "Picture not found." };
    f.upload_id = id;
  }
  return { cols: f };
}
