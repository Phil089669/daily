import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { addDays } from '../../src/lib/dates.js';
import { AI_PLANS, formatActionsCount, formatEuroCents, formatPlanActionLine } from '../../src/lib/aiPlans.js';
import { PAYMENT_CONNECTED } from '../../app/src/payment.js';
import {
  buildFinalExamOverview,
  buildFinalExamRecord,
  finalExamOverflowNotice,
} from '../../app/src/finalExam.js';
import { setTopicStatusInLearning } from '../../app/src/topicList.js';
import { lernSitemapEntries } from '../../scripts/build-lernseiten.mjs';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const sizeOf = (relative) => statSync(path.join(root, relative)).size;

const landingDir = 'public/start';
const landingHtml = read(`${landingDir}/index.html`);
const landingCss = read(`${landingDir}/assets/landing.css`);
const clean = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const landingText = clean(landingHtml);

function webpSize(relative) {
  const buffer = readFileSync(path.join(root, relative));
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF', `${relative}: kein RIFF`);
  assert.equal(buffer.toString('ascii', 8, 12), 'WEBP', `${relative}: kein WEBP`);
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
  }
  if (chunk === 'VP8 ') {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  throw new Error(`${relative}: unbekannter WebP-Chunk ${chunk}`);
}

function jpegSize(relative) {
  const buffer = readFileSync(path.join(root, relative));
  assert.equal(buffer[0], 0xff, `${relative}: kein JPEG`);
  assert.equal(buffer[1], 0xd8, `${relative}: kein JPEG`);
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
      return {
        height: buffer.readUInt16BE(offset + 3),
        width: buffer.readUInt16BE(offset + 5),
      };
    }
    offset += length;
  }
  throw new Error(`${relative}: keine JPEG-Größe gefunden`);
}

test('Runde 12: Startseite ist statisch, lesbar und ohne erfundene Angaben', () => {
  assert.ok(existsSync(path.join(root, landingDir, 'index.html')));
  assert.ok(existsSync(path.join(root, landingDir, 'assets/landing.css')));
  assert.match(landingHtml, /^<!doctype html>/i);
  assert.match(landingHtml, /<html lang="de">/);
  assert.match(landingHtml, /name="viewport" content="width=device-width, initial-scale=1"/);
  assert.match(landingHtml, /name="robots" content="index,follow"/);
  assert.match(landingHtml, /class="skip" href="#inhalt"/);
  assert.match(landingHtml, /<main id="inhalt">/);
  assert.equal((landingHtml.match(/<h1\b/g) || []).length, 1, 'genau eine H1');
  assert.ok((landingHtml.match(/<h2\b/g) || []).length >= 5, 'Abschnitte brauchen H2');
  assert.equal((landingHtml.match(/<script\b(?![^>]*type="application\/ld\+json")/gi) || []).length, 0, 'kein ausführbares JavaScript');
  assert.doesNotMatch(landingHtml, /<style\b/i);
  assert.doesNotMatch(landingHtml, /\sstyle\s*=/i, 'keine Inline-Styles');
  assert.doesNotMatch(landingHtml, /\son[a-z]+\s*=/i, 'keine Inline-Ereignisse');
  assert.doesNotMatch(landingHtml, /<form\b/i, 'kein Formular');
  assert.doesNotMatch(landingHtml, /javascript:/i);
  assert.doesNotMatch(landingHtml, /Tagesklar/i, 'öffentliche Seite heißt Dayclear');
  assert.doesNotMatch(landingHtml, /bitte ergänzen|Lorem ipsum/i);
  assert.doesNotMatch(landingCss, /@import|url\s*\(|https?:\/\//i, 'CSS lädt nichts nach');
  assert.match(landingCss, /:focus-visible/);
  assert.match(landingCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(landingCss, /@media \(max-width: 900px\)/);
  assert.match(landingCss, /@media \(max-width: 560px\)/);
  assert.match(landingCss, /system-ui/, 'Systemschriften statt Webfonts');

  // Hero: was Dayclear ist und für wen, in einem Satz.
  const h1 = landingHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  assert.equal(clean(h1), 'Dein Schulalltag an einem Ort.');
  assert.match(
    landingText,
    /Dayclear ist die App für Schülerinnen und Schüler: Stundenplan, Aufgaben, Karteikarten und Prüfungsmodus an einem Ort\./,
    'ein Satz mit Angebot und Zielgruppe',
  );
  assert.match(landingText, /Für Schülerinnen und Schüler/);

  // Fake-Bewertungen, Nutzerzahlen oder erfundene Superlative sind tabu.
  assert.doesNotMatch(
    landingText,
    /Bewertungen|Sterne|★|Nutzerzahlen|Downloads|Millionen|Tausende von|Schüler vertrauen|beliebt bei|Nr\.\s*1/i,
  );

  // Externe URLs nur als eigene Canonical-/OG-Adressen.
  const urls = [...landingHtml.matchAll(/https?:\/\/[^\s"'<>]+/g)].map((match) => match[0]);
  assert.ok(urls.length >= 4, 'Canonical und OG-Adressen vorhanden');
  for (const url of urls) {
    assert.ok(
      url.startsWith('https://phil089669.github.io/daily/') || url === 'https://schema.org',
      `unerwartete externe URL: ${url}`,
    );
  }
});

test('Runde 12: Titel, Beschreibung, Vorschaubild, Sitemap und robots.txt stimmen', () => {
  const title = landingHtml.match(/<title>([^<]+)<\/title>/)?.[1] || '';
  assert.ok(title.startsWith('Dayclear:'), title);
  assert.ok(title.length <= 65, `Titel zu lang: ${title.length}`);
  const description = landingHtml.match(/<meta\s+name="description"\s+content="([^"]+)"/)?.[1] || '';
  assert.ok(description.length >= 120 && description.length <= 170, `${description.length} Zeichen`);
  assert.match(description, /Dayclear/);
  assert.match(description, /Schüler/);

  assert.ok(
    landingHtml.includes(
      '<link rel="canonical" href="https://phil089669.github.io/daily/start/" />',
    ),
  );
  assert.match(landingHtml, /<meta property="og:type" content="website" \/>/);
  assert.match(landingHtml, /<meta property="og:title" content="Dayclear: Dein Schulalltag an einem Ort" \/>/);
  assert.match(landingHtml, /<meta property="og:url" content="https:\/\/phil089669\.github\.io\/daily\/start\/" \/>/);
  assert.match(
    landingHtml,
    /<meta\s+property="og:image"\s+content="https:\/\/phil089669\.github\.io\/daily\/start\/assets\/og-dayclear\.jpg"/,
  );
  assert.match(landingHtml, /<meta property="og:image:width" content="1200" \/>/);
  assert.match(landingHtml, /<meta property="og:image:height" content="630" \/>/);
  assert.match(landingHtml, /<meta name="twitter:card" content="summary_large_image" \/>/);
  assert.match(
    landingHtml,
    /<link\s+rel="sitemap"\s+type="application\/xml"\s+href="https:\/\/phil089669\.github\.io\/daily\/sitemap\.xml"/,
  );
  assert.match(landingHtml, /<link\s+rel="preload"\s+as="image"\s+href="\.\/assets\/app-heute\.webp"/);

  const og = 'public/start/assets/og-dayclear.jpg';
  assert.ok(existsSync(path.join(root, og)), 'Vorschaubild fehlt');
  assert.deepEqual(jpegSize(og), { width: 1200, height: 630 });
  assert.ok(sizeOf(og) <= 90 * 1024, 'Vorschaubild zu schwer');

  const robots = read('public/robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/daily\/$/m);
  assert.match(robots, /^Disallow: \/daily\/404\.html$/m);
  assert.match(robots, /^Sitemap: https:\/\/phil089669\.github\.io\/daily\/sitemap\.xml$/m);
  assert.equal(/^Disallow: \/daily\/$/m.test(robots), false);
  assert.equal(/^Disallow: \/daily\/app\/$/m.test(robots), false);

  const sitemap = read('public/sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expectedLocs = [
    'https://phil089669.github.io/daily/',
    'https://phil089669.github.io/daily/start/',
    'https://phil089669.github.io/daily/app/',
    'https://phil089669.github.io/daily/app/rechtliches/',
    'https://phil089669.github.io/daily/app/rechtliches/impressum/',
    'https://phil089669.github.io/daily/app/rechtliches/datenschutz/',
    'https://phil089669.github.io/daily/app/rechtliches/agb/',
    'https://phil089669.github.io/daily/app/rechtliches/widerruf/',
  ];
  const learnLocs = lernSitemapEntries().map((entry) => entry.loc);
  assert.deepEqual(locs, [...expectedLocs, ...learnLocs], 'Sitemap enthält feste Seiten und alle Lernseiten');
  assert.ok(locs.every((loc) => loc.startsWith('https://phil089669.github.io/daily/')), 'nur öffentliche Seiten unter /daily/');
});

test('Runde 12: Vier echte Funktionen, echte Screenshots und relative Links', () => {
  const featureTitles = [...landingHtml.matchAll(/<h3 id="feature-[^"]+">([^<]+)<\/h3>/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(featureTitles, ['Stundenplan', 'Aufgaben', 'Karten', 'Prüfungsmodus']);

  const shots = [
    ['app-heute.webp', 640, 1385],
    ['app-stundenplan.webp', 560, 1212],
    ['app-aufgaben.webp', 560, 1212],
    ['app-karten-ueben.webp', 560, 1212],
    ['app-abschlusspruefung.webp', 560, 1212],
  ];
  let totalImages = 0;
  for (const [file, width, height] of shots) {
    const relative = `public/start/assets/${file}`;
    assert.ok(existsSync(path.join(root, relative)), `${file} fehlt`);
    assert.deepEqual(webpSize(relative), { width, height }, `${file}: Maße`);
    const bytes = sizeOf(relative);
    totalImages += bytes;
    assert.ok(bytes <= 45 * 1024, `${file} zu schwer (${bytes} Bytes)`);
    assert.ok(landingHtml.includes(`src="./assets/${file}"`), `${file}: nicht eingebunden`);
  }
  assert.ok(totalImages <= 150 * 1024, `Screenshots zusammen zu schwer: ${totalImages}`);

  const imgTags = [...landingHtml.matchAll(/<img\b[^>]*>/gs)].map((match) => match[0]);
  for (const [file, width, height] of shots) {
    const tag = imgTags.find((entry) => entry.includes(file));
    assert.ok(tag, `${file}: img fehlt`);
    assert.match(tag, new RegExp(`width="${width}"`), `${file}: width fehlt`);
    assert.match(tag, new RegExp(`height="${height}"`), `${file}: height fehlt`);
  }
  assert.equal(imgTags.length, 7, 'zwei kleine Marken-Icons plus fünf Screenshots');
  const heroTag = imgTags.find((tag) => tag.includes('app-heute.webp'));
  assert.match(heroTag, /fetchpriority="high"/);
  assert.doesNotMatch(heroTag, /loading="lazy"/);
  assert.match(heroTag, /alt="Echte Dayclear-App/);
  for (const [file] of shots.slice(1)) {
    const tag = imgTags.find((entry) => entry.includes(file));
    assert.match(tag, /loading="lazy"/, `${file}: lazy loading fehlt`);
    assert.match(tag, /alt="[^"]{20,}"/, `${file}: Alt-Text fehlt`);
  }

  const assetFiles = readdirSync(path.join(root, 'public/start/assets')).sort();
  assert.deepEqual(assetFiles, [
    'app-abschlusspruefung.webp',
    'app-aufgaben.webp',
    'app-heute.webp',
    'app-karten-ueben.webp',
    'app-stundenplan.webp',
    'landing.css',
    'og-dayclear.jpg',
  ]);
  assert.ok(existsSync(path.join(root, 'app/public/icons/dayclear-favicon.png')));
  assert.ok(existsSync(path.join(root, 'app/public/icons/dayclear-icon-180.png')));
  assert.ok(landingHtml.includes('href="/daily/favicon.ico"'));

  // Alle Links bleiben relativ und führen zu echten Zielen.
  const hrefs = [...landingHtml.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(hrefs.length >= 12);
  for (const href of hrefs) {
    assert.ok(!href.startsWith('/') && !/^https?:/i.test(href), `Link muss relativ sein: ${href}`);
  }
  assert.ok(hrefs.filter((href) => href === '../app/').length >= 3, 'App-öffnen-CTA fehlt');
  assert.ok(hrefs.includes('./'));
  assert.ok(hrefs.includes('#funktionen') && hrefs.includes('#plaene') && hrefs.includes('#fragen'));
  for (const slug of ['impressum', 'datenschutz', 'agb', 'widerruf']) {
    assert.ok(
      hrefs.includes(`../app/rechtliches/${slug}/`),
      `Rechtslink ${slug} fehlt`,
    );
    assert.ok(
      existsSync(path.join(root, `app/public/rechtliches/${slug}/index.html`)),
      `Rechtsseite ${slug} fehlt`,
    );
  }
  assert.ok(sizeOf('public/start/index.html') <= 26 * 1024);
  assert.ok(sizeOf('public/start/assets/landing.css') <= 15 * 1024);
  const initial =
    sizeOf('public/start/index.html') +
    sizeOf('public/start/assets/landing.css') +
    sizeOf('public/start/assets/app-heute.webp') +
    sizeOf('app/public/icons/dayclear-favicon.png');
  assert.ok(initial <= 90 * 1024, `Startpayload zu groß: ${initial} Bytes`);
});

test('Runde 12: Pläne und Preise kommen aus aiPlans.js, Bezahlung bleibt ehrlich', () => {
  assert.equal(PAYMENT_CONNECTED, false, 'Bei angeschlossener Bezahlung muss die Startseite angepasst werden');
  assert.equal(AI_PLANS.length, 5);
  for (const plan of AI_PLANS) {
    const monthly = formatEuroCents(plan.priceMonthlyCents);
    assert.ok(landingText.includes(plan.name), `${plan.name} fehlt`);
    assert.ok(
      landingText.includes(`${monthly} im Monat`) || landingText.includes(`${monthly} 3 KI-Aktionen`) || landingText.includes(` ${monthly} `),
      `${plan.name}: Monatspreis ${monthly} fehlt`,
    );
    if (plan.actionsPerMonth != null) {
      const actionLine = `${formatActionsCount(plan.actionsPerMonth)} KI-Aktionen pro Monat`;
      assert.ok(landingText.includes(actionLine), `${plan.name}: ${actionLine} fehlt`);
      if (plan.fairUse) assert.ok(landingText.includes(`${actionLine} (Fair Use)`));
    } else {
      assert.ok(landingText.includes('Keine Monatsgrenze in der App'), 'Unlimited: keine Monatsgrenze fehlt');
      assert.match(formatPlanActionLine(plan), /Keine Monatsgrenze in der App · eigener KI-Schlüssel · Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat/);
      assert.ok(landingText.includes('Für alle, die täglich mit KI lernen.'), 'Unlimited: Beschreibung fehlt');
    }
    if (plan.priceYearlyCents != null) {
      assert.ok(
        landingText.includes(`oder ${formatEuroCents(plan.priceYearlyCents)} im Jahr`),
        `${plan.name}: Jahrespreis fehlt`,
      );
    }
  }
  assert.ok(landingText.includes('Limited 1,49 € im Monat'));
  assert.ok(landingText.includes('Pro 4,99 € im Monat'));
  assert.ok(landingText.includes('oder 39,99 € im Jahr'));
  assert.ok(landingText.includes('Alles 9,99 € im Monat'));
  assert.ok(landingText.includes('Unlimited 19,99 € im Monat'));
  assert.ok(landingText.includes('oder 149,99 € im Jahr'));
  assert.ok(landingText.includes('Frei 0 €'));
  assert.ok(landingText.includes('eigenen Schlüssel'));
  assert.ok(landingText.includes('Höchstens 8 KI-Aufrufe pro Tag und 248 im Monat'));
  assert.equal(landingText.includes('faire Tagesgrenze'), false, 'keine veraltete Tagesgrenze');
  assert.equal(landingText.includes('noch nicht buchbar'), false, 'keine veraltete Buchbarkeit');

  // Keine weiteren Eurobeträge, die nicht aus den echten Plänen stammen.
  const amounts = [...new Set([...landingText.matchAll(/(\d+(?:[.,]\d+)?)\s*€/g)].map((match) => `${match[1]} €`))].sort();
  const planAmounts = [
    ...new Set(
      AI_PLANS.flatMap((plan) =>
        [plan.priceMonthlyCents, plan.priceYearlyCents]
          .filter((cents) => cents != null)
          .map((cents) => `${formatEuroCents(cents)}`),
      ),
    ),
  ].sort();
  assert.deepEqual(amounts, planAmounts, `Eurobeträge weichen von aiPlans.js ab: ${amounts.join(', ')}`);

  assert.match(landingText, /Die Bezahlung ist nicht\s+angeschlossen\./);
  assert.match(landingText, /kaufen, abonnieren oder wechseln kannst\s+du nichts\./);
  assert.match(landingText, /Es entstehen keine Kosten\./);
  assert.match(landingText, /Was ist eine KI-Aktion\?/);
  assert.match(landingText, /Bei Alles und Unlimited gilt Fair Use/);
});

test('Runde 12: Häufige Fragen, Datenschutz in einem Satz und Rechtslinks', () => {
  const details = [...landingHtml.matchAll(/<details>([\s\S]*?)<\/details>/g)];
  assert.equal(details.length, 7, 'sieben häufige Fragen');
  for (const [, inner] of details) {
    assert.match(inner, /<summary>[^<]{5,}<\/summary>/);
    assert.match(inner, /<p>[\s\S]{30,}<\/p>/);
  }
  assert.doesNotMatch(landingHtml, /<details open/i, 'Fragen starten zugeklappt');
  assert.match(landingText, /Was kostet Dayclear\?/);
  assert.match(landingText, /Brauche ich ein Konto\?/);
  assert.match(landingText, /Wo bleiben meine Daten\?/);
  assert.match(landingText, /Bekomme ich meinen Stundenplan aus WebUntis\?/);

  const privacyBlock = landingHtml.match(
    /<section class="privacy"[\s\S]*?<p>([\s\S]*?)<\/p>/,
  )?.[1];
  assert.ok(privacyBlock, 'Datenschutz-Absatz fehlt');
  const privacySentence = clean(privacyBlock.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, ''));
  assert.equal(
    privacySentence,
    'Dayclear speichert deine Eingaben auf deinem Gerät und braucht kein Konto; nur wenn du eine KI-Funktion nutzt, werden die nötigen Texte an den Anbieter geschickt, den du dafür einrichtest.',
  );
  assert.equal((privacySentence.match(/\./g) || []).length, 1, 'wirklich nur ein Satz');
  assert.match(privacyBlock, /<a href="\.\.\/app\/rechtliches\/datenschutz\/">Zur Datenschutzerklärung<\/a>/);

  for (const [label, slug] of [
    ['Impressum', 'impressum'],
    ['Datenschutz', 'datenschutz'],
    ['AGB', 'agb'],
    ['Widerruf', 'widerruf'],
  ]) {
    assert.ok(
      landingHtml.includes(`<a href="../app/rechtliches/${slug}/">${label}</a>`),
      `Footer-Link ${label} fehlt`,
    );
  }
});

test('Runde 12: Privater Service Worker übernimmt /start/ nicht', () => {
  const config = read('vite.config.js');
  assert.ok(config.includes("'start/**'"), 'globIgnores muss start/** ausschließen');
  assert.ok(
    config.includes('/\\/start(\\/|$)/'),
    'navigateFallbackDenylist muss /start/ ausschließen',
  );
  assert.ok(config.includes('navigateFallbackDenylist: [/^\\/api\\//, /\\/app(\\/|$)/, /\\/start(\\/|$)/]'));
});

function examState({ today = '2026-12-24', days = 4, openTitles = [] } = {}) {
  const exam = buildFinalExamRecord({
    id: 'exam-final',
    subjectId: 'math',
    subjectName: 'Mathematik',
    date: addDays(today, days),
    now: '2026-12-20T09:00:00.000Z',
  });
  const trainerTopics = [
    { id: 'safe-1', subjectId: 'math', title: 'Vektoren', status: 'safe', source: 'manual' },
    { id: 'safe-2', subjectId: 'math', title: 'Wahrscheinlichkeit', status: 'safe', source: 'manual' },
    ...openTitles.map((title, index) => ({
      id: `open-${index + 1}`,
      subjectId: 'math',
      title,
      status: index === 0 ? 'cannot' : 'unsure',
      source: 'manual',
    })),
  ];
  return {
    state: {
      learning: {
        subjects: [{ id: 'math', name: 'Mathematik', color: 'violet', icon: 'math' }],
        trainerTopics,
        cards: [],
        exams: [exam],
      },
    },
  };
}

const SIX_OPEN = [
  'Ableitungen',
  'Kettenregel',
  'Extremstellen',
  'Nullstellen',
  'Integralrechnung',
  'Stochastik',
];

test('Runde 12: Überhang wird klar benannt statt still gestapelt', () => {
  const today = '2026-12-24';
  const { state } = examState({ today, days: 4, openTitles: SIX_OPEN });
  const overview = buildFinalExamOverview(state, today);

  assert.equal(overview.daysLeft, 4);
  assert.deepEqual(overview.progress, {
    total: 8,
    safe: 2,
    open: 6,
    unsure: 5,
    cannot: 1,
    percent: 25,
  });
  assert.equal(overview.days.length, 5, '4 Vorbereitungstage plus Prüfungstag');
  const prepDays = overview.days.filter((day) => !day.isExamDay);
  assert.equal(prepDays.length, 4);
  for (const day of prepDays) {
    assert.ok(day.topics.length <= 1, `Tag ${day.date} darf höchstens ein Thema haben`);
  }
  assert.ok(prepDays.every((day) => day.topics.length === 1), 'jeder Vorbereitungstag bekommt ein Thema');
  assert.equal(overview.unscheduledTopics.length, 2, 'zwei Themen bleiben ehrlich als Zusatz');
  assert.deepEqual(
    overview.unscheduledTopics.map((topic) => topic.title),
    ['Nullstellen', 'Stochastik'],
  );
  const allScheduled = overview.days.flatMap((day) => day.topics.map((topic) => topic.id));
  assert.equal(new Set(allScheduled).size, allScheduled.length, 'kein Thema doppelt');
  assert.equal(allScheduled.length + overview.unscheduledTopics.length, 6, 'alle offenen Themen kommen vor');
  assert.deepEqual(overview.overflow, { open: 6, days: 4, excess: 2 });
  assert.equal(
    finalExamOverflowNotice(overview),
    '6 offene Themen, aber nur 4 Tage bis zur Prüfung: 2 Themen passen nicht in den Tagesplan. Sie stehen unten als Zusatz und werden nicht auf die Tage gestapelt.',
  );

  // Ein einzelnes Thema über dem Limit: Singular, ein Tag.
  const singular = buildFinalExamOverview(
    examState({ today, days: 1, openTitles: SIX_OPEN.slice(0, 2) }).state,
    today,
  );
  assert.deepEqual(singular.overflow, { open: 2, days: 1, excess: 1 });
  assert.equal(singular.days[0].topics.length, 1);
  assert.equal(
    finalExamOverflowNotice(singular),
    '2 offene Themen, aber nur 1 Tag bis zur Prüfung: 1 Thema passt nicht in den Tagesplan. Es steht unten als Zusatz und wird nicht auf die Tage gestapelt.',
  );

  // Kein Überhang: ein Thema pro Tag, keine Warnung, keine Zusatzliste.
  const cleanOverview = buildFinalExamOverview(
    examState({ today, days: 6, openTitles: SIX_OPEN.slice(0, 4) }).state,
    today,
  );
  assert.equal(cleanOverview.overflow, null);
  assert.equal(finalExamOverflowNotice(cleanOverview), '');
  assert.equal(cleanOverview.unscheduledTopics.length, 0);
  const cleanPrep = cleanOverview.days.filter((day) => !day.isExamDay);
  assert.equal(cleanPrep.length, 6);
  assert.ok(cleanPrep.every((day) => day.topics.length <= 1));
  const usedDays = cleanPrep.filter((day) => day.topics.length === 1);
  assert.equal(usedDays.length, 4, 'vier Themen auf vier verschiedene Tage');
  assert.equal(usedDays[0].topics[0].title, 'Ableitungen', 'schwächstes Thema startet heute');
  assert.deepEqual(
    usedDays.map((day) => day.topics[0].title),
    ['Ableitungen', 'Extremstellen', 'Kettenregel', 'Nullstellen'],
    'schwächstes zuerst, stärkstes offenes Thema am Tag vor der Prüfung',
  );

  // Prüfungstag: keine Tage mehr, keine Stapel, keine Zusatzliste, ehrlicher Hinweis.
  const onExamDay = buildFinalExamOverview(
    examState({ today, days: 0, openTitles: SIX_OPEN.slice(0, 2) }).state,
    today,
  );
  assert.equal(onExamDay.days.length, 1);
  assert.equal(onExamDay.days[0].isExamDay, true);
  assert.equal(onExamDay.days[0].topics.length, 0);
  assert.equal(onExamDay.overflow, null);
  assert.equal(finalExamOverflowNotice(onExamDay), '');
  assert.equal(onExamDay.unscheduledTopics.length, 2, 'offene Themen bleiben sichtbar, werden aber nicht eingeplant');

  // Ohne Prüfung: keine Zahlen, keine Warnung.
  const noExam = buildFinalExamOverview(
    { learning: { subjects: [], trainerTopics: [], cards: [], exams: [] } },
    today,
  );
  assert.equal(noExam.exam, null);
  assert.equal(noExam.overflow, null);
  assert.deepEqual(noExam.unscheduledTopics, []);
  assert.equal(finalExamOverflowNotice(noExam), '');
  assert.equal(finalExamOverflowNotice(null), '');
  assert.equal(
    finalExamOverflowNotice({ exam: { id: 'x' }, overflow: { open: 3, days: 2, excess: 1 } }).includes(
      'nicht auf die Tage gestapelt',
    ),
    true,
  );
});

test('Runde 12: Abhaken macht Themen sicher und bleibt nach Neuladen erhalten', () => {
  const today = '2026-12-24';
  const { state } = examState({ today, days: 4, openTitles: SIX_OPEN });
  const overview = buildFinalExamOverview(state, today);
  const firstTopic = overview.days[0].topics[0];
  assert.equal(firstTopic.title, 'Ableitungen');

  const result = setTopicStatusInLearning(overview.learning, firstTopic.id, 'safe', {
    now: '2026-12-24T10:00:00.000Z',
  });
  assert.ok(!result.error, 'Statuswechsel darf nicht scheitern');
  assert.equal(result.learning.trainerTopics.find((topic) => topic.id === firstTopic.id).status, 'safe');
  assert.equal(
    overview.learning.trainerTopics.find((topic) => topic.id === firstTopic.id).status,
    'cannot',
    'die alte Übersicht bleibt unverändert; der neue Zustand kommt aus result.learning',
  );

  // Neuladen: nur JSON bleibt übrig; die Übersicht muss den Status wieder erkennen.
  const reloaded = { learning: JSON.parse(JSON.stringify(result.learning)) };
  const afterReload = buildFinalExamOverview(reloaded, today);
  assert.equal(afterReload.progress.safe, 3);
  assert.equal(afterReload.progress.open, 5);
  assert.equal(afterReload.progress.total, 8);
  assert.equal(afterReload.openTopics.some((topic) => topic.id === firstTopic.id), false);
  assert.equal(afterReload.days[0].topics.length, 1, 'das nächste offene Thema rückt fair auf den freien Tag nach');
  assert.ok(afterReload.days.every((day) => day.topics.length <= 1), 'auch danach nie zwei Themen an einem Tag');
  assert.equal(afterReload.unscheduledTopics.length, 1, 'ein Zusatzthema rückt in den Plan nach');
  assert.equal(
    finalExamOverflowNotice(afterReload),
    '5 offene Themen, aber nur 4 Tage bis zur Prüfung: 1 Thema passt nicht in den Tagesplan. Es steht unten als Zusatz und wird nicht auf die Tage gestapelt.',
  );

  // Alle offenen Themen abhaken: 8 sicher, 0 offen, kein Überhang mehr.
  let learning = afterReload.learning;
  for (let step = 0; step < 5; step += 1) {
    const current = buildFinalExamOverview({ learning }, today);
    assert.ok(current.openTopics.length > 0);
    const next = setTopicStatusInLearning(learning, current.openTopics[0].id, 'safe', {
      now: '2026-12-24T10:05:00.000Z',
    });
    assert.ok(!next.error);
    learning = next.learning;
  }
  const done = buildFinalExamOverview({ learning: JSON.parse(JSON.stringify(learning)) }, today);
  assert.equal(done.progress.safe, 8);
  assert.equal(done.progress.open, 0);
  assert.equal(done.openTopics.length, 0);
  assert.equal(done.overflow, null);
  assert.equal(finalExamOverflowNotice(done), '');
  assert.equal(done.unscheduledTopics.length, 0);
  assert.equal(done.learnTopic, null, 'nichts Offenes mehr für heute');
});

test('Runde 12: Abschlussprüfung-Ansicht und Styles sind eingebaut', async () => {
  const view = read('app/src/FinalExamView.jsx');
  assert.ok(view.includes('setTopicStatusInLearning'));
  assert.ok(view.includes('finalExamOverflowNotice'));
  assert.equal(view.includes('cycleTopicStatusInLearning'), false);
  assert.equal(view.includes('nextTopicStatus'), false);
  assert.ok(view.includes('if (previousStatus === nextStatus) return;'));
  assert.ok(view.includes('if (check.error) {'), 'Bestätigung nur nach möglichem Statuswechsel');
  assert.ok(view.includes('data-finalexam-open-topics'));
  assert.ok(view.includes('data-finalexam-topic={topic.id}'));
  assert.ok(view.includes('data-finalexam-plan-topic={topic.id}'));
  assert.ok(view.includes('data-finalexam-extra-topic={topic.id}'));
  assert.ok(view.includes('aria-label={`${topic.title} als sicher abhaken`}'));
  assert.ok(view.includes('data-finalexam-overflow'));
  assert.ok(view.includes('data-finalexam-unscheduled'));
  assert.ok(view.includes('role="status"'));
  assert.ok(view.includes('als sicher abgehakt.'));
  assert.ok(view.includes('Nicht im Tagesplan ('));
  assert.ok(view.includes('const showUnscheduled = overview.daysLeft > 0 && overview.unscheduledTopics.length > 0;'));
  assert.equal((view.match(/type="checkbox"/g) || []).length, 3, 'drei Kästchen-Listen: offen, Plan, Zusatz');
  assert.ok(view.includes('Offene Themen ({overview.openTopics.length})'));
  assert.ok(view.includes('Zum Abhaken'));

  const css = read('app/src/public.css');
  for (const selector of [
    '.dc-finalexam-topics__head {',
    '.dc-finalexam-checklist {',
    '.dc-finalexam-check {',
    '.dc-finalexam-check__text {',
    '.dc-finalexam-plan__warning {',
    '.dc-finalexam-plan-check {',
    '.dc-finalexam-extra {',
  ]) {
    assert.ok(css.includes(selector), `${selector} fehlt in public.css`);
  }
  assert.match(css, /\.dc-finalexam-check input\[type='checkbox'\],\s*\.dc-finalexam-plan-check input\[type='checkbox'\]\s*\{[^}]*width:\s*18px/s);
  assert.match(css, /\.dc-finalexam-check input\[type='checkbox'\]\s*\{[^}]*min-height:\s*44px|\.dc-finalexam-check\s*\{[^}]*min-height:\s*44px/s);
  assert.match(css, /html\[data-design='dayclear'\]\[data-dc-theme='light'\] \.dc-finalexam-plan__warning\s*\{[^}]*color:\s*#4a3a12/s);
  assert.match(css, /html\[data-design='dayclear'\]\[data-dc-theme='light'\] \.dc-finalexam-extra\s*\{/);
  assert.match(css, /\.dc-finalexam-plan-check\s*\{[^}]*min-height:\s*44px/s, 'Tagesplan-Kästchen braucht 44 px Touch-Ziel');
  assert.match(css, /@media \(max-width: 560px\)\s*\{[\s\S]*?\.dc-finalexam-day\s*\{/);

  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const learningPatch = PUBLIC_VIEW_PATCHES.find((entry) => entry.name === 'learning.js');
  assert.ok(learningPatch, 'Public-Patch für learning.js fehlt');
  const raw = read('src/lib/learning.js');
  const patched = learningPatch.patch(raw);
  assert.notEqual(patched, raw);
  assert.ok(
    patched.includes("status: ['safe', 'unsure', 'cannot'].includes(item.status) ? item.status : 'unsure'"),
    'Status muss beim Normalisieren erhalten bleiben',
  );
  assert.ok(learningPatch.applied(patched));
});
