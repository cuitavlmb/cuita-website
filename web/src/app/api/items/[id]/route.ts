import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { itemById } from "@/lib/catalogQueries";
import { pointOf } from "@/lib/karnataka";
import { appPriceRange, districtModalKg, mandiList, mandiSummary, trend } from "@/lib/prices";

// One item's price page: Karnataka range, each mandi (nearest first), 30-day trend, app asking prices.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const item = itemById(Number((await params).id));
  if (!item) return err(404, "Item not found.");
  const u = a.value;
  const from = pointOf(u.lat, u.lng, u.district);
  return NextResponse.json({
    item,
    mandi: mandiSummary(item.id),
    nearYouKg: districtModalKg(item.id, u.district),
    mandis: mandiList(item.id, from).slice(0, 60),
    trend: trend(item.id, 30),
    app: appPriceRange(item.id),
  });
}
