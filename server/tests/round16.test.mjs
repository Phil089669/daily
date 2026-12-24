import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanUserText } from '../../src/lib/cleanInput.js';
import { normalizeFirstName } from '../../src/lib/setup.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const HIDDEN = '\u200B\u200C\u200D\u2060\uFEFF\u202E';

test('Runde 16: Einführung bereinigt den Vornamen wie die Einstellungen', () => {
  const app = read('app/src/App.jsx');
  const start = app.indexOf('const saveIntroProfile');
  assert.ok(start >= 0, 'saveIntroProfile fehlt');
  const block = app.slice(start, start + 700);
  assert.match(block, /cleanAndNotify\(name, \{ singleLine: true, maxLength: 40 \}\)/);
  assert.match(block, /ownerName: normalizeFirstName\(cleanIntroName\)/);
  const cleaned = normalizeFirstName(
    cleanUserText(`  😀${HIDDEN}Alex${HIDDEN}  `, { singleLine: true, maxLength: 40 }).text.trim(),
  );
  assert.equal(cleaned, '😀Alex');
  assert.ok(!/[\u200B-\u200D\u2060\uFEFF\u202E]/.test(cleaned));
});
