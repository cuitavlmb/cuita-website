import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";
import { SCHOOL, SCHOOL_PHONE_LINE, RULES, academicYearLabel } from "@/config/school.config";

// Shared fee-receipt PDF generator — used by the Fee Payment tab, Receipts tab,
// and Finance Management collection detail, so all three produce the same
// two-copy (School Copy / Student Copy) A4-landscape receipt.

// ── Per-school letterhead info ───────────────────────────────────────────────
// No school table in the DB has address/phone/logo columns yet. Per explicit
// instruction, this exact address/phone is used for every school — edit here
// if that ever needs to change.
const ADDRESS = SCHOOL.address;
const PHONE = SCHOOL_PHONE_LINE;
export const SCHOOL_INFO: Record<string, { orgName: string; schoolName: string; address: string; phone: string }> = {
  [SCHOOL.shortName]: {
    orgName: SCHOOL.orgLine,
    schoolName: SCHOOL.letterheadName,
    address: ADDRESS,
    phone: PHONE,
  },
};
export const DEFAULT_SCHOOL_INFO = SCHOOL_INFO[SCHOOL.shortName];

// Replace this file to change the logo on every receipt (square PNG works best).
const LOGO_PATH = SCHOOL.logoPath;

// ── Amount in words (Indian numbering: lakh/crore) ───────────────────────────
const ONES = ["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
const TENS = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];

export function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10), r = n % 10;
  return TENS[t] + (r ? " " + ONES[r] : "");
}
export function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  let s = "";
  if (h) s += ONES[h] + " Hundred";
  if (r) s += (s ? " " : "") + twoDigitsToWords(r);
  return s;
}
export function numberToWordsIndian(amount: number): string {
  const original = Math.round(Math.abs(amount || 0));
  let n = original;
  if (n === 0) return "Zero Rupees Only";
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh  = Math.floor(n / 100000);   n %= 100000;
  const thou  = Math.floor(n / 1000);     n %= 1000;
  const rest  = n;
  const parts: string[] = [];
  if (crore) parts.push(`${threeDigitsToWords(crore)} Crore`);
  if (lakh)  parts.push(`${threeDigitsToWords(lakh)} Lakh`);
  if (thou)  parts.push(`${threeDigitsToWords(thou)} Thousand`);
  if (rest)  parts.push(threeDigitsToWords(rest));
  return `${parts.join(" ")} ${original === 1 ? "Rupee" : "Rupees"} Only`;
}

// ── Student address (Student has no single free-text address field) ─────────
export function formatStudentAddress(s: { village?: string; taluk?: string; city?: string; pincode?: string }): string {
  const parts = [s.village, s.taluk, s.city].filter(Boolean);
  const base = parts.join(", ");
  if (s.pincode) return base ? `${base} - ${s.pincode}` : s.pincode;
  return base;
}

// Amounts on the reference template are plain formatted numbers with no ₹ glyph —
// jsPDF's standard fonts don't include the ₹ (U+20B9) codepoint and would render
// a blank box in its place, so keep this symbol-free to match the template.
const fmtAmt = (n: number) => (n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Matches the incremental receipt numbering (prefix and start in config/school.config.ts) already used by Finance
// Management's fee-collection form, instead of a non-sequential timestamp.
export function nextReceiptNumber(feeCollections: { receiptNo: string }[], academicYear?: string): string {
  const maxRcp = feeCollections.reduce<number>((max, c) => {
    const m = c.receiptNo.match(/RCP\/(\d+)\//);
    return m ? Math.max(max, parseInt(m[1], 10)) : max;
  }, RULES.receiptStart);
  return `${RULES.receiptPrefix}/${maxRcp + 1}/${academicYear || academicYearLabel()}`;
}

export interface FeeReceiptItem { label: string; amount: number; paid?: number; pending?: number }
export interface FeeReceiptData {
  school: string;
  receiptNo?: string;
  date: string;
  studentName: string;
  class: string;
  section: string;
  fatherName: string;
  mobile: string;
  address: string;
  items: FeeReceiptItem[];
  total: number;
  paymentMode?: string;
  receivedBy?: string;
  heading?: string;
  tableColumns?: 1 | 3;
}

function fmtDisplayDate(d: string): string {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Fetches a student's uploaded photo (looked up by student_id, no DB column)
// and converts it to a data URL jsPDF's addImage can embed directly.
export async function fetchPhotoForPdf(studentId?: string): Promise<{ dataUrl: string; format: "JPEG"|"PNG" } | null> {
  if (!studentId) return null;
  try {
    const res = await fetch(`/api/people/photo/${studentId}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const format: "JPEG"|"PNG" = blob.type === "image/png" ? "PNG" : "JPEG";
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("Failed to read photo"));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, format };
  } catch {
    return null;
  }
}

export async function fetchLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch(LOGO_PATH);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error("Failed to read logo"));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

type Rgb = [number, number, number];
const BRAND: Rgb = [23, 51, 95];
const ACCENT: Rgb = [181, 32, 44];
const INK: Rgb = [27, 31, 39];
const MUTED: Rgb = [85, 96, 122];
const BORDER: Rgb = [154, 167, 187];
const HAIRLINE: Rgb = [223, 228, 236];
const TINT: Rgb = [238, 242, 248];

export async function generateFeeReceiptPDF(data: FeeReceiptData): Promise<void> {
  const { doc, fileName } = await buildFeeReceiptDoc(data);
  doc.save(fileName);
}

// The receipt as a jsPDF document plus its file name. The server passes its own env (logo read from disk).
export async function buildFeeReceiptDoc(data: FeeReceiptData, env: PdfEnv = browserEnv) {
  const { jsPDF, GState } = await import("jspdf");
  const logoDataUrl = await env.logoDataUrl();
  const info = SCHOOL_INFO[data.school] || DEFAULT_SCHOOL_INFO;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const PW = 297, PH = 210;
  const MARGIN = 8;
  const GAP = 6;
  const boxW = (PW - 2 * MARGIN - GAP) / 2;
  const boxH = PH - 2 * MARGIN;

  const setText = (color: Rgb, style: "normal" | "bold" | "italic", size: number) => {
    doc.setTextColor(color[0], color[1], color[2]);
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };
  const setDraw = (color: Rgb, width: number) => {
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(width);
  };
  const setFill = (color: Rgb) => doc.setFillColor(color[0], color[1], color[2]);

  // Shrinks the current font until the text fits, so long names and fee labels
  // stay inside their column instead of running over the next one.
  const fitFont = (text: string, maxWidth: number, size: number, minSize = 6) => {
    let s = size;
    doc.setFontSize(s);
    while (s > minSize && doc.getTextWidth(text) > maxWidth) {
      s -= 0.25;
      doc.setFontSize(s);
    }
  };
  // Like fitFont, but cuts text that is still too wide at the smallest size.
  const fitText = (text: string, maxWidth: number, size: number): string => {
    fitFont(text, maxWidth, size);
    let t = text;
    while (t.length > 1 && doc.getTextWidth(t + "...") > maxWidth) t = t.slice(0, -1);
    return t === text || doc.getTextWidth(text) <= maxWidth ? text : t.trimEnd() + "...";
  };

  function drawCopy(x0: number, copyLabel: string) {
    const y0 = MARGIN;
    const PAD = 5;
    const x = x0 + PAD;
    const contentW = boxW - 2 * PAD;
    const right = x + contentW;
    let y = y0 + PAD;

    // ── Letterhead ──────────────────────────────────────────────────────────
    const logoSize = 18;
    const textX = logoDataUrl ? x + logoSize + 3 : x;
    const textW = right - textX;
    const textCx = textX + textW / 2;
    if (logoDataUrl) {
      try { doc.addImage(logoDataUrl, "PNG", x, y, logoSize, logoSize, "school-logo", "FAST"); } catch { /* skip if not a decodable image */ }
    }
    let ty = y + 4.5;
    setText(ACCENT, "bold", 15);
    fitFont(info.schoolName, textW, 15);
    doc.text(info.schoolName, textCx, ty, { align: "center" });
    ty += 4.6;
    setText(BRAND, "bold", 9);
    fitFont(info.orgName, textW, 9);
    doc.text(info.orgName, textCx, ty, { align: "center" });
    ty += 3.8;
    setText(INK, "normal", 7.5);
    const addressLines: string[] = doc.splitTextToSize(info.address, textW);
    addressLines.forEach(line => {
      doc.text(line, textCx, ty, { align: "center" });
      ty += 3.2;
    });
    doc.text(info.phone, textCx, ty, { align: "center" });
    y = Math.max(y + logoSize, ty + 1) + 2;

    // ── Title band ──────────────────────────────────────────────────────────
    const bandH = 7;
    setFill(BRAND);
    doc.rect(x, y, contentW, bandH, "F");
    setText([255, 255, 255], "bold", 10.5);
    doc.text(data.heading || "FEE RECEIPT", x + contentW / 2, y + 4.8, { align: "center" });
    setText([255, 255, 255], "normal", 7.5);
    doc.text(copyLabel, right - 2, y + 4.6, { align: "right" });
    y += bandH + 4.6;

    // ── Receipt number and date ─────────────────────────────────────────────
    const drawMeta = (label: string, value: string, atRight: boolean) => {
      setText(INK, "bold", 9);
      const valueW = doc.getTextWidth(value);
      if (atRight) doc.text(value, right, y, { align: "right" });
      else doc.text(value, x + doc.getTextWidth(label) + 1.5, y);
      setText(MUTED, "bold", 8.5);
      const labelW = doc.getTextWidth(label);
      doc.text(label, atRight ? right - valueW - 1.5 - labelW : x, y);
    };
    if (data.receiptNo) drawMeta("Receipt No :", data.receiptNo, false);
    drawMeta("Date :", fmtDisplayDate(data.date), true);
    y += 2.2;

    // ── Student details ─────────────────────────────────────────────────────
    // Values wrap within their cell, so long names and addresses grow the row
    // instead of overflowing past the box border into the neighboring copy.
    const CELL_PAD = 2;
    const LINE_H = 3.6;
    const splitX = x + contentW * 0.64;
    const drawCell = (cx: number, top: number, w: number, label: string, value: string) => {
      setText(MUTED, "bold", 6);
      doc.text(label.toUpperCase(), cx + CELL_PAD, top + 2.6);
      setText(INK, "bold", 9);
      const lines: string[] = doc.splitTextToSize(value || "—", w - 2 * CELL_PAD);
      lines.forEach((line, i) => doc.text(line, cx + CELL_PAD, top + 5.8 + i * LINE_H));
      return lines.length;
    };
    const studentTop = y;
    const classText = `${data.class}${data.section ? "-" + data.section : ""}`;
    const rows: { label: string; value: string }[][] = [
      [{ label: "Student Name", value: data.studentName }, { label: "Class", value: classText }],
      [{ label: "Father Name", value: data.fatherName }, { label: "Mobile", value: data.mobile }],
      [{ label: "Address", value: data.address }],
    ];
    setDraw(BORDER, 0.25);
    rows.forEach((row, r) => {
      const top = y;
      const lineCounts = row.length === 2
        ? [drawCell(x, top, splitX - x, row[0].label, row[0].value), drawCell(splitX, top, right - splitX, row[1].label, row[1].value)]
        : [drawCell(x, top, contentW, row[0].label, row[0].value)];
      const h = 4.7 + Math.max(...lineCounts) * LINE_H;
      if (row.length === 2) doc.line(splitX, top, splitX, top + h);
      y += h;
      if (r < rows.length - 1) doc.line(x, y, right, y);
    });
    doc.roundedRect(x, studentTop, contentW, y - studentTop, 0.8, 0.8, "S");
    y += 3;

    // ── Fee table ───────────────────────────────────────────────────────────
    const columns = data.tableColumns === 3 ? 3 : 1;
    const totalWords = numberToWordsIndian(data.total);
    setText(INK, "bold", 8.5);
    const wordsLabelW = doc.getTextWidth("Amount in words :") + 1.5;
    const wordsLines: string[] = doc.splitTextToSize(totalWords, contentW - wordsLabelW);

    // Row height flexes with the fee count so a full fee list still fits one page.
    const headerH = 5.5, totalH = 6;
    const footerH = 4.5 + wordsLines.length * LINE_H + (data.receivedBy ? LINE_H : 0) + 2 + 3.4 + 3 + 4 + 12 + 3.5 + PAD;
    const tableY = y;
    const rowSpace = y0 + boxH - tableY - footerH - headerH - totalH;
    // Rows keep their normal height; many fees shrink to still fit. Any spare height becomes blank table body under the last fee row.
    const rowHt = Math.max(3.5, Math.min(5.2, rowSpace / Math.max(1, data.items.length)));
    const rowFont = rowHt < 4.2 ? 7.5 : 8.5;
    const spare = Math.max(0, rowSpace - data.items.length * rowHt);
    const tableH = headerH + data.items.length * rowHt + spare + totalH;

    const col1W = 8;
    const col2X = x + col1W;
    const numColW = columns === 3 ? 22 : 28;
    const col5X = right - numColW;
    const col4X = columns === 3 ? col5X - numColW : col5X;
    const col3X = columns === 3 ? col4X - numColW : col5X;
    const baseline = (top: number, h: number) => top + h / 2 + 1.1;
    const drawAmount = (amount: number, rightX: number, ty: number, size: number) => {
      const text = fmtAmt(amount);
      fitFont(text, numColW - 3, size);
      doc.text(text, rightX, ty, { align: "right" });
      doc.setFontSize(size);
    };

    setFill(TINT);
    doc.rect(x, tableY, contentW, headerH, "F");
    doc.rect(x, tableY + tableH - totalH, contentW, totalH, "F");

    setDraw(HAIRLINE, 0.2);
    data.items.forEach((_, i) => {
      if (i === 0) return;
      const ly = tableY + headerH + i * rowHt;
      doc.line(x, ly, right, ly);
    });
    setDraw(BORDER, 0.25);
    doc.line(col2X, tableY, col2X, tableY + tableH - totalH);
    doc.line(col3X, tableY, col3X, tableY + tableH);
    if (columns === 3) {
      doc.line(col4X, tableY, col4X, tableY + tableH);
      doc.line(col5X, tableY, col5X, tableY + tableH);
    }
    doc.line(x, tableY + tableH - totalH, right, tableY + tableH - totalH);
    doc.rect(x, tableY, contentW, tableH);
    setDraw(BRAND, 0.4);
    doc.line(x, tableY + headerH, right, tableY + headerH);

    const headY = baseline(tableY, headerH);
    setText(BRAND, "bold", 8.5);
    doc.text("#", x + col1W / 2, headY, { align: "center" });
    doc.text("Particulars", col2X + 2, headY);
    if (columns === 3) {
      doc.text("Fee Amt", col4X - 2, headY, { align: "right" });
      doc.text("Paid", col5X - 2, headY, { align: "right" });
      doc.text("Pending", right - 2, headY, { align: "right" });
    } else {
      doc.text("Amount (Rs.)", right - 2, headY, { align: "right" });
    }

    let rowY = tableY + headerH;
    data.items.forEach((item, i) => {
      const ty2 = baseline(rowY, rowHt);
      setText(MUTED, "normal", rowFont);
      doc.text(String(i + 1), x + col1W / 2, ty2, { align: "center" });
      setText(INK, "normal", rowFont);
      doc.text(fitText(item.label.toUpperCase(), col3X - col2X - 4, rowFont), col2X + 2, ty2);
      if (columns === 3) {
        drawAmount(item.amount, col4X - 2, ty2, rowFont);
        drawAmount(item.paid || 0, col5X - 2, ty2, rowFont);
        setText(ACCENT, "bold", rowFont);
        drawAmount(item.pending || 0, right - 2, ty2, rowFont);
      } else {
        drawAmount(item.amount, right - 2, ty2, rowFont);
      }
      rowY += rowHt;
    });

    const totalY = baseline(tableY + tableH - totalH, totalH);
    setText(BRAND, "bold", 9);
    if (columns === 3) {
      const feeAmtTotal = data.items.reduce((sum, it) => sum + it.amount, 0);
      const paidTotal = data.items.reduce((sum, it) => sum + (it.paid || 0), 0);
      doc.text("Totals", col3X - 2, totalY, { align: "right" });
      drawAmount(feeAmtTotal, col4X - 2, totalY, 9);
      drawAmount(paidTotal, col5X - 2, totalY, 9);
      setText(ACCENT, "bold", 9);
      drawAmount(data.total, right - 2, totalY, 9);
    } else {
      if (data.paymentMode) doc.text(`Pay Mode : ${data.paymentMode}`, x + 2, totalY);
      doc.text("Total", col3X - 2, totalY, { align: "right" });
      drawAmount(data.total, right - 2, totalY, 9);
    }
    y = tableY + tableH + 4.5;

    // ── Amount in words and receiver ────────────────────────────────────────
    setText(MUTED, "bold", 8.5);
    doc.text("Amount in words :", x, y);
    setText(INK, "bold", 8.5);
    wordsLines.forEach((line, i) => doc.text(line, x + wordsLabelW, y + i * LINE_H));
    y += wordsLines.length * LINE_H;
    if (data.receivedBy) {
      setText(MUTED, "bold", 8.5);
      const receivedLabel = "Received By :";
      doc.text(receivedLabel, x, y);
      const receivedX = x + doc.getTextWidth(receivedLabel) + 1.5;
      setText(INK, "normal", 8.5);
      fitFont(data.receivedBy, right - receivedX, 8.5);
      doc.text(data.receivedBy, receivedX, y);
      y += LINE_H;
    }
    y += 2;

    // ── Terms ───────────────────────────────────────────────────────────────
    setText(BRAND, "bold", 8);
    doc.text("Terms & Conditions", x, y);
    y += 3.4;
    setText(MUTED, "normal", 7.5);
    doc.text("* Fees once paid will not be returned.", x, y);
    y += 3;
    doc.text("* Pay remaining fees amount before the last date given (ignore if you have already paid).", x, y);
    y += 4;
    setText(MUTED, "italic", 7.5);
    doc.text("This is an electronically generated bill", x + contentW / 2, y, { align: "center" });

    // ── Signatures ──────────────────────────────────────────────────────────
    // Signing space tightens on very long receipts so the labels stay inside the frame.
    const signY = y + Math.max(7, Math.min(12, y0 + boxH - PAD - 3.5 - y));
    const signW = 42;
    setDraw(INK, 0.25);
    doc.line(x, signY, x + signW, signY);
    doc.line(right - signW, signY, right, signY);
    setText(INK, "bold", 8);
    doc.text("Depositor Signature", x + signW / 2, signY + 3.5, { align: "center" });
    doc.text("Receiver Signature", right - signW / 2, signY + 3.5, { align: "center" });

    // The frame hugs the content, so short receipts don't leave a blank gap.
    const frameH = Math.min(boxH, signY + 3.5 + PAD - y0);
    setDraw(BRAND, 0.45);
    doc.roundedRect(x0, y0, boxW, frameH, 1.2, 1.2, "S");

    // Drawn last because the frame height is only known now; it is faint enough
    // that the text under it stays fully readable.
    if (logoDataUrl) {
      const wmSize = Math.min(78, frameH * 0.55);
      try {
        doc.saveGraphicsState();
        doc.setGState(new GState({ opacity: 0.09 }));
        doc.addImage(logoDataUrl, "PNG", x0 + boxW / 2 - wmSize / 2, y0 + frameH * 0.6 - wmSize / 2, wmSize, wmSize, "school-logo", "FAST");
        doc.restoreGraphicsState();
      } catch { /* watermark is decorative only — skip if unsupported */ }
    }
  }

  drawCopy(MARGIN, "School Copy");
  drawCopy(MARGIN + boxW + GAP, "Student Copy");

  // Dashed guide for cutting the two copies apart.
  setDraw(BORDER, 0.2);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(PW / 2, MARGIN, PW / 2, PH - MARGIN);
  doc.setLineDashPattern([], 0);

  const safeName = (data.studentName || "receipt").replace(/\s+/g, "_");
  const dateStamp = (data.date || "").replace(/-/g, "");
  const headingSlug = (data.heading || "Fee Receipt").trim().replace(/\s+/g, "_");
  const filePrefix = data.receiptNo ? `FeeReceipt_${data.receiptNo}` : `${headingSlug}_${dateStamp}`;
  return { doc, fileName: `${filePrefix}_${safeName}.pdf` };
}
