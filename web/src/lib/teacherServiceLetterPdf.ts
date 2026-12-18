// Teacher service / experience letter (super admin only). A4 portrait, a clean school letterhead (no border, no watermark) and the
// wording of the "Experience Letter for Teachers" template with its placeholders filled in. A teacher with several subjects or
// classes reads "A, B and C". Drawn on a canvas and placed in the PDF as one image, like the other certificates.
import { DEFAULT_SCHOOL_INFO, SCHOOL_INFO } from "@/lib/feeReceiptPdf";
import { TRUST_NAME } from "@/lib/drudikaranaPdf";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";
import type { LetterExtras, Pronoun } from "@/lib/teacherLetterExtras";

const PAGE_W = 210, PAGE_H = 297, PX_PER_MM = 8;
const SERIF = `"Times New Roman", Times, "Liberation Serif", serif`;
const INK = "#1b1f27", NAVY = "#17335f";

/** What the letter needs to know about the teacher (names, not ids). */
export interface LetterTeacher {
  name: string;
  school: string;           // the school key the letterhead is looked up by
  subjects: string[];
  classes: string[];        // class names
  joiningDate?: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2021-06-03" -> "3 June 2021"; anything else is returned as it is. */
export function longDate(v: string | undefined): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((v ?? "").trim());
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ""} ${m[1]}`.replace("  ", " ") : (v ?? "").trim();
}

/** ["A"] -> "A"; ["A","B"] -> "A and B"; ["A","B","C"] -> "A, B and C". Blanks and repeats are dropped. */
export function joinList(items: string[]): string {
  const list = [...new Set(items.map(i => i.trim()).filter(Boolean))];
  return list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}
const aOrAn = (w: string) => (/^[aeiou]/i.test(w.trim()) ? "an" : "a");

const WORDS: Record<Pronoun, { Subj: string; poss: string; Poss: string; have: string; possess: string }> = {
  they: { Subj: "They", poss: "their", Poss: "Their", have: "have", possess: "possess" },
  he: { Subj: "He", poss: "his", Poss: "His", have: "has", possess: "possesses" },
  she: { Subj: "She", poss: "her", Poss: "Her", have: "has", possess: "possesses" },
};

/** The body of the letter as paragraphs (kept apart from the drawing so it can be tested). */
export function buildServiceLetterText(t: LetterTeacher, x: LetterExtras, schoolName: string): string[] {
  const w = WORDS[x.pronoun];
  const subjects = joinList(t.subjects);
  const start = longDate(x.startDate || t.joiningDate);
  const period = x.endDate ? `from ${start} to ${longDate(x.endDate)}` : `from ${start} till date`;
  const role = x.designation
    ? `${aOrAn(x.designation)} ${x.designation}${subjects ? `, teaching ${subjects}` : ""}`
    : `${aOrAn(subjects || "teacher")} ${subjects ? `${subjects} ` : ""}teacher`;
  const classes = joinList(t.classes);
  // class names such as "Class 1" already say what they are; "Nursery" or "LKG" need the word "class(es)" in front
  const named = t.classes.length > 0 && t.classes.every(c => c.trim().toLowerCase().startsWith("class"));
  const classWord = named ? "" : `${t.classes.length > 1 ? "classes" : "class"} `;
  const handled = x.includeClasses && classes ? ` ${w.Subj} ${w.have} taught ${classWord}${classes}.` : "";
  const name = t.name.trim();
  return [
    `This is to certify that ${name} has worked as ${role} at ${schoolName} ${period}.${handled}`,
    `During ${w.poss} tenure with us, ${name} has proven to be an exceptional educator. ${w.Subj} ${w.possess} a deep knowledge of ${w.poss} subject matter and ${w.have} demonstrated the ability to effectively impart this knowledge to ${w.poss} students. ${w.Poss} classroom management skills are exemplary, and ${w.Subj.toLowerCase()} ${w.have} consistently created a positive and engaging learning environment for ${w.poss} students.`,
    `${name} has also been an active participant in the school community, contributing to extracurricular activities and events. ${w.Subj} ${w.have} worked collaboratively with colleagues and ${w.have} been instrumental in developing innovative teaching strategies and programs.`,
    `We are grateful for ${name}'s contributions to our school and are confident that ${w.poss} expertise and dedication will continue to benefit students in ${w.poss} future endeavors.`,
  ];
}

export async function renderTeacherServiceLetterCanvas(t: LetterTeacher, x: LetterExtras, env: PdfEnv = browserEnv): Promise<HTMLCanvasElement> {
  const logoUrl = await env.logoDataUrl();
  const logo = logoUrl ? await env.loadImage(logoUrl) : null;
  const info = SCHOOL_INFO[t.school] || DEFAULT_SCHOOL_INFO;
  const canvas = env.createCanvas(PAGE_W * PX_PER_MM, PAGE_H * PX_PER_MM) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  const mm = (v: number) => v * PX_PER_MM;
  const setFont = (weight: number, pt: number, color: string, italic = false) => { ctx.font = `${italic ? "italic " : ""}${weight} ${pt * 0.3528 * PX_PER_MM}px ${SERIF}`; ctx.fillStyle = color; };
  const text = (s: string, xx: number, y: number, align: CanvasTextAlign = "left") => { ctx.textAlign = align; ctx.fillText(s, mm(xx), mm(y)); };
  const widthOf = (s: string) => ctx.measureText(s).width / PX_PER_MM;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // ── clean letterhead: logo, names, address, phone and one thin rule ────────
  const LEFT = 22, RIGHT = PAGE_W - 22;
  if (logo) ctx.drawImage(logo, mm(LEFT), mm(14), mm(26), mm(26));
  const cx = (LEFT + 30 + RIGHT) / 2;
  setFont(700, 9, INK); text(TRUST_NAME, cx, 19, "center");
  setFont(700, 17, INK); text(info.schoolName, cx, 26, "center");
  setFont(700, 10.5, NAVY); text(info.orgName, cx, 31.5, "center");
  setFont(400, 8.5, INK);
  const addressLines: string[] = [];
  let cur = "";
  for (const word of info.address.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (widthOf(next) > 120 && cur) { addressLines.push(cur); cur = word; } else cur = next;
  }
  if (cur) addressLines.push(cur);
  let hy = 36;
  for (const line of [...addressLines, info.phone]) { text(line, cx, hy, "center"); hy += 3.6; }
  ctx.strokeStyle = INK;
  ctx.lineWidth = mm(0.4);
  ctx.beginPath(); ctx.moveTo(mm(LEFT), mm(Math.max(hy + 1, 46))); ctx.lineTo(mm(RIGHT), mm(Math.max(hy + 1, 46))); ctx.stroke();

  // ── date, salutation, body ────────────────────────────────────────────────
  let y = Math.max(hy + 1, 46) + 13;
  setFont(400, 11.5, INK);
  text(`Date: ${longDate(x.issueDate) || longDate(env.now().toISOString().slice(0, 10))}`, LEFT, y);
  y += 11;
  text("To Whom It May Concern,", LEFT, y);
  y += 11;
  const WIDTH = RIGHT - LEFT, LINE = 6.4;
  const schoolName = letterSchoolName(info.schoolName);
  for (const para of buildServiceLetterText(t, x, schoolName)) {
    const lines: string[] = [];
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (widthOf(next) > WIDTH && line) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    for (const l of lines) { text(l, LEFT, y); y += LINE; }
    y += 4.5;
  }

  // ── closing and signature block ───────────────────────────────────────────
  y += 3;
  text("Sincerely,", LEFT, y);
  y += 22;                                                    // room for the signature and the school's stamp
  setFont(700, 11.5, INK);
  if (x.signatoryName) { text(x.signatoryName, LEFT, y); y += LINE; }
  setFont(400, 11.5, INK);
  if (x.signatoryTitle) { text(x.signatoryTitle, LEFT, y); y += LINE; }
  text(schoolName, LEFT, y);
  return canvas;
}

/** "CUITA SCHOOL" -> "CUITA School" (the letterhead names are stored in capitals). */
export function letterSchoolName(raw: string): string {
  const t = titleCase(raw.trim());
  return !t ? "our school" : /school$/i.test(t) ? t : `${t} School`;
}
// Short all-capital words that are names, not shouting: they stay in capitals ("CUITA School", not "Cuita School").
const KEEP_CAPS = new Set(["CUITA"]);

/** Title case for the letterhead names. */
function titleCase(s: string): string {
  return s.split(/(\s+)/).map(w => (KEEP_CAPS.has(w) ? w : w.toLowerCase().replace(/(^|[(/-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase()))).join("");
}

export async function buildTeacherServiceLetterDoc(t: LetterTeacher, x: LetterExtras, env: PdfEnv = browserEnv) {
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), renderTeacherServiceLetterCanvas(t, x, env)]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.addImage(env.jpeg(canvas, 0.92), "JPEG", 0, 0, PAGE_W, PAGE_H);
  const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
  return { doc, fileName: `${["Service_Letter", safe(t.name)].filter(Boolean).join("_")}.pdf` };
}

export async function generateTeacherServiceLetterPDF(t: LetterTeacher, x: LetterExtras): Promise<void> {
  const { doc, fileName } = await buildTeacherServiceLetterDoc(t, x);
  doc.save(fileName);
}
