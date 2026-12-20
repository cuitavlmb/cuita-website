import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { UNITS } from "@/lib/catalog";
import { getDb } from "@/lib/db";
import { str } from "@/lib/validate";

// Rename an item, change its picture/emoji, Agmarknet names, default unit, or hide it (active=false).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const b = await body(req);
  const f: Record<string, unknown> = {};
  if ("name_en" in b) { f.name_en = str(b.name_en, 60); if (!f.name_en) return err(400, "English name is needed."); }
  if ("name_kn" in b) { f.name_kn = str(b.name_kn, 60); if (!f.name_kn) return err(400, "Kannada name is needed."); }
  if ("emoji" in b) f.emoji = str(b.emoji, 8);
  if ("agmark_names" in b) f.agmark_names = str(b.agmark_names, 300);
  if ("default_unit" in b && UNITS.includes(b.default_unit)) f.default_unit = b.default_unit;
  if ("active" in b) f.active = b.active ? 1 : 0;
  if ("price_basis" in b && ["quintal", "head", "other"].includes(b.price_basis)) f.price_basis = b.price_basis;
  if ("uploadId" in b) {
    const up = b.uploadId ? getDb().prepare(`SELECT filename FROM uploads WHERE id=? AND kind='image'`).get(Number(b.uploadId)) as { filename: string } | undefined : null;
    if (b.uploadId && !up) return err(400, "Picture not found.");
    f.image = up?.filename ?? null;
  }
  const keys = Object.keys(f);
  if (keys.length && !getDb().prepare(`UPDATE items SET ${keys.map(k => `${k}=?`).join(",")} WHERE id=?`).run(...keys.map(k => f[k] as any), id).changes) return err(404, "Item not found.");
  return NextResponse.json({ ok: true });
}
