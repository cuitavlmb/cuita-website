// Study Certificate, filled from a student's record and downloaded as an A4-portrait PDF.
//
// Drawn on a canvas the same way as the Drudikarana Patra, so the on-screen Preview and the
// PDF are exactly the same picture. The layout follows web/public/study-certificate.html.
import type { Student } from "@/context/SuperAdminDataContext";
import { DEFAULT_SCHOOL_INFO, SCHOOL_INFO } from "@/lib/feeReceiptPdf";
import { TRUST_NAME, formatDob } from "@/lib/drudikaranaPdf";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";

const PAGE_W = 210, PAGE_H = 297;
const PX_PER_MM = 8;
const MEDIUM = "English";

const SANS = `Arial, Helvetica, "Liberation Sans", sans-serif`;
const SERIF = `"Times New Roman", Times, "Liberation Serif", serif`;
const INK = "#1b1f27", NAVY = "#17335f", ACCENT = "#c8101e", MUTED = "#55607a";

// One piece of a line of the certificate: fixed wording, or a dotted blank.
// A blank is at least `min` mm wide and takes a share of the line's spare room in proportion to `grow`.
type Item = { text: string } | { fill: string; min: number; grow?: number; color?: string };

export async function renderStudyCertificateCanvas(s: Student, env: PdfEnv = browserEnv): Promise<HTMLCanvasElement> {
  const logoUrl = await env.logoDataUrl();
  const logo = logoUrl ? await env.loadImage(logoUrl) : null;
  const info = SCHOOL_INFO[s.school] || DEFAULT_SCHOOL_INFO;

  const canvas = env.createCanvas(PAGE_W * PX_PER_MM, PAGE_H * PX_PER_MM) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  const mm = (v: number) => v * PX_PER_MM;
  const setFont = (family: string, weight: number, pt: number, color: string) => {
    ctx.font = `${weight} ${pt * 0.3528 * PX_PER_MM}px ${family}`;
    ctx.fillStyle = color;
  };
  const text = (t: string, x: number, y: number, align: CanvasTextAlign = "left") => {
    ctx.textAlign = align;
    ctx.fillText(t, mm(x), mm(y));
  };
  const widthOf = (t: string) => ctx.measureText(t).width / PX_PER_MM;
  const dotted = (x0: number, x1: number, y: number) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = mm(0.3);
    ctx.setLineDash([mm(0.3), mm(0.6)]);
    ctx.beginPath();
    ctx.moveTo(mm(x0), mm(y));
    ctx.lineTo(mm(x1), mm(y));
    ctx.stroke();
    ctx.setLineDash([]);
  };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // ── Faint logo behind the text, and a double border ───────────────────────
  if (logo) {
    const size = 100;
    ctx.globalAlpha = 0.08;
    ctx.drawImage(logo, mm(PAGE_W / 2 - size / 2), mm(130 - size / 2), mm(size), mm(size));
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = mm(0.5);
  ctx.strokeRect(mm(7), mm(7), mm(PAGE_W - 14), mm(PAGE_H - 14));
  ctx.lineWidth = mm(0.2);
  ctx.strokeRect(mm(9.5), mm(9.5), mm(PAGE_W - 19), mm(PAGE_H - 19));

  // ── Letterhead box: name, address and phone of the school ─────────────────
  ctx.strokeStyle = INK;
  ctx.lineWidth = mm(0.3);
  ctx.strokeRect(mm(14), mm(14), mm(182), mm(36));
  if (logo) ctx.drawImage(logo, mm(18), mm(18), mm(28), mm(28));
  const cx = 121;
  setFont(SERIF, 700, 9, INK);
  text(TRUST_NAME, cx, 21.5, "center");
  setFont(SERIF, 700, 17, INK);
  text(info.schoolName, cx, 28.5, "center");
  setFont(SERIF, 700, 10.5, NAVY);
  text(info.orgName, cx, 34, "center");
  setFont(SERIF, 400, 8.5, INK);
  const addressLines: string[] = [];
  let current = "";
  for (const word of info.address.split(" ")) {
    const next = current ? `${current} ${word}` : word;
    if (widthOf(next) > 118 && current) { addressLines.push(current); current = word; }
    else current = next;
  }
  if (current) addressLines.push(current);
  let headY = 38.5;
  for (const line of [...addressLines, info.phone]) {
    text(line, cx, headY, "center");
    headY += 3.5;
  }

  // ── Date and SATS number, top right ───────────────────────────────────────
  const upper = (v: string | undefined) => (v ?? "").trim().toUpperCase();
  const now = env.now();
  const today = `${String(now.getDate()).padStart(2, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
  const metaRow = (label: string, value: string, y: number) => {
    setFont(SANS, 700, 11, INK);
    text(label, 163, y, "right");
    dotted(165, 196, y + 1.4);
    // A long number (SATS can be up to 20 digits) shrinks to stay inside its line
    let pt = 11;
    setFont(SANS, 700, pt, NAVY);
    while (pt > 6 && widthOf(value) > 29) { pt -= 0.25; setFont(SANS, 700, pt, NAVY); }
    text(value, 180.5, y, "center");
  };
  metaRow("Date :", today, 60);
  metaRow("SATS No. :", (s.satsNumber ?? "").trim(), 67);

  // ── Title ─────────────────────────────────────────────────────────────────
  setFont(SANS, 700, 24, INK);
  text("STUDY CERTIFICATE", PAGE_W / 2, 88, "center");
  const titleW = widthOf("STUDY CERTIFICATE");
  ctx.strokeStyle = INK;
  ctx.lineWidth = mm(0.55);
  ctx.beginPath();
  ctx.moveTo(mm(PAGE_W / 2 - titleW / 2 - 3), mm(90.8));
  ctx.lineTo(mm(PAGE_W / 2 + titleW / 2 + 3), mm(90.8));
  ctx.stroke();

  // ── The certificate sentence, in the school's printed lines ───────────────
  const g = (s.gender ?? "").trim().toLowerCase();
  const female = g.startsWith("f"), male = g.startsWith("m");
  const sonOf = female ? "D/o." : male ? "S/o." : "S/o./D/o.";
  const heShe = female ? "She" : male ? "He" : "He/She";
  const dob = formatDob(s.dob).display;
  const lines: Item[][] = [
    [{ text: "This is to Certify that Kum." }, { fill: upper(s.name), min: 40, color: ACCENT }],
    [{ text: sonOf }, { fill: upper(s.fatherName), min: 40 }, { text: "has" }],
    [{ text: "studied from" }, { fill: "", min: 22 }, { text: "standard to" }, { fill: "", min: 22 }, { text: "standard" }],
    [{ text: "in our school in" }, { fill: MEDIUM, min: 28 }, { text: "Medium and passed" }, { fill: "", min: 22 }, { text: "Standard during" }],
    [{ fill: "", min: 22 }, { text: "to" }, { fill: "", min: 22 }, { text: `academic years. ${heShe} belongs to` }],
    [{ fill: upper(s.caste), min: 24 }, { text: "Caste and the Mother Tongue of the candidate is" }, { fill: "", min: 24, grow: 1.6 }],
    [{ text: "and Date of Birth is" }, { fill: dob, min: 28 }, { text: "and Place of Birth is" }, { fill: "", min: 28, grow: 2.2 }],
    [{ text: "as per the Admission Register of the school." }],
  ];

  const LEFT = 20, RIGHT = 190, GAP = 2.4, BODY_PT = 12.5, LINE_H = 8.6, FIRST_Y = 106;
  const lineW = RIGHT - LEFT;
  let y = FIRST_Y;
  for (const items of lines) {
    // Every blank stretches so the line runs to the right margin. A long value first shrinks its type to fit.
    let pt = BODY_PT;
    const measure = () => {
      setFont(SANS, 400, BODY_PT, INK);
      const fixed = items.reduce((sum, it) => sum + ("text" in it ? widthOf(it.text) : 0), 0) + GAP * (items.length - 1);
      setFont(SANS, 700, pt, INK);
      const mins = items.map(it => ("fill" in it ? Math.max(it.min, widthOf(it.fill) + 4) : 0));
      return { fixed, mins, total: fixed + mins.reduce((a, b) => a + b, 0) };
    };
    let m = measure();
    while (m.total > lineW && pt > 7) { pt -= 0.25; m = measure(); }

    const weights = items.map(it => ("fill" in it ? it.grow ?? 1 : 0));
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const extra = Math.max(0, lineW - m.total);
    // If the line still doesn't fit at the smallest type, the blanks share what is left and values are cut with "..."
    const squeeze = m.total > lineW ? (lineW - m.fixed) / Math.max(1, m.mins.reduce((a, b) => a + b, 0)) : 1;

    let x = LEFT;
    items.forEach((it, i) => {
      if ("text" in it) {
        setFont(SANS, 400, BODY_PT, INK);
        text(it.text, x, y);
        x += widthOf(it.text) + GAP;
        return;
      }
      const w = m.mins[i] * squeeze + (weightSum ? extra * weights[i] / weightSum : 0);
      dotted(x, x + w, y + 1.5);
      setFont(SANS, 700, pt, it.color ?? NAVY);
      let value = it.fill;
      if (widthOf(value) > w - 2) {
        while (value.length > 1 && widthOf(`${value}...`) > w - 2) value = value.slice(0, -1);
        value = `${value.trimEnd()}...`;
      }
      text(value, x + w / 2, y, "center");
      x += w + GAP;
    });
    y += LINE_H;
  }

  setFont(SANS, 400, BODY_PT, INK);
  const closingY = y + 4;
  text("The above details are true and correct to the best of my knowledge.", LEFT + 10, closingY);

  // ── Seal and head master's signature ──────────────────────────────────────
  const y0 = closingY + 12;
  ctx.strokeStyle = MUTED;
  ctx.lineWidth = mm(0.25);
  ctx.setLineDash([mm(1), mm(0.8)]);
  ctx.beginPath();
  ctx.ellipse(mm(52), mm(y0 + 14), mm(20), mm(13.5), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  setFont(SANS, 400, 8.5, MUTED);
  text("School", 52, y0 + 13.2, "center");
  text("Seal", 52, y0 + 16.8, "center");

  setFont(SANS, 400, 10, INK);
  text("Signature of", 150, y0 + 20, "center");
  text("Head Master", 150, y0 + 25, "center");
  const nameLabel = "(Name in Block letters.";
  text(nameLabel, 108, y0 + 36);
  dotted(108 + widthOf(nameLabel) + 1.5, 181, y0 + 37.4);
  text(")", 183, y0 + 36);

  return canvas;
}

export async function buildStudyCertificateDoc(s: Student, env: PdfEnv = browserEnv) {
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), renderStudyCertificateCanvas(s, env)]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.addImage(env.jpeg(canvas, 0.92), "JPEG", 0, 0, PAGE_W, PAGE_H);
  const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
  const parts = ["StudyCertificate", safe(s.admissionNumber ?? ""), safe(s.name ?? "")].filter(Boolean);
  return { doc, fileName: `${parts.join("_")}.pdf` };
}

export async function generateStudyCertificatePDF(s: Student): Promise<void> {
  const { doc, fileName } = await buildStudyCertificateDoc(s);
  doc.save(fileName);
}
