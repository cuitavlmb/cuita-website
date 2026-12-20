import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { buyerInsights, farmerInsights } from "@/lib/insights";

export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  if (a.value.role === "farmer") return NextResponse.json(farmerInsights(a.value));
  const km = Number(req.nextUrl.searchParams.get("maxKm")) || 50;
  return NextResponse.json(buyerInsights(a.value, Math.min(500, Math.max(5, km))));
}
