import { NextResponse } from "next/server";
import { DISTRICTS } from "@/lib/karnataka";
import { UNITS } from "@/lib/catalog";

// Lists the app needs before login: districts (for sign-up), units, helpline number.
export async function GET() {
  return NextResponse.json({
    districts: DISTRICTS.map(({ key, en, kn, lat, lng, aliases }) => ({ key, en, kn, lat, lng, aliases })),
    units: UNITS,
    helpline: process.env.HELPLINE_PHONE || null,
    googleSignIn: !!process.env.GOOGLE_CLIENT_IDS,
  });
}
