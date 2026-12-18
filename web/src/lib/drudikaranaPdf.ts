// Drudikarana Patra (school verification certificate), filled from a student's
// record and downloaded as an A5-landscape PDF.
//
// jsPDF can't shape Kannada (conjunct letters break), so the page is drawn on a
// canvas, where the browser shapes it correctly, and placed in the PDF as an image.
// The font is bundled so every device renders the same wording.
import type { Student } from "@/context/SuperAdminDataContext";
import {
  DEFAULT_SCHOOL_INFO, SCHOOL_INFO,
  threeDigitsToWords, twoDigitsToWords,
} from "@/lib/feeReceiptPdf";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";
import { SCHOOL } from "@/config/school.config";

export const TRUST_NAME = SCHOOL.trustName;
const PLACE = SCHOOL.place;
// Used when a student's record has no taluk or district of its own.
const DEFAULT_TALUK = SCHOOL.taluk;
const DEFAULT_DISTRICT = SCHOOL.district;

const PAGE_W = 210, PAGE_H = 148;
const PX_PER_MM = 10;
const LEFT = 10, RIGHT = 200;

const KANNADA_FAMILY = "Certificate Kannada";
const KANNADA = `"${KANNADA_FAMILY}", "Nirmala UI", Tunga, "Noto Sans Kannada", sans-serif`;
const SERIF = `"Times New Roman", Times, "Liberation Serif", serif`;
const INK = "#1b1f27", BRAND = "#17335f", ACCENT = "#c8101e", MUTED = "#55607a";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// "2018-06-09" → { display: "09-06-2018", words: "Nine June Two Thousand Eighteen" }.
export function formatDob(dob: string | undefined): { display: string; words: string } {
  const raw = (dob ?? "").split("T")[0].trim();
  const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return { display: raw, words: "" };
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return { display: raw, words: "" };
  const thousands = Math.floor(year / 1000), rest = year % 1000;
  const yearWords = [thousands ? `${threeDigitsToWords(thousands)} Thousand` : "", threeDigitsToWords(rest)].filter(Boolean).join(" ");
  return {
    display: `${String(day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}`,
    words: `${twoDigitsToWords(day)} ${MONTHS[month - 1]} ${yearWords}`,
  };
}

async function loadKannadaFont(): Promise<void> {
  // A failed font load falls back to any Kannada font the device already has.
  await Promise.all(["600", "700"].map(async weight => {
    try {
      const face = new FontFace(KANNADA_FAMILY, `url(/fonts/noto-sans-kannada-${weight}.woff2)`, { weight });
      document.fonts.add(await face.load());
    } catch { /* see above */ }
  }));
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

type Piece =
  | { label: string }
  | { value: string; width?: number; color?: string; underline?: boolean; align?: "left" | "center" };

// Draws the certificate onto a canvas without touching jsPDF — shared by the
// PDF download path and the on-screen Preview, which only needs the image.
export async function renderDrudikaranaCanvas(s: Student, env: PdfEnv = browserEnv): Promise<HTMLCanvasElement> {
  const [logoUrl, photo] = await Promise.all([
    env.logoDataUrl(), env.photoData(s.studentId), env.loadKannadaFont(),
  ]);
  const logo = logoUrl ? await env.loadImage(logoUrl) : null;
  const photoImg = photo ? await env.loadImage(photo.dataUrl) : null;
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

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (logo) {
    const size = 62;
    ctx.globalAlpha = 0.1;
    ctx.drawImage(logo, mm(PAGE_W / 2 - size / 2), mm(85 - size / 2), mm(size), mm(size));
    ctx.globalAlpha = 1;
  }

  // ── Double border ─────────────────────────────────────────────────────────
  ctx.strokeStyle = INK;
  ctx.lineWidth = mm(0.25);
  ctx.strokeRect(mm(3.5), mm(3.5), mm(PAGE_W - 7), mm(PAGE_H - 7));
  ctx.strokeRect(mm(4.2), mm(4.2), mm(PAGE_W - 8.4), mm(PAGE_H - 8.4));

  // ── Letterhead ────────────────────────────────────────────────────────────
  if (logo) ctx.drawImage(logo, mm(LEFT), mm(7), mm(22), mm(22));

  const photoX = RIGHT - 22, photoY = 6.5, photoW = 22, photoH = 26;
  if (photoImg) {
    // Crop to fill the box without stretching the face.
    const scale = Math.max(photoW / photoImg.naturalWidth, photoH / photoImg.naturalHeight);
    const srcW = photoW / scale, srcH = photoH / scale;
    ctx.drawImage(photoImg, (photoImg.naturalWidth - srcW) / 2, (photoImg.naturalHeight - srcH) / 2, srcW, srcH,
      mm(photoX), mm(photoY), mm(photoW), mm(photoH));
  } else {
    ctx.strokeStyle = MUTED;
    ctx.setLineDash([mm(0.8), mm(0.6)]);
    ctx.strokeRect(mm(photoX), mm(photoY), mm(photoW), mm(photoH));
    ctx.setLineDash([]);
    setFont(KANNADA, 600, 8, MUTED);
    text("ಭಾವಚಿತ್ರ", photoX + photoW / 2, photoY + photoH / 2 + 1, "center");
  }

  const cx = PAGE_W / 2;
  setFont(SERIF, 700, 9.5, INK);
  text(TRUST_NAME, cx, 10, "center");
  setFont(SERIF, 700, 16, INK);
  text(info.schoolName, cx, 16, "center");
  setFont(SERIF, 700, 10.5, INK);
  text(info.orgName, cx, 21, "center");

  // Wrap the address so it never runs into the logo or photo box.
  setFont(SERIF, 400, 8.5, INK);
  const addressLines: string[] = [];
  let current = "";
  for (const word of info.address.split(" ")) {
    const next = current ? `${current} ${word}` : word;
    if (widthOf(next) > 128 && current) { addressLines.push(current); current = word; }
    else current = next;
  }
  if (current) addressLines.push(current);
  let headY = 25;
  for (const line of [...addressLines, info.phone]) {
    text(line, cx, headY, "center");
    headY += 3.4;
  }

  setFont(KANNADA, 700, 16, INK);
  text("ಶಾಲಾ ದೃಢೀಕರಣ ಪತ್ರ", cx, 41, "center");

  // ── Certificate lines ─────────────────────────────────────────────────────
  // Labels keep their natural width; values without a fixed width share what's left.
  const LABEL_PT = 11, VALUE_PT = 11, GAP = 1.2;
  const drawLine = (y: number, pieces: Piece[]) => {
    setFont(KANNADA, 600, LABEL_PT, INK);
    const fixed = pieces.reduce((sum, p) => sum + ("label" in p ? widthOf(p.label) : p.width ?? 0), 0);
    const flexCount = pieces.filter(p => "value" in p && p.width === undefined).length;
    const free = RIGHT - LEFT - fixed - GAP * (pieces.length - 1);
    let x = LEFT;
    for (const p of pieces) {
      if ("label" in p) {
        setFont(KANNADA, 600, LABEL_PT, INK);
        text(p.label, x, y);
        x += widthOf(p.label) + GAP;
        continue;
      }
      const w = p.width ?? free / Math.max(1, flexCount);
      if (p.underline !== false) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = mm(0.28);
        ctx.setLineDash([mm(0.3), mm(0.55)]);
        ctx.beginPath();
        ctx.moveTo(mm(x), mm(y + 1.2));
        ctx.lineTo(mm(x + w), mm(y + 1.2));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Long values shrink, then cut, so they stay on their own line.
      let pt = VALUE_PT;
      setFont(SERIF, 700, pt, p.color ?? BRAND);
      while (pt > 6.5 && widthOf(p.value) > w - 1) { pt -= 0.25; setFont(SERIF, 700, pt, p.color ?? BRAND); }
      let value = p.value;
      if (widthOf(value) > w - 1) {
        while (value.length > 1 && widthOf(`${value}...`) > w - 1) value = value.slice(0, -1);
        value = `${value.trimEnd()}...`;
      }
      if (p.align === "left") text(value, x + 1, y);
      else text(value, x + w / 2, y, "center");
      x += w + GAP;
    }
  };

  const upper = (v: string | undefined) => (v ?? "").trim().toUpperCase();
  const dob = formatDob(s.dob);
  const today = env.now();
  const issued = `${String(today.getDate()).padStart(2, "0")}-${String(today.getMonth() + 1).padStart(2, "0")}-${today.getFullYear()}`;

  const lineY = (i: number) => 49.5 + i * 9.05;
  drawLine(lineY(0), [{ label: "ಚಿ : ಕುಮಾರ/ಕುಮಾರಿ" }, { value: upper(s.name) }, { label: "ಇವರ" }]);
  drawLine(lineY(1), [{ label: "ತಂದೆ" }, { value: upper(s.fatherName) }, { label: "ತಾಯಿ" }, { value: upper(s.motherName) }]);
  drawLine(lineY(2), [{ label: "ಇವರು" }, { value: upper(s.village) }]);
  drawLine(lineY(3), [{ value: upper(s.taluk) || upper(DEFAULT_TALUK) }, { label: "ತಾಲ್ಲೂಕು," }, { value: upper(s.city) || upper(DEFAULT_DISTRICT) }, { label: "ಜಿಲ್ಲೆ" }]);
  setFont(KANNADA, 600, LABEL_PT, INK);
  text("ಇವರು ಈ ಶಾಲೆಯಲ್ಲಿ ವ್ಯಾಸಂಗ ಮಾಡುತ್ತಿದ್ದು / ಮಾಡಿದ್ದು ಶಾಲಾ ದಾಖಲಾತಿಯಲ್ಲಿ", RIGHT, lineY(4), "right");
  drawLine(lineY(5), [
    { label: "ಇವರ ಹುಟ್ಟಿದ ದಿನಾಂಕ" }, { value: dob.display, width: 24 },
    { label: "(ಅಕ್ಷರದಲ್ಲಿ" }, { value: dob.words }, { label: ")" },
  ]);
  drawLine(lineY(6), [{ label: "ಮತ್ತು ಜಾತಿ" }, { value: upper(s.caste) }, { label: "ಎಂದು" }]);
  drawLine(lineY(7), [
    { label: "ನಮೂದಾಗಿರುತ್ತದೆ. ದಾಖಲಾತಿ ನಂ." }, { value: (s.admissionNumber ?? "").trim(), color: ACCENT }, { label: "ಆಗಿದೆ" },
  ]);
  drawLine(lineY(8), [{ label: "ಎಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ. ( SATS :" }, { value: (s.satsNumber ?? "").trim(), width: 36 }, { label: ")." }]);
  drawLine(lineY(9), [{ label: "ಸ್ಥಳ :" }, { value: PLACE, width: 60, underline: false, align: "left" }]);
  drawLine(lineY(10), [{ label: "ದಿನಾಂಕ :" }, { value: issued, width: 60, underline: false, align: "left" }]);
  setFont(KANNADA, 600, LABEL_PT, INK);
  text("ಪ್ರಾಂಶುಪಾಲರ ಸಹಿ", RIGHT, lineY(10), "right");

  return canvas;
}

export async function buildDrudikaranaDoc(s: Student, env: PdfEnv = browserEnv) {
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), renderDrudikaranaCanvas(s, env)]);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a5" });
  doc.addImage(env.jpeg(canvas, 0.92), "JPEG", 0, 0, PAGE_W, PAGE_H);
  const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
  const parts = ["Drudikarana", safe(s.admissionNumber ?? ""), safe(s.name ?? "")].filter(Boolean);
  return { doc, fileName: `${parts.join("_")}.pdf` };
}

export async function generateDrudikaranaPDF(s: Student): Promise<void> {
  const { doc, fileName } = await buildDrudikaranaDoc(s);
  doc.save(fileName);
}
