import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

import { readMaterialSource } from './materialSource.mjs';

import {
  cleanOcrText,
  localOcrAssetPaths,
  localOcrProgressText,
} from '../../app/src/localOcr.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

test('Sechster Durchgang: lokale Texterkennung nutzt nur eigene Dateien und bleibt bei Bedarf', () => {
  const ocr = source('app/src/localOcr.js');
  const modal = readMaterialSource();
  const css = source('app/src/public.css');
  const vite = source('app/vite.config.js');
  const html = source('app/index.html');
  const pkg = JSON.parse(source('package.json'));

  // Paths point under the app's own /ocr/ directory, never to a CDN.
  assert.deepEqual(localOcrAssetPaths('/daily/app/'), {
    workerPath: '/daily/app/ocr/worker.min.js',
    corePath: '/daily/app/ocr/tesseract-core-simd-lstm.wasm.js',
    langPath: '/daily/app/ocr',
  });
  assert.equal(localOcrAssetPaths('/').langPath, '/ocr');
  assert.match(ocr, /await import\('tesseract\.js'\)/, 'Tesseract library is a dynamic import.');
  assert.match(ocr, /workerBlobURL: false/, 'Worker stays a same-origin file for the strict CSP.');
  assert.match(
    ocr,
    /await disposeLocalOcr\(\);\s*throw localOcrError\([\s\S]{0,220}'ocr_failed'/,
    'Ein fehlgeschlagener Lauf verwirft den Worker für einen sauberen zweiten Versuch.',
  );
  assert.match(ocr, /same[\s\S]{0,12}origin/);
  assert.doesNotMatch(ocr, /jsdelivr|unpkg|cdnjs|tessdata\.projectnaptha|https?:\/\//i);
  assert.match(modal, /import \{[\s\S]{0,220}disposeLocalOcr,[\s\S]{0,160}recognizeImageText,[\s\S]{0,60}\} from '\.\.\/localOcr\.js';/);

  // Build copies the three assets next to the app, keeps them out of the precache.
  for (const asset of [
    'node_modules/tesseract.js/dist/worker.min.js',
    'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    'node_modules/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz',
  ]) {
    assert.ok(existsSync(path.join(root, asset)), `${asset} ist installiert.`);
  }
  assert.match(vite, /name: 'dayclear-local-ocr-assets'/);
  assert.match(vite, /copyFileSync\(source, path\.join\(target, name\)\)/);
  assert.match(vite, /const target = path\.join\(outDir, 'ocr'\)/);
  assert.match(vite, /'ocr\/\*\*'/);
  assert.match(vite, /runtimeCaching: \[/);
  const runtimeStart = vite.indexOf('runtimeCaching: [');
  const runtimeEnd = vite.indexOf('devOptions:', runtimeStart);
  const runtimeBlock = vite.slice(runtimeStart, runtimeEnd);
  assert.equal((runtimeBlock.match(/urlPattern:/g) || []).length, 1, 'genau eine Runtime-Cache-Regel');
  assert.equal(/https?:\/\//.test(runtimeBlock), false, 'keine fremden URLs im Runtime-Cache');
  assert.ok(
    vite.includes('urlPattern: /\\/daily\\/app\\/assets\\/.*\\.(?:js|mjs|css)$/i'),
    'Runtime-Cache bleibt auf eigene App-Dateien begrenzt.',
  );
  assert.match(vite, /'script-src': \["'self'", "'wasm-unsafe-eval'"\]/);
  assert.match(html, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.match(pkg.dependencies['tesseract.js'], /7\./);
  assert.match(pkg.dependencies['@tesseract.js-data/deu'], /1\./);

  // Clean raw engine text and calm German progress messages.
  assert.equal(
    cleanOcrText('  Zeile  eins  \r\n\r\n\r\n\r\nZeile\tzwei\fSeite drei   \n'),
    'Zeile eins\n\nZeile zwei\nSeite drei',
  );
  assert.equal(cleanOcrText('x'.repeat(31000)).length, 30000);
  assert.equal(cleanOcrText(null), '');
  assert.equal(localOcrProgressText('loading tesseract core'), 'Lokale Texterkennung wird geladen …');
  assert.equal(localOcrProgressText('recognizing text', 0.42), 'Text wird lokal erkannt … 42 %');
  assert.equal(localOcrProgressText('recognizing text', 0), 'Text wird lokal erkannt …');
  assert.equal(localOcrProgressText('unbekannt'), 'Text wird lokal erkannt …');
});

test('Sechster Durchgang: Materialdialog erkennt lokal, zeigt editierbaren Text und speichert als manuell', () => {
  const modal = readMaterialSource();
  const css = source('app/src/public.css');

  // Both paths are visible; AI stays preferred when a key is configured.
  assert.match(modal, /data-material-ai-recognize/);
  assert.match(modal, /data-material-local-recognize/);
  assert.match(modal, /\{aiReady \? \([\s\S]{0,900}data-material-ai-recognize/);
  assert.match(modal, /Lokal auf diesem Gerät · ohne Schlüssel · 0 Aktionen/);
  assert.match(modal, /lokal auf diesem Gerät kostenlos und ohne Schlüssel; mit KI-Schlüssel kostet die KI-Erkennung 1 Aktion pro Datei\. Speichern kostet keine Aktion\./);
  assert.match(modal, /Die lokale Erkennung liest gedruckten Text direkt auf diesem Gerät – ohne[\s\S]{0,160}Schlüssel und ohne Aktion\. Mit KI-Schlüssel ist sie bei Handschrift, Formeln[\s\S]{0,80}und schlechten Fotos genauer\./);

  // Local recognition uses the bundled engine only when requested, with progress and errors.
  assert.match(modal, /const recognizeLocalAll = async \(\) => \{/);
  assert.match(modal, /recognizeImageText\(`data:\$\{page\.mime\};base64,\$\{page\.dataBase64\}`, \{/);
  assert.match(modal, /onProgress: \(message\) => \{/);
  assert.match(modal, /localOcrProgressText\(message\?\.status, message\?\.progress\)/);
  assert.match(modal, /emptyError.code = 'empty_local_result'/);
  assert.match(modal, /setLocalError\(\{ message: fatal\.message, code: fatal\.code \}\)/);
  assert.match(modal, /if \(localOcrUsedRef\.current\) void disposeLocalOcr\(\);/);
  assert.doesNotMatch(modal, /fetch\(/, 'keine Bild-Uploads für die lokale Erkennung');

  // Result is editable before saving; local text is stored as manual text origin.
  assert.match(modal, /const updateRecognizedText = \(fileId, pageIndex, value\) => \{/);
  assert.match(modal, /data-material-text-editor=\{file\.id\}/);
  assert.match(modal, /className="photo-text-editor"/);
  assert.match(modal, /onChange=\{\(event\) => onUpdateText\(file\.id, pageIndex, event\.target\.value\)\}/);
  assert.match(modal, /'Lokal auf diesem Gerät erkannt\. Prüfe den Text und korrigiere Fehler, bevor du speicherst\.'/);
  assert.match(modal, /'Mit KI erkannt\. Prüfe den Text und korrigiere Fehler, bevor du speicherst\.'/);
  assert.match(modal, /nextTexts\[file\.id\] = \{ status: 'done', source: 'local', pageTexts \};/);
  assert.match(modal, /textOrigin: pageText \? \(textState\?\.source === 'ai' \? 'ai' : 'manual'\) : 'none',/);

  // Text editor styles for the review step.
  assert.match(css, /\.material-recognize__actions\s*\{/);
  assert.match(css, /\.photo-text-editor\s*\{/);
  assert.match(css, /\.photo-text-origin\s*\{/);
  assert.match(css, /\.photo-text-page\s*\{/);
});

test('Siebter Durchgang: Mathe-Nachbearbeitung, Seiten-Übernahme und Netz-Hinweis', async () => {
  const { repairMathOcr, localOcrNetworkState, LOCAL_OCR_APPROX_DOWNLOAD } = await import(
    '../../app/src/localOcr.js'
  );
  const ocr = source('app/src/localOcr.js');
  const modal = readMaterialSource();
  const pageEditor = source('app/src/material/MaterialPageEditor.jsx');
  const section = source('app/src/material/MaterialRecognitionSection.jsx');
  const hook = source('app/src/material/useMaterialRecognition.js');

  // Typical math read errors are repaired conservatively.
  assert.equal(LOCAL_OCR_APPROX_DOWNLOAD, 'ca. 2,8 MB');
  assert.equal(repairMathOcr('x? + 2x = 0'), 'x² + 2x = 0');
  assert.equal(repairMathOcr('3x* - 5x'), '3x² - 5x');
  assert.equal(repairMathOcr('x2 + 3x* = 4'), 'x² + 3x² = 4');
  assert.equal(repairMathOcr('2x^2 + 1'), '2x² + 1');
  assert.equal(repairMathOcr('x**3'), 'x³');
  assert.equal(repairMathOcr('(x+1)^2'), '(x+1)²');
  assert.equal(repairMathOcr('a >= b und c <= d'), 'a ≥ b und c ≤ d');
  assert.equal(repairMathOcr('3 * x + 2*4'), '3 · x + 2 · 4');
  assert.equal(repairMathOcr('1 / 2 + 3⁄4'), '1/2 + 3/4');
  assert.equal(repairMathOcr('½ + ¼'), '1/2 + 1/4');
  assert.equal(repairMathOcr('50°/o und 12 0/0 und 7%'), '50 % und 12 % und 7 %');
  assert.equal(repairMathOcr('(x“n) + 2'), '(x^n) + 2');
  // Plain questions and text emphasis stay untouched.
  assert.equal(repairMathOcr('Was ist x?'), 'Was ist x?');
  assert.equal(repairMathOcr('Text *wichtig*'), 'Text *wichtig*');
  // Numbered questions, plain division and dates stay untouched too.
  assert.equal(repairMathOcr('Aufgabe 2: Was ist x?'), 'Aufgabe 2: Was ist x?');
  assert.equal(repairMathOcr('Aufgabe 2 + 3: Was ist x?'), 'Aufgabe 2 + 3: Was ist x?');
  assert.equal(repairMathOcr('Frage 1: Was ist x?'), 'Frage 1: Was ist x?');
  assert.equal(repairMathOcr('1. Was ist x?'), '1. Was ist x?');
  assert.equal(repairMathOcr('Seite 3: Was ist y?'), 'Seite 3: Was ist y?');
  assert.equal(repairMathOcr('Berechne 100/0'), 'Berechne 100/0');
  assert.equal(repairMathOcr('2000/0'), '2000/0');
  assert.equal(repairMathOcr('Datum 01 / 02 / 2026'), 'Datum 01 / 02 / 2026');
  assert.equal(repairMathOcr('1 / 2'), '1/2');
  assert.equal(repairMathOcr('Aufgabe 2: Was ist x?\n50% von 50 = 25'), 'Aufgabe 2: Was ist x?\n50 % von 50 = 25');
  const sample = 'x? + 1/2 >= 50°/o · 3 * x';
  assert.equal(repairMathOcr(repairMathOcr(sample)), repairMathOcr(sample));
  assert.match(ocr, /const text = repairMathOcr\(cleanOcrText\(result\?\.data\?\.text \|\| ''\)\);/);

  // Local download only on a usable network; unknown network info stays usable.
  assert.equal(localOcrNetworkState(null).ok, true);
  assert.equal(localOcrNetworkState({ effectiveType: '4g' }).ok, true);
  assert.deepEqual(localOcrNetworkState({ effectiveType: '3g' }), { ok: false, reason: 'slow' });
  assert.deepEqual(localOcrNetworkState({ effectiveType: 'slow-2g' }), { ok: false, reason: 'slow' });
  assert.deepEqual(localOcrNetworkState({ saveData: true }), { ok: false, reason: 'saveData' });
  const navigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: false },
    configurable: true,
  });
  try {
    assert.deepEqual(localOcrNetworkState(null), { ok: false, reason: 'offline' });
    assert.deepEqual(localOcrNetworkState({ effectiveType: '4g' }), {
      ok: false,
      reason: 'offline',
    });
  } finally {
    if (navigatorDesc) Object.defineProperty(globalThis, 'navigator', navigatorDesc);
    else delete globalThis.navigator;
  }
  assert.match(ocr, /navigator\.onLine === false/);
  assert.match(hook, /localOcrNetworkState\(\)/);
  assert.match(hook, /connection\?\.addEventListener\?\.\('change', update\)/);
  assert.match(hook, /window\.addEventListener\('online', update\)/);
  assert.match(hook, /window\.addEventListener\('offline', update\)/);
  assert.match(hook, /Du bist offline, dein Netz ist langsam oder Datensparen ist an\./);
  assert.match(section, /Du bist offline\./);
  assert.match(section, /Verbinde dich mit dem Internet oder nutze die KI-Erkennung\./);
  assert.match(section, /data-local-ocr-size-note/);
  assert.match(section, /Beim ersten lokalen Erkennen werden einmal \{LOCAL_OCR_APPROX_DOWNLOAD\} geladen/);
  assert.match(section, /data-local-ocr-network-hint/);
  assert.match(section, /Datensparen ist an\./);
  assert.match(section, /disabled=\{!canRecognizeLocal \|\| localBlocked\}/);
  assert.match(modal, /localNetwork\.ok/);
  assert.match(hook, /if \(!localNetwork\.ok\) \{/);
  assert.match(hook, /code: 'ocr_slow_network'/);

  // Every page has its own editable field plus keep/discard actions.
  assert.match(pageEditor, /data-material-page-accept/);
  assert.match(pageEditor, /data-material-page-discard/);
  assert.match(pageEditor, /Seite übernehmen/);
  assert.match(pageEditor, /Seite verwerfen/);
  assert.match(pageEditor, /data-material-page-state=\{discarded \? 'discarded' : 'included'\}/);
  assert.match(pageEditor, /aria-pressed=\{!discarded\}/);
  assert.match(pageEditor, /aria-pressed=\{discarded\}/);
  assert.match(section, /<MaterialPageEditor/);
  assert.match(section, /Typische Mathe-Zeichen \(², ≥, ·, Brüche, %\) werden automatisch geglättet/);
  assert.match(hook, /pageTexts\.push\(\{ text: result\.text, empty: result\.empty, included: true \}\);/);
  assert.match(hook, /pageTexts\.push\(\{ text: cleanText, empty: !cleanText, included: true \}\);/);
  assert.match(hook, /const setPageIncluded = \(fileId, pageIndex, included\) => \{/);
  assert.match(modal, /const pageDiscarded = \(file, pageIndex\) => \{/);
  assert.match(modal, /if \(pageDiscarded\(file, pageIndex\)\) continue;/);
  assert.match(modal, /Bitte übernimm mindestens eine Seite oder wähle eine andere Datei\./);

  // Dialog is split into clear parts; no single monolith remains.
  assert.ok(source('app/src/PublicMaterialAddModal.jsx').split('\n').length < 650);
  assert.ok(source('app/src/PublicMaterialAddModal.jsx').split('\n').length < 1200);
  for (const part of [
    'MaterialFields.jsx',
    'MaterialPageEditor.jsx',
    'MaterialRecognitionSection.jsx',
    'MaterialTopicSection.jsx',
    'texts.js',
    'useMaterialRecognition.js',
    'useMaterialTopics.js',
  ]) {
    assert.ok(existsSync(path.join(root, 'app/src/material', part)), `${part} fehlt.`);
  }
});

test('Siebter Durchgang: totes Setup bleibt entfernt', () => {
  const setup = source('app/src/publicSetup.js');
  const css = source('app/src/public.css');
  assert.equal(setup.includes('buildPublicSetupChanges'), false);
  assert.equal(setup.includes('defaultMakeId'), false);
  assert.doesNotMatch(css, /\.setup-(?!loading)[a-z]/);
  assert.match(css, /\.dc-setup-root\s*\{/);
});
