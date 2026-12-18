// Drawing helpers shared by the Kannada government certificates (Namune-2 and Annexure-C). They draw on a canvas that the
// caller turns into a one-page PDF, like drudikaranaPdf.ts: jsPDF cannot shape Kannada, the canvas can.
import type { PdfEnv } from "@/lib/pdfEnv";

export const KANNADA_FAMILY = "Certificate Kannada";
export const KANNADA = `"${KANNADA_FAMILY}", "Nirmala UI", Tunga, "Noto Sans Kannada", sans-serif`;
// Student values are mostly English; a value typed in Kannada falls through to the Kannada font glyph by glyph.
export const VALUE_FONT = `"Times New Roman", Times, "Liberation Serif", "${KANNADA_FAMILY}", "Nirmala UI", serif`;
export const INK = "#1b1f27", BRAND = "#17335f", MUTED = "#55607a";

export type Piece =
  | { label: string }
  | { value: string; width?: number; underline?: boolean; align?: "left" | "center" };

export interface CertPage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  mm: (v: number) => number;
  text: (t: string, x: number, y: number, align?: CanvasTextAlign) => void;
  setFont: (family: string, weight: number, pt: number, color?: string) => void;
  widthOf: (t: string) => number;
  doubleBorder: () => void;
  /** A row of labels and dotted, filled-in values between `left` and `right` (mm). Long values shrink, then are cut. */
  line: (y: number, pieces: Piece[], left?: number, right?: number) => void;
  /** Word-wrapped paragraph; returns the y of the next line. */
  paragraph: (t: string, x: number, y: number, width: number, lineHeight: number, pt?: number) => number;
  /** Like `paragraph`, but the words are spread so every line but the last reaches `width`; the first line is indented. Returns the next y. */
  justified: (t: string, x: number, y: number, width: number, lineHeight: number, indent?: number, pt?: number) => number;
  /** The title of Namune-2: one heavy frame with a shadow edge and the words spread across it. */
  titleBox: (t: string, x: number, y: number, width: number, height: number, pt: number) => void;
  /** Centered text with an underline. */
  underlined: (t: string, cx: number, y: number, pt: number) => void;
  /** A grid: column widths, header labels, rows of cell text, row height. Draws at (x, y); returns the bottom y. */
  table: (x: number, y: number, widths: number[], header: string[], rows: string[][], rowH: number, headerH: number) => number;
}

/** A blank white page of `w` x `h` mm at `pxPerMm` pixels, with the Kannada fonts loaded. */
export async function startPage(env: PdfEnv, w: number, h: number, pxPerMm: number): Promise<CertPage> {
  await env.loadKannadaFont();
  const canvas = env.createCanvas(w * pxPerMm, h * pxPerMm) as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  const mm = (v: number) => v * pxPerMm;
  const setFont = (family: string, weight: number, pt: number, color: string = INK) => {
    ctx.font = `${weight} ${pt * 0.3528 * pxPerMm}px ${family}`;
    ctx.fillStyle = color;
  };
  const text = (t: string, x: number, y: number, align: CanvasTextAlign = "left") => { ctx.textAlign = align; ctx.fillText(t, mm(x), mm(y)); };
  const widthOf = (t: string) => ctx.measureText(t).width / pxPerMm;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const doubleBorder = () => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = mm(0.9);
    ctx.strokeRect(mm(5), mm(5), mm(w - 10), mm(h - 10));
    ctx.lineWidth = mm(0.25);
    ctx.strokeRect(mm(6.6), mm(6.6), mm(w - 13.2), mm(h - 13.2));
  };

  const LABEL_PT = 11, VALUE_PT = 11, GAP = 1.4;
  const line = (y: number, pieces: Piece[], left = 15, right = w - 15) => {
    setFont(KANNADA, 600, LABEL_PT);
    const fixed = pieces.reduce((sum, p) => sum + ("label" in p ? widthOf(p.label) : p.width ?? 0), 0);
    const flexCount = pieces.filter(p => "value" in p && p.width === undefined).length;
    const free = right - left - fixed - GAP * (pieces.length - 1);
    let x = left;
    for (const p of pieces) {
      if ("label" in p) { setFont(KANNADA, 600, LABEL_PT); text(p.label, x, y); x += widthOf(p.label) + GAP; continue; }
      const width = p.width ?? Math.max(8, free / Math.max(1, flexCount));
      if (p.underline !== false) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = mm(0.28);
        ctx.setLineDash([mm(0.3), mm(0.55)]);
        ctx.beginPath(); ctx.moveTo(mm(x), mm(y + 1.2)); ctx.lineTo(mm(x + width), mm(y + 1.2)); ctx.stroke();
        ctx.setLineDash([]);
      }
      let pt = VALUE_PT;
      setFont(VALUE_FONT, 700, pt, BRAND);
      while (pt > 6.5 && widthOf(p.value) > width - 1) { pt -= 0.25; setFont(VALUE_FONT, 700, pt, BRAND); }
      let value = p.value;
      if (widthOf(value) > width - 1) {
        while (value.length > 1 && widthOf(`${value}...`) > width - 1) value = value.slice(0, -1);
        value = `${value.trimEnd()}...`;
      }
      if (p.align === "left") text(value, x + 1, y); else text(value, x + width / 2, y, "center");
      x += width + GAP;
    }
  };

  const paragraph = (t: string, x: number, y: number, width: number, lineHeight: number, pt = LABEL_PT) => {
    setFont(KANNADA, 600, pt);
    let current = "", yy = y;
    for (const word of t.split(" ")) {
      const next = current ? `${current} ${word}` : word;
      if (widthOf(next) > width && current) { text(current, x, yy); yy += lineHeight; current = word; } else current = next;
    }
    if (current) { text(current, x, yy); yy += lineHeight; }
    return yy;
  };

  const justified = (t: string, x: number, y: number, width: number, lineHeight: number, indent = 0, pt = LABEL_PT) => {
    setFont(KANNADA, 600, pt);
    const lines: string[][] = [];
    let cur: string[] = [];
    const w = (words: string[], first: boolean) => words.reduce((a, b) => a + widthOf(b), 0) + widthOf(" ") * Math.max(0, words.length - 1) + (first ? indent : 0);
    for (const word of t.split(" ")) {
      const next = [...cur, word];
      if (cur.length && w(next, lines.length === 0) > width) { lines.push(cur); cur = [word]; } else cur = next;
    }
    if (cur.length) lines.push(cur);
    let yy = y;
    lines.forEach((words, li) => {
      const first = li === 0, last = li === lines.length - 1;
      const x0 = x + (first ? indent : 0), avail = width - (first ? indent : 0);
      const wordsW = words.reduce((a, b) => a + widthOf(b), 0);
      const gap = last || words.length < 2 ? widthOf(" ") : (avail - wordsW) / (words.length - 1);
      let xx = x0;
      for (const word of words) { text(word, xx, yy); xx += widthOf(word) + gap; }
      yy += lineHeight;
    });
    return yy;
  };

  const titleBox = (t: string, x: number, y: number, width: number, height: number, pt: number) => {
    ctx.fillStyle = INK;
    ctx.fillRect(mm(x + 1.4), mm(y + 1.4), mm(width), mm(height));          // the shadow edge
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(mm(x), mm(y), mm(width), mm(height));
    ctx.strokeStyle = INK;
    ctx.lineWidth = mm(0.8);
    ctx.strokeRect(mm(x), mm(y), mm(width), mm(height));
    setFont(KANNADA, 700, pt);
    const words = t.split(" ");
    const wordsW = words.reduce((a, b) => a + widthOf(b), 0);
    const gap = Math.min(7, (width - 16 - wordsW) / Math.max(1, words.length - 1));
    let xx = x + (width - (wordsW + gap * (words.length - 1))) / 2;
    for (const word of words) { text(word, xx, y + height / 2 + pt * 0.3528 * 0.35); xx += widthOf(word) + gap; }
  };

  const underlined = (t: string, cx: number, y: number, pt: number) => {
    setFont(KANNADA, 700, pt);
    text(t, cx, y, "center");
    const half = widthOf(t) / 2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = mm(0.3);
    ctx.beginPath(); ctx.moveTo(mm(cx - half), mm(y + 1.3)); ctx.lineTo(mm(cx + half), mm(y + 1.3)); ctx.stroke();
  };

  const table = (x: number, y: number, widths: number[], header: string[], rows: string[][], rowH: number, headerH: number) => {
    const total = widths.reduce((a, b) => a + b, 0);
    const bottom = y + headerH + rowH * rows.length;
    ctx.strokeStyle = INK;
    ctx.lineWidth = mm(0.3);
    ctx.strokeRect(mm(x), mm(y), mm(total), mm(bottom - y));
    ctx.beginPath(); ctx.moveTo(mm(x), mm(y + headerH)); ctx.lineTo(mm(x + total), mm(y + headerH)); ctx.stroke();
    for (let i = 1; i < rows.length; i++) { ctx.beginPath(); ctx.moveTo(mm(x), mm(y + headerH + i * rowH)); ctx.lineTo(mm(x + total), mm(y + headerH + i * rowH)); ctx.stroke(); }
    let cx = x;
    widths.forEach((cw, i) => {
      if (i > 0) { ctx.beginPath(); ctx.moveTo(mm(cx), mm(y)); ctx.lineTo(mm(cx), mm(bottom)); ctx.stroke(); }
      setFont(KANNADA, 700, 8.5);
      let hy = y + headerH / 2 + 1.2;
      const words = header[i].split(" ");
      // a header cell may wrap onto two lines
      const lines: string[] = [];
      let cur = "";
      for (const wd of words) { const nx = cur ? `${cur} ${wd}` : wd; if (widthOf(nx) > cw - 2 && cur) { lines.push(cur); cur = wd; } else cur = nx; }
      if (cur) lines.push(cur);
      if (lines.length > 1) hy -= (lines.length - 1) * 1.7;
      for (const l of lines) { text(l, cx + cw / 2, hy, "center"); hy += 3.4; }
      rows.forEach((r, ri) => {
        const v = r[i] ?? "";
        if (!v) return;
        const parts = v.split("\n");                                   // a cell may hold two lines (a date and "ರಿಂದ")
        let pt = 9.5;
        setFont(VALUE_FONT, 700, pt, BRAND);
        while (pt > 6 && Math.max(...parts.map(widthOf)) > cw - 2) { pt -= 0.25; setFont(VALUE_FONT, 700, pt, BRAND); }
        const top = y + headerH + ri * rowH + rowH / 2 + 1.3 - (parts.length - 1) * 2.1;
        parts.forEach((part, pi) => text(part, cx + cw / 2, top + pi * 4.2, "center"));
      });
      cx += cw;
    });
    return bottom;
  };

  return { canvas, ctx, mm, text, setFont, widthOf, doubleBorder, line, paragraph, justified, titleBox, underlined, table };
}
