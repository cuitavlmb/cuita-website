import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { body, createSession, err, getUserById, normalizePhone } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { profileFields } from "@/lib/profile";

// New farmer or buyer with phone + password.
export async function POST(req: NextRequest) {
  const b = await body(req);
  const role = b.role === "farmer" || b.role === "buyer" ? b.role : null;
  const phone = normalizePhone(b.phone);
  const password = String(b.password ?? "");
  const p = profileFields(b);
  if (!role) return err(400, "Choose farmer or buyer.");
  if (!p.name) return err(400, "Please enter your name.", "name");
  if (!phone) return err(400, "Please enter a correct 10-digit mobile number.", "phone");
  if (password.length < 4) return err(400, "Password must have at least 4 characters.", "password");
  if (!p.district) return err(400, "Please choose your district.", "district");
  const db = getDb();
  if (db.prepare(`SELECT 1 FROM users WHERE phone=?`).get(phone)) return err(409, "This mobile number already has an account. Please log in.", "phone_taken");
  const info = db.prepare(`INSERT INTO users (role,name,phone,password_hash,village,taluk,district,lat,lng,lang) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(role, p.name, phone, bcrypt.hashSync(password, 10), p.village ?? null, p.taluk ?? null, p.district, p.lat ?? null, p.lng ?? null, p.lang ?? "kn");
  const id = Number(info.lastInsertRowid);
  return NextResponse.json({ token: createSession({ userId: id }), user: getUserById(id) }, { status: 201 });
}
