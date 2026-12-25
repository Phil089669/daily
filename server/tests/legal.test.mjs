import { readAppSource } from './appSource.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  LEGAL_CHECKOUT_NOTE,
  LEGAL_PAGE_IDS,
  legalHref,
  legalRedirectTarget,
} from '../../app/src/legal.js';
import './payment.test.mjs';
import './examMode.test.mjs';
import './studyPlan.test.mjs';
import './readiness.test.mjs';
import './practiceRound.test.mjs';
import './examDay.test.mjs';
import './topicList.test.mjs';
import './topicProgress.test.mjs';
import './mockExam.test.mjs';
import './weekAhead.test.mjs';
import './dayGlance.test.mjs';
import './todayPage.test.mjs';
import './autoBackup.test.mjs';
import './studentDay.test.mjs';

const root = process.cwd();
const legalDir = path.join(root, 'app/public/rechtliches');
const source = (file) => readFileSync(path.join(root, file), 'utf8');
const readLegal = (relative) => readFileSync(path.join(legalDir, relative), 'utf8');
const PLACEHOLDER = '– bitte ergänzen –';

const pages = {
  uebersicht: 'index.html',
  impressum: 'impressum/index.html',
  datenschutz: 'datenschutz/index.html',
  agb: 'agb/index.html',
  widerruf: 'widerruf/index.html',
};

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('Rechtliches: fünf eigenständige Seiten, ohne Login und ohne JavaScript nutzbar', () => {
  assert.ok(existsSync(path.join(legalDir, 'rechtliches.css')), 'gemeinsame CSS-Datei fehlt');

  for (const [name, relative] of Object.entries(pages)) {
    const file = path.join(legalDir, relative);
    assert.ok(existsSync(file), `${name}: Datei fehlt`);
    const html = readFileSync(file, 'utf8');

    assert.match(html, /^<!doctype html>/i, `${name}: doctype fehlt`);
    assert.match(html, /<html lang="de">/, `${name}: Sprache fehlt`);
    assert.match(html, /name="viewport"/, `${name}: viewport fehlt`);
    assert.match(html, /<link rel="stylesheet" href="(?:\.\.\/)?rechtliches\.css" \/>/, `${name}: CSS fehlt`);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, `${name}: genau eine H1 erwartet`);
    assert.match(html, /<main\b[^>]*id="inhalt"/, `${name}: Hauptbereich mit Sprungziel fehlt`);
    assert.match(html, /class="skip-link"/, `${name}: Sprunglink fehlt`);
    assert.equal((html.match(/Stand:/g) || []).length, 1, `${name}: genau ein Stand-Hinweis erwartet`);
    assert.ok(html.includes(PLACEHOLDER), `${name}: sichtbarer Platzhalter fehlt`);

    // Static pages must work without the app shell or login. The only script is the
    // optional external theme helper; all content works without it.
    const scripts = html.match(/<script\b[^>]*>\s*<\/script>/gi) || [];
    assert.equal(scripts.length, 1, `${name}: genau das externe Theme-Skript erwartet`);
    assert.match(
      scripts[0],
      /^<script src="(?:\.\.\/)?theme\.js" defer><\/script>$/,
      `${name}: Theme-Skript muss extern und relativ geladen werden`,
    );
    assert.equal((html.match(/<script\b/gi) || []).length, 1, `${name}: kein weiteres JavaScript`);
    assert.doesNotMatch(html, /<form\b/i, `${name}: darf kein Login-Formular enthalten`);
    assert.doesNotMatch(html, /type="password"/i, `${name}: darf kein Passwortfeld enthalten`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${name}: keine Inline-Ereignisse`);
    assert.doesNotMatch(html, /\sstyle\s*=/i, `${name}: keine Inline-Styles`);
    assert.doesNotMatch(html, /javascript:/i, `${name}: keine javascript-Links`);
    assert.doesNotMatch(html, /(?:href|src)="\/(?!\/)/, `${name}: keine absoluten Pfade fuer lokale Dateien`);
    const materialUrls = [...html.matchAll(/https?:\/\/[^\s"'<>]+/g)].map((match) => match[0]);
    assert.ok(
      materialUrls.every(
        (url) =>
          url.startsWith('https://phil089669.github.io/daily/app/rechtliches/') ||
          url === 'https://phil089669.github.io/daily/start/assets/og-dayclear.jpg',
      ),
      `${name}: nur eigene Kanonisch-/OG-Adressen`,
    );
    const bodyOnly = html.replace(/<head>[\s\S]*?<\/head>/i, '');
    assert.doesNotMatch(bodyOnly, /https?:\/\//i, `${name}: keine externen URLs im Inhalt`);
  }

  const css = readLegal('rechtliches.css');
  assert.match(css, /max-width:\s*700px/, 'Lesespalte darf höchstens 700 px breit sein');
  assert.match(css, /:focus-visible/, 'Tastaturfokus muss sichtbar sein');
  assert.match(css, /scroll-margin-top/, 'Sprungziele brauchen Abstand');
  assert.match(css, /\.placeholder\s*\{/, 'Platzhalter braucht eine klare Markierung');
  for (const match of css.matchAll(/max-width:\s*(\d+)px/g)) {
    assert.ok(Number(match[1]) <= 700, `Spalte darf höchstens 700 px breit sein: ${match[0]}`);
  }
});

test('Rechtliches: Platzhalter stehen an allen fehlenden Angaben', () => {
  const expected = {
    impressum: ['Anbieter', 'Name', 'Anschrift', 'E-Mail', 'USt'],
    datenschutz: [
      'Name',
      'Anschrift',
      'E-Mail',
      'Anbieter',
      'Zahlungsanbieter',
      'Laufzeiten',
      'Aufsichtsbehörde',
    ],
    agb: ['Name', 'Anschrift', 'E-Mail', 'Laufzeiten', 'Zahlungsanbieter'],
    widerruf: ['Name', 'Anschrift', 'E-Mail', 'Zahlungsanbieter', 'Laufzeiten'],
  };

  for (const [name, fields] of Object.entries(expected)) {
    const html = readLegal(pages[name]);
    for (const field of fields) {
      const pattern = new RegExp(`${escapeRegex(field)}[\\s\\S]{0,220}?${escapeRegex(PLACEHOLDER)}`);
      assert.match(html, pattern, `${name}: Platzhalter bei „${field}“ fehlt`);
    }
  }

  for (const relative of Object.values(pages)) {
    const html = readLegal(relative);
    assert.ok(html.includes(`<mark class="placeholder">${PLACEHOLDER}</mark>`), `${relative}: Markierung fehlt`);
  }

  const muster = /<section id="muster">[\s\S]*?<\/section>/.exec(readLegal(pages.widerruf))[0];
  const providerBlock = muster.slice(0, muster.indexOf('Hiermit widerrufe ich'));
  const consumerFields = muster.slice(muster.indexOf('Hiermit widerrufe ich'));
  assert.equal((providerBlock.match(/class="placeholder"/g) || []).length, 3, 'Musterformular: Anbieterkontakt braucht Platzhalter');
  assert.equal(consumerFields.includes(PLACEHOLDER), false, 'Musterformular: Felder zum Ausfüllen sind keine Anbieter-Platzhalter');
  assert.ok((muster.match(/class="fill-line"/g) || []).length >= 7, 'Musterformular: Schreiblinien fehlen');
});

test('Rechtliches: Übersicht hat fünf Einträge mit Satz und Link', () => {
  const html = readLegal(pages.uebersicht);
  const entries = html.match(/<li class="legal-entry">[\s\S]*?<\/li>/g) || [];
  assert.equal(entries.length, 5, 'fünf Einträge erwartet');

  const titles = ['Impressum', 'Datenschutz', 'AGB', 'Widerruf', 'Rechtliches'];
  const links = [
    'impressum/index.html',
    'datenschutz/index.html',
    'agb/index.html',
    'widerruf/index.html',
    'index.html',
  ];

  entries.forEach((entry, index) => {
    assert.match(entry, new RegExp(`<h2>${titles[index]}</h2>`), `Titel ${titles[index]} fehlt`);
    const paragraph = /<p>([\s\S]*?)<\/p>/.exec(entry);
    assert.ok(paragraph && stripTags(paragraph[1]).length >= 12, `${titles[index]}: Satz fehlt`);
    assert.match(
      entry,
      new RegExp(`<a class="legal-entry__link" href="${escapeRegex(links[index])}"`),
      `${titles[index]}: Link fehlt`,
    );
  });
});

test('Rechtliches: alle Links und Sprungmarken sind gültig', () => {
  for (const [name, relative] of Object.entries(pages)) {
    const file = path.join(legalDir, relative);
    const html = readFileSync(file, 'utf8');
    const hrefs = [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(hrefs.length >= 2, `${name}: zu wenige Links`);

    for (const href of hrefs) {
      if (href.startsWith('#')) {
        const id = href.slice(1);
        assert.match(html, new RegExp(`\\bid="${escapeRegex(id)}"`), `${name}: Sprungziel ${href} fehlt`);
        continue;
      }
      assert.doesNotMatch(href, /^[a-z][a-z0-9+.-]*:/i, `${name}: externer Link ${href}`);
      const [pathname] = href.split('#');
      let target = path.resolve(path.dirname(file), pathname);
      if (existsSync(target) && statSync(target).isDirectory()) target = path.join(target, 'index.html');
      assert.ok(existsSync(target), `${name}: Linkziel ${href} fehlt`);
      assert.ok(target.startsWith(legalDir), `${name}: Linkziel ${href} liegt außerhalb von Rechtliches`);
    }
  }

  for (const name of ['datenschutz', 'agb', 'widerruf']) {
    const html = readLegal(pages[name]);
    const toc = /<nav class="legal-toc"[\s\S]*?<\/nav>/.exec(html);
    assert.ok(toc, `${name}: Inhaltsverzeichnis fehlt`);
    const anchors = [...toc[0].matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
    assert.ok(anchors.length >= 5, `${name}: zu wenige Sprungmarken`);
    for (const id of anchors) {
      assert.match(html, new RegExp(`<section id="${escapeRegex(id)}">`), `${name}: Abschnitt ${id} fehlt`);
    }
  }
});

test('Rechtliches: keine Em-Dashes, keine Anbieternamen und keine Technik-Interna', () => {
  const files = [
    ...Object.values(pages).map((relative) => `app/public/rechtliches/${relative}`),
    'app/public/rechtliches/rechtliches.css',
    'app/src/legal.js',
    'app/src/CheckoutLegalNotice.jsx',
  ];
  for (const file of files) {
    const text = source(file);
    assert.doesNotMatch(text, /—/, `${file}: Em-Dash gefunden`);
  }

  for (const [name, relative] of Object.entries(pages)) {
    const text = stripTags(readLegal(relative));
    assert.doesNotMatch(
      text,
      /Google|Gemini|OpenAI|DeepSeek|libheif|PDF\.js|IndexedDB|localStorage|sessionStorage|CORS|1600 px|HEIC|WebAssembly/i,
      `${name}: Anbieter- oder Technikname gefunden`,
    );
  }
});

test('Rechtliches: verlinkt in App-Fuß, Startbereich und Bezahlbereich, Checkout-Hinweis bereit', () => {
  const app = readAppSource();
  const intro = source('app/src/IntroSlides.jsx');
  const pro = source('app/src/ProView.jsx');
  const notice = source('app/src/CheckoutLegalNotice.jsx');
  const css = source('app/src/public.css');
  const vite = source('app/vite.config.js');

  assert.match(app, /<footer className="app-footer">/);
  assert.match(app, /app-footer__overview" href=\{legalHref\(''\)\}/);
  assert.match(intro, /className="dc-intro__legal"[\s\S]{0,120}legalHref\(''\)/);
  assert.match(pro, /import CheckoutLegalNotice from '\.\/CheckoutLegalNotice\.jsx'/);
  assert.match(pro, /<CheckoutLegalNotice className="pro-checkout-legal" \/>/);
  assert.match(pro, /href=\{legalHref\(''\)\}/);

  assert.equal(LEGAL_CHECKOUT_NOTE, 'Mit dem Kauf akzeptierst du AGB und Widerrufsbelehrung');
  assert.match(notice, /LEGAL_CHECKOUT_NOTE\.split\('AGB'\)/);
  assert.match(notice, /afterAgb\.split\('Widerrufsbelehrung'\)/);
  assert.match(notice, /legalHref\('agb'\)/);
  assert.match(notice, /legalHref\('widerruf'\)/);
  assert.doesNotMatch(notice, /export \{ LEGAL_CHECKOUT_NOTE \}/, 'kein doppelter Export');
  assert.doesNotMatch(notice, /<\/a>\./, 'kein zusätzlicher Schlusspunkt neben LEGAL_CHECKOUT_NOTE');

  assert.equal(legalHref(''), '/rechtliches/');
  assert.equal(legalHref('impressum'), '/rechtliches/impressum/');
  assert.equal(legalHref('datenschutz'), '/rechtliches/datenschutz/');
  assert.equal(legalHref('agb'), '/rechtliches/agb/');
  assert.equal(legalHref('widerruf'), '/rechtliches/widerruf/');
  assert.deepEqual([...LEGAL_PAGE_IDS], ['impressum', 'datenschutz', 'agb', 'widerruf']);

  for (const id of LEGAL_PAGE_IDS) {
    assert.equal(legalRedirectTarget(`/rechtliches/${id}`), `/rechtliches/${id}/`);
    assert.equal(legalRedirectTarget(`/rechtliches/${id}`, '?x=1', '#abschnitt'), `/rechtliches/${id}/?x=1#abschnitt`);
    assert.equal(legalRedirectTarget(`/rechtliches/${id}/`), null);
  }
  assert.equal(legalRedirectTarget('/rechtliches'), '/rechtliches/');
  assert.equal(legalRedirectTarget('/rechtliches/'), null);
  assert.equal(legalRedirectTarget('/'), null);
  assert.equal(legalRedirectTarget('/rechtliches/impressum/index.html'), null);
  assert.equal(legalRedirectTarget('/rechtliches/unbekannt'), null);
  assert.match(source('app/src/main.jsx'), /legalRedirectTarget\(window\.location\.pathname/);
  assert.match(source('app/src/main.jsx'), /window\.location\.replace\(legalTarget\)/);

  assert.match(css, /\.app-footer\s*\{/);
  assert.doesNotMatch(css, /\.setup-[a-z]/, 'Alte Wizard-Styles sind entfernt.');
  assert.match(css, /\.dc-setup-root\s*\{/);
  assert.match(css, /\.dc-intro__legal\s*\{/);
  assert.match(css, /\.checkout-legal\s*\{/);

  // The delivered index.html carries a static legal link in the loading shell,
  // so it is visible before React mounts and when JavaScript is unavailable.
  const indexHtml = source('app/index.html');
  assert.match(indexHtml, /<a class="boot-legal" href="%BASE_URL%rechtliches\/">Rechtliches<\/a>/);
  assert.match(source('app/public/boot.css'), /\.boot-legal\s*\{/);

  // Static HTML and CSS in public/ are copied into the build and precached for offline use.
  assert.match(vite, /globPatterns:\s*\['\*\*\/\*\.\{js,mjs,css,html,svg,png,ico,webp,woff2\}'\]/);
  assert.doesNotMatch(vite, /rechtliches/);
});
