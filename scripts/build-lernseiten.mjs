/**
 * Runde 42: erzeugt die öffentlichen Lernseiten unter /daily/lernen/.
 *
 * Eine Quelle: der geprüfte Übungsbestand aus src/data/uebungen/*.json
 * (über app/src/uebungen.js validiert) und die kurzen Leitfäden je Thema in
 * site/lernen/topicGuides.js. Die Seiten sind reines HTML und eine lokale
 * CSS-Datei: kein ausführbares Skript, kein Konto, keine Nutzerdaten.
 *
 * Aufruf über scripts/build-public-web.mjs; die Funktionen sind auch für die
 * Tests importierbar (ohne Dateien in dist/ zu schreiben).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  EXERCISE_CLASSES,
  EXERCISE_SUBJECTS,
  buildExerciseBank,
  difficultyLabel,
  exerciseTopics,
  filterExercises,
  normalizeKey,
} from '../app/src/uebungen.js';
import { exerciseLinkHref } from '../app/src/publicUebenLink.js';
import {
  LEARNING_PAGES_UPDATED,
  LEARNING_SITE_BASE,
  LEARNING_SITE_ORIGIN,
  TOPIC_GUIDES,
  topicGuide,
} from '../site/lernen/topicGuides.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const POOL_FILES = ['mathematik', 'deutsch', 'englisch', 'physik', 'biologie', 'geschichte'];
const BASE = LEARNING_SITE_BASE;
const ORIGIN = LEARNING_SITE_ORIGIN;
const SPARSE_LIMIT = 10;
const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

// Bestehende öffentliche Seiten: Startseite, Start und App wurden in Runde 42
// geändert (Lernen-Links, Deep-Link), die Rechtsseiten nicht.
const EXISTING_SITEMAP_ENTRIES = [
  { loc: `${ORIGIN}/daily/`, lastmod: '2026-12-26' },
  { loc: `${ORIGIN}/daily/start/`, lastmod: '2026-12-26' },
  { loc: `${ORIGIN}/daily/app/`, lastmod: '2026-12-26' },
  { loc: `${ORIGIN}/daily/app/rechtliches/`, lastmod: '2026-12-25' },
  { loc: `${ORIGIN}/daily/app/rechtliches/impressum/`, lastmod: '2026-12-25' },
  { loc: `${ORIGIN}/daily/app/rechtliches/datenschutz/`, lastmod: '2026-12-25' },
  { loc: `${ORIGIN}/daily/app/rechtliches/agb/`, lastmod: '2026-12-25' },
  { loc: `${ORIGIN}/daily/app/rechtliches/widerruf/`, lastmod: '2026-12-25' },
];

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function dateText(value = LEARNING_PAGES_UPDATED) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return value;
  const month = MONTHS[Number(match[2]) - 1] || '';
  return `${Number(match[3])}. ${month} ${match[1]}`;
}

function plural(count, one, many) {
  return count === 1 ? one : many;
}

export function loadExercisePool() {
  const raw = POOL_FILES.map((file) =>
    JSON.parse(readFileSync(path.join(root, 'src/data/uebungen', file + '.json'), 'utf8')),
  );
  return buildExerciseBank(raw);
}

function metaDescriptionFor(fach, klasse, topics) {
  const count = topics.length;
  const word = count === 1 ? 'Thema' : 'Themen';
  const names = topics.map((entry) => entry.thema);
  const listed = names.length <= 3 ? names.join(', ') : `${names.slice(0, 2).join(', ')} und mehr`;
  const full = `${fach} Klasse ${klasse}: ${count} ${word} mit Beispielaufgaben und Lösungsweg – ${listed}. Aus dem Übungsbestand von Dayclear.`;
  if (full.length <= 165) return full;
  return `${fach} Klasse ${klasse}: ${count} ${word}, typische Fehler und Beispielaufgaben mit Lösungsweg aus dem Übungsbestand von Dayclear.`;
}

function sparseNoteFor(fach, klasse, topicCount, taskCount, exampleCount) {
  const topicsText = topicCount === 1 ? 'einem Thema' : `${topicCount} Themen`;
  const pageTopics = topicCount === 1 ? 'das Thema' : 'beide Themen';
  return `Kleiner Bestand: Für ${fach} in Klasse ${klasse} gibt es derzeit nur ${taskCount} ${plural(taskCount, 'Aufgabe', 'Aufgaben')} zu ${topicsText}. Die Seite zeigt ${pageTopics} mit ${exampleCount} ${plural(exampleCount, 'Beispiel', 'Beispielen')}. Weitere Aufgaben kommen dazu, sobald sie geprüft sind.`;
}

let modelCache = null;

export function buildLernModel() {
  if (modelCache) return modelCache;
  const bank = loadExercisePool();
  const pages = [];
  const missingGuides = [];

  for (const subject of EXERCISE_SUBJECTS) {
    for (const klasse of EXERCISE_CLASSES) {
      const items = filterExercises(bank, { fach: subject.fach, klasse });
      if (items.length === 0) throw new Error(`Kein Übungsbestand für ${subject.fach} Klasse ${klasse}`);
      const topicNames = exerciseTopics(bank, subject.fach, klasse);
      const usedSlugs = new Set();
      const topics = topicNames.map((thema) => {
        const guide = topicGuide(subject.key, klasse, thema);
        if (!guide) missingGuides.push(`${subject.key}|${klasse}|${thema}`);
        const topicItems = items.filter((item) => normalizeKey(item.thema) === normalizeKey(thema));
        const exampleCount = topicItems.length >= 5 ? 3 : Math.min(2, topicItems.length);
        const baseSlug = `thema-${slugify(thema)}`;
        let slug = baseSlug;
        let suffix = 2;
        while (usedSlugs.has(slug)) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }
        usedSlugs.add(slug);
        return {
          thema,
          slug,
          count: topicItems.length,
          guide: guide || { kann: '', fehler: '' },
          examples: topicItems.slice(0, exampleCount).map((item) => ({
            id: item.id,
            frage: item.frage,
            antworten: item.antworten,
            richtig: item.richtig,
            correctLetter: String.fromCharCode(65 + item.richtig),
            correctAnswer: item.antworten[item.richtig],
            erklaerung: item.erklaerung,
            schwierigkeit: item.schwierigkeit,
            level: difficultyLabel(item.schwierigkeit),
          })),
        };
      });
      if (missingGuides.length) {
        throw new Error(`Leitfaden fehlt für: ${missingGuides.join('; ')}`);
      }
      const taskCount = items.length;
      const exampleCount = topics.reduce((sum, topic) => sum + topic.examples.length, 0);
      const pagePath = `/lernen/${subject.key}/klasse-${klasse}/`;
      const title = `${subject.fach} Klasse ${klasse}: Themen, Beispiele und Lösungsweg | Dayclear`;
      const description = metaDescriptionFor(subject.fach, klasse, topics);
      pages.push({
        kind: 'class',
        fachKey: subject.key,
        fach: subject.fach,
        klasse,
        path: pagePath,
        url: `${ORIGIN}${BASE}${pagePath.slice(1)}`,
        file: `lernen/${subject.key}/klasse-${klasse}/index.html`,
        title,
        description,
        topics,
        topicCount: topics.length,
        taskCount,
        exampleCount,
        sparse: taskCount < SPARSE_LIMIT,
        sparseNote:
          taskCount < SPARSE_LIMIT
            ? sparseNoteFor(subject.fach, klasse, topics.length, taskCount, exampleCount)
            : '',
        appHref: exerciseLinkHref(subject.key, klasse, BASE),
      });
    }
  }

  pages.forEach((page, index) => {
    page.prev = index > 0 ? pages[index - 1] : null;
    page.next = index < pages.length - 1 ? pages[index + 1] : null;
    page.classLinks = pages
      .filter((entry) => entry.fachKey === page.fachKey)
      .map((entry) => ({
        klasse: entry.klasse,
        href: `${BASE}${entry.path.slice(1)}`,
        current: entry.klasse === page.klasse,
      }));
    page.subjectLinks = pages
      .filter((entry) => entry.klasse === page.klasse && entry.fachKey)
      .map((entry) => ({
        fach: entry.fach,
        fachKey: entry.fachKey,
        href: `${BASE}${entry.path.slice(1)}`,
        current: entry.fachKey === page.fachKey,
      }));
  });

  const subjectSummaries = EXERCISE_SUBJECTS.map((subject) => {
    const subjectPages = pages.filter((page) => page.fachKey === subject.key);
    const taskCount = subjectPages.reduce((sum, page) => sum + page.taskCount, 0);
    const topicCount = subjectPages.reduce((sum, page) => sum + page.topicCount, 0);
    return {
      key: subject.key,
      fach: subject.fach,
      taskCount,
      topicCount,
      pages: subjectPages,
    };
  });

  const totalTasks = pages.reduce((sum, page) => sum + page.taskCount, 0);
  const totalTopics = new Set(
    bank.map((item) => `${item.fachKey}|${item.klasse}|${normalizeKey(item.thema)}`),
  ).size;
  const totalExamples = pages.reduce((sum, page) => sum + page.exampleCount, 0);
  const overview = {
    kind: 'overview',
    path: '/lernen/',
    url: `${ORIGIN}${BASE}lernen/`,
    file: 'lernen/index.html',
    title: 'Lernen nach Fach und Klasse: Themen und Beispiele | Dayclear',
    description: `Alle Themen aus dem Übungsbestand von Dayclear: ${totalTasks} Aufgaben in ${EXERCISE_SUBJECTS.length} Fächern und ${EXERCISE_CLASSES.length} Klassen. Wähle Fach und Klasse mit typischen Fehlern und Beispielaufgaben.`,
    subjects: subjectSummaries,
    totalTasks,
    totalTopics,
    totalExamples,
    totalPages: pages.length,
    sparsePages: pages.filter((page) => page.sparse).length,
  };

  modelCache = {
    bank,
    pages,
    overview,
    byPath: new Map([[overview.path, overview], ...pages.map((page) => [page.path, page])]),
    totalTasks,
    totalTopics,
    totalExamples,
    updated: LEARNING_PAGES_UPDATED,
  };
  return modelCache;
}

function jsonLdFor(page, model) {
  const base = `${ORIGIN}${BASE}`;
  const webSite = {
    '@type': 'WebSite',
    '@id': `${ORIGIN}/daily/#website`,
    url: `${ORIGIN}/daily/`,
    name: 'Dayclear',
    inLanguage: 'de',
  };
  if (page.kind === 'overview') {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          '@id': `${page.url}#page`,
          url: page.url,
          name: page.title,
          description: page.description,
          inLanguage: 'de',
          isPartOf: webSite,
          breadcrumb: { '@id': `${page.url}#breadcrumb` },
          mainEntity: { '@id': `${page.url}#subjects` },
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${page.url}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${ORIGIN}/daily/` },
            { '@type': 'ListItem', position: 2, name: 'Lernen', item: page.url },
          ],
        },
        {
          '@type': 'ItemList',
          '@id': `${page.url}#subjects`,
          name: 'Fächer bei Dayclear Lernen',
          numberOfItems: page.subjects.length,
          itemListElement: page.subjects.map((subject, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: subject.fach,
            url: `${base}lernen/#${subject.key}`,
          })),
        },
      ],
    };
  }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${page.url}#page`,
        url: page.url,
        name: page.title,
        description: page.description,
        inLanguage: 'de',
        isPartOf: webSite,
        breadcrumb: { '@id': `${page.url}#breadcrumb` },
        mainEntity: { '@id': `${page.url}#topics` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${page.url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${ORIGIN}/daily/` },
          { '@type': 'ListItem', position: 2, name: 'Lernen', item: `${base}lernen/` },
          {
            '@type': 'ListItem',
            position: 3,
            name: page.fach,
            item: `${base}lernen/#${page.fachKey}`,
          },
          { '@type': 'ListItem', position: 4, name: `Klasse ${page.klasse}`, item: page.url },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${page.url}#topics`,
        name: `Themen in ${page.fach} Klasse ${page.klasse}`,
        numberOfItems: page.topics.length,
        itemListElement: page.topics.map((topic, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: topic.thema,
          url: `${page.url}#${topic.slug}`,
        })),
      },
    ],
  };
}

function headHtml({ title, description, url, jsonLd }) {
  const image = `${ORIGIN}${BASE}start/assets/og-dayclear.jpg`;
  return `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index,follow" />
    <meta name="theme-color" content="#f4f2ed" />
    <link rel="canonical" href="${escapeHtml(url)}" />
    <link rel="sitemap" type="application/xml" href="${BASE}sitemap.xml" />
    <link rel="icon" href="${BASE}favicon.ico" sizes="any" />
    <link rel="icon" type="image/png" sizes="16x16" href="${BASE}favicon-16x16.png" />
    <link rel="icon" type="image/png" sizes="32x32" href="${BASE}favicon-32x32.png" />
    <link rel="icon" type="image/png" sizes="48x48" href="${BASE}favicon-48x48.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="${BASE}apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="de_DE" />
    <meta property="og:site_name" content="Dayclear" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:alt" content="Dayclear: Lernen nach Fach und Klasse." />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <link rel="stylesheet" href="${BASE}lernen/lernen.css" />
    <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2).replace(/</g, '\\u003c')}
    </script>
  </head>`;
}

function siteHeadHtml() {
  return `  <body>
    <a class="skip" href="#inhalt">Zum Inhalt springen</a>
    <header class="site-head">
      <div class="wrap site-head__row">
        <a class="brand" href="${BASE}" aria-label="Dayclear Startseite">
          <img src="${BASE}favicon-32x32.png" width="32" height="32" alt="" />
          <span>Dayclear</span>
        </a>
        <nav aria-label="Hauptseiten">
          <a href="${BASE}lernen/">Lernen</a>
          <a href="${BASE}start/">Über Dayclear</a>
          <a class="btn btn--dark btn--small" href="${BASE}app/">App öffnen</a>
        </nav>
      </div>
    </header>`;
}

function footerHtml(model) {
  const total = model.totalTasks;
  return `    <footer class="site-foot">
      <div class="wrap">
        <p class="foot-note">
          Alle Themen und Aufgaben stammen aus dem Übungsbestand von Dayclear
          (${total} Aufgaben, Stand ${dateText(model.updated)}). Es sind keine amtlichen
          Prüfungsaufgaben. Diese Seite ist ohne Anmeldung lesbar, lädt kein ausführbares
          Skript und speichert keine Nutzerdaten.
        </p>
        <nav aria-label="Fußzeilen-Links">
          <a href="${BASE}">Startseite</a>
          <a href="${BASE}lernen/">Lernen nach Fach und Klasse</a>
          <a href="${BASE}start/">Über Dayclear</a>
          <a href="${BASE}app/">App öffnen</a>
          <a href="${BASE}app/rechtliches/impressum/">Impressum</a>
          <a href="${BASE}app/rechtliches/datenschutz/">Datenschutz</a>
        </nav>
      </div>
    </footer>
  </body>
</html>
`;
}

function renderCrumbs(list) {
  const items = list
    .map((entry, index) => {
      const last = index === list.length - 1;
      const label = last
        ? `<span aria-current="page">${escapeHtml(entry.label)}</span>`
        : `<a href="${escapeHtml(entry.href)}">${escapeHtml(entry.label)}</a>`;
      return `        <li>${label}</li>`;
    })
    .join('\n');
  return `      <nav class="crumbs" aria-label="Brotkrümelnavigation">
        <ol>
${items}
        </ol>
      </nav>`;
}

function renderSwitchNav(label, ariaLabel, links) {
  const items = links
    .map((entry) =>
      entry.current
        ? `<li><span class="chip chip--current" aria-current="page">${escapeHtml(entry.label)}</span></li>`
        : `<li><a class="chip" href="${escapeHtml(entry.href)}">${escapeHtml(entry.label)}</a></li>`,
    )
    .join('\n          ');
  return `      <nav class="switch-nav" aria-label="${escapeHtml(ariaLabel)}">
        <span class="switch-nav__label">${escapeHtml(label)}</span>
        <ul>
          ${items}
        </ul>
      </nav>`;
}

function renderTopic(topic, index) {
  const titleId = `${topic.slug}-title`;
  const kannId = `${topic.slug}-kann`;
  const fehlerId = `${topic.slug}-fehler`;
  const examples = topic.examples
    .map((example) => {
      const options = example.antworten
        .map(
          (answer, optionIndex) =>
            `              <li><span class="option__letter">${String.fromCharCode(65 + optionIndex)})</span> ${escapeHtml(answer)}</li>`,
        )
        .join('\n');
      return `          <li class="example" data-example-id="${escapeHtml(example.id)}">
            <p class="example__q">
              <span class="example__level">${escapeHtml(example.level)}</span>
              ${escapeHtml(example.frage)}
            </p>
            <ul class="options" aria-label="Antwortmöglichkeiten">
${options}
            </ul>
            <div class="solution">
              <p><strong>Lösung:</strong> ${example.correctLetter}) ${escapeHtml(example.correctAnswer)}</p>
              <p><strong>Lösungsweg:</strong> ${escapeHtml(example.erklaerung)}</p>
            </div>
          </li>`;
    })
    .join('\n');
  const exampleLabel = `${topic.examples.length} ${plural(topic.examples.length, 'Beispiel', 'Beispiele')} auf dieser Seite`;
  return `        <section class="topic" id="${topic.slug}" aria-labelledby="${titleId}">
          <header class="topic__head">
            <h2 id="${titleId}"><span class="topic__num" aria-hidden="true">${index + 1}.</span> ${escapeHtml(topic.thema)}</h2>
            <p class="topic__count">${topic.count} ${plural(topic.count, 'Aufgabe', 'Aufgaben')} im Übungsbestand · ${exampleLabel}</p>
          </header>
          <div class="guide-grid">
            <div class="guide">
              <h3 id="${kannId}">Was muss man können</h3>
              <p>${escapeHtml(topic.guide.kann)}</p>
            </div>
            <div class="guide">
              <h3 id="${fehlerId}">Typische Fehler</h3>
              <p>${escapeHtml(topic.guide.fehler)}</p>
            </div>
          </div>
          <h3 class="examples__title">Beispielaufgaben mit Lösungsweg</h3>
          <ol class="examples">
${examples}
          </ol>
        </section>`;
}

export function renderClassPage(page, model) {
  const model$ = model || buildLernModel();
  const topicList = page.topics.map((topic) => topic.thema).join(', ');
  const topicWord = plural(page.topicCount, 'Thema', 'Themen');
  const exampleWord = plural(page.exampleCount, 'Beispielaufgabe', 'Beispielaufgaben');
  const classNav = page.classLinks.map((entry) => ({
    label: `Klasse ${entry.klasse}`,
    href: entry.href,
    current: entry.current,
  }));
  const subjectNav = page.subjectLinks.map((entry) => ({
    label: entry.fach,
    href: entry.href,
    current: entry.current,
  }));
  const jumpNav =
    page.topics.length > 1
      ? `      <nav class="topic-nav" aria-label="Themen auf dieser Seite">
        <span class="topic-nav__label">Themen:</span>
        <ul>
${page.topics
  .map(
    (topic) =>
      `          <li><a href="#${topic.slug}">${escapeHtml(topic.thema)}</a></li>`,
  )
  .join('\n')}
        </ul>
      </nav>`
      : '';
  const pagerParts = [];
  if (page.prev) {
    pagerParts.push(`        <a class="pager__link pager__link--prev" href="${BASE}${page.prev.path.slice(1)}" rel="prev">
          <span>Vorherige Seite</span>
          <strong>${escapeHtml(page.prev.fach)} Klasse ${page.prev.klasse}</strong>
        </a>`);
  } else {
    pagerParts.push('        <span class="pager__spacer" aria-hidden="true"></span>');
  }
  if (page.next) {
    pagerParts.push(`        <a class="pager__link pager__link--next" href="${BASE}${page.next.path.slice(1)}" rel="next">
          <span>Nächste Seite</span>
          <strong>${escapeHtml(page.next.fach)} Klasse ${page.next.klasse}</strong>
        </a>`);
  }
  const topicsHtml = page.topics
    .map((topic, index) => renderTopic(topic, index))
    .join('\n');
  const sparseHtml = page.sparse
    ? `\n        <p class="stock-note" role="note" data-sparse-note>${escapeHtml(page.sparseNote)}</p>`
    : '';
  return `${headHtml({ title: page.title, description: page.description, url: page.url, jsonLd: jsonLdFor(page, model$) })}
${siteHeadHtml()}

    <main id="inhalt">
      <div class="wrap">
${renderCrumbs([
  { label: 'Startseite', href: `${BASE}` },
  { label: 'Lernen', href: `${BASE}lernen/` },
  { label: page.fach, href: `${BASE}lernen/#${page.fachKey}` },
  { label: `Klasse ${page.klasse}` },
])}

        <header class="page-head">
          <p class="eyebrow">Lernen · ${escapeHtml(page.fach)}</p>
          <h1>${escapeHtml(page.fach)} Klasse ${page.klasse}</h1>
          <p class="lead">
            ${page.topicCount} ${topicWord} für ${escapeHtml(page.fach)} in Klasse ${page.klasse}
            aus dem Übungsbestand: ${escapeHtml(topicList)}. Zu jedem Thema findest du, was du
            können musst, typische Fehler und ${exampleWord} mit Lösungsweg.
          </p>
          <p class="page-meta">${page.topicCount} ${topicWord} · ${page.taskCount} ${plural(page.taskCount, 'Aufgabe', 'Aufgaben')} im Bestand · ${page.exampleCount} ${plural(page.exampleCount, 'Beispiel', 'Beispiele')} auf dieser Seite · Stand ${dateText(model$.updated)}</p>${sparseHtml}
          <div class="app-row">
            <a class="btn btn--green" href="${escapeHtml(page.appHref)}" data-app-practice>In der App üben</a>
            <span class="cta-note">Öffnet den Prüfungstrainer mit ${escapeHtml(page.fach)} und Klasse ${page.klasse}. Ohne Konto.</span>
          </div>
        </header>

${jumpNav}

        <div class="switchers">
${renderSwitchNav('Klasse', `Klasse in ${page.fach}`, classNav)}
${renderSwitchNav('Fach', `Fach in Klasse ${page.klasse}`, subjectNav)}
        </div>

        <div class="topics">
${topicsHtml}
        </div>

        <section class="app-cta" aria-labelledby="app-cta-title">
          <div>
            <h2 id="app-cta-title">In der App weiter üben</h2>
            <p>
              Im Prüfungstrainer wählst du weitere Aufgaben aus dem Bestand. Fach und Klasse sind
              schon eingestellt: ${escapeHtml(page.fach)}, Klasse ${page.klasse}.
            </p>
          </div>
          <a class="btn btn--green" href="${escapeHtml(page.appHref)}" data-app-practice>In der App üben</a>
        </section>

        <nav class="pager" aria-label="Nachbarseiten">
${pagerParts.join('\n')}
        </nav>

        <p class="back-link"><a href="${BASE}lernen/">Alle Fächer und Klassen im Überblick</a></p>
      </div>
    </main>

${footerHtml(model$)}`;
}

export function renderOverviewPage(model) {
  const model$ = model || buildLernModel();
  const overview = model$.overview;
  const subjectNav = overview.subjects
    .map(
      (subject) =>
        `<li><a href="#${subject.key}">${escapeHtml(subject.fach)} <span>${subject.taskCount}</span></a></li>`,
    )
    .join('\n          ');
  const subjectBlocks = overview.subjects
    .map((subject) => {
      const cards = subject.pages
        .map((page) => {
          const topics = page.topics.map((topic) => topic.thema).join(', ');
          const sparseTag = page.sparse ? ' · kleiner Bestand' : '';
          return `            <li>
              <a class="class-card" href="${BASE}${page.path.slice(1)}" data-class-card="${page.fachKey}-${page.klasse}">
                <span class="class-card__top">
                  <strong>Klasse ${page.klasse}</strong>
                  <span class="class-card__meta">${page.topicCount} ${plural(page.topicCount, 'Thema', 'Themen')} · ${page.taskCount} ${plural(page.taskCount, 'Aufgabe', 'Aufgaben')}${sparseTag}</span>
                </span>
                <span class="class-card__topics">${escapeHtml(topics)}</span>
                <span class="class-card__go" aria-hidden="true">Seite ansehen →</span>
              </a>
            </li>`;
        })
        .join('\n');
      return `        <section class="subject-block" id="${subject.key}" aria-labelledby="${subject.key}-title">
          <div class="subject-block__head">
            <h2 id="${subject.key}-title">${escapeHtml(subject.fach)}</h2>
            <p>${subject.taskCount} Aufgaben · ${subject.topicCount} Themen · ${plural(subject.pages.length, '1 Klasse', `${subject.pages.length} Klassen`)}</p>
          </div>
          <ul class="class-grid">
${cards}
          </ul>
        </section>`;
    })
    .join('\n');

  return `${headHtml({
    title: overview.title,
    description: overview.description,
    url: overview.url,
    jsonLd: jsonLdFor(overview, model$),
  })}
${siteHeadHtml()}

    <main id="inhalt">
      <div class="wrap">
${renderCrumbs([
  { label: 'Startseite', href: `${BASE}` },
  { label: 'Lernen' },
])}

        <header class="page-head">
          <p class="eyebrow">Lernen</p>
          <h1>Lernen nach Fach und Klasse</h1>
          <p class="lead">
            Alle Themen aus dem Übungsbestand von Dayclear. Wähle dein Fach und deine Klasse:
            Du siehst, was du können musst, typische Fehler und Beispielaufgaben mit Lösungsweg.
          </p>
          <p class="page-meta">${overview.totalTasks} Aufgaben · ${overview.totalTopics} Themen · ${overview.subjects.length} Fächer · ${EXERCISE_CLASSES.length} Klassen · ${overview.totalPages} Themenseiten · Stand ${dateText(model$.updated)}</p>
          <p class="stock-note stock-note--calm" role="note">
            Die Themen und Aufgaben stammen direkt aus dem Übungsbestand. Wo es für ein Fach oder
            eine Klasse nur wenige Aufgaben gibt, steht das offen auf der Seite.
          </p>
          <div class="app-row">
            <a class="btn btn--line" href="${BASE}app/">App öffnen</a>
            <span class="cta-note">Die Lernseiten sind ohne Anmeldung und ohne Konto lesbar. Sie speichern keine Nutzerdaten.</span>
          </div>
        </header>

        <nav class="subject-nav" aria-label="Fächer auf dieser Seite">
          <ul>
          ${subjectNav}
          </ul>
        </nav>

${subjectBlocks}

        <section class="app-cta" aria-labelledby="overview-app-title">
          <div>
            <h2 id="overview-app-title">In der App üben</h2>
            <p>
              Der Prüfungstrainer enthält alle ${overview.totalTasks} Aufgaben. Auf jeder
              Themenseite führt der Knopf „In der App üben“ mit Fach und Klasse direkt dorthin.
            </p>
          </div>
          <a class="btn btn--green" href="${BASE}app/">App öffnen</a>
        </section>
      </div>
    </main>

${footerHtml(model$)}`;
}

let pagesCache = null;

/** Alle öffentlichen Lernseiten als { path, file, html } in fester Reihenfolge. */
export function lernPages() {
  if (pagesCache) return pagesCache;
  const model = buildLernModel();
  const pages = [
    { path: model.overview.path, file: model.overview.file, html: renderOverviewPage(model) },
    ...model.pages.map((page) => ({
      path: page.path,
      file: page.file,
      html: renderClassPage(page, model),
    })),
  ];
  pagesCache = pages;
  return pagesCache;
}

export function lernPageHtml(pathname) {
  const found = lernPages().find((page) => page.path === pathname);
  return found ? found.html : null;
}

export function lernPaths() {
  return lernPages().map((page) => page.path);
}

export function lernSitemapEntries() {
  const model = buildLernModel();
  return [
    { loc: model.overview.url, lastmod: LEARNING_PAGES_UPDATED },
    ...model.pages.map((page) => ({ loc: page.url, lastmod: LEARNING_PAGES_UPDATED })),
  ];
}

export function sitemapEntries() {
  return [...EXISTING_SITEMAP_ENTRIES, ...lernSitemapEntries()];
}

export function renderSitemapXml() {
  const urls = sitemapEntries()
    .map(
      (entry) => `  <url>
    <loc>${escapeHtml(entry.loc)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

/** Schreibt die Lernseiten und die CSS-Datei nach <outDir>/lernen/. */
export function writeLernPages(outDir) {
  const model = buildLernModel();
  const target = path.join(outDir, 'lernen');
  mkdirSync(target, { recursive: true });
  const cssSource = path.join(root, 'site/lernen/lernen.css');
  if (!existsSync(cssSource)) throw new Error('Lernseiten-CSS fehlt: site/lernen/lernen.css');
  copyFileSync(cssSource, path.join(target, 'lernen.css'));
  for (const page of lernPages()) {
    const file = path.join(outDir, page.file);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, page.html, 'utf8');
  }
  return { pages: lernPages().length, overview: model.overview, target };
}

export function writeSitemap(outDir) {
  const file = path.join(outDir, 'sitemap.xml');
  writeFileSync(file, renderSitemapXml(), 'utf8');
  return file;
}

export const LERN_GUIDE_COUNT = Object.values(TOPIC_GUIDES).reduce(
  (sum, byClass) =>
    sum + Object.values(byClass).reduce((inner, byTopic) => inner + Object.keys(byTopic).length, 0),
  0,
);

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const outDir = path.resolve(process.argv[2] || path.join(root, 'dist'));
  const result = writeLernPages(outDir);
  writeSitemap(outDir);
  console.log(
    `Lernseiten geschrieben: ${result.pages} Seiten (${result.overview.totalPages} Fach-Klasse-Seiten + Übersicht), Sitemap aktualisiert.`,
  );
}
