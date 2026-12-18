import { NextRequest, NextResponse } from "next/server";
import { requireParent } from "@/lib/mobileAuth";
import { getParentChildren, getParentName } from "@/lib/parentScope";
import { childSummary, serverError } from "@/lib/mobileData";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const { phone } = auth.value;
    const [name, children] = await Promise.all([getParentName(phone), getParentChildren(phone)]);
    return NextResponse.json({ parent: { name, phone }, children: children.map(childSummary) });
  } catch (e: any) {
    return serverError(e);
  }
}
