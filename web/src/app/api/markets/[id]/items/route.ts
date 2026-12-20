import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { itemsOfMarket } from "@/lib/catalogQueries";
import { getDb } from "@/lib/db";
import { appPriceRange, mandiSummary } from "@/lib/prices";

// Items of one market with today's Karnataka mandi range and the range asked in app posts.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const market = getDb().prepare(`SELECT id,key,name_en,name_kn,emoji FROM markets WHERE id=? AND active=1`).get(id);
  if (!market) return err(404, "Market not found.");
  const withPrices = req.nextUrl.searchParams.get("prices") !== "0";
  const items = itemsOfMarket(id).map(i => (withPrices ? { ...i, mandi: mandiSummary(i.id), app: appPriceRange(i.id) } : i));
  return NextResponse.json({ market, items });
}
