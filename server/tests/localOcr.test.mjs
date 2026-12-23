import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

import {
  cleanOcrText,
  localOcrAssetPaths,
  localOcrProgressText,
} from '../../app/src/localOcr.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

test('Sechster Durchgang: lokale Texterkennung nutzt nur eigene Dateien und bleibt bei Bedarf', () => {
  const ocr = source('app/src/localOcr.js');
  const modal = source('app/src/PublicMaterialAddModal.jsx');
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
  assert.match(modal, /import \{ disposeLocalOcr, localOcrProgressText, recognizeImageText \} from '\.\/localOcr\.js';/);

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
  assert.match(vite, /runtimeCaching: \[\]/);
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
  const modal = source('app/src/PublicMaterialAddModal.jsx');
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
  assert.match(modal, /onChange=\{\(event\) =>\s*updateRecognizedText\(file\.id, index, event\.target\.value\)/);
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
