// Where the PDF generators draw. In the browser they use the page's canvas, images and fonts. On the server (the app's
// PDF downloads) they use a native canvas, files on disk and bundled fonts (see pdfEnvServer.ts), so one set of drawing
// code makes the same document for the web and the phone.
//
// This file is safe to import in the browser; the server side lives in pdfEnvServer.ts and must never be bundled there.

export interface PdfEnv {
  createCanvas(width: number, height: number): any;
  /** A data URL (or, in the browser, any URL) turned into an image the canvas can draw; null when it cannot be read. */
  loadImage(src: string): Promise<any | null>;
  logoDataUrl(): Promise<string | null>;
  photoData(studentId?: string): Promise<{ dataUrl: string; format: "JPEG" | "PNG" } | null>;
  buildingImage(): Promise<any | null>;
  /** The Karnataka government emblem printed on Annexure-C; null when the file public/images/karnataka-emblem.png is not there. */
  emblemImage(): Promise<any | null>;
  loadKannadaFont(): Promise<void>;
  /** The canvas as a JPEG data URL; quality 0 to 1. */
  jpeg(canvas: any, quality: number): string;
  /** "Now" as the school sees it (wall-clock getters in India time on the server). */
  now(): Date;
}

const LOGO_PATH = "/images/school-logo.png";
const BUILDING_PATH = "/images/school-building.jpg";
const KANNADA_FAMILY = "Certificate Kannada";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(blob);
  });
}

function browserLoadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const browserEnv: PdfEnv = {
  createCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  },
  loadImage: browserLoadImage,
  async logoDataUrl() {
    try {
      const res = await fetch(LOGO_PATH);
      return res.ok ? await blobToDataUrl(await res.blob()) : null;
    } catch {
      return null;
    }
  },
  async photoData(studentId) {
    if (!studentId) return null;
    try {
      const res = await fetch(`/api/people/photo/${studentId}`);
      if (!res.ok) return null;
      const blob = await res.blob();
      return { dataUrl: await blobToDataUrl(blob), format: blob.type === "image/png" ? "PNG" : "JPEG" };
    } catch {
      return null;
    }
  },
  buildingImage: () => browserLoadImage(BUILDING_PATH),
  emblemImage: () => browserLoadImage("/images/karnataka-emblem.png"),
  async loadKannadaFont() {
    // A failed font load falls back to any Kannada font the device already has.
    await Promise.all(["600", "700"].map(async weight => {
      try {
        const face = new FontFace(KANNADA_FAMILY, `url(/fonts/noto-sans-kannada-${weight}.woff2)`, { weight });
        document.fonts.add(await face.load());
      } catch { /* see above */ }
    }));
  },
  jpeg: (canvas, quality) => (canvas as HTMLCanvasElement).toDataURL("image/jpeg", quality),
  now: () => new Date(),
};
