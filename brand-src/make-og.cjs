// Builds public/og-image.png (1200x630 social share image) from the logo.
const sharp = require('sharp');
(async () => {
  const logo = await sharp('public/logo.png').resize({ width: 620 }).toBuffer();
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6ecfa"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#g)"/>
    <circle cx="1120" cy="560" r="260" fill="#04b1e4" opacity="0.08"/>
    <text x="600" y="430" font-family="Segoe UI,Arial,sans-serif" font-size="40" font-weight="600" fill="#0b2559" text-anchor="middle">Software that moves your business forward</text>
    <text x="600" y="490" font-family="Segoe UI,Arial,sans-serif" font-size="26" fill="#0a5bc2" text-anchor="middle">Custom Software · Websites · Web Apps · Cloud · Support</text>
    <rect x="540" y="525" width="120" height="7" rx="3.5" fill="#04b1e4"/>
  </svg>`);
  await sharp(bg).composite([{ input: logo, top: 95, left: 290 }]).png().toFile('public/og-image.png');
  console.log('og-image.png done');
})();
