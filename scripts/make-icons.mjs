import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// Sources: two hand-drawn 1024x1024 variants of the Tagesklar stripe mark.
// Dark is the main icon; light is kept as an additional asset for light
// surfaces. Both are edge-to-edge square RGB images without transparency.
const DARK_SOURCE = 'scripts/tagesklar-icon-striche-dunkel.png';
const LIGHT_SOURCE = 'scripts/tagesklar-icon-striche-hell.png';
const ICON_DIR = 'public/icons';
const PNG_OPTIONS = { compressionLevel: 9, adaptiveFiltering: true };

const DARK_FULL_BLEED = [
  ['tagesklar-icon-192.png', 192],
  ['tagesklar-icon-512.png', 512],
  ['tagesklar-icon-1024.png', 1024],
  ['tagesklar-apple-touch-180.png', 180],
];
const LIGHT_ASSETS = [
  ['tagesklar-icon-hell-192.png', 192],
  ['tagesklar-icon-hell-512.png', 512],
  ['tagesklar-icon-hell-1024.png', 1024],
];

async function assertSource(file) {
  const meta = await sharp(file).metadata();
  if (meta.format !== 'png' || meta.width !== 1024 || meta.height !== 1024) {
    throw new Error(`${file}: Quelle muss ein 1024x1024-PNG sein.`);
  }
  if (meta.hasAlpha) throw new Error(`${file}: Quelle darf keine Transparenz haben.`);
  return meta;
}

await assertSource(DARK_SOURCE);
await assertSource(LIGHT_SOURCE);
await mkdir(ICON_DIR, { recursive: true });

for (const [name, size] of DARK_FULL_BLEED) {
  let image = sharp(DARK_SOURCE);
  if (size !== 1024) image = image.resize(size, size, { kernel: 'lanczos3' });
  await image.removeAlpha().png(PNG_OPTIONS).toFile(`${ICON_DIR}/${name}`);
}

for (const [name, size] of LIGHT_ASSETS) {
  let image = sharp(LIGHT_SOURCE);
  if (size !== 1024) image = image.resize(size, size, { kernel: 'lanczos3' });
  await image.removeAlpha().png(PNG_OPTIONS).toFile(`${ICON_DIR}/${name}`);
}

// Maskable icon: the dark artwork is shown at 440 of 512 px so the stripes sit
// well inside the central 80 % safe circle. The 36 px frame continues the dark
// graphite field by mirroring the edge pixels; no new motif is added.
const MASKABLE_SIZE = 512;
const MASKABLE_CONTENT = 440;
const MASKABLE_PAD = (MASKABLE_SIZE - MASKABLE_CONTENT) / 2;
const inner = (
  await sharp(DARK_SOURCE)
    .resize(MASKABLE_CONTENT, MASKABLE_CONTENT, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
).data;
if (inner.length !== MASKABLE_CONTENT * MASKABLE_CONTENT * 3) {
  throw new Error('Maskables Icon muss RGB ohne Transparenz sein.');
}

const reflect = (value, length) => {
  let v = value;
  while (v < 0 || v >= length) {
    if (v < 0) v = -v;
    if (v >= length) v = 2 * (length - 1) - v;
  }
  return v;
};

const maskablePixels = Buffer.alloc(MASKABLE_SIZE * MASKABLE_SIZE * 3);
for (let y = 0; y < MASKABLE_SIZE; y += 1) {
  const sy = reflect(y - MASKABLE_PAD, MASKABLE_CONTENT);
  for (let x = 0; x < MASKABLE_SIZE; x += 1) {
    const sx = reflect(x - MASKABLE_PAD, MASKABLE_CONTENT);
    const from = (sy * MASKABLE_CONTENT + sx) * 3;
    const to = (y * MASKABLE_SIZE + x) * 3;
    maskablePixels[to] = inner[from];
    maskablePixels[to + 1] = inner[from + 1];
    maskablePixels[to + 2] = inner[from + 2];
  }
}
await sharp(maskablePixels, {
  raw: { width: MASKABLE_SIZE, height: MASKABLE_SIZE, channels: 3 },
})
  .png(PNG_OPTIONS)
  .toFile(`${ICON_DIR}/tagesklar-icon-maskable-512.png`);

// Favicons: a closer crop around the stripe mark keeps the 15 thin bars
// readable at 16-48 px. Only this crop and a light sharpen are applied.
const FAVICON_CROP = { left: 252, top: 252, width: 520, height: 520 };
async function makeFaviconPng(size) {
  return sharp(DARK_SOURCE)
    .extract(FAVICON_CROP)
    .resize(size, size, { kernel: 'lanczos3' })
    .removeAlpha()
    .sharpen({ sigma: 0.5 })
    .png(PNG_OPTIONS)
    .toBuffer();
}

await writeFile('public/favicon.png', await makeFaviconPng(32));

const icoSizes = [16, 32, 48];
const icoImages = [];
for (const size of icoSizes) {
  icoImages.push({ size, data: await makeFaviconPng(size) });
}

// ICO container with PNG-compressed images (all current browsers and Windows).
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

await writeFile('public/favicon.ico', buildIco(icoImages));

// Checks: square RGB PNGs without transparency. Full-bleed icons must not have
// white border pixels; the maskable icon must keep the bright stripes inside
// the central 80 % safe circle.
async function inspectPng(file, size, { checkSafeZone = false } = {}) {
  const meta = await sharp(file).metadata();
  if (meta.format !== 'png' || meta.width !== size || meta.height !== size) {
    throw new Error(`${file}: unerwartete Größe oder Format.`);
  }
  if (meta.hasAlpha) throw new Error(`${file}: darf keine Transparenz haben.`);

  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  const luminance = (x, y) => {
    const i = (y * size + x) * channels;
    return (data[i] + data[i + 1] + data[i + 2]) / 3;
  };

  let whiteOnBorder = 0;
  for (let i = 0; i < size; i += 1) {
    for (const [x, y] of [
      [i, 0],
      [i, size - 1],
      [0, i],
      [size - 1, i],
    ]) {
      const o = (y * size + x) * channels;
      if (data[o] >= 252 && data[o + 1] >= 252 && data[o + 2] >= 252) whiteOnBorder += 1;
    }
  }
  if (whiteOnBorder > 0) {
    throw new Error(`${file}: ${whiteOnBorder} weiße Randpixel gefunden.`);
  }

  if (checkSafeZone) {
    const safeRadius = 0.4 * size;
    let maxRadius = 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (luminance(x, y) > 120) {
          const radius = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
          if (radius > maxRadius) maxRadius = radius;
        }
      }
    }
    if (maxRadius > safeRadius) {
      throw new Error(
        `${file}: Striche reichen bis ${maxRadius.toFixed(1)} px, sicher sind nur ${safeRadius.toFixed(1)} px.`,
      );
    }
    console.log(
      `Maske: Striche bis ${maxRadius.toFixed(1)} px vom Mittelpunkt (sicher bis ${safeRadius.toFixed(1)} px).`,
    );
  }
}

for (const [name, size] of DARK_FULL_BLEED) {
  await inspectPng(`${ICON_DIR}/${name}`, size);
}
for (const [name, size] of LIGHT_ASSETS) {
  await inspectPng(`${ICON_DIR}/${name}`, size);
}
await inspectPng(`${ICON_DIR}/tagesklar-icon-maskable-512.png`, MASKABLE_SIZE, {
  checkSafeZone: true,
});

for (const size of [16, 32, 48]) {
  const meta = await sharp(await makeFaviconPng(size)).metadata();
  if (meta.width !== size || meta.height !== size || meta.hasAlpha) {
    throw new Error(`Favicon ${size}px ist nicht korrekt.`);
  }
}

const ico = await readFile('public/favicon.ico');
if (
  ico.readUInt16LE(0) !== 0 ||
  ico.readUInt16LE(2) !== 1 ||
  ico.readUInt16LE(4) !== icoSizes.length
) {
  throw new Error('favicon.ico hat einen ungültigen Kopf.');
}

console.log(
  'Icons geschrieben: dunkel (192, 512, 1024, maskable 512, apple-touch 180, favicon.ico/png), ' +
    'hell (192, 512, 1024).',
);
