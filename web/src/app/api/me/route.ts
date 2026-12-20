import { NextRequest, NextResponse } from "next/server";
import { body, err, getUserById, normalizePhone, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { profileFields } from "@/lib/profile";

export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  return NextResponse.json({ user: a.value });
}

// Update profile. Phone can be set/changed here (Google accounts give it after the first sign-in).
export async function PATCH(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const f = profileFields(b);
  if ("name" in f && !f.name) return err(400, "Please enter your name.", "name");
  if ("district" in f && !f.district) return err(400, "Please choose your district.", "district");
  if ("phone" in b) {
    const phone = normalizePhone(b.phone);
    if (!phone) return err(400, "Please enter a correct 10-digit mobile number.", "phone");
    const other = getDb().prepare(`SELECT id FROM users WHERE phone=? AND id<>?`).get(phone, a.value.id);
    if (other) return err(409, "This mobile number is used by another account.", "phone_taken");
    f.phone = phone;
  }
  const keys = Object.keys(f);
  if (keys.length) getDb().prepare(`UPDATE users SET ${keys.map(k => `${k}=?`).join(",")} WHERE id=?`).run(...keys.map(k => f[k] as any), a.value.id);
  return NextResponse.json({ user: getUserById(a.value.id) });
}
