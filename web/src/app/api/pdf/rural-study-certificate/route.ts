import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildRuralStudyCertificateDoc } from "@/lib/ruralStudyCertificatePdf";
import { loadStudent, pdfResponse, certificateExtrasFor } from "@/lib/pdfData";
import { parseExtraParam } from "@/lib/certificateExtras";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET ?studentId=12[&extra=<json>] -> the Namune-2 Rural Candidate Study Certificate.
// `extra` holds the details typed when printing (classes studied, year passed, leaving date ...); see certificateExtras.ts.
export async function GET(req: NextRequest) {
  try {
    let typed = null;
    try { typed = parseExtraParam(req.nextUrl.searchParams.get("extra")); }
    catch (e: unknown) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
    const id = req.nextUrl.searchParams.get("studentId");
    const s = id ? await loadStudent(id) : null;
    if (!s) return NextResponse.json({ error: "Student not found" }, { status: 404 });
    const extras = await certificateExtrasFor(s, typed, serverEnv.now());
    const { doc, fileName } = await buildRuralStudyCertificateDoc(s, extras, serverEnv);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
