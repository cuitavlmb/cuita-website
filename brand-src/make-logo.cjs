// Cuts the logo out of its light background -> transparent PNGs + favicon.
const sharp = require('sharp');
const SRC = 'brand-src/logo-original.png';
const HI = 238, LO = 170; // min(rgb) >= HI -> transparent, <= LO -> opaque

async function cutout(left, top, width, height, out, resize, mask) {
  const { data, info } = await sharp(SRC).extract({ left, top, width, height }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const outBuf = Buffer.alloc(info.width * info.height * 4);
  for (let p = 0; p < info.width * info.height; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    const m = Math.min(r, g, b);
    let a = m >= HI ? 0 : m <= LO ? 1 : (HI - m) / (HI - LO);
    if (mask && mask(left + (p % info.width), top + Math.floor(p / info.width))) a = 0;
    // un-blend from white so edges stay crisp on any background
    const un = (c) => (a > 0 ? Math.max(0, Math.min(255, Math.round((c - 255 * (1 - a)) / a))) : 0);
    outBuf[p * 4] = un(r); outBuf[p * 4 + 1] = un(g); outBuf[p * 4 + 2] = un(b); outBuf[p * 4 + 3] = Math.round(a * 255);
  }
  let img = sharp(outBuf, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 });
  const trimmed = await img.png().toBuffer();
  let s = sharp(trimmed);
  if (resize) s = s.resize(resize);
  const meta = await s.png().toFile(out);
  console.log(out, meta.width + 'x' + meta.height);
  return trimmed;
}

(async () => {
  // full logo (symbol + CUITA + TECH SOLUTIONS)
  await cutout(70, 315, 852, 328, 'public/logo.png', { width: 640 });
  // symbol only, square for favicon/icons
  // the U of "UITA" starts at x≈404 below y≈430: mask it out of the symbol
  const sym = await cutout(70, 315, 345, 328, 'brand-src/symbol.png', null, (x, y) => x >= 403 && y >= 420);
  const pad = async (size, out) => {
    const inner = Math.round(size * 0.9);
    const b = await sharp(sym).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: b, gravity: 'center' }]).png().toFile(out);
    console.log(out);
  };
  await pad(64, 'public/favicon.png');
  await pad(180, 'public/apple-touch-icon.png');
  await pad(512, 'public/icon-512.png');
})();
