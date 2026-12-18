import { NextResponse } from "next/server";
import { publicConfig } from "@/config/school.config";

// The school's public settings for the phone app (names, academic year rule, grading, fee heads, classes, limits).
// Everything comes from src/config/school.config.ts, so the app never keeps its own copy.
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(publicConfig());
}
