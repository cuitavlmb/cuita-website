// Report cards (one semester, or the whole year), drawn on a canvas and placed into an A4-portrait PDF.
//
// Drawn on a canvas the same way as the Study Certificate, so the on-screen Preview and the PDF are exactly
// the same picture. The look follows web/public/report-card-single-sem.html and report-card-portrait.html.
import type { Student } from "@/context/SuperAdminDataContext";
import { SCHOOL, SCHOOL_PHONE_PHO } from "@/config/school.config";
import { formatStudentAddress } from "@/lib/feeReceiptPdf";
import { formatDob } from "@/lib/drudikaranaPdf";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";
import { reportCardTitle, ANNUAL_BOX_TITLE, type ReportCardData, type SemesterBlock } from "@/lib/reportCardData";

const PAGE_W = 210, PAGE_H = 297;
const PX_PER_MM = 8;
const BUILDING_PATH = "/images/school-building.jpg";

const SERIF = `Cambria, Georgia, "Times New Roman", "Liberation Serif", serif`;
const INK = "#1b1f27", NAVY = "#1f3a5f", ACCENT = "#c0392b", MUTED = "#55607a", DOT = "#8a8f99";
const OLIVE = "#8fa35c", OLIVE_DARK = "#4f6b2f", OLIVE_TINT = "#dfe6c8";
const MAROON = "#7c2d4e", MAROON_TINT = "#f3dfe6";
const ORANGE = "#c8682c", ORANGE_TINT = "#fbe7d6";

export interface ReportCardAssets {
  logo: HTMLImageElement | null;
  building: HTMLImageElement | null;
}

// The logo and building photo are the same on every card, so a class download loads them once.
export async function loadReportCardAssets(env: PdfEnv = browserEnv): Promise<ReportCardAssets> {
  const logoUrl = await env.logoDataUrl();
  const [logo, building] = await Promise.all([logoUrl ? env.loadImage(logoUrl) : null, env.buildingImage()]);
  return { logo, building };
}

const SCALE_PERCENT: [string, string][] = [["90-100", "A+"], ["70-89", "A"], ["50-69", "B+"], ["30-49", "B"], ["0-29", "C"]];
// FA papers are out of 25 (config/school.config.ts TWENTY_FIVE_SCALE)
const SCALE_TWENTY_FIVE: [string, string][] = [["23-25", "A+"], ["20-22", "A"], ["17-19", "B+"], ["14-16", "B"], ["11-13", "C+"], ["0-10", "C"]];

export async function renderReportCardCanvas(d: ReportCardData, assets?: ReportCardAssets, env: PdfEnv = browserEnv): Promise<HTMLCanvasElement> {
  const { logo, building } = assets ?? await loadReportCardAssets(env);
  const photoData = await env.photoData(d.student.studentId);
  const photo = photoData ? await env.loadImage(photoData.dataUrl) : null;

  const canvas = env.createCanvas(PAGE_W * PX_PER_MM, PAGE_H * PX_PER_MM) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  const mm = (v: number) => v * PX_PER_MM;
  const setFont = (weight: number, pt: number, color: string, italic = false) => {
    ctx.font = `${italic ? "italic " : ""}${weight} ${pt * 0.3528 * PX_PER_MM}px ${SERIF}`;
    ctx.fillStyle = color;
  };
  const widthOf = (t: string) => ctx.measureText(t).width / PX_PER_MM;
  const text = (t: string, x: number, y: number, align: CanvasTextAlign = "left") => {
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(t, mm(x), mm(y));
  };
  // Text centred vertically in a box, shrunk until it fits the width
  const fitted = (t: string, x: number, y: number, w: number, h: number, weight: number, pt: number, color: string,
                  align: CanvasTextAlign = "center", pad = 0.8) => {
    if (!t) return;
    let size = pt;
    setFont(weight, size, color);
    while (size > 5 && widthOf(t) > w - pad * 2) { size -= 0.25; setFont(weight, size, color); }
    const base = y + h / 2 + size * 0.3528 * 0.34;
    const tx = align === "center" ? x + w / 2 : align === "left" ? x + pad : x + w - pad;
    text(t, tx, base, align);
  };
  const fillBox = (x: number, y: number, w: number, h: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(mm(x), mm(y), mm(w), mm(h));
  };
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, lw: number, dash?: number[]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = mm(lw);
    ctx.setLineDash(dash ? dash.map(mm) : []);
    ctx.beginPath();
    ctx.moveTo(mm(x0), mm(y0));
    ctx.lineTo(mm(x1), mm(y1));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const rect = (x: number, y: number, w: number, h: number, color: string, lw: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = mm(lw);
    ctx.setLineDash([]);
    ctx.strokeRect(mm(x), mm(y), mm(w), mm(h));
  };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const annual = d.kind === "annual";   // single-term sheet plus the final-result box
  const L = 11, R = 199, W = R - L;

  // ── Frame ─────────────────────────────────────────────────────────────────
  rect(6.5, 6.5, PAGE_W - 13, PAGE_H - 13, NAVY, 0.55);

  // ── Letterhead ────────────────────────────────────────────────────────────
  if (logo) ctx.drawImage(logo, mm(14), mm(9.5), mm(24), mm(24));
  setFont(700, 8.5, ORANGE);
  text(SCHOOL.affiliation, 105, 14.5, "center");
  setFont(700, 18, NAVY);
  text(SCHOOL.letterheadName, 105, 22, "center");
  setFont(700, 11.5, NAVY);
  text(SCHOOL.orgLine.split(" / ").pop() ?? SCHOOL.orgLine, 105, 27.6, "center");
  setFont(400, 8.5, INK);
  text(`${SCHOOL.shortAddress}   ${SCHOOL_PHONE_PHO}`, 105, 32.2, "center");

  // ── Title band ────────────────────────────────────────────────────────────
  fillBox(L, 36.5, W, 7.4, OLIVE);
  rect(L, 36.5, W, 7.4, OLIVE_DARK, 0.25);
  line(L, 43.9, R, 43.9, ORANGE, 0.6);
  setFont(700, 16, "#26331a");
  text(reportCardTitle(d.kind, d.academicYear), 105, 42.1, "center");

  // ── Student details ───────────────────────────────────────────────────────
  const s: Student = d.student;
  const upper = (v: string | undefined) => (v ?? "").trim().toUpperCase();
  const roll = (s.rollNo ?? "").trim();   // the roll number only (no admission number on the card)
  const dobText = s.dob ? formatDob(s.dob).display : "";
  const phone = (s.fatherPhone || s.motherPhone || "").trim();
  const address = formatStudentAddress(s);
  const FIELDS_R = R - 27 - 4;           // the photo takes the right-hand 27 mm
  const colW = (FIELDS_R - L - 6) / 2;
  const field = (label: string, value: string, x: number, y: number, w: number, color = INK) => {
    setFont(700, 9, INK);
    text(label, x, y);
    const vx = x + widthOf(label) + 2;
    line(vx, y + 0.9, x + w, y + 0.9, DOT, 0.25, [0.3, 0.5]);
    fitted(value, vx, y - 4.4, x + w - vx, 5.6, 700, 10, color, "left", 1);
  };
  let fy = 51.8;
  field("STUDENT NAME:", upper(s.name), L, fy, FIELDS_R - L, ACCENT);
  fy += 6.6;
  field("FATHER NAME:", upper(s.fatherName), L, fy, colW);
  field("MOTHER NAME:", upper(s.motherName), L + colW + 6, fy, colW);
  fy += 6.6;
  field("CLASS/SECTION:", d.className, L, fy, colW);
  field("ROLL NO:", roll, L + colW + 6, fy, colW, ACCENT);
  fy += 6.6;
  field("DATE OF BIRTH:", dobText, L, fy, colW);
  field("PHONE NO:", phone, L + colW + 6, fy, colW);
  fy += 6.6;
  field("ADDRESS:", address, L, fy, FIELDS_R - L);

  const PX = R - 27, PY = 47.5, PW = 27, PH = 32;
  if (photo) {
    // cover-fit the photo into its box
    const k = Math.max(PW / photo.width, PH / photo.height);
    const sw = PW / k, sh = PH / k;
    ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, mm(PX), mm(PY), mm(PW), mm(PH));
    rect(PX, PY, PW, PH, INK, 0.45);
  } else {
    ctx.strokeStyle = MUTED;
    ctx.lineWidth = mm(0.25);
    ctx.setLineDash([mm(1), mm(0.8)]);
    ctx.strokeRect(mm(PX), mm(PY), mm(PW), mm(PH));
    ctx.setLineDash([]);
    setFont(400, 8, MUTED);
    text("Student Photo", PX + PW / 2, PY + PH / 2 + 1, "center");
  }

  // ── Marks table ───────────────────────────────────────────────────────────
  const T0 = 82.5;
  const HDR = [5, 5, 4.6, 4.4];
  const HDR_H = HDR.reduce((a, b) => a + b, 0);
  const nRows = d.semesters[0].rows.length;
  const PB_H = 9 * 4.9;
  const SIGN_LINE = 275, LOWER_END = 264, LOWER_TARGET = annual ? 36 : 32;
  const maxTableEnd = LOWER_END - LOWER_TARGET - 2.5 - PB_H - 2.5 - 2.5;
  const rowH = Math.max(4.2, Math.min(8.6, (maxTableEnd - T0 - HDR_H) / (nRows + 3)));
  const tableEnd = T0 + HDR_H + rowH * (nRows + 3);

  const subjW = 54.5;
  const nSem = d.semesters.length;
  const subColW = (W - subjW) / (8 * nSem);
  const BODY_PT = 10;
  const CELL = (x: number, y: number, w: number, h: number, fill: string | null) => {
    if (fill) fillBox(x, y, w, h, fill);
    rect(x, y, w, h, OLIVE_DARK, 0.2);
  };

  // subject heading spans the four header rows
  CELL(L, T0, subjW, HDR_H, OLIVE_TINT);
  fitted("SUBJECTS", L, T0, subjW, HDR_H, 700, 9.5, INK);

  const groupLabels = ["Marks", "Grade"];
  d.semesters.forEach((sem: SemesterBlock, si: number) => {
    const x0 = L + subjW + si * 8 * subColW;
    let y = T0;
    // band
    CELL(x0, y, 8 * subColW, HDR[0], OLIVE_DARK);
    fitted(sem.title, x0, y, 8 * subColW, HDR[0], 700, 9.5, "#ffffff");
    y += HDR[0];
    for (let g = 0; g < 4; g++) {
      const gx = x0 + g * 2 * subColW;
      CELL(gx, y, 2 * subColW, HDR[1], OLIVE_TINT);
      fitted(g < 3 ? sem.exams[g] : "TOTAL", gx, y, 2 * subColW, HDR[1], 700, 9, INK);
      CELL(gx, y + HDR[1], 2 * subColW, HDR[2], null);
      const note = g < 3 ? `Exam conducted for ${sem.max[g]} marks` : "100%";
      fitted(note, gx, y + HDR[1], 2 * subColW, HDR[2], 700, 7.5, INK);
      for (let c = 0; c < 2; c++) {
        const cx = gx + c * subColW;
        CELL(cx, y + HDR[1] + HDR[2], subColW, HDR[3], OLIVE_TINT);
        fitted(c === 0 && g < 3 ? "Marks scored" : groupLabels[c], cx, y + HDR[1] + HDR[2], subColW, HDR[3], 700, 7, INK);
      }
    }
    // subject rows
    let ry = T0 + HDR_H;
    sem.rows.forEach(row => {
      for (let g = 0; g < 4; g++) {
        const vals = g < 3
          ? [row.exams[g].absent ? "Ab" : row.exams[g].marks == null ? "" : String(row.exams[g].marks), row.exams[g].absent ? "" : row.exams[g].grade]
          : [row.total == null ? "" : String(Math.round(row.total * 10) / 10), row.totalGrade];
        for (let c = 0; c < 2; c++) {
          const cx = x0 + g * 2 * subColW + c * subColW;
          CELL(cx, ry, subColW, rowH, null);
          fitted(vals[c], cx, ry, subColW, rowH, 700, BODY_PT, INK);
        }
      }
      ry += rowH;
    });
    // summary rows
    const rowsOf: ((c: SemesterBlock["summary"][number]) => string)[] = [
      c => c.scored == null ? "" : `${Math.round(c.scored * 10) / 10}/${c.max}`,
      c => c.pct,
      c => c.grade,
    ];
    rowsOf.forEach(fn => {
      for (let g = 0; g < 4; g++) {
        const gx = x0 + g * 2 * subColW;
        CELL(gx, ry, 2 * subColW, rowH, null);
        fitted(fn(sem.summary[g]), gx, ry, 2 * subColW, rowH, 700, BODY_PT, INK);
      }
      ry += rowH;
    });
    // heavier divider before a second semester
    if (si > 0) line(x0, T0, x0, tableEnd, OLIVE_DARK, 0.5);
  });

  // subject names and summary labels (left column)
  let ly = T0 + HDR_H;
  d.semesters[0].rows.forEach(row => {
    CELL(L, ly, subjW, rowH, OLIVE_TINT);
    fitted(row.name, L, ly, subjW, rowH, 700, BODY_PT, INK, "left", 1.2);
    ly += rowH;
  });
  ["TOTAL", "PERCENTAGE", "GRADE"].forEach(label => {
    CELL(L, ly, subjW, rowH, OLIVE_TINT);
    fitted(label, L, ly, subjW, rowH, 700, 8.5, INK, "right", 1.5);
    ly += rowH;
  });

  // ── Co-scholastic grades and the two grade scales ─────────────────────────
  const PB_Y = tableEnd + 2.5;
  const SC_W = 38, GAP = 3;
  const PB_W = W - 2 * SC_W - 2 * GAP;
  const GR_W = 22;
  const pbRow = 4.9;
  fillBox(L, PB_Y, PB_W, pbRow, MAROON);
  rect(L, PB_Y, PB_W, pbRow, MAROON, 0.2);
  fitted("CO-SCHOLASTIC AREAS (PART-B)", L, PB_Y, PB_W, pbRow, 700, 8.5, "#ffffff");
  [["ACTIVITY", PB_W - GR_W], ["GRADE", GR_W]].forEach(([label, w], i) => {
    const x = i === 0 ? L : L + PB_W - GR_W;
    CELL(x, PB_Y + pbRow, w as number, pbRow, MAROON_TINT);
    rect(x, PB_Y + pbRow, w as number, pbRow, MAROON, 0.2);
    fitted(label as string, x, PB_Y + pbRow, w as number, pbRow, 700, 8, INK);
  });
  d.partB.forEach((p, i) => {
    const y = PB_Y + pbRow * (2 + i);
    fillBox(L, y, PB_W - GR_W, pbRow, MAROON_TINT);
    rect(L, y, PB_W - GR_W, pbRow, MAROON, 0.2);
    fitted(p.label, L, y, PB_W - GR_W, pbRow, 600, 8, INK, "left", 1.5);
    rect(L + PB_W - GR_W, y, GR_W, pbRow, MAROON, 0.2);
    fitted(p.grade, L + PB_W - GR_W, y, GR_W, pbRow, 700, 8.5, INK);
  });

  const scale = (x: number, data: [string, string][]) => {
    const rh = PB_H / (2 + data.length);   // title + headings + one row per grade, always the full height of Part B
    fillBox(x, PB_Y, SC_W, rh, ORANGE);
    rect(x, PB_Y, SC_W, rh, ORANGE, 0.2);
    fitted("Scholastic Grades", x, PB_Y, SC_W, rh, 700, 8, "#ffffff");
    ["Marks range", "Grade"].forEach((label, i) => {
      const cx = x + i * SC_W / 2;
      fillBox(cx, PB_Y + rh, SC_W / 2, rh, ORANGE_TINT);
      rect(cx, PB_Y + rh, SC_W / 2, rh, ORANGE, 0.2);
      fitted(label, cx, PB_Y + rh, SC_W / 2, rh, 700, 7.5, INK);
    });
    data.forEach(([range, grade], r) => {
      const y = PB_Y + rh * (2 + r);
      [range, grade].forEach((v, i) => {
        const cx = x + i * SC_W / 2;
        rect(cx, y, SC_W / 2, rh, ORANGE, 0.2);
        fitted(v, cx, y, SC_W / 2, rh, 600, 8, INK);
      });
    });
  };
  scale(L + PB_W + GAP, SCALE_PERCENT);
  scale(L + PB_W + GAP + SC_W + GAP, SCALE_TWENTY_FIVE);

  // ── School building photo, attendance and promotion ───────────────────────
  const LOW_Y = PB_Y + PB_H + 2.5;
  const LOW_H = LOWER_END - LOW_Y;
  const SIDE_W = annual ? 84 : 46, BLD_W = W - SIDE_W - GAP;
  drawBuilding(ctx, building, logo, L, LOW_Y, BLD_W, LOW_H, env);

  const promo = (label: string, value: string, y: number, h: number) => {
    const x = R - SIDE_W;
    fillBox(x, y, SIDE_W, h, MAROON_TINT);
    fillBox(x, y, SIDE_W, 5.6, MAROON);
    rect(x, y, SIDE_W, h, MAROON, 0.5);
    fitted(label, x, y, SIDE_W, 5.6, 700, 8.5, "#ffffff");
    const by = y + 5.6;
    fitted(value, x + 3, by, SIDE_W - 6, h - 5.6, 700, 15, ACCENT);
  };
  if (annual && d.finalResult) {
    // Final result: current (SA-2) + previous (SA-1) = grand total, percentage, promotion
    const fr = d.finalResult, x = R - SIDE_W;
    const num = (v: number | null, max: number) => v == null ? "" : `${Math.round(v * 10) / 10}/${max}`;
    const rows: [string, string][] = [
      ["Current Exam total (SA-2)", num(fr.currentTotal, fr.currentMax)],
      ["Previous Exam total (SA-1)", num(fr.previousTotal, fr.previousMax)],
      ["Grand Total", num(fr.grandTotal, fr.grandMax)],
      ["Percentage", fr.percentage ? `${fr.percentage}%` : ""],
    ];
    const th = 5.2, rh = (LOW_H - th - 7) / rows.length, labW = SIDE_W * 0.58;
    fillBox(x, LOW_Y, SIDE_W, th, MAROON);
    fitted(ANNUAL_BOX_TITLE, x, LOW_Y, SIDE_W, th, 700, 8, "#ffffff");
    rows.forEach(([label, value], i) => {
      const y = LOW_Y + th + i * rh;
      fillBox(x, y, labW, rh, MAROON_TINT);
      rect(x, y, labW, rh, MAROON, 0.2);
      rect(x + labW, y, SIDE_W - labW, rh, MAROON, 0.2);
      fitted(label, x, y, labW, rh, 700, 8.5, INK, "left", 1.5);
      fitted(value, x + labW, y, SIDE_W - labW, rh, 700, 10, ACCENT);
    });
    const py = LOW_Y + th + rows.length * rh;
    fillBox(x, py, SIDE_W, 7, MAROON_TINT);
    rect(x, py, SIDE_W, 7, MAROON, 0.2);
    fitted(`PROMOTED TO CLASS: ${d.promoted}`, x, py, SIDE_W, 7, 700, 9.5, ACCENT);
    rect(x, LOW_Y, SIDE_W, LOW_H, MAROON, 0.5);
  } else {
    promo("ATTENDANCE %", d.attendance, LOW_Y + LOW_H / 2 - 14, 28);
  }

  // ── Signatures and closing line ───────────────────────────────────────────
  const sigGap = 8, sigW = (W - 2 * sigGap) / 3;
  ["CLASS TEACHER", "PARENT'S SIGNATURE", "HEAD MASTER"].forEach((label, i) => {
    const x = L + i * (sigW + sigGap);
    line(x + 3, SIGN_LINE, x + sigW - 3, SIGN_LINE, INK, 0.3);
    setFont(700, 8.5, INK);
    text(label, x + sigW / 2, SIGN_LINE + 4.2, "center");
  });
  setFont(700, 10, INK);
  text("“Believe In Yourself and All That You Are Congratulations and Best Wishes!”", 105, 286, "center");

  return canvas;
}

// The photo's edges are faded into the page inside the picture itself (opaque result), so every PDF viewer
// shows the same thing. Without the photo, the faint school logo fills the space.
function drawBuilding(ctx: CanvasRenderingContext2D, building: HTMLImageElement | null, logo: HTMLImageElement | null,
                      x: number, y: number, w: number, h: number, env: PdfEnv) {
  const px = (v: number) => v * PX_PER_MM;
  const tmp = env.createCanvas(Math.round(px(w)), Math.round(px(h))) as HTMLCanvasElement;
  const t = tmp.getContext("2d");
  if (!t) return;
  t.fillStyle = "#ffffff";
  t.fillRect(0, 0, tmp.width, tmp.height);
  if (building) {
    const k = Math.max(tmp.width / building.width, tmp.height / building.height);
    const sw = tmp.width / k, sh = tmp.height / k;
    t.drawImage(building, (building.width - sw) / 2, (building.height - sh) / 2, sw, sh, 0, 0, tmp.width, tmp.height);
    const f = Math.min(px(9), tmp.width / 4, tmp.height / 3);
    const fade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const g = t.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      t.fillStyle = g;
      t.fillRect(rx, ry, rw, rh);
    };
    fade(0, 0, f, 0, 0, 0, f, tmp.height);
    fade(tmp.width, 0, tmp.width - f, 0, tmp.width - f, 0, f, tmp.height);
    fade(0, 0, 0, f, 0, 0, tmp.width, f);
    fade(0, tmp.height, 0, tmp.height - f, 0, tmp.height - f, tmp.width, f);
  } else if (logo) {
    const size = Math.min(tmp.width, tmp.height) * 0.9;
    t.globalAlpha = 0.22;
    t.drawImage(logo, (tmp.width - size) / 2, (tmp.height - size) / 2, size, size);
    t.globalAlpha = 1;
  }
  ctx.drawImage(tmp, px(x), px(y));
}

const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
const KIND_NAME = { sem1: "Semester1", sem2: "Semester2", annual: "Annual" } as const;

// One A4 page per card. A single card is named after the student, a class after its label. The server passes its own
// env and sends the bytes to the app.
export async function buildReportCardsDoc(
  cards: ReportCardData[], label: string, env: PdfEnv = browserEnv, quality = 0.92, onProgress?: (done: number, total: number) => void,
) {
  const [{ jsPDF }, assets] = await Promise.all([import("jspdf"), loadReportCardAssets(env)]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  for (let i = 0; i < cards.length; i++) {
    if (i > 0) doc.addPage();
    const canvas = await renderReportCardCanvas(cards[i], assets, env);
    doc.addImage(env.jpeg(canvas, quality), "JPEG", 0, 0, PAGE_W, PAGE_H);
    onProgress?.(i + 1, cards.length);
  }
  const first = cards[0];
  const fileName = cards.length === 1
    ? `${["ReportCard", KIND_NAME[first.kind], safe(first.student.rollNo ?? ""), safe(first.student.name ?? "")].filter(Boolean).join("_")}.pdf`
    : `ReportCards_${KIND_NAME[first.kind]}_${safe(label)}.pdf`;
  return { doc, fileName };
}

export async function generateReportCardPDF(d: ReportCardData): Promise<void> {
  const { doc, fileName } = await buildReportCardsDoc([d], "");
  doc.save(fileName);
}

// One PDF for a whole class: one page per student. `cards` are built by the caller in roll order.
export async function generateClassReportCardsPDF(
  cards: ReportCardData[], label: string, onProgress?: (done: number, total: number) => void,
): Promise<void> {
  if (cards.length === 0) return;
  const { doc, fileName } = await buildReportCardsDoc(cards, label, browserEnv, 0.9, onProgress);
  doc.save(fileName);
}
