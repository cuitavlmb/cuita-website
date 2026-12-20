import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { AD_SELECT, shapeAd } from "@/lib/ads";
import { getDb } from "@/lib/db";
import { adFields } from "../fields";

type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const r = adFields(await body(req), false);
  if ("error" in r) return err(400, r.error);
  const f = r.cols;
  const keys = Object.keys(f);
  if (keys.length && !getDb().prepare(`UPDATE ads SET ${keys.map(k => `${k}=?`).join(",")} WHERE id=?`).run(...keys.map(k => f[k] as any), id).changes) return err(404, "Ad not found.");
  return NextResponse.json({ ad: shapeAd(getDb().prepare(`${AD_SELECT} WHERE a.id=?`).get(id)) });
}
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  if (!getDb().prepare(`DELETE FROM ads WHERE id=?`).run(Number((await params).id)).changes) return err(404, "Ad not found.");
  return NextResponse.json({ ok: true });
}
