import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const icon = await readFile('public/icons/icon.svg');
const maskable = await readFile('public/icons/maskable.svg');

await sharp(icon).resize(192, 192).png().toFile('public/icons/icon-192.png');
await sharp(icon).resize(512, 512).png().toFile('public/icons/icon-512.png');
await sharp(maskable).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png');
await sharp(maskable).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png');

console.log('Icons geschrieben: icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png');
