// Namune-2: "ಗ್ರಾಮೀಣ ಅಭ್ಯರ್ಥಿಯ ವ್ಯಾಸಂಗ ಪ್ರಮಾಣ ಪತ್ರ" (Rural Candidate Study Certificate), filled from the student's record and the
// details typed when it is printed (certificateExtras.ts). Everything printed is Kannada. A4 portrait, drawn on a canvas and
// placed in the PDF as one image.
import type { Student } from "@/context/SuperAdminDataContext";
import { browserEnv, type PdfEnv } from "@/lib/pdfEnv";
import { startPage, KANNADA, INK } from "@/lib/certificateKit";
import { dmy, relationWord, salutation, type CertExtras } from "@/lib/certificateExtras";

const W = 210, H = 297, PX = 8;

// The government orders printed on the form, as on the original.
const ORDERS = [
  "ಸರಕಾರಿ ಆದೇಶ ಸಂಖ್ಯೆ : ಸಿ.ಅಸುಇ. 08 ಸೆನೆನಿ 2001, ದಿ: 13-02-2001ರ ಪ್ರಕಾರ",
  "ಸರಕಾರಿ ಆದೇಶ ಸಂಖ್ಯೆ: ಸಿ.ಅಸುಇ. / 97 ಸೆನೆನಿ 2002 ದಿ: 22-11-2002",
  "ಸರಕಾರಿ ಆದೇಶ ಸಂಖ್ಯೆ: ಸಿ.ಅಸುಇ / 96ಸೇನೆನಿ 2005 ದಿ.10-08-2005",
  "ಸರಕಾರಿ ಆದೇಶ ಸಂಖ್ಯೆ : ಸಿ.ಅಸುಇ 53 ಸೆನೆನಿ / 2007 ದಿ. 04-01-2008",
  "ಸರಕಾರಿ ಆದೇಶ ಸಂಖ್ಯೆ : ಸಿ.ಅಸುಇ 02 ಸ.ಹಿ.ಮ/ 2023 ದಿ. 08-03-2023",
];
const DECLARATION = "ಈ ಶಾಲೆಯು ಕರ್ನಾಟಕ ಪೌರ-ನಿಯಮಗಳ ಅಧಿನಿಯಮ, 1976 ಅಥವಾ ಕರ್ನಾಟಕ ಪುರಸಭೆಗಳ ಅಧಿನಿಯಮ 1964 ರ ಅಡಿಯಲ್ಲಿ ಹಾಗೂ ಹುದ್ದೆಗಳ ಮೀಸಲಾತಿ ಅಧಿನಿಯಮ 2000 ರ ಅನ್ವಯ ನಿರ್ಧಿಷ್ಟಪಡಿಸಿದ ಒಂದು ದೊಡ್ಡ ನಗರ ಪ್ರದೇಶ, ಸಣ್ಣ ನಗರ ಪ್ರದೇಶ ಅಥವಾ ಪರಿವರ್ತಿತ ಹಂತದಲ್ಲಿರುವ ಪ್ರದೇಶಗಳ ಹೊರತಾದ ಪ್ರದೇಶದಲ್ಲಿದೆ.";

export async function renderRuralStudyCertificateCanvas(s: Student, x: CertExtras, env: PdfEnv = browserEnv): Promise<HTMLCanvasElement> {
  const p = await startPage(env, W, H, PX);
  const { text, setFont, line, canvas } = p;
  const cx = W / 2;
  const gender = s.gender;

  p.doubleBorder();
  setFont(KANNADA, 700, 11); text("ನಮೂನೆ-2", cx, 17, "center");
  p.titleBox("ಗ್ರಾಮೀಣ ಅಭ್ಯರ್ಥಿಯ ವ್ಯಾಸಂಗ ಪ್ರಮಾಣ ಪತ್ರ", 18, 22, W - 36, 16, 17);
  setFont(KANNADA, 700, 10.5); text("(ಗ್ರಾಮೀಣ ಅಭ್ಯರ್ಥಿಗಳಿಗೆ ಮಾತ್ರ)", cx, 45, "center");
  setFont(KANNADA, 600, 9.5);
  ORDERS.forEach((o, i) => text(o, cx, 52 + i * 5.6, "center"));

  // the parent first ("Sri ... of"), then son/daughter and the student's name
  line(85, [{ label: "ಶ್ರೀ" }, { value: x.kn.father }, { label: "ಎಂಬುವರ" }]);
  line(97, [{ label: `${relationWord(gender)} ${salutation(gender)}` }, { value: x.kn.name }]);
  line(109, [{ label: "ಜಿಲ್ಲೆ" }, { value: x.kn.district }, { label: "ತಾಲ್ಲೂಕು" }, { value: x.kn.taluk }]);
  line(121, [{ label: "ಗ್ರಾಮ" }, { value: x.kn.village }, { label: "ದಲ್ಲಿ ವಾಸವಾಗಿರುವ ಇವರು" }, { value: "" }]);
  line(133, [{ label: "ತರಗತಿಯಿಂದ" }, { value: x.classFrom, width: 34 }, { label: "ತರಗತಿಯವರೆಗೆ" }, { value: x.classTo, width: 34 }, { value: x.school.district }, { label: "ಜಿಲ್ಲೆ" }]);
  line(145, [{ value: x.school.taluk }, { label: "ತಾಲ್ಲೂಕು" }, { value: x.school.village }, { label: "ಗ್ರಾಮ/ಪಟ್ಟಣದ" }, { value: "" }]);
  line(155, [{ value: x.school.name }, { label: "ಶಾಲೆಯಲ್ಲಿ ವ್ಯಾಸಂಗ" }]);
  line(165, [{ label: "ಮಾಡಿ" }, { value: x.yearPassed, width: 36 }, { label: "ವರ್ಷ ನಡೆದ ಪರೀಕ್ಷೆಯಲ್ಲಿ ಉತ್ತೀರ್ಣನಾಗಿದ್ದಾನೆ/ಳೆ." }]);

  const after = p.justified(DECLARATION, 15, 178, W - 30, 7.6, 12);      // the next free line

  const admitted = dmy((s.dateOfAdmission ?? "").split("T")[0]);
  line(after + 3, [{ label: "ವಿದ್ಯಾರ್ಥಿ/ನಿ ಹುಟ್ಟಿದ ದಿನಾಂಕ:" }, { value: dmy((s.dob ?? "").split("T")[0]), width: 46, align: "left" }]);
  line(after + 10.5, [{ label: "ಶಾಲೆಯಲ್ಲಿ ದಾಖಲಾತಿ ಸಂಖ್ಯೆ" }, { value: (s.admissionNumber ?? "").trim(), width: 40, align: "left" }, { label: "ದಿನಾಂಕ" }, { value: admitted, width: 40, align: "left" }]);
  line(after + 18, [{ label: "ಶಾಲೆ ಬಿಟ್ಟ ದಿನಾಂಕ" }, { value: dmy(x.leavingDate), width: 44, align: "left" }]);

  line(after + 34, [{ label: "ಸ್ಥಳ :" }, { value: x.place, width: 60, underline: false, align: "left" }], 15, 110);
  line(after + 42, [{ label: "ದಿನಾಂಕ :" }, { value: dmy(x.issueDate), width: 60, underline: false, align: "left" }], 15, 110);
  setFont(KANNADA, 600, 11);
  text("ಸಹಿ.", W - 16, after + 32, "right");
  text("ಮುಖ್ಯೋಪಾಧ್ಯಾಯರ ಸಹಿ", W - 16, after + 39, "right");
  text("ಮತ್ತು ಸಂಸ್ಥೆಯ ಮೊಹರು", W - 16, after + 46, "right");
  if (x.school.headmaster) { setFont(KANNADA, 700, 10, "#17335f"); text(x.school.headmaster, W - 16, after + 53, "right"); }

  setFont(KANNADA, 600, 11, INK);
  text("ಕ್ಷೇತ್ರ ಶಿಕ್ಷಣಾಧಿಕಾರಿಗಳ ಸಹಿ", cx, 275, "center");
  text("ಕಛೇರಿಯ ವಿಳಾಸ, ಮೊಹರಿನೊಂದಿಗೆ", cx, 282, "center");
  return canvas;
}

export async function buildRuralStudyCertificateDoc(s: Student, x: CertExtras, env: PdfEnv = browserEnv) {
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), renderRuralStudyCertificateCanvas(s, x, env)]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.addImage(env.jpeg(canvas, 0.92), "JPEG", 0, 0, W, H);
  const safe = (v: string) => v.trim().replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_+|_+$/g, "");
  return { doc, fileName: `${["RuralStudyCertificate", safe(s.admissionNumber ?? ""), safe(s.name ?? "")].filter(Boolean).join("_")}.pdf` };
}

export async function generateRuralStudyCertificatePDF(s: Student, x: CertExtras): Promise<void> {
  const { doc, fileName } = await buildRuralStudyCertificateDoc(s, x);
  doc.save(fileName);
}
