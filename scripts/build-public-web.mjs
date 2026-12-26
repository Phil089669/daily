/**
 * Builds the public static web root for https://<user>.github.io/daily/.
 * The private local app stays on `npm run build`; the public app lives in
 * dist/app/ and is built separately by `npm run build:app`.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeLernPages, writeSitemap } from './build-lernseiten.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const home = path.join(root, 'site/home/index.html');

if (!existsSync(home)) throw new Error('Public Startseite fehlt: site/home/index.html');
if (!existsSync(path.join(publicDir, '404.html'))) throw new Error('404-Seite fehlt: public/404.html');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// Copy the public static files. Private Tagesklar icons and notification code
// stay out of the public deployment.
cpSync(publicDir, dist, {
  recursive: true,
  filter(source) {
    const rel = path.relative(publicDir, source).replace(/\\/g, '/');
    if (rel.startsWith('icons/tagesklar-')) return false;
    if (rel === 'sw-notifications.js') return false;
    return true;
  },
});

// The public Startseite uses absolute /daily/ paths and inline CSS, so it can
// be copied as-is. No private app HTML or assets are written to the web root.
writeFileSync(path.join(dist, 'index.html'), readFileSync(home, 'utf8'));

// Runde 42: die öffentlichen Lernseiten unter /daily/lernen/ werden aus dem
// Übungsbestand erzeugt; die Sitemap listet sie zusammen mit den festen Seiten.
const lern = writeLernPages(dist);
writeSitemap(dist);
console.log(
  `Public web root written to dist/ (Startseite, Start, 404, robots, icons, ${lern.pages} Lernseiten, Sitemap)`,
);
