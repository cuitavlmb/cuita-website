import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildDrudikaranaDoc } from "@/lib/drudikaranaPdf";
import { loadStudent, pdfResponse } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET ?studentId=12 -> the Drudikarana Patra (Kannada school verification certificate)
export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("studentId");
    const s = id ? await loadStudent(id) : null;
    if (!s) return NextResponse.json({ error: "Student not found" }, { status: 404 });
    const { doc, fileName } = await buildDrudikaranaDoc(s, serverEnv);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
