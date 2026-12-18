// Server side of pdfEnv.ts: draws the PDFs' canvases with @napi-rs/canvas, reads the logo, building and photos from
// disk, and registers the same fonts the browser version relies on. Only import this from API routes and tests.
import fs from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas";
import type { PdfEnv } from "@/lib/pdfEnv";

const PUBLIC = path.join(process.cwd(), "public");
const FONTS = path.join(PUBLIC, "fonts");

let fontsReady = false;
function registerFonts() {
  if (fontsReady) return;
  // The drawing code asks for Times New Roman / Cambria (serif) and Arial (sans), with Liberation as the fallback;
  // a server has none of them, so the free Liberation files are registered under those names.
  const serif = ["Regular", "Bold", "Italic", "BoldItalic"];
  for (const style of serif) {
    for (const alias of ["Times New Roman", "Cambria", "Georgia", "Liberation Serif"]) {
      GlobalFonts.registerFromPath(path.join(FONTS, "liberation", `LiberationSerif-${style}.ttf`), alias);
    }
    for (const alias of ["Arial", "Helvetica", "Liberation Sans"]) {
      GlobalFonts.registerFromPath(path.join(FONTS, "liberation", `LiberationSans-${style}.ttf`), alias);
    }
  }
  for (const weight of ["600", "700"]) {
    GlobalFonts.registerFromPath(path.join(FONTS, `noto-sans-kannada-${weight}.woff2`), "Certificate Kannada");
  }
  fontsReady = true;
}

async function readIfExists(file: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(file);
  } catch {
    return null;
  }
}

const dataUrl = (buf: Buffer, mime: string) => `data:${mime};base64,${buf.toString("base64")}`;

export const serverEnv: PdfEnv = {
  createCanvas(width, height) {
    registerFonts();
    return createCanvas(width, height);
  },
  async loadImage(src) {
    try {
      return await loadImage(src);
    } catch {
      return null;
    }
  },
  async logoDataUrl() {
    const b = await readIfExists(path.join(PUBLIC, "images", "school-logo.png"));
    return b ? dataUrl(b, "image/png") : null;
  },
  async photoData(studentId) {
    if (!studentId || !/^[a-zA-Z0-9_-]+$/.test(studentId)) return null;
    const dir = path.join(PUBLIC, "images", "uploads", "people");
    for (const [ext, mime, format] of [[".jpg", "image/jpeg", "JPEG"], [".png", "image/png", "PNG"]] as const) {
      const b = await readIfExists(path.join(dir, `${studentId}${ext}`));
      if (b) return { dataUrl: dataUrl(b, mime), format };
    }
    return null;
  },
  async buildingImage() {
    const b = await readIfExists(path.join(PUBLIC, "images", "school-building.jpg"));
    if (!b) return null;
    try {
      return await loadImage(b);
    } catch {
      return null;
    }
  },
  async emblemImage() {
    const b = await readIfExists(path.join(PUBLIC, "images", "karnataka-emblem.png"));
    if (!b) return null;
    try {
      return await loadImage(b);
    } catch {
      return null;
    }
  },
  async loadKannadaFont() {
    registerFonts();
  },
  jpeg(canvas, quality) {
    return dataUrl((canvas as { toBuffer(mime: string, q: number): Buffer }).toBuffer("image/jpeg", Math.round(quality * 100)), "image/jpeg");
  },
  now() {
    return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  },
};
