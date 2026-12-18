// English -> Kannada suggestions for names and places on the Kannada certificates. This is only a SUGGESTION (rule-based, works
// offline): staff always see the result in an editable field and correct the spelling, and the corrected text is saved on the
// student. A few very common words are looked up in a small list first because English spelling cannot tell their Kannada
// spelling (Shetty, Reddy, Kumar, Taluk ...).

const WORDS: Record<string, string> = {
  kumar: "ಕುಮಾರ್", kumari: "ಕುಮಾರಿ", shetty: "ಶೆಟ್ಟಿ", reddy: "ರೆಡ್ಡಿ", gowda: "ಗೌಡ", gouda: "ಗೌಡ", naik: "ನಾಯಕ್", nayak: "ನಾಯಕ",
  patil: "ಪಾಟೀಲ್", rao: "ರಾವ್", devi: "ದೇವಿ", bai: "ಬಾಯಿ", venkatesh: "ವೆಂಕಟೇಶ", venkatesha: "ವೆಂಕಟೇಶ", ravi: "ರವಿ", arjun: "ಅರ್ಜುನ್",
  halli: "ಹಳ್ಳಿ", hatti: "ಹಟ್ಟಿ",   karnataka: "ಕರ್ನಾಟಕ", bellary: "ಬಳ್ಳಾರಿ", ballari: "ಬಳ್ಳಾರಿ", hagaribommanahalli: "ಹಗರಿಬೊಮ್ಮನಹಳ್ಳಿ", hospet: "ಹೊಸಪೇಟೆ", hosapete: "ಹೊಸಪೇಟೆ",
  cuita: "ಕ್ಯುಟಾ", taluk: "ತಾಲೂಕು", district: "ಜಿಲ್ಲೆ", town: "ಊರು", english: "ಇಂಗ್ಲಿಷ್", medium: "ಮಾಧ್ಯಮ", school: "ಶಾಲೆ", pre: "ಪ್ರಿ", primary: "ಪ್ರೈಮರಿ", lower: "ಲೋವರ್",
  megala: "ಮೇಗಳ", ganesh: "ಗಣೇಶ", anand: "ಆನಂದ", nagaraj: "ನಾಗರಾಜ", basavaraj: "ಬಸವರಾಜ", basavaraja: "ಬಸವರಾಜ", prakash: "ಪ್ರಕಾಶ",
  rajesh: "ರಾಜೇಶ", harish: "ಹರೀಶ", mahadevappa: "ಮಹದೇವಪ್ಪ", savitha: "ಸವಿತಾ", anitha: "ಅನಿತಾ", kavya: "ಕಾವ್ಯ", sneha: "ಸ್ನೇಹ", shankar: "ಶಂಕರ್",
  rajkumar: "ರಾಜ್‌ಕುಮಾರ್", manjula: "ಮಂಜುಳಾ", lakshmi: "ಲಕ್ಷ್ಮಿ", ramesh: "ರಮೇಶ", suresh: "ಸುರೇಶ", mahesh: "ಮಹೇಶ", mohan: "ಮೋಹನ್", gopal: "ಗೋಪಾಲ್", sri: "ಶ್ರೀ", shri: "ಶ್ರೀ", smt: "ಶ್ರೀಮತಿ", mr: "ಶ್ರೀ", mrs: "ಶ್ರೀಮತಿ",
};

// roman -> [independent vowel, matra]
const VOWELS: [string, string, string][] = [
  ["aa", "ಆ", "ಾ"], ["ai", "ಐ", "ೈ"], ["au", "ಔ", "ೌ"], ["ou", "ಔ", "ೌ"], ["ee", "ಈ", "ೀ"], ["ii", "ಈ", "ೀ"], ["oo", "ಊ", "ೂ"], ["uu", "ಊ", "ೂ"],
  ["a", "ಅ", ""], ["i", "ಇ", "ಿ"], ["u", "ಉ", "ು"], ["e", "ಎ", "ೆ"], ["o", "ಓ", "ೋ"],
];
const CONSONANTS: [string, string][] = [
  ["chh", "ಛ"], ["kh", "ಖ"], ["gh", "ಘ"], ["ch", "ಚ"], ["jh", "ಝ"], ["ph", "ಫ"], ["bh", "ಭ"], ["dh", "ಧ"], ["sh", "ಶ"], ["th", "ತ"],
  ["k", "ಕ"], ["g", "ಗ"], ["c", "ಕ"], ["j", "ಜ"], ["t", "ತ"], ["d", "ದ"], ["n", "ನ"], ["p", "ಪ"], ["b", "ಬ"], ["m", "ಮ"], ["y", "ಯ"],
  ["r", "ರ"], ["l", "ಲ"], ["v", "ವ"], ["w", "ವ"], ["s", "ಸ"], ["h", "ಹ"], ["f", "ಫ"], ["z", "ಜ"], ["q", "ಕ"], ["x", "ಕ"],
];
const VIRAMA = "್", ANUSVARA = "ಂ";
const RETRO: Record<string, string> = { t: "ಟ", d: "ಡ" };       // a doubled t / d is the retroflex ಟ್ಟ / ಡ್ಡ (Shetty, Reddy, Gowda)

type Unit = { c: string; roman: string } | { v: string; m: string };

function tokenise(w: string): Unit[] {
  // a word ending in consonant + y is the vowel i (Shetty, Reddy, Lakshmy)
  if (/[^aeiouy]y$/.test(w)) w = w.slice(0, -1) + "i";
  // "esh" -> long e (Ramesh, Mahesh, Ganesh)
  const longE = new Set<number>();
  for (const m of w.matchAll(/e(?=sh)/g)) longE.add(m.index!);
  const out: Unit[] = [];
  let i = 0;
  while (i < w.length) {
    if (w.startsWith("ksh", i)) { out.push({ c: "ಕ", roman: "k" }, { c: "ಷ", roman: "sh" }); i += 3; continue; }
    const v = VOWELS.find(([r]) => w.startsWith(r, i));
    if (v) { out.push({ v: v[1], m: longE.has(i) && v[0] === "e" ? "ೇ" : v[2] }); i += v[0].length; continue; }
    const c = CONSONANTS.find(([r]) => w.startsWith(r, i));
    if (c) {
      // a doubled consonant is a geminate: tt -> ಟ್ಟ, dd -> ಡ್ಡ, kk -> ಕ್ಕ, ll -> ಲ್ಲ
      if (c[0].length === 1 && w[i + 1] === c[0]) {
        const base = RETRO[c[0]] ?? c[1];
        out.push({ c: base, roman: c[0] + c[0] }, { c: base, roman: c[0] });
        i += 2; continue;
      }
      out.push({ c: c[1], roman: c[0] });
      i += c[0].length; continue;
    }
    i += 1;                                                       // an unknown letter is skipped
  }
  return out;
}

function compose(units: Unit[], w: string): string {
  let s = "";
  for (let k = 0; k < units.length; k++) {
    const u = units[k], next = units[k + 1];
    if ("v" in u) {
      const prevWasVowelOrStart = k === 0 || "v" in units[k - 1];
      s += prevWasVowelOrStart ? u.v : u.m;
      continue;
    }
    const prev = units[k - 1];
    const isNasal = (u.roman === "n" || u.roman === "m") && next && "c" in next && k > 0 && "v" in prev;
    if (isNasal) { s += ANUSVARA; continue; }                            // Venkatesh, Anand: a nasal before a consonant -> ಂ
    s += u.c;
    if (next && "c" in next) { s += VIRAMA; continue; }                  // a cluster: ಕ್ಷ್ಮ, ಟ್ಟ
    if (!next) {                                                         // end of the word
      if (/[rnlm]$/.test(w)) s += VIRAMA;                                // Kumar, Naveen, Anil, Ram: ends in a bare consonant
    }
  }
  return s;
}

function word(raw: string): string {
  const lower = raw.toLowerCase();
  if (WORDS[lower]) return WORDS[lower];
  const place = lower.match(/^(.+?)(halli|hatti)$/);                    // Town, Megalakarnarahatti
  if (place && place[1].length > 1) return word(place[1]) + WORDS[place[2]];
  const natha = lower.match(/^(.+?)natha?$/);                           // Manjunath, Ramanatha
  if (natha && natha[1].length > 1) return word(natha[1]) + "ನಾಥ";
  if (/[^t]th$/.test(lower)) return compose(tokenise(lower.slice(0, -2)), lower.slice(0, -2)) + "ಥ";   // a final "th" is the aspirated ಥ
  return compose(tokenise(lower), lower);
}

/** "Ravi Shetty" -> "ರವಿ ಶೆಟ್ಟಿ". Anything that is not a letter (spaces, dots, digits) is kept; text already in Kannada is left alone. */
export function transliterate(text: string | undefined | null): string {
  const t = (text ?? "").trim();
  if (!t) return "";
  return t.replace(/[A-Za-z]+/g, m => word(m)).replace(/\s+/g, " ");
}

// ── class names ──────────────────────────────────────────────────────────────
const CLASS_WORDS: Record<string, string> = { nursery: "ನರ್ಸರಿ", lkg: "ಎಲ್.ಕೆ.ಜಿ", ukg: "ಯು.ಕೆ.ಜಿ", "pre-kg": "ಪ್ರಿ-ಕೆ.ಜಿ", prekg: "ಪ್ರಿ-ಕೆ.ಜಿ", navodaya: "ನವೋದಯ", bbs: "ಬಿ.ಬಿ.ಎಸ್" };

/** "LKG" -> "ಎಲ್.ಕೆ.ಜಿ"; "Class 3", "3rd Standard", "3" -> "3ನೇ ತರಗತಿ". Anything else is transliterated. */
export function classKn(name: string | undefined | null): string {
  const t = (name ?? "").trim();
  if (!t) return "";
  const known = CLASS_WORDS[t.toLowerCase().replace(/\s+/g, "")] ?? CLASS_WORDS[t.toLowerCase()];
  if (known) return known;
  const n = t.match(/^(?:class|std|standard)?\s*(\d{1,2})(?:st|nd|rd|th)?\s*(?:class|std|standard)?$/i);
  if (n) return `${Number(n[1])}ನೇ ತರಗತಿ`;
  return transliterate(t);
}

/** The six Kannada fields kept on a student. */
export interface StudentKn { name: string; father: string; mother: string; village: string; taluk: string; district: string }
export function suggestStudentKn(s: { name?: string; fatherName?: string; motherName?: string; village?: string; taluk?: string; city?: string }): StudentKn {
  return { name: transliterate(s.name), father: transliterate(s.fatherName), mother: transliterate(s.motherName), village: transliterate(s.village), taluk: transliterate(s.taluk), district: transliterate(s.city) };
}
