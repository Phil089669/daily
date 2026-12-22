/**
 * Generates the public Dayclear app icons (PNG) from a small SVG mark.
 * Run from the repo root: node app/scripts/make-dayclear-icons.mjs
 * Private icons in public/icons stay untouched.
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const outDir = fileURLToPath(new URL('../public/icons/', import.meta.url));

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

async function writeIcon(name, size, options = {}) {
  const svg = Buffer.from(iconSvg({ size, ...options }));
  await sharp(svg).png().toFile(`${outDir}${name}`);
}

await mkdir(outDir, { recursive: true });
await writeIcon('dayclear-icon-192.png', 192);
await writeIcon('dayclear-icon-512.png', 512);
await writeIcon('dayclear-icon-1024.png', 1024);
await writeIcon('dayclear-icon-180.png', 180);
await writeIcon('dayclear-favicon.png', 32);
await writeIcon('dayclear-icon-maskable-512.png', 512, { maskable: true });
console.log('Dayclear icons written to app/public/icons');
