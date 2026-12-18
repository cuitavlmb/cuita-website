// Admit cards, drawn on a canvas and placed into an A4 PDF: one full-page card per student.
//
// Layout: letterhead, EXAMINATION ADMIT CARD band with the exam name, the student's name / father / class /
// roll no with photo, the exam schedule (written and oral times), instructions, attestation and signatures.
import { DEFAULT_SCHOOL_INFO } from "@/lib/feeReceiptPdf";
import { SCHOOL, SCHOOL_PHONE_PHO } from "@/config/school.config";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";

const PAGE_W = 210, PAGE_H = 297;
const PX_PER_MM = 8;

const SERIF = `"Times New Roman", Times, "Liberation Serif", serif`;
const SANS = `Arial, Helvetica, "Liberation Sans", sans-serif`;
const INK = "#1b1f27", NAVY = "#1f4e8c", DARK = "#233a5c", ACCENT = "#c8101e", MUTED = "#55607a", TINT = "#e8edf6", GOLD = "#c8a02c";

export interface HallTicketStudent {
  id: number; name: string; rollNo: string;
  studentId?: string; fatherName?: string; admissionNumber?: string;
}
export interface HallTicketEntry {
  subject: string; date: string; startTime: string; endTime: string;
  oralStartTime?: string | null; oralEndTime?: string | null; maxMarks?: number;
}
export interface HallTicketParams {
  students: HallTicketStudent[];
  timetable: { examName: string; entries: HallTicketEntry[] };
  className: string;   // e.g. "Class 1"
  section: string;
  academicYear: string;
}

const INSTRUCTIONS = [
  "This hall ticket must be brought to the examination hall on all days of examination without fail.",
  "Student must occupy the allotted seat 15 minutes before the commencement of examination.",
  "No candidate shall be allowed to bring any books, notes, mobile phones or electronic gadgets inside the hall.",
  "Any malpractice or misconduct will lead to immediate disqualification as per school examination rules.",
  "Candidate should write Roll No / Admission No correctly on the answer script as mentioned in this card.",
  "In case of loss of this card, duplicate will be issued only with written request from parent and approval of Headmaster.",
];

function fmtDate(d: string): string {
  const dt = new Date(d);
  if (!d || isNaN(dt.getTime())) return d || "";
  const dd = String(dt.getDate()).padStart(2, "0"), mm = String(dt.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${dt.getFullYear()}`;
}
function fmtTime(t?: string | null): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return t;
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
const range = (a?: string | null, b?: string | null) => (a && b ? `${fmtTime(a)} to ${fmtTime(b)}` : "");

interface Assets { logo: HTMLImageElement | null }

// One full-A4 admit card on the page canvas.
function drawCard(ctx: CanvasRenderingContext2D, s: HallTicketStudent, photo: HTMLImageElement | null,
                  p: HallTicketParams, entries: HallTicketEntry[], { logo }: Assets) {
  const mm = (v: number) => v * PX_PER_MM;
  const setFont = (family: string, weight: number, pt: number, color: string) => {
    ctx.font = `${weight} ${pt * 0.3528 * PX_PER_MM}px ${family}`;
    ctx.fillStyle = color;
  };
  const widthOf = (t: string) => ctx.measureText(t).width / PX_PER_MM;
  const text = (t: string, x: number, y: number, align: CanvasTextAlign = "left") => {
    ctx.textAlign = align; ctx.textBaseline = "alphabetic";
    ctx.fillText(t, mm(x), mm(y));
  };
  const fitted = (t: string, x: number, y: number, w: number, h: number, weight: number, pt: number, color: string,
                  align: CanvasTextAlign = "center", family = SANS) => {
    if (!t) return;
    let size = pt;
    setFont(family, weight, size, color);
    while (size > 5 && widthOf(t) > w - 1.6) { size -= 0.25; setFont(family, weight, size, color); }
    const base = y + h / 2 + size * 0.3528 * 0.34;
    text(t, align === "center" ? x + w / 2 : align === "left" ? x + 1.2 : x + w - 1.2, base, align);
  };
  const box = (x: number, y: number, w: number, h: number, fill: string | null, stroke: string | null, lw = 0.2) => {
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(mm(x), mm(y), mm(w), mm(h)); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = mm(lw); ctx.setLineDash([]); ctx.strokeRect(mm(x), mm(y), mm(w), mm(h)); }
  };
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, lw: number, dash?: number[]) => {
    ctx.strokeStyle = color; ctx.lineWidth = mm(lw); ctx.setLineDash(dash ? dash.map(mm) : []);
    ctx.beginPath(); ctx.moveTo(mm(x0), mm(y0)); ctx.lineTo(mm(x1), mm(y1)); ctx.stroke(); ctx.setLineDash([]);
  };
  // wrap text into lines no wider than w (mm) at the current font
  const wrap = (t: string, w: number): string[] => {
    const out: string[] = [];
    let cur = "";
    for (const word of t.split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (widthOf(next) > w && cur) { out.push(cur); cur = word; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };

  const info = DEFAULT_SCHOOL_INFO;   // school name; the rest of the letterhead matches the report card
  const L = 11, R = 199, W = R - L;

  // watermark and double frame
  if (logo) {
    ctx.globalAlpha = 0.06;
    ctx.drawImage(logo, mm(105 - 55), mm(148.5 - 55), mm(110), mm(110));
    ctx.globalAlpha = 1;
  }
  box(5, 5, PAGE_W - 10, PAGE_H - 10, null, NAVY, 0.7);
  box(6.6, 6.6, PAGE_W - 13.2, PAGE_H - 13.2, null, NAVY, 0.2);

  // letterhead
  if (logo) ctx.drawImage(logo, mm(L + 1), mm(10), mm(26), mm(26));
  setFont(SERIF, 700, 9, "#b3731f"); text(SCHOOL.affiliation, 112, 16, "center");
  setFont(SERIF, 700, 19, DARK); text(info.schoolName, 112, 24, "center");
  setFont(SERIF, 700, 12, DARK); text(SCHOOL.orgLine.split(" / ").pop() ?? SCHOOL.orgLine, 112, 30, "center");
  setFont(SERIF, 400, 8.5, INK);
  text(`${SCHOOL.shortAddress}   ${SCHOOL_PHONE_PHO}`, 112, 35, "center");
  line(L, 38.5, R, 38.5, GOLD, 0.5);

  // title band
  box(L, 41, W, 13, NAVY, null);
  setFont(SANS, 700, 15, "#ffffff"); text("EXAMINATION ADMIT CARD", L + 4, 48, "left");
  setFont(SANS, 700, 14, "#ffffff"); text(p.timetable.examName, R - 4, 48, "right");
  setFont(SANS, 400, 8.5, "#dbe6f7");
  text(`ACADEMIC YEAR ${p.academicYear}`, L + 4, 52.2, "left");
  text("• TO BE PRODUCED AT EXAMINATION HALL", R - 4, 52.2, "right");
  line(L, 56.5, R, 56.5, GOLD, 0.5);

  // student details (left) and photo (right)
  const PW = 30, PH = 36, PX = R - PW - 2, PY = 60;
  const FIELDS_R = PX - 6;
  const field = (label: string, value: string, x: number, y: number, w: number, color: string) => {
    setFont(SANS, 700, 10, INK); text(label, x, y);
    const vx = x + widthOf(label) + 2;
    line(vx, y + 1, x + w, y + 1, MUTED, 0.2, [0.3, 0.5]);
    fitted(value, vx, y - 5, x + w - vx, 6.4, 700, 11.5, color, "left");
  };
  const roll = s.admissionNumber || s.rollNo || "";
  field("STUDENT NAME:", (s.name || "").toUpperCase(), L, 68, FIELDS_R - L, ACCENT);
  field("FATHER NAME:", (s.fatherName || "").toUpperCase(), L, 77, FIELDS_R - L, INK);
  field("CLASS/SECTION:", `${p.className} - ${p.section} Sec`, L, 86, FIELDS_R - L, INK);
  field("ROLL NO/ ADMISSION NO:", roll, L, 95, FIELDS_R - L, ACCENT);

  if (photo) {
    const k = Math.max(PW / photo.width, PH / photo.height);
    const sw = PW / k, sh = PH / k;
    ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, mm(PX), mm(PY), mm(PW), mm(PH));
    box(PX, PY, PW, PH, null, INK, 0.5);
  } else {
    ctx.strokeStyle = MUTED; ctx.lineWidth = mm(0.25); ctx.setLineDash([mm(1), mm(0.8)]);
    ctx.strokeRect(mm(PX), mm(PY), mm(PW), mm(PH)); ctx.setLineDash([]);
    setFont(SANS, 400, 8, MUTED); text("Student Photo", PX + PW / 2, PY + PH / 2 + 1, "center");
  }
  setFont(SANS, 700, 9, INK); text("STUDENT SIGN", PX + PW / 2, PY + PH + 6, "center");

  // verification pill
  box(L, 101, 120, 8, "#f6efe8", INK, 0.3);
  fitted("•  Verified from Admission Register  •  Valid only with Headmaster Seal", L, 101, 120, 8, 400, 9, INK, "center", SERIF);

  // schedule
  setFont(SANS, 700, 9.5, DARK); text("EXAMINATION SCHEDULE", L, 115);
  const T0 = 118, HDR = 12;
  const cols = [12, 0, 30, 38, 38, 24];
  cols[1] = W - cols.reduce((a, b) => a + b, 0);
  const xs = cols.map((_, i) => L + cols.slice(0, i).reduce((a, b) => a + b, 0));
  const heads = ["SL.NO", "SUBJECT", "DATE", "WRITTEN", "ORAL", "INVIGILATOR SIGNATURE"];
  box(L, T0, W, HDR, DARK, null);
  setFont(SANS, 700, 8.5, "#ffffff");
  text("TIME", xs[3] + (cols[3] + cols[4]) / 2, T0 + 4.2, "center");
  line(xs[3] + 2, T0 + 5.6, xs[4] + cols[4] - 2, T0 + 5.6, "#9fb3d1", 0.2);
  heads.forEach((h, i) => {
    const timed = i === 3 || i === 4;
    if (i === 5) { // two-line header
      fitted("INVIGILATOR", xs[i], T0, cols[i], HDR / 2 + 1, 700, 8.5, "#ffffff");
      fitted("SIGNATURE", xs[i], T0 + HDR / 2 - 1, cols[i], HDR / 2 + 1, 700, 8.5, "#ffffff");
    } else if (timed) fitted(h, xs[i], T0 + 6, cols[i], 6, 700, 8.5, "#ffffff");
    else fitted(h, xs[i], T0, cols[i], HDR, 700, 8.5, "#ffffff");
  });
  const rowH = Math.max(8, Math.min(11, 78 / Math.max(1, entries.length)));
  entries.forEach((e, r) => {
    const y = T0 + HDR + r * rowH;
    const vals = [String(r + 1).padStart(2, "0"), e.subject.toUpperCase(), fmtDate(e.date), range(e.startTime, e.endTime),
                  range(e.oralStartTime, e.oralEndTime), ""];
    vals.forEach((v, i) => {
      box(xs[i], y, cols[i], rowH, i === 0 ? TINT : null, DARK, 0.2);
      if (i === 1) {
        // subject: keep the full size and wrap long names onto a second line instead of shrinking
        setFont(SANS, 700, 10, INK);
        const lines = wrap(v, cols[i] - 3).slice(0, 2);
        if (lines.length === 1) fitted(v, xs[i], y, cols[i], rowH, 700, 10, INK);
        else lines.forEach((l, li) => fitted(l, xs[i], y + (li === 0 ? -2.1 : 2.1), cols[i], rowH, 700, 10, INK));
      } else fitted(v, xs[i], y, cols[i], rowH, 700, 9.5, INK);
    });
  });
  const tableEnd = T0 + HDR + entries.length * rowH;

  // instructions (left) and attestation (right)
  const IY = tableEnd + 4, IH = 56, ATT_W = 52;
  setFont(SANS, 700, 10, DARK); text("INSTRUCTIONS TO CANDIDATE", L, IY + 4);
  setFont(SERIF, 400, 8.2, INK);
  let ty = IY + 10;
  INSTRUCTIONS.forEach((t, i) => {
    text(String(i + 1).padStart(2, "0"), L + 1, ty);
    const lines = wrap(t, W - ATT_W - 12);
    lines.forEach((l, li) => text(l, L + 8, ty + li * 3.8));
    ty += lines.length * 3.8 + 1.6;
  });
  line(R - ATT_W, IY, R - ATT_W, IY + IH, DARK, 0.3);
  line(L, IY, R, IY, DARK, 0.3);
  setFont(SANS, 700, 10, DARK); text("- ATTESTATION", R - ATT_W + 4, IY + 5);
  setFont(SERIF, 700, 11, INK); text("Headmaster", R - ATT_W / 2 + 2, IY + IH - 10, "center");

  // note
  const NY = IY + IH + 6;
  setFont(SERIF, 400, 9, INK);
  const note = "Note: This is a computer generated / school issued document. No overwriting allowed. Corrections if any must be countersigned by Class Teacher.";
  wrap(note, W).forEach((l, i) => text(l, L, NY + i * 4.2));

  // class teacher signature
  const SY = PAGE_H - 16;
  line(L, SY, L + 55, SY, INK, 0.3);
  setFont(SANS, 700, 9, INK); text("CLASS TEACHER SIGN", L, SY + 4.5);
}

async function loadPhoto(s: HallTicketStudent, env: PdfEnv): Promise<HTMLImageElement | null> {
  if (!s.studentId) return null;
  const data = await env.photoData(s.studentId);
  return data ? env.loadImage(data.dataUrl) : null;
}

function sortedEntries(p: HallTicketParams): HallTicketEntry[] {
  return p.timetable.entries.slice().sort((a, b) => (a.date + (a.startTime || "")).localeCompare(b.date + (b.startTime || "")));
}

async function renderPage(s: HallTicketStudent, p: HallTicketParams, entries: HallTicketEntry[], assets: Assets, env: PdfEnv): Promise<HTMLCanvasElement> {
  const canvas = env.createCanvas(PAGE_W * PX_PER_MM, PAGE_H * PX_PER_MM) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawCard(ctx, s, await loadPhoto(s, env), p, entries, assets);
  return canvas;
}

// One admit card as a picture, for the on-screen preview (identical to what the PDF holds).
export async function renderHallTicketPreview(student: HallTicketStudent, p: HallTicketParams, env: PdfEnv = browserEnv): Promise<string> {
  const logoUrl = await env.logoDataUrl();
  const logo = logoUrl ? await env.loadImage(logoUrl) : null;
  const canvas = await renderPage(student, p, sortedEntries(p), { logo }, env);
  return env.jpeg(canvas, 0.92);
}

export async function generateHallTicketPDF(p: HallTicketParams): Promise<void> {
  if (p.students.length === 0) return;
  const { doc, fileName } = await buildHallTicketDoc(p);
  doc.save(fileName);
}

// One page per student; the server passes its own env and sends the bytes to the app.
export async function buildHallTicketDoc(p: HallTicketParams, env: PdfEnv = browserEnv) {
  const [{ jsPDF }, logoUrl] = await Promise.all([import("jspdf"), env.logoDataUrl()]);
  const logo = logoUrl ? await env.loadImage(logoUrl) : null;
  const entries = sortedEntries(p);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  for (let i = 0; i < p.students.length; i++) {
    if (i > 0) doc.addPage();
    const canvas = await renderPage(p.students[i], p, entries, { logo }, env);
    doc.addImage(env.jpeg(canvas, 0.92), "JPEG", 0, 0, PAGE_W, PAGE_H);
  }
  const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
  return { doc, fileName: `AdmitCard_${safe(p.timetable.examName)}_${safe(p.className)}_${safe(p.section)}.pdf` };
}
