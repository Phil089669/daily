/**
 * Generates the public Dayclear app and site icons (PNG + multi-size ICO) from
 * one SVG mark. Run from the repo root: node app/scripts/make-dayclear-icons.mjs
 * Private icons in public/icons/tagesklar-* stay untouched.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const appDir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const siteDir = fileURLToPath(new URL('../../public/', import.meta.url));

function iconSvg({ size = 512, maskable = false } = {}) {
  const inset = maskable ? 96 : 0;
  const scale = (size - inset * 2) / 512;
  const transform = `translate(${inset} ${inset}) scale(${scale})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#17191d"/>
        <stop offset="0.55" stop-color="#0b0c0e"/>
        <stop offset="1" stop-color="#050607"/>
      </linearGradient>
      <linearGradient id="silver" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f3f5f8"/>
        <stop offset="0.5" stop-color="#c3c9d3"/>
        <stop offset="1" stop-color="#8a92a1"/>
      </linearGradient>
      <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.32"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0.04"/>
      </linearGradient>
    </defs>
    <rect width="${size}" height="${size}" fill="#060708"/>
    <g transform="${transform}">
      <rect x="48" y="48" width="416" height="416" rx="112" fill="url(#bg)"/>
      <rect x="49" y="49" width="414" height="414" rx="111" fill="none" stroke="url(#ring)" stroke-width="2"/>
      <path d="M168 142h84c78 0 126 44 126 114s-48 114-126 114h-84V142Zm74 62h-12v104h12c38 0 60-18 60-52s-22-52-60-52Z" fill="url(#silver)"/>
      <circle cx="376" cy="150" r="12" fill="#e9ecf1"/>
    </g>
  </svg>`;
}

async function png(size, options = {}) {
  return sharp(Buffer.from(iconSvg({ size, ...options })))
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
}

async function writePng(dir, name, size, options = {}) {
  await writeFile(`${dir}${name}`, await png(size, options));
}

function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = Buffer.alloc(16 * images.length);
  let offset = 6 + entries.length;
  images.forEach(({ size, data }, index) => {
    const entry = index * 16;
    entries.writeUInt8(size >= 256 ? 0 : size, entry);
    entries.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    entries.writeUInt8(0, entry + 2);
    entries.writeUInt8(0, entry + 3);
    entries.writeUInt16LE(1, entry + 4);
    entries.writeUInt16LE(32, entry + 6);
    entries.writeUInt32LE(data.length, entry + 8);
    entries.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, entries, ...images.map((image) => image.data)]);
}

await mkdir(appDir, { recursive: true });
await mkdir(siteDir, { recursive: true });

// App icons (manifest and app shell).
await writePng(appDir, 'dayclear-favicon.png', 32);
await writePng(appDir, 'dayclear-favicon-16.png', 16);
await writePng(appDir, 'dayclear-icon-48.png', 48);
await writePng(appDir, 'dayclear-icon-180.png', 180);
await writePng(appDir, 'dayclear-icon-192.png', 192);
await writePng(appDir, 'dayclear-icon-512.png', 512);
await writePng(appDir, 'dayclear-icon-1024.png', 1024);
await writePng(appDir, 'dayclear-icon-maskable-512.png', 512, { maskable: true });

const ico = buildIco([
  { size: 16, data: await png(16) },
  { size: 32, data: await png(32) },
  { size: 48, data: await png(48) },
]);
await writeFile(`${appDir}dayclear-favicon.ico`, ico);

// Public site icons (Startseite, Start, Rechtliches, 404).
await writeFile(`${siteDir}favicon.ico`, ico);
await writeFile(`${siteDir}favicon.png`, await png(32));
await writeFile(`${siteDir}favicon-16x16.png`, await png(16));
await writeFile(`${siteDir}favicon-32x32.png`, await png(32));
await writeFile(`${siteDir}favicon-48x48.png`, await png(48));
await writeFile(`${siteDir}apple-touch-icon.png`, await png(180));
await writeFile(`${siteDir}icon-192.png`, await png(192));
await writeFile(`${siteDir}icon-512.png`, await png(512));
await writeFile(`${siteDir}icon-maskable-512.png`, await png(512, { maskable: true }));

console.log('Dayclear icons written to app/public/icons and public/');
