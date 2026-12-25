/**
 * Builds the public share image (1200x630 JPEG) from the real Heute screenshot.
 * Run from the repo root: node scripts/make-og-dayclear.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const OUT = 'public/start/assets/og-dayclear.jpg';
const SHOT = 'public/start/assets/app-heute.webp';

const W = 1200;
const H = 630;

// Real app screenshot inside a calm phone frame. 640x1385 -> 248x537.
const shotW = 248;
const shotH = Math.round((shotW / 640) * 1385);
const phoneW = 280;
const phoneH = 574;
const phoneX = 836;
const phoneY = 28;
const shotX = phoneX + Math.round((phoneW - shotW) / 2);
const shotY = phoneY + Math.round((phoneH - shotH) / 2);

const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f7f5f0"/>
      <stop offset="1" stop-color="#efece4"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#1d2127" flood-opacity="0.16"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#paper)"/>
  <circle cx="70" cy="610" r="190" fill="#f2e7d0" opacity="0.85"/>
  <circle cx="1180" cy="40" r="170" fill="#e6efe9" opacity="0.8"/>
  <text x="86" y="104" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="25" font-weight="700" letter-spacing="5" fill="#56616e">DAYCLEAR</text>
  <text x="82" y="234" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="64" font-weight="800" fill="#1d2127">Dein Schulalltag</text>
  <text x="82" y="310" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="64" font-weight="800" fill="#1d2127">an einem Ort.</text>
  <text x="86" y="386" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="27" fill="#3d4754">Stundenplan, Aufgaben, Karteikarten</text>
  <text x="86" y="424" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="27" fill="#3d4754">und Prüfungsmodus.</text>
  <text x="86" y="506" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="23" fill="#56616e">Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.</text>
  <text x="86" y="580" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="21" fill="#56616e">phil089669.github.io/daily</text>
  <g filter="url(#shadow)">
    <rect x="${phoneX}" y="${phoneY}" width="${phoneW}" height="${phoneH}" rx="36" fill="#0b0c0e"/>
  </g>
  <rect x="${phoneX + 5}" y="${phoneY + 5}" width="${phoneW - 10}" height="${phoneH - 10}" rx="32" fill="#dfe3e8"/>
  <rect x="${shotX - 4}" y="${shotY - 4}" width="${shotW + 8}" height="${shotH + 8}" rx="22" fill="#f4f2ed"/>
</svg>`);

const shot = await sharp(readFileSync(SHOT))
  .resize(shotW, shotH, { kernel: 'lanczos3' })
  .png()
  .toBuffer();

const roundedMask = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${shotW}" height="${shotH}"><rect x="0" y="0" width="${shotW}" height="${shotH}" rx="18" fill="#fff"/></svg>`,
);
const maskedShot = await sharp(shot)
  .composite([{ input: roundedMask, blend: 'dest-in' }])
  .png()
  .toBuffer();

const out = await sharp(base)
  .composite([{ input: maskedShot, left: shotX, top: shotY }])
  .jpeg({ quality: 84, mozjpeg: true, progressive: true })
  .toBuffer();

if (out.length > 90 * 1024) {
  throw new Error(`OG image too large: ${out.length} bytes`);
}
writeFileSync(OUT, out);
console.log(`OG image written: ${OUT} (${out.length} bytes, ${W}x${H})`);
