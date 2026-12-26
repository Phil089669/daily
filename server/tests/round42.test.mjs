import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  EXERCISE_CLASSES,
  EXERCISE_SUBJECTS,
  buildExerciseBank,
  difficultyLabel,
  exerciseTopics,
  filterExercises,
  validateExerciseBank,
} from '../../app/src/uebungen.js';
import {
  EXERCISE_LINK_PARAM,
  exerciseLinkHref,
  parseExerciseLink,
  readExerciseLink,
} from '../../app/src/publicUebenLink.js';
import { PROBELAUF_EXAMS } from '../../app/src/probelaufData.js';
import { probelaufTasks } from '../../app/src/probelauf.js';
import { SCHREIBTRAINING_SORTS } from '../../app/src/schreibtrainingData.js';
import {
  TOPIC_GUIDES,
  LEARNING_PAGES_UPDATED,
  LEARNING_SITE_ORIGIN,
  topicGuide,
} from '../../site/lernen/topicGuides.js';
import {
  LERN_GUIDE_COUNT,
  buildLernModel,
  dateText,
  escapeHtml,
  lernPageHtml,
  lernPages,
  lernPaths,
  loadExercisePool,
  renderSitemapXml,
  sitemapEntries,
  writeLernPages,
  writeSitemap,
} from '../../scripts/build-lernseiten.mjs';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const exists = (relative) => existsSync(path.join(root, relative));
const BASE = 'https://phil089669.github.io/daily/';
const ORIGIN = 'https://phil089669.github.io';
const POOL_FILES = ['mathematik', 'deutsch', 'englisch', 'physik', 'biologie', 'geschichte'];
const POOL_FILE_NAMES = ['mathematik.json', 'deutsch.json', 'englisch.json', 'physik.json', 'biologie.json', 'geschichte.json'];

const model = buildLernModel();
const pages = lernPages();
const classPages = model.pages;
const overview = model.overview;
const overviewHtml = lernPageHtml('/lernen/');

function decodeHtml(value) {
  return String(value ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function textOf(html) {
  return decodeHtml(String(html ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function metaContent(html, attr, key) {
  const tags = [...html.matchAll(/<meta\b[^>]*>/gis)].map((match) => match[0]);
  const tag = tags.find((entry) => new RegExp(`\\b${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'i').test(entry));
  return decodeHtml(tag?.match(/\bcontent="([^"]*)"/i)?.[1] || '');
}

function titleOf(html) {
  return decodeHtml(html.match(/<title>([^<]+)<\/title>/)?.[1] || '');
}

function canonicalOf(html) {
  return [...html.matchAll(/<link\b[^>]*>/gis)]
    .map((match) => match[0])
    .find((tag) => /\brel="canonical"/i.test(tag))
    ?.match(/\bhref="([^"]*)"/i)?.[1] || '';
}

function jsonLdOf(html) {
  const blocks = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  return blocks.map((match) => JSON.parse(match[1]));
}

function anchorHrefs(html) {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map((match) => decodeHtml(match[1]));
}

function collectKeys(value, keys = new Set()) {
  if (Array.isArray(value)) {
    for (const entry of value) collectKeys(entry, keys);
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      keys.add(key);
      collectKeys(entry, keys);
    }
  }
  return keys;
}

function collectTypes(value, types = new Set()) {
  if (Array.isArray(value)) {
    for (const entry of value) collectTypes(entry, types);
  } else if (value && typeof value === 'object') {
    if (typeof value['@type'] === 'string') types.add(value['@type']);
    for (const entry of Object.values(value)) collectTypes(entry, types);
  }
  return types;
}

test('R42: 54 Fach-Klasse-Seiten und eine Übersicht entstehen aus dem Übungsbestand', () => {
  const rawFiles = POOL_FILES.map((file) => JSON.parse(read(`src/data/uebungen/${file}.json`)));
  const rawBank = rawFiles.flat();
  assert.equal(rawBank.length, 704, 'Übungsbestand bleibt bei 704 Aufgaben');
  assert.equal(validateExerciseBank(rawBank).ok, true);
  assert.deepEqual(rawFiles.map((list) => list.length), [176, 158, 154, 72, 72, 72]);
  assert.equal(loadExercisePool().length, 704);

  assert.equal(classPages.length, 54, '6 Fächer × 9 Klassen');
  assert.equal(overview.totalPages, 54);
  assert.equal(overview.totalTasks, 704);
  assert.equal(overview.totalTopics, 154);
  assert.equal(overview.sparsePages, 30);
  assert.equal(LERN_GUIDE_COUNT, 154, 'ein Leitfaden je Thema');
  assert.equal(pages.length, 55, 'Übersicht plus 54 Fach-Klasse-Seiten');
  assert.equal(lernPaths()[0], '/lernen/');
  assert.equal(new Set(lernPaths()).size, 55, 'keine doppelten Adressen');

  const bank = buildExerciseBank(rawBank);
  assert.equal(filterExercises(bank, { klasse: 10 }).length, 156, '156 Klasse-10-Aufgaben bleiben');
  const expectedPaths = [];
  for (const subject of EXERCISE_SUBJECTS) {
    for (const klasse of EXERCISE_CLASSES) {
      expectedPaths.push(`/lernen/${subject.key}/klasse-${klasse}/`);
      const page = classPages.find((entry) => entry.fachKey === subject.key && entry.klasse === klasse);
      assert.ok(page, `${subject.fach} Klasse ${klasse}: Seite fehlt`);
      assert.equal(page.path, `/lernen/${subject.key}/klasse-${klasse}/`);
      assert.equal(page.file, `lernen/${subject.key}/klasse-${klasse}/index.html`);
      assert.equal(page.url, `${BASE}lernen/${subject.key}/klasse-${klasse}/`);
      const poolItems = filterExercises(bank, { fach: subject.fach, klasse });
      const poolTopics = exerciseTopics(bank, subject.fach, klasse);
      assert.equal(page.taskCount, poolItems.length, `${page.path}: Aufgabenzahl`);
      assert.deepEqual(
        page.topics.map((topic) => topic.thema),
        poolTopics,
        `${page.path}: Themen und Reihenfolge kommen aus dem Bestand`,
      );
      assert.equal(page.topicCount, poolTopics.length);
      assert.equal(page.sparse, poolItems.length < 10);
      for (const topic of page.topics) {
        const items = poolItems.filter((item) => item.thema === topic.thema);
        assert.equal(topic.count, items.length, `${page.path} · ${topic.thema}: Anzahl`);
        assert.ok(topic.examples.length >= 2 && topic.examples.length <= 3, `${page.path} · ${topic.thema}: 2 bis 3 Beispiele`);
        assert.equal(topic.examples.length, items.length >= 5 ? 3 : 2, `${page.path} · ${topic.thema}: Beispielauswahl`);
        assert.ok(topic.guide.kann.length >= 40, `${page.path} · ${topic.thema}: Was man können muss`);
        assert.ok(topic.guide.fehler.length >= 30, `${page.path} · ${topic.thema}: Typische Fehler`);
        for (const example of topic.examples) {
          const source = items.find((item) => item.id === example.id);
          assert.ok(source, `${page.path}: Beispiel ${example.id} muss aus dem Bestand stammen`);
          assert.equal(example.frage, source.frage);
          assert.equal(example.erklaerung, source.erklaerung);
          assert.equal(example.correctAnswer, source.antworten[source.richtig]);
          assert.equal(example.correctLetter, String.fromCharCode(65 + source.richtig));
          assert.deepEqual(example.antworten, source.antworten);
          assert.equal(example.level, difficultyLabel(source.schwierigkeit));
        }
      }
    }
  }
  assert.deepEqual(
    classPages.map((page) => page.path),
    expectedPaths,
    'feste Reihenfolge: Fach, dann Klasse',
  );
  assert.equal(new Set(classPages.map((page) => page.url)).size, 54);
  assert.equal(new Set(pages.map((page) => page.file)).size, 55);
});

test('R42: jede Seite hat einen eigenen Titel, eine eigene Beschreibung und ehrliche strukturierte Daten', () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const page of [overview, ...classPages]) {
    const html = lernPageHtml(page.path);
    assert.ok(html, `${page.path}: HTML fehlt`);
    assert.match(html, /^<!doctype html>/);
    assert.match(html, /<html lang="de">/);
    const title = titleOf(html);
    const description = metaContent(html, 'name', 'description');
    assert.equal(title, page.title);
    assert.equal(description, page.description);
    assert.ok(title.length >= 25 && title.length <= 80, `${page.path}: Titel-Länge ${title.length}`);
    assert.ok(description.length >= 60 && description.length <= 170, `${page.path}: Beschreibungs-Länge ${description.length}`);
    assert.ok(!titles.has(title), `${page.path}: Titel doppelt`);
    assert.ok(!descriptions.has(description), `${page.path}: Beschreibung doppelt`);
    titles.add(title);
    descriptions.add(description);
    if (page.kind === 'class') {
      assert.ok(title.includes(page.fach) && title.includes(`Klasse ${page.klasse}`), `${page.path}: Titel nennt Fach und Klasse`);
      assert.ok(description.includes(page.fach) && description.includes(`Klasse ${page.klasse}`), `${page.path}: Beschreibung nennt Fach und Klasse`);
    }
    assert.equal(canonicalOf(html), page.url, `${page.path}: Canonical`);
    assert.equal(metaContent(html, 'name', 'robots'), 'index,follow');
    assert.equal(metaContent(html, 'property', 'og:title'), title);
    assert.equal(metaContent(html, 'property', 'og:description'), description);
    assert.equal(metaContent(html, 'property', 'og:url'), page.url);
    assert.equal(metaContent(html, 'name', 'twitter:title'), title);
    assert.ok(metaContent(html, 'property', 'og:image').startsWith(`${BASE}start/assets/`), 'Vorschaubild lokal');
    assert.match(html, /<link rel="stylesheet" href="\/daily\/lernen\/lernen\.css" \/>/);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1" \/>/);

    const blocks = jsonLdOf(html);
    assert.equal(blocks.length, 1, `${page.path}: genau ein JSON-LD-Block`);
    const data = blocks[0];
    assert.equal(data['@context'], 'https://schema.org');
    const graph = data['@graph'];
    assert.ok(Array.isArray(graph) && graph.length === 3, `${page.path}: CollectionPage, BreadcrumbList und ItemList`);
    const pageNode = graph.find((node) => node['@type'] === 'CollectionPage');
    assert.ok(pageNode, `${page.path}: CollectionPage fehlt`);
    assert.equal(pageNode.url, page.url, `${page.path}: JSON-LD-URL gleich Canonical`);
    assert.equal(pageNode.name, title);
    assert.equal(pageNode.description, description);
    assert.equal(pageNode.inLanguage, 'de');
    assert.equal(pageNode.isPartOf.url, `${BASE}`);
    const crumbs = graph.find((node) => node['@type'] === 'BreadcrumbList');
    assert.ok(crumbs && Array.isArray(crumbs.itemListElement), `${page.path}: BreadcrumbList fehlt`);
    assert.equal(crumbs.itemListElement[0].item, BASE);
    assert.equal(crumbs.itemListElement.at(-1).name, page.kind === 'class' ? `Klasse ${page.klasse}` : 'Lernen');
    const list = graph.find((node) => node['@type'] === 'ItemList');
    assert.ok(list && Array.isArray(list.itemListElement), `${page.path}: ItemList fehlt`);
    assert.equal(list.numberOfItems, list.itemListElement.length);
    assert.equal(list.itemListElement.length, page.kind === 'class' ? page.topicCount : 6);
    list.itemListElement.forEach((entry, index) => {
      assert.equal(entry.position, index + 1);
      assert.equal(entry['@type'], 'ListItem');
      assert.ok(entry.name && entry.url.startsWith(page.kind === 'class' ? page.url : `${BASE}lernen/`));
    });
    if (page.kind === 'class') {
      assert.deepEqual(
        list.itemListElement.map((entry) => entry.name),
        page.topics.map((topic) => topic.thema),
        `${page.path}: strukturierte Themen gleich sichtbaren Themen`,
      );
      for (const entry of list.itemListElement) {
        const anchor = entry.url.slice(page.url.length + 1);
        assert.ok(html.includes(`id="${anchor}"`), `${page.path}: Anker ${anchor} fehlt`);
      }
    }
    const types = collectTypes(data);
    for (const type of types) {
      assert.ok(
        ['CollectionPage', 'BreadcrumbList', 'ItemList', 'ListItem', 'WebSite'].includes(type),
        `${page.path}: unerwarteter strukturierter Typ ${type}`,
      );
    }
    const keys = collectKeys(data);
    for (const forbidden of ['aggregateRating', 'review', 'offers', 'price', 'ratingValue', 'FAQPage', 'author', 'provider']) {
      const found = [...keys].some((key) => key.toLowerCase() === forbidden.toLowerCase());
      assert.equal(found, false, `${page.path}: strukturierte Daten dürfen ${forbidden} nicht behaupten`);
    }
    assert.equal(/aggregateRating|ratingValue|"FAQPage"|"Review"|"Offer"/i.test(JSON.stringify(data)), false);
    // Jede Seite hat eine sichtbare H1.
    const h1 = textOf(html.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] || '');
    assert.ok(h1.length >= 8, `${page.path}: H1 fehlt`);
    if (page.kind === 'class') assert.equal(h1, `${page.fach} Klasse ${page.klasse}`);
    else assert.equal(h1, 'Lernen nach Fach und Klasse');
    // Keine doppelten IDs.
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${page.path}: doppelte IDs`);
    assert.ok(ids.includes('inhalt'), `${page.path}: Sprungziel #inhalt fehlt`);
  }
  assert.equal(titles.size, 55);
  assert.equal(descriptions.size, 55);
});

test('R42: sichtbare Themen, Leitfäden und Beispielaufgaben stimmen mit dem Bestand überein', () => {
  const guideKeys = new Set();
  for (const [fachKey, byClass] of Object.entries(TOPIC_GUIDES)) {
    for (const [klasse, byTopic] of Object.entries(byClass)) {
      for (const thema of Object.keys(byTopic)) {
        guideKeys.add(`${fachKey}|${klasse}|${thema}`);
      }
    }
  }
  const poolKeys = new Set(
    loadExercisePool().map((item) => `${item.fachKey}|${item.klasse}|${item.thema}`),
  );
  assert.equal(guideKeys.size, 154);
  assert.equal(poolKeys.size, 154);
  assert.deepEqual([...guideKeys].sort(), [...poolKeys].sort(), 'Leitfäden decken genau die Themen aus dem Bestand ab');
  assert.equal(topicGuide('mathematik', 10, 'Lineare Gleichungen')?.kann.length > 40, true);
  assert.equal(topicGuide('mathematik', 10, 'Erfundenes Thema'), null);
  assert.equal(topicGuide('mathematik', 99, 'Lineare Gleichungen'), null);
  assert.equal(topicGuide('musik', 10, 'Lineare Gleichungen'), null);

  for (const page of classPages) {
    const html = lernPageHtml(page.path);
    const topicHeadings = [
      ...html.matchAll(
        /<section class="topic" id="([^"]+)"[\s\S]*?<h2 id="[^"]+"><span class="topic__num" aria-hidden="true">\d+\.<\/span> ([^<]+)<\/h2>/g,
      ),
    ].map((match) => ({ id: match[1], thema: decodeHtml(match[2]) }));
    assert.deepEqual(
      topicHeadings.map((entry) => entry.thema),
      page.topics.map((topic) => topic.thema),
      `${page.path}: sichtbare Themen gleich Bestand`,
    );
    assert.equal((html.match(/<section class="topic" /g) || []).length, page.topicCount);
    assert.equal((html.match(/<h3 id="[^"]+-kann">Was muss man können<\/h3>/g) || []).length, page.topicCount);
    assert.equal((html.match(/<h3 id="[^"]+-fehler">Typische Fehler<\/h3>/g) || []).length, page.topicCount);
    assert.equal((html.match(/class="example"/g) || []).length, page.exampleCount);
    const exampleBlocks = new Map(
      [...html.matchAll(/<li class="example" data-example-id="([^"]+)">([\s\S]*?)<\/li>\s*(?=<li class="example"|<\/ol>)/g)].map(
        (match) => [match[1], match[0]],
      ),
    );
    assert.equal(exampleBlocks.size, page.exampleCount, `${page.path}: alle Beispiele vollständig`);
    for (const topic of page.topics) {
      assert.ok(html.includes(`id="${topic.slug}"`), `${page.path}: Anker ${topic.slug}`);
      assert.ok(html.includes(escapeHtml(topic.guide.kann)), `${page.path} · ${topic.thema}: Leitfaden kann`);
      assert.ok(html.includes(escapeHtml(topic.guide.fehler)), `${page.path} · ${topic.thema}: Leitfaden Fehler`);
      for (const example of topic.examples) {
        const block = exampleBlocks.get(example.id);
        assert.ok(block, `${page.path}: Beispiel ${example.id} sichtbar`);
        assert.ok(block.includes(escapeHtml(example.frage)), `${example.id}: Frage`);
        assert.ok(block.includes(escapeHtml(example.correctAnswer)), `${example.id}: richtige Antwort`);
        assert.ok(block.includes(`Lösung:</strong> ${example.correctLetter}) `), `${example.id}: Lösung`);
        assert.ok(block.includes(escapeHtml(example.erklaerung)), `${example.id}: Lösungsweg`);
        assert.equal((block.match(/<li><span class="option__letter">/g) || []).length, 4, `${example.id}: vier Antworten`);
      }
    }
    // Das, was im Text versprochen wird, zählt zur Seite.
    assert.ok(html.includes(`${page.topicCount} ${page.topicCount === 1 ? 'Thema' : 'Themen'}`), `${page.path}: Themenzahl im Text`);
    assert.ok(html.includes(`${page.taskCount} ${page.taskCount === 1 ? 'Aufgabe' : 'Aufgaben'} im Bestand`), `${page.path}: Aufgabenzahl im Text`);
  }
  assert.ok(overviewHtml.includes('704 Aufgaben'));
  assert.ok(overviewHtml.includes('154 Themen'));
  for (const subject of model.overview.subjects) {
    for (const page of subject.pages) {
      const card = overviewHtml.match(new RegExp(`<a class="class-card" href="/daily/lernen/${page.fachKey}/klasse-${page.klasse}/" data-class-card="${page.fachKey}-${page.klasse}">[\\s\\S]*?</a>`));
      assert.ok(card, `Übersicht: Karte für ${page.fach} Klasse ${page.klasse}`);
      const cardText = textOf(card[0]);
      assert.ok(cardText.includes(`Klasse ${page.klasse}`));
      assert.ok(cardText.includes(`${page.topicCount} ${page.topicCount === 1 ? 'Thema' : 'Themen'}`));
      assert.ok(cardText.includes(`${page.taskCount} ${page.taskCount === 1 ? 'Aufgabe' : 'Aufgaben'}`));
      for (const topic of page.topics) assert.ok(cardText.includes(topic.thema), `Übersicht: Thema ${topic.thema}`);
    }
  }
});

test('R42: wo wenige Aufgaben da sind, steht das offen', () => {
  const sparsePages = classPages.filter((page) => page.taskCount < 10);
  assert.equal(sparsePages.length, 30);
  let overviewSparseTags = 0;
  for (const page of classPages) {
    const html = lernPageHtml(page.path);
    if (page.sparse) {
      assert.ok(html.includes('data-sparse-note'), `${page.path}: Hinweis auf kleinen Bestand`);
      assert.ok(html.includes('Kleiner Bestand:'), `${page.path}: Klartext-Hinweis`);
      assert.ok(html.includes(`derzeit nur ${page.taskCount} ${page.taskCount === 1 ? 'Aufgabe' : 'Aufgaben'}`), `${page.path}: genaue Zahl`);
      assert.ok(html.includes(`zu ${page.topicCount === 1 ? 'einem Thema' : page.topicCount + ' Themen'}`), `${page.path}: genaue Themenzahl`);
      assert.ok(html.includes(`mit ${page.exampleCount} ${page.exampleCount === 1 ? 'Beispiel' : 'Beispielen'}`), `${page.path}: genaue Beispielzahl`);
      assert.equal(page.sparseNote.includes(page.fach) && page.sparseNote.includes(`Klasse ${page.klasse}`), true);
    } else {
      assert.equal(html.includes('data-sparse-note'), false, `${page.path}: kein falscher Mangel-Hinweis`);
      assert.equal(html.includes('Kleiner Bestand:'), false, `${page.path}: kein Mangel-Hinweis bei genug Aufgaben`);
    }
  }
  overviewSparseTags = (overviewHtml.match(/kleiner Bestand/g) || []).length;
  assert.equal(overviewSparseTags, 30, 'Übersicht markiert die 30 Seiten mit kleinem Bestand');
  // Beispiele für die offene Formulierung: Biologie 5 (4 Aufgaben) und Physik 11 (8 Aufgaben).
  const bio5 = lernPageHtml('/lernen/biologie/klasse-5/');
  assert.ok(textOf(bio5).includes('Kleiner Bestand: Für Biologie in Klasse 5 gibt es derzeit nur 4 Aufgaben zu einem Thema.'));
  const phys11 = lernPageHtml('/lernen/physik/klasse-11/');
  assert.ok(textOf(phys11).includes('Kleiner Bestand: Für Physik in Klasse 11 gibt es derzeit nur 8 Aufgaben zu 2 Themen.'));
  const math10 = lernPageHtml('/lernen/mathematik/klasse-10/');
  assert.ok(!textOf(math10).includes('Kleiner Bestand'));
});

test('R42: jede Seite verlinkt Hauptseite, Nachbarseiten und den Knopf „In der App üben“', () => {
  const learnIds = new Map(
    pages.map((page) => [
      page.path,
      new Set([...page.html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])),
    ]),
  );
  const staticTargets = new Map([
    ['/daily/', 'site/home/index.html'],
    ['/daily/start/', 'public/start/index.html'],
    ['/daily/app/', 'app/index.html'],
    ['/daily/app/rechtliches/impressum/', 'app/public/rechtliches/impressum/index.html'],
    ['/daily/app/rechtliches/datenschutz/', 'app/public/rechtliches/datenschutz/index.html'],
  ]);
  let checked = 0;
  let appLinks = 0;
  for (const page of pages) {
    const html = page.html;
    const pageUrl = `${ORIGIN}/daily${page.path}`;
    const hrefs = anchorHrefs(html);
    assert.ok(hrefs.length >= 20, `${page.path}: genug Verweise`);
    assert.equal(hrefs.includes(''), false, `${page.path}: leerer Verweis`);
    assert.ok(hrefs.every((href) => !/^javascript:/i.test(href)), `${page.path}: kein javascript-Link`);
    assert.ok(hrefs.includes('/daily/'), `${page.path}: Verweis auf die Hauptseite fehlt`);
    if (page.path !== '/lernen/') {
      assert.ok(hrefs.includes('/daily/lernen/'), `${page.path}: Verweis auf die Übersicht fehlt`);
      const pageModel = classPages.find((entry) => entry.path === page.path);
      const practice = hrefs.filter((href) => href === pageModel.appHref);
      assert.equal(practice.length, 2, `${page.path}: zwei klare App-Knöpfe`);
      assert.equal((html.match(/>In der App üben<\/a>/g) || []).length, 2, `${page.path}: Knopfbeschriftung`);
      assert.ok(pageModel.appHref === `/daily/app/?${EXERCISE_LINK_PARAM}=${pageModel.fachKey}&klasse=${pageModel.klasse}`, `${page.path}: App-Adresse mit Fach und Klasse`);
      if (pageModel.prev) {
        assert.ok(hrefs.includes(`/daily/lernen/${pageModel.prev.fachKey}/klasse-${pageModel.prev.klasse}/`), `${page.path}: vorherige Seite verlinkt`);
        assert.ok(html.includes('rel="prev"'), `${page.path}: rel=prev`);
      } else {
        assert.equal(html.includes('rel="prev"'), false, `${page.path}: erste Seite ohne Vorgänger`);
      }
      if (pageModel.next) {
        assert.ok(hrefs.includes(`/daily/lernen/${pageModel.next.fachKey}/klasse-${pageModel.next.klasse}/`), `${page.path}: nächste Seite verlinkt`);
        assert.ok(html.includes('rel="next"'), `${page.path}: rel=next`);
      } else {
        assert.equal(html.includes('rel="next"'), false, `${page.path}: letzte Seite ohne Nachfolger`);
      }
      // Klassen- und Fachwechsel: 9 Klassen im Fach, 6 Fächer in der Klasse.
      for (const link of pageModel.classLinks) {
        if (!link.current) assert.ok(hrefs.includes(link.href), `${page.path}: Klasse ${link.klasse} verlinkt`);
      }
      for (const link of pageModel.subjectLinks) {
        if (!link.current) assert.ok(hrefs.includes(link.href), `${page.path}: Fach ${link.fach} verlinkt`);
      }
      assert.equal((html.match(/aria-current="page"/g) || []).length >= 3, true, `${page.path}: aktuelle Klasse und aktuelles Fach markiert`);
    } else {
      assert.equal(hrefs.filter((href) => href.startsWith('/daily/lernen/') && href.endsWith('/')).length >= 54, true, 'Übersicht verlinkt alle 54 Seiten');
    }

    for (const href of hrefs) {
      const resolved = new URL(href, pageUrl);
      assert.equal(resolved.origin, ORIGIN, `${page.path}: Verweis bleibt bei Dayclear (${href})`);
      assert.ok(resolved.pathname.startsWith('/daily/'), `${page.path}: Verweis unter /daily/ (${href})`);
      if (resolved.pathname === '/daily/app/' && resolved.search) {
        const entry = parseExerciseLink(resolved.search);
        assert.ok(entry, `${page.path}: App-Verweis trägt gültiges Fach und gültige Klasse (${href})`);
        assert.equal(exerciseLinkHref(entry.fachKey, entry.klasse), `${resolved.pathname}${resolved.search}`);
        appLinks += 1;
        checked += 1;
        continue;
      }
      const learnPath = resolved.pathname.slice('/daily'.length);
      let idsForTarget = null;
      if (learnIds.has(learnPath)) {
        idsForTarget = learnIds.get(learnPath);
      } else {
        assert.ok(staticTargets.has(resolved.pathname), `${page.path}: toter Verweis ${href}`);
        const file = staticTargets.get(resolved.pathname);
        assert.ok(exists(file), `${page.path}: Zieldatei fehlt für ${href} (${file})`);
        const targetHtml = read(file);
        idsForTarget = new Set([...targetHtml.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
      }
      if (resolved.hash) {
        const anchor = decodeURIComponent(resolved.hash.slice(1));
        assert.ok(idsForTarget.has(anchor), `${page.path}: Anker #${anchor} fehlt in ${href}`);
      }
      checked += 1;
    }
  }
  assert.ok(checked >= 1800, `genug geprüfte Verweise (${checked})`);
  assert.equal(appLinks, 108, '54 Seiten × 2 App-Knöpfe');
  // Übersicht: Sprungmarken und alle Klassen.
  const overviewHrefs = anchorHrefs(overviewHtml);
  for (const subject of model.overview.subjects) {
    assert.ok(overviewHrefs.includes(`#${subject.key}`), `Übersicht: Sprungmarke ${subject.key}`);
    assert.ok(overviewHtml.includes(`id="${subject.key}"`), `Übersicht: Abschnitt ${subject.key}`);
  }
  for (const page of classPages) {
    assert.ok(overviewHrefs.includes(`/daily/lernen/${page.fachKey}/klasse-${page.klasse}/`), `Übersicht: ${page.path}`);
  }
});

test('R42: Sitemap ist vollständig, Build erzeugt alle Seiten und die Sitemap', () => {
  const entries = sitemapEntries();
  assert.equal(entries.length, 63, '8 feste Seiten plus 55 Lernseiten');
  const locs = entries.map((entry) => entry.loc);
  assert.equal(new Set(locs).size, 63, 'keine doppelten Sitemap-Einträge');
  assert.deepEqual(locs.slice(0, 8), [
    `${BASE}`,
    `${BASE}start/`,
    `${BASE}app/`,
    `${BASE}app/rechtliches/`,
    `${BASE}app/rechtliches/impressum/`,
    `${BASE}app/rechtliches/datenschutz/`,
    `${BASE}app/rechtliches/agb/`,
    `${BASE}app/rechtliches/widerruf/`,
  ]);
  assert.equal(locs[8], `${BASE}lernen/`);
  assert.deepEqual(locs.slice(8), [overview.url, ...classPages.map((page) => page.url)]);
  assert.ok(entries.slice(8).every((entry) => entry.lastmod === LEARNING_PAGES_UPDATED));
  assert.equal(LEARNING_PAGES_UPDATED, '2026-12-26');
  assert.equal(dateText(LEARNING_PAGES_UPDATED), '26. Dezember 2026');

  const xml = renderSitemapXml();
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.equal(xml, read('public/sitemap.xml'), 'eingecheckte Sitemap entspricht dem Generator');
  const locsInXml = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const lastmods = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
  assert.deepEqual(locsInXml, locs);
  assert.equal(lastmods.length, locs.length);
  assert.ok(lastmods.every((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)));
  assert.deepEqual(lastmods.slice(0, 3), ['2026-12-26', '2026-12-26', '2026-12-26'], 'Start, Startseite und App wurden in R42 geändert');
  assert.ok(lastmods.slice(3, 8).every((value) => value === '2026-12-25'), 'Rechtsseiten bleiben beim alten Stand');
  assert.ok(lastmods.slice(8).every((value) => value === '2026-12-26'), 'alle Lernseiten tragen den Stand dieser Runde');
  // Jede kanonische Adresse einer Lernseite steht in der Sitemap.
  for (const page of pages) {
    assert.ok(locsInXml.includes(`${ORIGIN}/daily${page.path}`), `Sitemap: ${page.path}`);
  }

  const build = read('scripts/build-public-web.mjs');
  for (const marker of [
    "from './build-lernseiten.mjs'",
    'writeLernPages(dist)',
    'writeSitemap(dist)',
    'site/home/index.html',
    'public',
    '404.html',
    'icons/tagesklar-',
    'dist',
  ]) {
    assert.ok(build.includes(marker), `build-public-web.mjs enthält ${marker}`);
  }
  assert.ok(JSON.parse(read('package.json')).scripts['build:web'].includes('scripts/build-public-web.mjs'), 'build:web nutzt den öffentlichen Build');

  const tmp = mkdtempSync(path.join(os.tmpdir(), 'dc-r42-'));
  try {
    const result = writeLernPages(tmp);
    assert.equal(result.pages, 55);
    assert.ok(existsSync(path.join(tmp, 'lernen/index.html')));
    assert.ok(existsSync(path.join(tmp, 'lernen/lernen.css')));
    assert.equal(
      readFileSync(path.join(tmp, 'lernen/lernen.css'), 'utf8'),
      read('site/lernen/lernen.css'),
      'CSS wird mit ausgeliefert',
    );
    for (const page of classPages) {
      const file = path.join(tmp, page.file);
      assert.ok(existsSync(file), `${page.file}: Datei wird geschrieben`);
      assert.ok(statSync(file).size > 10000, `${page.file}: Seite hat Inhalt`);
      assert.equal(readFileSync(file, 'utf8'), lernPageHtml(page.path));
    }
    writeSitemap(tmp);
    assert.equal(readFileSync(path.join(tmp, 'sitemap.xml'), 'utf8'), xml);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const htmlFiles = pages.filter((page) => page.file.endsWith('/index.html') || page.file === 'lernen/index.html');
  assert.equal(htmlFiles.length, 55);
});

test('R42: die Seiten sind rein öffentlich, ohne Anmeldung, Skripte oder Nutzerdaten', () => {
  for (const page of pages) {
    const html = page.html;
    // Nur JSON-LD, kein ausführbares Skript.
    const scripts = [...html.matchAll(/<script\b[^>]*>/gi)].map((match) => match[0]);
    assert.equal(scripts.length, 1, `${page.path}: genau ein JSON-LD-Block, kein ausführbares Skript`);
    assert.match(scripts[0], /type="application\/ld\+json"/);
    for (const forbidden of [
      /<form\b/i,
      /<input\b/i,
      /<textarea\b/i,
      /<select\b/i,
      /\blocalStorage\b/i,
      /\bsessionStorage\b/i,
      /document\.cookie/i,
      /\bfetch\s*\(/i,
      /XMLHttpRequest/,
      /sendBeacon/,
      /\bserviceWorker\b/i,
      /\bons[a-z]+\s*=/i,
      /\bstyle\s*=/i,
    ]) {
      assert.equal(forbidden.test(html), false, `${page.path}: unerwartet ${forbidden}`);
    }
    // Keine fremden Ressourcen; absolute Adressen dürfen nur auf die eigene Seite zeigen.
    const withoutJsonLd = html.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
    const urls = [...withoutJsonLd.matchAll(/https?:\/\/[^\s"'<>]+/g)].map((match) => match[0]);
    for (const url of urls) {
      assert.ok(url.startsWith(BASE), `${page.path}: fremde Adresse ${url}`);
    }
    const assetRefs = [
      ...[...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)].map((match) => match[1]),
      ...[...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/gi)].map((match) => match[1]),
    ];
    for (const ref of assetRefs) {
      assert.ok(ref.startsWith('/daily/'), `${page.path}: lokale Ressource erwartet (${ref})`);
    }
    const css = read('site/lernen/lernen.css');
    assert.equal(/@import/i.test(css), false);
    assert.equal(/url\(\s*['"]?https?:/i.test(css), false);
    assert.equal(/data:font/i.test(css), false);
    // Kein Werbeton, keine Anmeldung.
    assert.ok(textOf(html).includes('ohne Anmeldung'), `${page.path}: Hinweis ohne Anmeldung`);
    if (page.kind === 'class') {
      assert.ok(textOf(html).includes('Ohne Konto'), `${page.path}: Alltagssprache ohne Konto`);
      assert.ok(textOf(html).includes('Diese Seite ist ohne Anmeldung lesbar, lädt kein ausführbares Skript und speichert keine Nutzerdaten.'), `${page.path}: Datenschutzhinweis`);
      assert.ok(!/anmelden|Registrieren|Jetzt kaufen|Sonderangebot|gratis sichern/i.test(textOf(html)), `${page.path}: kein Werbeton`);
    }
  }
  const css = read('site/lernen/lernen.css');
  for (const marker of [
    ':focus-visible',
    'min-height: 46px',
    '@media (max-width: 640px)',
    '@media (min-width: 820px)',
    '@media print',
    'prefers-reduced-motion',
    '.skip',
    'scroll-margin-top',
    'break-inside: avoid',
  ]) {
    assert.ok(css.includes(marker), `lernen.css enthält ${marker}`);
  }
  assert.ok(statSync(path.join(root, 'site/lernen/lernen.css')).size <= 20 * 1024, 'CSS bleibt leicht');
});

test('R42: der Knopf „In der App üben“ trägt Fach und Klasse bis in den Prüfungstrainer', () => {
  assert.equal(EXERCISE_LINK_PARAM, 'ueben');
  assert.equal(exerciseLinkHref('mathematik', 10), '/daily/app/?ueben=mathematik&klasse=10');
  assert.equal(exerciseLinkHref('deutsch', 5, '/daily/'), '/daily/app/?ueben=deutsch&klasse=5');
  assert.equal(exerciseLinkHref('mathematik', 4), '', 'Klasse 4 gibt es nicht');
  assert.equal(exerciseLinkHref('mathematik', 14), '');
  assert.equal(exerciseLinkHref('mathematik', 'zehn'), '');
  assert.equal(exerciseLinkHref('musik', 10), '', 'Fach muss im Bestand sein');

  assert.deepEqual(parseExerciseLink('?ueben=mathematik&klasse=10'), {
    fachKey: 'mathematik',
    fach: 'Mathematik',
    klasse: '10',
  });
  assert.deepEqual(parseExerciseLink('ueben=Mathematik&klasse=5'), {
    fachKey: 'mathematik',
    fach: 'Mathematik',
    klasse: '5',
  });
  for (const subject of EXERCISE_SUBJECTS) {
    for (const klasse of EXERCISE_CLASSES) {
      const href = exerciseLinkHref(subject.key, klasse);
      const parsed = parseExerciseLink(new URL(href, 'https://example.test').search);
      assert.deepEqual(parsed, { fachKey: subject.key, fach: subject.fach, klasse: String(klasse) });
    }
  }
  for (const invalid of [
    '',
    '?demo=1',
    '?ueben=&klasse=10',
    '?ueben=mathematik',
    '?ueben=mathematik&klasse=',
    '?ueben=mathematik&klasse=4',
    '?ueben=mathematik&klasse=14',
    '?ueben=mathematik&klasse=zehn',
    '?ueben=mathematik&klasse=10.5',
    '?ueben=musik&klasse=10',
    '?ueben=latein&klasse=9',
  ]) {
    assert.equal(parseExerciseLink(invalid), null, `ungültig: ${invalid}`);
  }
  assert.equal(readExerciseLink(''), null, 'ohne window und ohne Suche bleibt es leer');

  // Jede generierte Seite nutzt den Helfer und zeigt die erwartete Adresse.
  for (const page of classPages) {
    assert.equal(page.appHref, exerciseLinkHref(page.fachKey, page.klasse));
    const html = lernPageHtml(page.path);
    assert.ok(html.includes(`href="${escapeHtml(page.appHref)}"`), `${page.path}: App-Adresse im HTML`);
    assert.ok(!html.includes('&amp;klasse') || html.includes('&amp;klasse='), 'Ampersand im Attribut bleibt kodiert');
  }

  const app = read('app/src/App.jsx');
  assert.ok(app.split(/\r?\n/).length <= 1200, 'App.jsx bleibt unter 1200 Zeilen');
  for (const marker of [
    "import { readExerciseLink } from './publicUebenLink.js';",
    'const [deepLink] = useState(() => readExerciseLink());',
    "useState(() => (deepLink ? 'trainer' : 'today'))",
    'const [showIntro, setShowIntro] = useState(() => introDue(state.meta));',
    'if (showIntro && !deepLink)',
    "useState(() => (deepLink ? 'trainer' : 'subjects'))",
    "!(deepLink && view === 'trainer')",
  ]) {
    assert.ok(app.includes(marker), `App.jsx enthält ${marker}`);
  }
  const bank = read('app/src/PublicExerciseBank.jsx');
  for (const marker of [
    "import { readExerciseLink } from './publicUebenLink.js';",
    'const [deepLink] = useState(() => readExerciseLink());',
    'useState(() => String(defaultExerciseClass(state)))',
    "const [fach, setFach] = useState('');",
    'setKlasse(deepLink.klasse);',
    'setFach(deepLink.fach);',
    'scrollIntoView({ block: \'start\' })',
    'ref={bankRef}',
  ]) {
    assert.ok(bank.includes(marker), `PublicExerciseBank enthält ${marker}`);
  }
});

test('R42: Startseite und Überblicksseite führen zu den Lernseiten', () => {
  const home = read('site/home/index.html');
  const start = read('public/start/index.html');
  assert.ok(home.includes('href="./lernen/"'), 'Startseite verlinkt Lernen');
  assert.ok(start.includes('href="../lernen/"'), 'Überblicksseite verlinkt Lernen');
  assert.ok(Buffer.byteLength(home) <= 20 * 1024, 'Startseite bleibt unter 20 KB');
  assert.ok(Buffer.byteLength(start) <= 26 * 1024, 'Überblicksseite bleibt unter 26 KB');
  assert.equal(/<script\b(?![^>]*type="application\/ld\+json")/i.test(home), false, 'Startseite ohne ausführbares Skript');
  const homeLinks = [...home.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]);
  const startLinks = [...start.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(homeLinks.includes('./lernen/'));
  assert.ok(startLinks.includes('../lernen/'));
  assert.ok(homeLinks.filter((href) => href === './lernen/').length >= 2, 'Lernen steht im Kopf und bei den weiteren Links');
  assert.ok(startLinks.filter((href) => href === '../lernen/').length >= 2, 'Lernen steht im Kopf und im Fuß');
  for (const href of [...homeLinks, ...startLinks]) {
    assert.ok(!href.startsWith('/') && !/^https?:/i.test(href), `Link bleibt relativ: ${href}`);
  }
  // Die Übersichtsseite selbst führt zur Hauptseite und in die App.
  assert.ok(anchorHrefs(overviewHtml).includes('/daily/'), 'Übersicht verlinkt die Hauptseite');
  assert.ok(anchorHrefs(overviewHtml).includes('/daily/app/'), 'Übersicht verlinkt die App');
  assert.ok(textOf(overviewHtml).includes('ohne Anmeldung und ohne Konto lesbar'));
});

test('R42: Erhalt – 704 Übungen, 156 Klasse-10-Aufgaben, Probeläufe, Fehlerheft und Schreibtraining bleiben', () => {
  const rawBank = POOL_FILES.flatMap((file) => JSON.parse(read(`src/data/uebungen/${file}.json`)));
  const bank = buildExerciseBank(rawBank);
  assert.equal(rawBank.length, 704);
  assert.equal(bank.length, 704);
  assert.equal(validateExerciseBank(rawBank).ok, true);
  assert.deepEqual(POOL_FILE_NAMES, ['mathematik.json', 'deutsch.json', 'englisch.json', 'physik.json', 'biologie.json', 'geschichte.json']);
  assert.equal(filterExercises(bank, { klasse: 10 }).length, 156);
  assert.equal(exerciseTopics(bank, 'Mathematik', 10).length, 6);
  assert.equal(exerciseTopics(bank, 'Mathematik', 10).includes('Stochastik'), false, 'kein erfundenes Thema für Mathe 10');
  assert.equal(exerciseTopics(bank, 'Mathematik', 10).includes('Lineare Funktionen'), false, 'kein erfundenes Thema für Mathe 10');

  assert.equal(PROBELAUF_EXAMS.length, 6);
  assert.equal(PROBELAUF_EXAMS.flatMap((exam) => probelaufTasks(exam)).length, 102);
  assert.equal(SCHREIBTRAINING_SORTS.length, 8);
  const mistakeBook = read('app/src/mistakeBook.js');
  assert.ok(mistakeBook.includes('buildProbelaufRound'));
  assert.ok(mistakeBook.includes("source: 'probelauf'"));
  const patch = read('app/publicViewPatch.js');
  for (const marker of ['<PublicProbelauf', '<PublicSchreibtraining />', '<PublicExerciseBank']) {
    assert.ok(patch.includes(marker), `Prüfungstrainer behält ${marker}`);
  }
  const app = read('app/src/App.jsx');
  assert.ok(app.split(/\r?\n/).length <= 1200, 'App.jsx bleibt unter 1200 Zeilen');
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts.test.includes('server/tests/round41.test.mjs'));
  assert.ok(pkg.scripts.test.includes('server/tests/round42.test.mjs'));
});
