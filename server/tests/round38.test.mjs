import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { lernPageHtml, lernPaths, lernSitemapEntries } from '../../scripts/build-lernseiten.mjs';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const exists = (relative) => existsSync(path.join(root, relative));
const clean = (value) =>
  String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const BASE = 'https://phil089669.github.io/daily/';
const OG_IMAGE = `${BASE}start/assets/og-dayclear.jpg`;

const PAGES = [
  {
    key: 'home',
    file: 'site/home/index.html',
    url: `${BASE}`,
    title: 'Dayclear – Schule einfach im Griff',
    description:
      'Dayclear bringt Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus an einen Ort. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.',
  },
  {
    key: 'start',
    file: 'public/start/index.html',
    url: `${BASE}start/`,
    title: 'Dayclear: Dein Schulalltag an einem Ort',
    description:
      'Dayclear ist die App für Schülerinnen und Schüler: Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus an einem Ort. Deine Eingaben bleiben auf deinem Gerät.',
  },
  {
    key: 'app',
    file: 'app/index.html',
    url: `${BASE}app/`,
    title: 'Dayclear App – Aufgaben, Stundenplan und Lernen',
    description:
      'Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus in Dayclear. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.',
  },
  {
    key: 'legal',
    file: 'app/public/rechtliches/index.html',
    url: `${BASE}app/rechtliches/`,
    title: 'Rechtliches | Dayclear',
    description:
      'Rechtliche Angaben zu Dayclear auf einen Blick: Impressum, Datenschutz, AGB und Widerruf.',
  },
  {
    key: 'impressum',
    file: 'app/public/rechtliches/impressum/index.html',
    url: `${BASE}app/rechtliches/impressum/`,
    title: 'Impressum | Dayclear',
    description: 'Impressum von Dayclear: Anbieter und Kontakt.',
  },
  {
    key: 'datenschutz',
    file: 'app/public/rechtliches/datenschutz/index.html',
    url: `${BASE}app/rechtliches/datenschutz/`,
    title: 'Datenschutz | Dayclear',
    description:
      'Datenschutzerklärung von Dayclear: welche Daten auf deinem Gerät bleiben und wann Daten übertragen werden.',
  },
  {
    key: 'agb',
    file: 'app/public/rechtliches/agb/index.html',
    url: `${BASE}app/rechtliches/agb/`,
    title: 'AGB | Dayclear',
    description: 'Allgemeine Geschäftsbedingungen für kostenpflichtige Angebote von Dayclear.',
  },
  {
    key: 'widerruf',
    file: 'app/public/rechtliches/widerruf/index.html',
    url: `${BASE}app/rechtliches/widerruf/`,
    title: 'Widerruf | Dayclear',
    description: 'Widerrufsbelehrung und Muster-Widerrufsformular für Dayclear.',
  },
];

function metaTags(html) {
  return [...html.matchAll(/<meta\b[^>]*>/gis)].map((match) => {
    const attrs = {};
    for (const attr of match[0].matchAll(/([a-zA-Z][\w:-]*)="([^"]*)"/g)) attrs[attr[1]] = attr[2];
    return attrs;
  });
}
function meta(html, attr, key) {
  return metaTags(html).find((tag) => tag[attr] === key)?.content || '';
}
function linkHref(html, rel) {
  const tag = [...html.matchAll(/<link\b[^>]*>/gis)]
    .map((match) => match[0])
    .find((text) => new RegExp(`\\brel="${rel}"`, 'i').test(text));
  return tag?.match(/\bhref="([^"]*)"/i)?.[1] || '';
}
function titleOf(html) {
  return html.match(/<title>([^<]+)<\/title>/)?.[1] || '';
}
function pngSize(buffer) {
  assert.equal(buffer.toString('ascii', 1, 4), 'PNG', 'PNG-Signatur fehlt');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}
function icoEntries(buffer) {
  assert.equal(buffer.readUInt16LE(0), 0, 'ICO reserviert');
  assert.equal(buffer.readUInt16LE(2), 1, 'ICO Typ');
  const count = buffer.readUInt16LE(4);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    const at = 6 + i * 16;
    const width = buffer.readUInt8(at) || 256;
    const height = buffer.readUInt8(at + 1) || 256;
    const bytes = buffer.readUInt32LE(at + 8);
    const offset = buffer.readUInt32LE(at + 12);
    const data = buffer.subarray(offset, offset + bytes);
    assert.equal(data.toString('ascii', 1, 4), 'PNG', `ICO-Eintrag ${width}: kein PNG`);
    entries.push({ width, height, bytes: data.readUInt32BE(16), pngWidth: data.readUInt32BE(16) });
  }
  return entries;
}
function jpegSize(relative) {
  const buffer = readFileSync(path.join(root, relative));
  assert.equal(buffer[0], 0xff);
  assert.equal(buffer[1], 0xd8);
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const length = buffer.readUInt16BE(offset);
    if ([0xc0, 0xc1, 0xc2, 0xc3].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    }
    offset += length;
  }
  throw new Error('keine JPEG-Größe');
}

test('Runde 38: Jede öffentliche Seite hat eigene Meta-Angaben und eine Teilen-Vorschau', () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const page of PAGES) {
    assert.ok(exists(page.file), `${page.key}: Datei fehlt`);
    const html = read(page.file);
    assert.match(html, /<html lang="de"/, `${page.key}: Sprache fehlt`);
    const canonicalHref = linkHref(html, 'canonical');
    assert.equal(canonicalHref, page.url, `${page.key}: kanonische Adresse`);
    assert.equal(meta(html, 'name', 'robots'), 'index,follow', `${page.key}: robots`);
    if (page.key !== 'app') assert.ok(clean(html).length > 200, `${page.key}: zu wenig sichtbarer Text`);

    const title = titleOf(html);
    assert.equal(title, page.title, `${page.key}: Titel`);
    assert.ok(title.length <= 65, `${page.key}: Titel zu lang (${title.length})`);
    titles.add(title);
    const description = meta(html, 'name', 'description');
    assert.equal(description, page.description, `${page.key}: Beschreibung`);
    assert.ok(description.length >= 40 && description.length <= 170, `${page.key}: Beschreibungslänge ${description.length}`);
    descriptions.add(description);

    assert.equal(meta(html, 'property', 'og:type'), 'website', `${page.key}: og:type`);
    assert.equal(meta(html, 'property', 'og:locale'), 'de_DE', `${page.key}: og:locale`);
    assert.equal(meta(html, 'property', 'og:site_name'), 'Dayclear', `${page.key}: og:site_name`);
    assert.equal(meta(html, 'property', 'og:title'), title, `${page.key}: og:title`);
    const ogDescription = meta(html, 'property', 'og:description');
    assert.ok(ogDescription.length >= 40 && ogDescription.length <= 170, `${page.key}: og:description`);
    assert.equal(meta(html, 'property', 'og:url'), page.url, `${page.key}: og:url`);
    assert.equal(meta(html, 'property', 'og:image'), OG_IMAGE, `${page.key}: og:image`);
    assert.equal(meta(html, 'property', 'og:image:type'), 'image/jpeg', `${page.key}: og:image:type`);
    assert.equal(meta(html, 'property', 'og:image:width'), '1200', `${page.key}: og:image:width`);
    assert.equal(meta(html, 'property', 'og:image:height'), '630', `${page.key}: og:image:height`);
    assert.ok(meta(html, 'property', 'og:image:alt').length >= 30, `${page.key}: og:image:alt`);
    assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image', `${page.key}: twitter:card`);
    assert.equal(meta(html, 'name', 'twitter:title'), title, `${page.key}: twitter:title`);
    const twDescription = meta(html, 'name', 'twitter:description');
    assert.ok(twDescription.length >= 40 && twDescription.length <= 170, `${page.key}: twitter:description`);
    assert.equal(meta(html, 'name', 'twitter:image'), OG_IMAGE, `${page.key}: twitter:image`);
    assert.ok(meta(html, 'name', 'twitter:image:alt').length >= 30, `${page.key}: twitter:image:alt`);

    const iconLinks = [...html.matchAll(/<link\b[^>]*\brel="icon"[^>]*>/gi)].map((m) => m[0]).join('\n');
    assert.match(iconLinks, /favicon\.ico/, `${page.key}: favicon.ico fehlt`);
    assert.match(iconLinks, /16x16|dayclear-favicon-16\.png/, `${page.key}: 16px-Icon fehlt`);
    assert.match(iconLinks, /32x32|dayclear-favicon\.png/, `${page.key}: 32px-Icon fehlt`);
    assert.match(iconLinks, /48x48|dayclear-icon-48\.png/, `${page.key}: 48px-Icon fehlt`);
    const apple = [...html.matchAll(/<link\b[^>]*\brel="apple-touch-icon"[^>]*>/gi)].map((m) => m[0]).join('\n');
    assert.match(apple, /180x180/, `${page.key}: Apple-Touch-Icon fehlt`);

    for (const text of [title, description, ogDescription, twDescription]) {
      assert.equal(/Nr\.\s*1|Bewertungen|★|Millionen|Tausende|unschlagbar|Rabatt|Jetzt sichern|Aktion!/i.test(text), false, `${page.key}: Werbefloskel in „${text}“`);
      assert.equal(/\bIhnen\b|\bIhr(?:e|en|er|em|es)?\b/.test(text), false, `${page.key}: formelle Anrede in „${text}“`);
      assert.equal(/kommt bald|in Vorbereitung/i.test(text), false, `${page.key}: Platzhalter in „${text}“`);
    }
  }
  assert.equal(titles.size, PAGES.length, 'Titel müssen je Seite eindeutig sein');
  assert.equal(descriptions.size, PAGES.length, 'Beschreibungen müssen je Seite eindeutig sein');

  const og = 'public/start/assets/og-dayclear.jpg';
  assert.ok(exists(og), 'OG-Bild fehlt');
  assert.deepEqual(jpegSize(og), { width: 1200, height: 630 }, 'OG-Bild muss 1200x630 sein');
  assert.ok(statSync(path.join(root, og)).size <= 90 * 1024, 'OG-Bild zu schwer');
});

test('Runde 38: Sitemap, robots.txt und strukturierte Daten sind vollständig', () => {
  const robots = read('public/robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/daily\/$/m);
  assert.equal(/^Disallow: \/daily\/$/m.test(robots), false, 'Startseite darf indexiert werden');
  assert.equal(/^Disallow: \/daily\/app\/$/m.test(robots), false, 'App darf indexiert werden');
  assert.match(robots, /^Disallow: \/daily\/404\.html$/m);
  assert.match(robots, /^Disallow: \/daily\/app\/ocr\/$/m);
  for (const line of robots.split(/\r?\n/)) {
    const value = line.replace(/^(Allow|Disallow):\s*/, '').trim();
    if (/^(Allow|Disallow):/.test(line)) assert.ok(value.startsWith('/daily/'), `Regel außerhalb /daily/: ${line}`);
  }
  assert.match(robots, /^Sitemap: https:\/\/phil089669\.github\.io\/daily\/sitemap\.xml$/m);

  const sitemap = read('public/sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expected = [...PAGES.map((page) => page.url), ...lernSitemapEntries().map((entry) => entry.loc)];
  assert.deepEqual(locs, expected, 'Sitemap muss alle öffentlichen Seiten genau einmal enthalten');
  assert.equal(new Set(locs).size, locs.length, 'keine doppelten Sitemap-Einträge');
  assert.equal(locs.includes('https://phil089669.github.io/daily/404.html'), false);
  assert.ok(locs.every((loc) => loc.startsWith(BASE) && !loc.endsWith('index.html')), 'nur saubere Adressen unter /daily/');
  const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
  assert.equal(lastmods.length, locs.length);
  assert.ok(lastmods.every((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)));

  const structured = [];
  for (const file of ['site/home/index.html', 'public/start/index.html']) {
    const html = read(file);
    for (const match of html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
      const data = JSON.parse(match[1]);
      for (const item of data['@graph'] || [data]) structured.push(item);
    }
  }
  const appData = structured.filter((item) => item['@type'] === 'WebApplication');
  assert.ok(appData.length >= 1, 'WebApplication-Daten fehlen');
  for (const app of appData) {
    assert.equal(app.name, 'Dayclear');
    assert.equal(app.url, `${BASE}app/`);
    assert.equal(app.applicationCategory, 'EducationalApplication');
    assert.ok(app.operatingSystem);
    assert.equal(app.inLanguage, 'de');
    assert.equal(app.isAccessibleForFree, true);
    assert.equal(app.offers?.['@type'], 'Offer');
    assert.equal(app.offers?.price, '0');
    assert.equal(app.offers?.priceCurrency, 'EUR');
  }
  const siteData = structured.find((item) => item['@type'] === 'WebSite');
  assert.ok(siteData, 'WebSite-Daten fehlen');
  assert.equal(siteData.url, BASE);
  assert.equal(siteData.name, 'Dayclear');
  assert.equal(siteData.inLanguage, 'de');

  const startHtml = read('public/start/index.html');
  const visibleFaq = [...startHtml.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/gi)].map(
    (match) => ({ question: clean(match[1]), answer: clean(match[2]) }),
  );
  assert.equal(visibleFaq.length, 7, 'sieben sichtbare FAQ-Einträge erwartet');
  const faqData = structured.find((item) => item['@type'] === 'FAQPage');
  assert.ok(faqData, 'FAQPage-Daten fehlen');
  assert.equal(faqData.mainEntity.length, visibleFaq.length);
  faqData.mainEntity.forEach((entry, index) => {
    assert.equal(entry['@type'], 'Question');
    assert.equal(entry.name, visibleFaq[index].question, `FAQ ${index + 1}: Frage weicht vom sichtbaren Text ab`);
    assert.equal(entry.acceptedAnswer?.['@type'], 'Answer');
    assert.equal(entry.acceptedAnswer?.text, visibleFaq[index].answer, `FAQ ${index + 1}: Antwort weicht vom sichtbaren Text ab`);
  });
});

test('Runde 38: Favicon, Apple-Touch-Icon und Web-Manifest passen zusammen', async () => {
  const vite = read('app/vite.config.js');
  for (const marker of [
    "name: 'Dayclear – Schule einfach im Griff'",
    "short_name: 'Dayclear'",
    'Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus in Dayclear. Ohne Konto. Deine Eingaben bleiben auf deinem Gerät.',
    "background_color: '#060708'",
    "theme_color: '#060708'",
    "id: base",
    "start_url: base",
    "scope: base",
    "display: 'standalone'",
    'dayclear-icon-48.png',
    'dayclear-icon-192.png',
    'dayclear-icon-512.png',
    'dayclear-icon-1024.png',
    'dayclear-icon-maskable-512.png',
  ]) {
    assert.ok(vite.includes(marker), `Manifest: ${marker} fehlt`);
  }
  const appHtml = read('app/index.html');
  assert.equal(titleOf(appHtml), 'Dayclear App – Aufgaben, Stundenplan und Lernen');
  assert.equal(meta(appHtml, 'name', 'theme-color'), '#060708');
  assert.equal(meta(appHtml, 'name', 'apple-mobile-web-app-title'), 'Dayclear');
  assert.match(appHtml, /rel="apple-touch-icon" sizes="180x180" href="%BASE_URL%icons\/dayclear-icon-180\.png"/);
  for (const icon of [
    'dayclear-favicon.ico',
    'dayclear-favicon-16.png',
    'dayclear-favicon.png',
    'dayclear-icon-48.png',
    'dayclear-icon-180.png',
  ]) {
    assert.ok(appHtml.includes(icon), `App-HTML: ${icon} fehlt`);
  }

  const pngFiles = [
    ['app/public/icons/dayclear-favicon-16.png', 16],
    ['app/public/icons/dayclear-favicon.png', 32],
    ['app/public/icons/dayclear-icon-48.png', 48],
    ['app/public/icons/dayclear-icon-180.png', 180],
    ['app/public/icons/dayclear-icon-192.png', 192],
    ['app/public/icons/dayclear-icon-512.png', 512],
    ['app/public/icons/dayclear-icon-1024.png', 1024],
    ['app/public/icons/dayclear-icon-maskable-512.png', 512],
    ['public/favicon-16x16.png', 16],
    ['public/favicon-32x32.png', 32],
    ['public/favicon-48x48.png', 48],
    ['public/favicon.png', 32],
    ['public/apple-touch-icon.png', 180],
    ['public/icon-192.png', 192],
    ['public/icon-512.png', 512],
    ['public/icon-maskable-512.png', 512],
  ];
  for (const [file, size] of pngFiles) {
    assert.ok(exists(file), `${file} fehlt`);
    const bytes = readFileSync(path.join(root, file));
    assert.ok(bytes.length > 400, `${file}: wirkt wie ein Platzhalter`);
    assert.deepEqual(pngSize(bytes), { width: size, height: size }, `${file}: Maße`);
  }

  const appIco = readFileSync(path.join(root, 'app/public/icons/dayclear-favicon.ico'));
  const rootIco = readFileSync(path.join(root, 'public/favicon.ico'));
  assert.ok(appIco.equals(rootIco), 'Favicon im App- und Wurzelordner müssen gleich sein');
  for (const [label, buffer] of [['App', appIco], ['Wurzel', rootIco]]) {
    const entries = icoEntries(buffer);
    assert.equal(entries.length, 3, `${label}-ICO: drei Größen erwartet`);
    for (const size of [16, 32, 48]) {
      const entry = entries.find((item) => item.width === size);
      assert.ok(entry, `${label}-ICO: ${size}px fehlt`);
      assert.equal(entry.jpegWidth || entry.height, size);
      assert.equal(entry.pngWidth, size);
    }
  }

  const sharp = (await import('sharp')).default;
  for (const file of ['app/public/icons/dayclear-icon-192.png', 'app/public/icons/dayclear-icon-maskable-512.png']) {
    const { data, info } = await sharp(path.join(root, file)).raw().toBuffer({ resolveWithObject: true });
    const channels = info.channels;
    const [r, g, b] = [data[0], data[1], data[2]];
    assert.ok(Math.abs(r - 6) <= 1 && Math.abs(g - 7) <= 1 && Math.abs(b - 8) <= 1, `${file}: Startfarbe ist nicht #060708 (${r},${g},${b}, ${channels} Kanäle)`);
  }
  const icon192 = readFileSync(path.join(root, 'app/public/icons/dayclear-icon-192.png'));
  assert.ok(icon192.equals(readFileSync(path.join(root, 'public/icon-192.png'))), 'Wurzel-Icon 192 weicht vom App-Icon ab');
});

test('Runde 38: 404-Seite führt weiter und alle internen Links haben ein Ziel', () => {
  const page404 = read('public/404.html');
  assert.equal(titleOf(page404), 'Seite nicht gefunden | Dayclear');
  assert.equal(meta(page404, 'name', 'robots'), 'noindex,nofollow');
  assert.ok(meta(page404, 'name', 'description').length >= 40);
  assert.ok(page404.includes('Diese Seite gibt es nicht.'));
  assert.ok(page404.includes('href="/daily/app/"'), '404: Link zur App fehlt');
  assert.ok(page404.includes('href="/daily/"'), '404: Link zur Startseite fehlt');
  assert.ok(page404.includes('href="/daily/start/"'), '404: Link zu Start fehlt');
  assert.ok(page404.includes('href="/daily/app/rechtliches/"'), '404: Link zu Rechtliches fehlt');
  assert.equal(/<script\b/i.test(page404), false, '404 braucht kein Skript');
  assert.equal(/https?:\/\//i.test(page404), false, '404 bleibt ohne externe Abhängigkeiten');

  const pages = [
    ...PAGES.map((page) => page.file),
    'public/404.html',
  ];
  const pageUrls = new Map(PAGES.map((page) => [page.file, page.url]));
  pageUrls.set('public/404.html', `${BASE}404.html`);

  const ids = new Map();
  for (const file of pages) {
    const html = read(file);
    ids.set(file, new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])));
  }

  const lernHtmlByPath = new Map(lernPaths().map((entry) => [entry, lernPageHtml(entry)]));
  const sourceForPath = (pathname) => {
    if (pathname === '/daily' || pathname === '/daily/') return 'site/home/index.html';
    if (pathname === '/daily/lernen') return 'lernen:/lernen/';
    if (pathname.startsWith('/daily/lernen/')) return `lernen:${pathname.slice('/daily'.length)}`;
    if (pathname === '/daily/404.html') return 'public/404.html';
    if (pathname.startsWith('/daily/start/')) {
      let rel = pathname.slice('/daily/start/'.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      return `public/start/${rel}`;
    }
    if (pathname === '/daily/app/') return 'app/index.html';
    if (pathname.startsWith('/daily/app/rechtliches/')) {
      let rel = pathname.slice('/daily/app/rechtliches/'.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      return `app/public/rechtliches/${rel}`;
    }
    if (pathname.startsWith('/daily/app/')) {
      const rel = pathname.slice('/daily/app/'.length);
      if (rel === 'boot.css') return 'app/public/boot.css';
      return `app/public/${rel}`;
    }
    let rel = pathname.slice('/daily/'.length);
    if (!rel) return 'site/home/index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    return `public/${rel}`;
  };

  let checked = 0;
  for (const file of pages) {
    const raw = read(file);
    const html = file === 'app/index.html' ? raw.replaceAll('%BASE_URL%', '/daily/app/') : raw;
    const baseUrl = new URL(pageUrls.get(file), 'https://phil089669.github.io');
    const refs = [];
    for (const match of html.matchAll(/<(a|link|img|script)\b[^>]*>/gis)) {
      const tag = match[0];
      const name = match[1].toLowerCase();
      if (name === 'script') {
        const type = tag.match(/\btype="([^"]*)"/i)?.[1] || '';
        if (type === 'application/ld+json') continue;
        const src = tag.match(/\bsrc="([^"]*)"/i)?.[1];
        if (src) refs.push({ kind: 'src', value: src });
        continue;
      }
      if (name === 'img') {
        const src = tag.match(/\bsrc="([^"]*)"/i)?.[1];
        if (src) refs.push({ kind: 'src', value: src });
        continue;
      }
      if (name === 'link') {
        const rel = tag.match(/\brel="([^"]*)"/i)?.[1] || '';
        const href = tag.match(/\bhref="([^"]*)"/i)?.[1];
        if (href && !['canonical', 'sitemap'].includes(rel)) refs.push({ kind: 'link', value: href });
        continue;
      }
      const href = tag.match(/\bhref="([^"]*)"/i)?.[1];
      if (href !== undefined) refs.push({ kind: 'a', value: href });
    }
    for (const ref of refs) {
      assert.notEqual(ref.value.trim(), '', `${file}: leerer ${ref.kind}-Verweis`);
      assert.equal(ref.value.startsWith('javascript:'), false, `${file}: javascript-Link`);
      assert.equal(ref.value.startsWith('#') && ref.value === '#', false, `${file}: toter #-Link`);
      if (/^https?:\/\//i.test(ref.value)) {
        assert.ok(ref.value.startsWith(BASE), `${file}: externer Verweis ${ref.value}`);
        continue;
      }
      const resolved = new URL(ref.value, baseUrl);
      if (resolved.pathname === '/src/main.jsx') {
        assert.ok(exists('app/src/main.jsx'));
        checked += 1;
        continue;
      }
      assert.ok(resolved.pathname === '/daily' || resolved.pathname.startsWith('/daily/'), `${file}: Verweis außerhalb /daily/: ${ref.value}`);
      const target = sourceForPath(resolved.pathname);
      const lernKey = target.startsWith('lernen:') ? target.slice('lernen:'.length) : '';
      const targetExists = lernKey ? lernHtmlByPath.has(lernKey) : exists(target);
      assert.ok(targetExists, `${file}: ${ref.kind} ${ref.value} führt zu keiner Datei (${target})`);
      checked += 1;
      if (resolved.hash) {
        const anchor = decodeURIComponent(resolved.hash.slice(1));
        const targetHtml = lernKey ? lernHtmlByPath.get(lernKey) : null;
        const targetIds = ids.get(target) || new Set([...String(targetHtml ?? read(target)).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
        assert.ok(targetIds.has(anchor), `${file}: Anker #${anchor} fehlt in ${target}`);
      }
    }
  }
  assert.ok(checked >= 70, `zu wenige geprüfte Verweise: ${checked}`);
});

test('Runde 38: Öffentlicher Web-Build, Tempo-Budgets und Precache sind eingeordnet', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['build:web'], 'node scripts/build-public-web.mjs');
  const build = read('scripts/build-public-web.mjs');
  for (const marker of ['site/home/index.html', 'public', '404.html', 'icons/tagesklar-', 'dist']) {
    assert.ok(build.includes(marker), `build-public-web.mjs: ${marker} fehlt`);
  }
  assert.equal(/vite build --mode web/.test(pkg.scripts['build:web']), false, 'build:web baut nicht mehr die private App ins öffentliche Wurzelverzeichnis');

  const home = read('site/home/index.html');
  assert.ok(Buffer.byteLength(home) <= 20 * 1024, 'Startseite zu groß');
  assert.ok(Buffer.byteLength(read('public/404.html')) <= 12 * 1024, '404-Seite zu groß');
  assert.equal(/<script\b(?![^>]*type="application\/ld\+json")/i.test(home), false, 'Startseite braucht kein ausführbares Skript');
  assert.equal(/<link\b[^>]*rel="stylesheet"/i.test(home), false, 'Startseite lädt kein externes CSS');
  assert.equal(/https:\/\/fonts\.|cdn\./i.test(home + read('public/404.html') + read('public/start/index.html')), false, 'keine externen Schriften/CDNs');

  const vite = read('app/vite.config.js');
  for (const marker of [
    "'assets/libheif-js-*.js'",
    "'assets/pdf-*.js'",
    "'assets/pdf.worker.min-*.mjs'",
    "'assets/pdf.worker.min-*.js'",
    "'assets/jsQR-*.js'",
    "'assets/LearnTrainer-*.js'",
    "'assets/lazy-*.css'",
    "handler: 'CacheFirst'",
    "cacheName: 'dayclear-lazy-assets'",
    "statuses: [0, 200]",
  ]) {
    assert.ok(vite.includes(marker), `vite.config.js: ${marker} fehlt`);
  }
  assert.equal((vite.match(/runtimeCaching: \[/g) || []).length, 1, 'eine Runtime-Cache-Regel erwartet');
  assert.ok(vite.includes('urlPattern: /\\/daily\\/app\\/assets\\/.*\\.(?:js|mjs|css)$/i'), 'Runtime-Cache muss auf /daily/app/assets begrenzt sein');
});
