// Builds the CUITA Tech Solutions visiting card (print-ready PDF + PNG previews).
// Run from the repo root:  node print/visiting-card/make-card.cjs
//
// Standard card: 89 x 51 mm (3.5 x 2 in) + 3 mm bleed on every side = 95 x 57 mm page.
// Safe area: everything important stays 4 mm inside the trim (7 mm from the page edge).
// Company details come from src/data/site.ts so the card matches the website.

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const sharp = require('sharp');
const QRCode = require('qrcode');
const jsQR = require('jsqr');
// puppeteer-core is ESM-only: loaded with import() below

const ROOT = path.resolve(__dirname, '../..');
const OUT = __dirname;
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const PAGE_W = 95, PAGE_H = 57; // mm, with bleed
const BLEED = 3, SAFE = 7;      // mm from the page edge
const DPI = 300;

// ── 1. Company details from the website data file ───────────────────────────
const siteTs = fs.readFileSync(path.join(ROOT, 'src/data/site.ts'), 'utf8');
const val = (key) => {
  const m = siteTs.match(new RegExp(`\\n\\s*${key}:\\s*'([^']*)'`));
  if (!m) throw new Error(`Could not read "${key}" from src/data/site.ts`);
  return m[1];
};
const site = {
  legalName: val('legalName'),
  url: val('url'),
  tagline: val('tagline'),
  email: val('email'),
  phone: val('phone'),
  address: val('address'),
  udyam: val('udyam'),
};
const displayUrl = site.url.replace(/^https?:\/\//, '');

// Address on two lines: split after "Taluk," when present, else near the middle comma.
const addrParts = site.address.split(', ');
let cut = addrParts.findIndex((p) => /taluk/i.test(p)) + 1;
if (cut <= 0 || cut >= addrParts.length) cut = Math.ceil(addrParts.length / 2);
const addrLines = [addrParts.slice(0, cut).join(', ') + ',', addrParts.slice(cut).join(', ')];

// Icons: reuse the website's line icons from src/components/Icon.astro
const iconTs = fs.readFileSync(path.join(ROOT, 'src/components/Icon.astro'), 'utf8');
const icon = (name) => {
  const m = iconTs.match(new RegExp(`\\n\\s*${name}:\\s*'([^']*)'`));
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${m ? m[1] : ''}</svg>`;
};

// Brand colours (same as src/styles/global.css)
const C = { navy: '#0b2559', blue: '#0a5bc2', deep: '#0646a8', cyan: '#04b1e4', text: '#334155', muted: '#64748b' };

// ── 2. High-resolution transparent logo for print ───────────────────────────
// Same background removal as brand-src/make-logo.cjs, but without shrinking.
async function makePrintLogo(file) {
  const HI = 238, LO = 170;
  const { data, info } = await sharp(path.join(ROOT, 'brand-src/logo-original.png'))
    .extract({ left: 70, top: 315, width: 852, height: 328 })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let p = 0; p < info.width * info.height; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    const m = Math.min(r, g, b);
    const a = m >= HI ? 0 : m <= LO ? 1 : (HI - m) / (HI - LO);
    const un = (c) => (a > 0 ? Math.max(0, Math.min(255, Math.round((c - 255 * (1 - a)) / a))) : 0);
    out[p * 4] = un(r); out[p * 4 + 1] = un(g); out[p * 4 + 2] = un(b); out[p * 4 + 3] = Math.round(a * 255);
  }
  const meta = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .trim({ threshold: 1 }).png().toFile(file);
  return meta;
}

// ── 3. HTML for the card ────────────────────────────────────────────────────
function cardHtml({ qrSvg, logoUrl, sides, proof }) {
  const font = (w) =>
    `@font-face{font-family:Inter;font-weight:${w};src:url('${pathToFileURL(
      path.join(ROOT, `node_modules/@fontsource/inter/files/inter-latin-${w}-normal.woff2`)
    ).href}') format('woff2');}`;

  const overlay = proof
    ? `<div class="trim"></div><div class="safe"></div>`
    : '';

  const front = `
  <section class="card front">
    <div class="glow"></div>
    <div class="front-inner">
      <img class="logo" src="${logoUrl}" alt="CUITA Tech Solutions">
      <p class="tagline">${site.tagline}</p>
      <p class="services">Custom Software · Websites · Web Apps · Cloud</p>
    </div>
    <svg class="wave" viewBox="0 0 950 120" preserveAspectRatio="none">
      <defs><linearGradient id="wg" x1="0" x2="1"><stop offset="0" stop-color="${C.deep}"/><stop offset="1" stop-color="${C.cyan}"/></linearGradient></defs>
      <path d="M0 70 C 220 10, 420 120, 640 60 S 900 20, 950 40 L950 120 L0 120 Z" fill="url(#wg)"/>
      <path d="M0 92 C 260 40, 470 130, 700 82 S 910 60, 950 70 L950 120 L0 120 Z" fill="${C.navy}" opacity="0.35"/>
    </svg>
    ${overlay}
  </section>`;

  const row = (ic, html) => `<div class="row"><span class="ic">${icon(ic)}</span><span>${html}</span></div>`;
  const back = `
  <section class="card back">
    <div class="bar"></div>
    <div class="back-inner">
      <div class="info">
        <p class="company">${site.legalName}</p>
        <div class="rule"></div>
        ${row('phone', `${site.phone} <span class="hint">· Call / WhatsApp</span>`)}
        ${row('mail', site.email)}
        ${row('globe', displayUrl)}
        ${row('pin', `${addrLines[0]}<br>${addrLines[1]}`)}
        <p class="udyam">Udyam Reg. No. ${site.udyam}</p>
      </div>
      <div class="qr">
        <div class="qr-box">${qrSvg}</div>
        <p class="qr-label">Scan to visit<br>our website</p>
      </div>
    </div>
    ${overlay}
  </section>`;

  return `<!doctype html><html><head><meta charset="utf-8"><style>
  ${[400, 500, 600, 700, 800].map(font).join('\n')}
  @page { size: ${PAGE_W}mm ${PAGE_H}mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Inter, sans-serif; color: ${C.text}; }
  .card { position: relative; width: ${PAGE_W}mm; height: ${PAGE_H}mm; overflow: hidden; background: #fff; page-break-after: always; break-after: page; }
  .card:last-child { page-break-after: auto; break-after: auto; }

  /* FRONT */
  .glow { position: absolute; inset: 0; background: radial-gradient(ellipse 60% 70% at 50% 40%, #eef7fd 0%, #ffffff 70%); }
  .front-inner { position: absolute; left: ${SAFE}mm; right: ${SAFE}mm; top: ${SAFE + 5.5}mm; text-align: center; }
  .logo { width: 54mm; height: auto; display: block; margin: 0 auto; }
  .tagline { margin-top: 2.6mm; font-size: 7.4pt; font-weight: 600; color: ${C.navy}; letter-spacing: 0.1pt; }
  .services { margin-top: 1.1mm; font-size: 5.6pt; font-weight: 500; color: ${C.blue}; letter-spacing: 0.3pt; }
  .wave { position: absolute; left: 0; bottom: 0; width: 100%; height: ${BLEED + 7}mm; }

  /* BACK */
  .bar { position: absolute; left: 0; top: 0; bottom: 0; width: ${BLEED + 1.6}mm; background: linear-gradient(${C.cyan}, ${C.deep}); }
  .back-inner { position: absolute; left: ${SAFE + 0.6}mm; right: ${SAFE}mm; top: ${SAFE}mm; bottom: ${SAFE}mm; display: flex; align-items: center; justify-content: space-between; gap: 3mm; }
  .info { flex: 1; min-width: 0; }
  .company { font-size: 8.6pt; font-weight: 800; color: ${C.navy}; letter-spacing: 0.5pt; }
  .rule { width: 9mm; height: 0.6mm; border-radius: 0.3mm; background: ${C.cyan}; margin: 1.6mm 0 2.2mm; }
  .row { display: flex; align-items: flex-start; gap: 1.6mm; font-size: 6.4pt; line-height: 1.35; color: ${C.text}; margin-bottom: 1.5mm; font-weight: 500; }
  .row .ic { flex: none; width: 3mm; height: 3mm; color: ${C.blue}; margin-top: 0.1mm; }
  .row .ic svg { width: 100%; height: 100%; display: block; }
  .row .hint { color: ${C.muted}; font-weight: 400; }
  .udyam { margin-top: 2mm; font-size: 4.8pt; color: ${C.muted}; letter-spacing: 0.15pt; }
  .qr { flex: none; text-align: center; }
  .qr-box { width: 27mm; height: 27mm; background: #fff; }
  .qr-box svg { width: 100%; height: 100%; display: block; }
  .qr-label { margin-top: 0.4mm; font-size: 5.2pt; font-weight: 600; color: ${C.navy}; line-height: 1.25; }

  /* PROOF overlay (previews only, never in the print PDF) */
  .trim { position: absolute; inset: ${BLEED}mm; border: 0.25mm solid #e11d48; pointer-events: none; }
  .safe { position: absolute; inset: ${SAFE}mm; border: 0.2mm dashed #2563eb; pointer-events: none; }
  </style></head><body>
  ${sides.includes('front') ? front : ''}
  ${sides.includes('back') ? back : ''}
  </body></html>`;
}

// ── 4. Build ────────────────────────────────────────────────────────────────
(async () => {
  console.log('Card details:', site);

  // QR: plain URL, error correction M, standard 4-module quiet zone, navy on white
  const qrSvg = await QRCode.toString(site.url, {
    type: 'svg', errorCorrectionLevel: 'M', margin: 4,
    color: { dark: C.navy, light: '#ffffff' },
  });
  const qrInfo = QRCode.create(site.url, { errorCorrectionLevel: 'M' });
  const modules = qrInfo.modules.size;
  const codeMm = (27 * modules) / (modules + 8);
  console.log(`QR: version ${qrInfo.version}, ${modules}x${modules} modules, code ${codeMm.toFixed(1)} mm (+ quiet zone = 27 mm)`);

  const logoFile = path.join(OUT, 'logo-print.png');
  const lm = await makePrintLogo(logoFile);
  console.log(`Print logo: ${lm.width}x${lm.height}px -> ${Math.round(lm.width / (54 / 25.4))} dpi at 54 mm wide`);
  const logoUrl = pathToFileURL(logoFile).href;

  const tmp = path.join(OUT, '.tmp');
  fs.mkdirSync(tmp, { recursive: true });
  const write = (name, opts) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, cardHtml({ qrSvg, logoUrl, ...opts }));
    return pathToFileURL(f).href;
  };

  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage();

    // Print PDF: front + back, with bleed, no proof lines
    await page.goto(write('card.html', { sides: ['front', 'back'], proof: false }), { waitUntil: 'networkidle0' });
    await page.evaluateHandle('document.fonts.ready');
    await page.pdf({
      path: path.join(OUT, 'cuita-visiting-card.pdf'),
      width: `${PAGE_W}mm`, height: `${PAGE_H}mm`,
      printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });

    // PNG previews at 300 dpi
    const pxW = (PAGE_W / 25.4) * 96, pxH = (PAGE_H / 25.4) * 96;
    await page.setViewport({ width: Math.ceil(pxW), height: Math.ceil(pxH), deviceScaleFactor: DPI / 96 });
    for (const side of ['front', 'back']) {
      for (const proof of [false, true]) {
        await page.goto(write(`${side}${proof ? '-proof' : ''}.html`, { sides: [side], proof }), { waitUntil: 'networkidle0' });
        await page.evaluateHandle('document.fonts.ready');
        const file = path.join(OUT, `${proof ? 'proof-' : ''}${side}.png`);
        await page.screenshot({ path: file, clip: { x: 0, y: 0, width: pxW, height: pxH } });
      }
    }
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // ── 5. Verify: decode the QR from the back preview ────────────────────────
  const { data, info } = await sharp(path.join(OUT, 'back.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const decoded = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height);
  if (!decoded || decoded.data !== site.url) {
    throw new Error(`QR check FAILED: read "${decoded ? decoded.data : 'nothing'}", expected "${site.url}"`);
  }
  console.log(`QR check OK: back.png decodes to ${decoded.data}`);

  const pdf = fs.readFileSync(path.join(OUT, 'cuita-visiting-card.pdf'), 'latin1');
  const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
  const box = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/);
  console.log(`PDF: ${pages} pages, ${box ? `${(box[1] / 72 * 25.4).toFixed(1)} x ${(box[2] / 72 * 25.4).toFixed(1)} mm` : 'size unknown'}`);
  console.log(`Preview: ${info.width}x${info.height}px (300 dpi)`);
  console.log('Done ->', OUT);
})().catch((e) => { console.error(e); process.exit(1); });
