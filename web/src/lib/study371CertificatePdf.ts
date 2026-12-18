// Annexure-C: "ವ್ಯಾಸಂಗ ಪ್ರಮಾಣ ಪತ್ರ" (Study Certificate) for Article 371(J), Hyderabad-Karnataka region reservation. Filled from the
// student's record and the details typed when it is printed (certificateExtras.ts). Everything printed is Kannada. A4 portrait,
// one canvas image. Like the original form it has no page border; the Karnataka emblem is drawn above the title when the file
// public/images/karnataka-emblem.png exists.
import type { Student } from "@/context/SuperAdminDataContext";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";
import { startPage, KANNADA } from "@/lib/certificateKit";
import { dmy, MAX_ROWS, relationVerb, salutation, type CertExtras } from "@/lib/certificateExtras";

const W = 210, H = 297, PX = 8;
const CERTIFY = "ಮೇಲೆ ನೀಡಲಾದ ಪ್ರಮಾಣಪತ್ರವು ಲಭ್ಯವಿರುವ ದಾಖಲೆಯ ಪ್ರಕಾರ ಸತ್ಯವಾಗಿದೆ ಎಂಬುದನ್ನು ನಾನು ಸ್ವತಃ ಮನವರಿಕೆ ಮಾಡಿಕೊಂಡಿದ್ದೇನೆಂದು ಪ್ರಮಾಣೀಕರಿಸುತ್ತೇನೆ.";

export async function renderStudy371CertificateCanvas(s: Student, x: CertExtras, env: PdfEnv = browserEnv): Promise<HTMLCanvasElement> {
  const p = await startPage(env, W, H, PX);
  const { text, setFont, line, canvas } = p;
  const cx = W / 2;

  const emblem = await env.emblemImage();
  if (emblem) {
    const h = 13, w = (emblem.naturalWidth ?? emblem.width) / (emblem.naturalHeight ?? emblem.height) * h;
    p.ctx.drawImage(emblem, p.mm(cx - w / 2), p.mm(8), p.mm(w), p.mm(h));
  }
  setFont(KANNADA, 700, 12); text("ಅನುಬಂಧ - ಸಿ", cx, 27, "center");
  setFont(KANNADA, 700, 18); text("ವ್ಯಾಸಂಗ ಪ್ರಮಾಣ ಪತ್ರ", cx, 36, "center");
  setFont(KANNADA, 600, 9.5);
  text("(ಅನುಚ್ಛೇದ 371 (ಜೆ) ಮೇರೆಗೆ)", cx, 42.5, "center");
  text("(ನಿಯಮ 4 (2) (2) (ii) ನೋಡಿ)", cx, 48, "center");
  text("(ಪ್ರಮಾಣಪತ್ರಗಳ ನೀಡಿಕೆಗಾಗಿ ಕರ್ನಾಟಕ ಸಾರ್ವಜನಿಕ ಉದ್ಯೋಗ/ಶಿಕ್ಷಣ", cx, 54, "center");
  text("(ಹೈದ್ರಾಬಾದ್-ಕರ್ನಾಟಕ ಪ್ರದೇಶಕ್ಕೆ ನೇಮಕಾತಿಯಲ್ಲಿ ಮೀಸಲಾತಿ) ನಿಯಮಗಳು, 2013", cx, 59.5, "center");

  // the student by gender (ಕುಮಾರ / ಕುಮಾರಿ, son / daughter), the father, and the school
  line(70, [{ label: salutation(s.gender) }, { value: x.kn.name }, { label: "ರವರು" }]);
  line(79, [{ label: "ಶ್ರೀ" }, { value: x.kn.father }, { label: relationVerb(s.gender) }]);
  line(88, [{ label: "ಇವರು" }, { value: x.school.district }, { label: "ಜಿಲ್ಲೆಯ" }, { value: x.school.taluk }, { label: "ತಾಲ್ಲೂಕಿನ" }]);
  line(97, [{ value: x.school.name }, { label: "ಕಾಲೇಜು/ಶಾಲೆಯಲ್ಲಿ ಈ ಕೆಳಗೆ ಸೂಚಿಸಲಾದ ಅವಧಿಯಲ್ಲಿ" }]);
  setFont(KANNADA, 600, 11); text("ವ್ಯಾಸಂಗ ಮಾಡುತ್ತಾರೆಂದು ಪ್ರಮಾಣೀಕರಿಸಲಾಗಿದೆ.", 15, 105.5);

  const pad = <T,>(rows: T[], blank: T) => Array.from({ length: MAX_ROWS }, (_, i) => rows[i] ?? blank);
  const t1 = pad(x.rows, { cls: "", from: "", to: "", ref: "" }).map((r, i) => {
    const any = r.cls || r.from || r.to || r.ref;
    // the period is two lines, as on the form: "<from> ರಿಂದ" and "<to> ವರೆಗೆ"
    const period = [r.from ? `${dmy(r.from)}  ರಿಂದ` : "", r.to ? `${dmy(r.to)}  ವರೆಗೆ` : ""].filter(Boolean).join("\n");
    return [any ? String(i + 1).padStart(2, "0") : "", r.cls, period, r.ref];
  });
  const b1 = p.table(15, 110, [14, 56, 70, 40], ["ಕ್ರಸಂ.", "ತರಗತಿ / ಹಂತ", "ಯಾವ ದಿನಾಂಕದಿಂದ ಯಾವ ದಿನಾಂಕದವರೆಗೆ", "ದಾಖಲೆಯ ಉಲ್ಲೇಖ"], t1, 10, 10);

  setFont(KANNADA, 600, 10.5);
  text("ಇವರು ಈ ಕೆಳಕಂಡ ವರ್ಷಗಳಲ್ಲಿ ಈ ಕೆಳಕಂಡ ಪರೀಕ್ಷೆಗಳಲ್ಲಿ ಉತ್ತೀರ್ಣನಾಗಿದ್ದಾನೆ / ಅನುತ್ತೀರ್ಣನಾಗಿದ್ದಾನೆ :-", 15, b1 + 6);

  const t2 = pad(x.exams, { cls: "", year: "", result: "", ref: "" }).map((r, i) => {
    const any = r.cls || r.year || r.result || r.ref;
    return [any ? String(i + 1).padStart(2, "0") : "", r.cls, r.year, r.result, r.ref];
  });
  const b2 = p.table(15, b1 + 9, [14, 62, 28, 36, 40], ["ಕ್ರಸಂ.", "ತರಗತಿ / ಪರೀಕ್ಷೆ / ಹಂತದ ಹೆಸರು", "ವರ್ಷ", "ಅನುತ್ತೀರ್ಣ / ಉತ್ತೀರ್ಣ", "ದಾಖಲೆಯ ಉಲ್ಲೇಖ"], t2, 8, 10);

  // the head of the institution (place, date and name; the school's own stamp goes beside the name)
  let y = b2 + 10;
  line(y, [{ label: "ಸ್ಥಳ :" }, { value: x.place, underline: true, align: "left" }], 15, 100);
  line(y, [{ label: "ಹೆಸರು :" }, { value: x.school.headmaster, align: "left" }], 108, W - 15);
  y += 8;
  line(y, [{ label: "ದಿನಾಂಕ :" }, { value: dmy(x.issueDate), align: "left" }], 15, 100);

  y += 10;
  p.underlined("ಪ್ರಮಾಣ ಪತ್ರ", cx, y, 12);
  y = p.justified(CERTIFY, 15, y + 7, W - 30, 6.5, 10, 10.5);
  y += 1;
  line(y, [{ label: "ಸ್ಥಳ :" }, { value: "", align: "left" }], 15, 100);
  line(y, [{ label: "ಹೆಸರು :" }, { value: "", align: "left" }], 108, W - 15);
  y += 8;
  line(y, [{ label: "ದಿನಾಂಕ :" }, { value: "", align: "left" }], 15, 100);
  line(y, [{ label: "ಕ್ಷೇತ್ರ ಶಿಕ್ಷಣಾಧಿಕಾರಿ" }, { value: "", align: "left" }], 108, W - 15);
  y += 8;
  line(y, [{ value: "", align: "left" }, { label: "ತಾಲ್ಲೂಕು" }], 108, W - 15);
  return canvas;
}

export async function buildStudy371CertificateDoc(s: Student, x: CertExtras, env: PdfEnv = browserEnv) {
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), renderStudy371CertificateCanvas(s, x, env)]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.addImage(env.jpeg(canvas, 0.92), "JPEG", 0, 0, W, H);
  const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
  return { doc, fileName: `${["StudyCertificate371J", safe(s.admissionNumber ?? ""), safe(s.name ?? "")].filter(Boolean).join("_")}.pdf` };
}

export async function generateStudy371CertificatePDF(s: Student, x: CertExtras): Promise<void> {
  const { doc, fileName } = await buildStudy371CertificateDoc(s, x);
  doc.save(fileName);
}
