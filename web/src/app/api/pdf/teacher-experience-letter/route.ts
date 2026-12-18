import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildTeacherServiceLetterDoc } from "@/lib/teacherServiceLetterPdf";
import { loadTeacherForLetter, pdfResponse } from "@/lib/pdfData";
import { parseLetterExtra, defaultLetterExtras } from "@/lib/teacherLetterExtras";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET ?teacherId=3[&extra=<json>] -> the teacher's service / experience letter (super admin only, see policy.ts).
// `extra` holds what the teacher record does not (end date, designation, he / she, who signs); see teacherLetterExtras.ts.
export async function GET(req: NextRequest) {
  try {
    let typed = null;
    try { typed = parseLetterExtra(req.nextUrl.searchParams.get("extra")); }
    catch (e: unknown) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
    const id = req.nextUrl.searchParams.get("teacherId");
    const t = id ? await loadTeacherForLetter(id) : null;
    if (!t) return NextResponse.json({ error: "Teacher not found" }, { status: 404 });
    const extras = typed ?? defaultLetterExtras(t, "", serverEnv.now());
    const { doc, fileName } = await buildTeacherServiceLetterDoc(t, extras, serverEnv);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
