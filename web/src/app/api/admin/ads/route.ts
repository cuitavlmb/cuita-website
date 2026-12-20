import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { AD_SELECT, shapeAd } from "@/lib/ads";
import { getDb } from "@/lib/db";
import { adFields } from "./fields";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  return NextResponse.json({ ads: (getDb().prepare(`${AD_SELECT} ORDER BY a.active DESC, a.sort, a.id DESC`).all() as any[]).map(shapeAd) });
}
export async function POST(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const r = adFields(await body(req), true);
  if ("error" in r) return err(400, r.error);
  const f = r.cols;
  const keys = Object.keys(f);
  const id = getDb().prepare(`INSERT INTO ads (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})`).run(...keys.map(k => f[k] as any)).lastInsertRowid;
  return NextResponse.json({ ad: shapeAd(getDb().prepare(`${AD_SELECT} WHERE a.id=?`).get(id)) }, { status: 201 });
}
