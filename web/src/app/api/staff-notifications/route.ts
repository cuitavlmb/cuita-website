import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listFor, markReadFor } from "@/lib/staffNotify";
import { dbError, safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";

// The bell list of whoever is logged in at school (super admin, accountant or teacher): only the notifications meant for him.
// Access: src/lib/policy.ts.
export async function GET(req: NextRequest) {
  try {
    const s = await getSession(req);
    if (!s) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
    return NextResponse.json(await listFor(s), { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ notifications: [], unread: 0, error: safeMessage(e) }, { status: 500 });
  }
}

// POST { markRead: true } marks all of his notifications read; { id } marks one.
export async function POST(req: NextRequest) {
  try {
    const s = await getSession(req);
    if (!s) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
    const b = await req.json().catch(() => ({}));
    if (b.markRead === true) await markReadFor(s);
    else if (Number(b.id) > 0) await markReadFor(s, Number(b.id));
    else return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}
