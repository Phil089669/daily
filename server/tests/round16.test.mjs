import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanIntroProfileName } from '../../app/src/app/introProfile.js';
import { subscribeInputCleaned } from '../../src/lib/cleanInput.js';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const HIDDEN = '\u200B\u200C\u200D\u2060\uFEFF\u202E';

test('Runde 16: Einführung bereinigt den Vornamen wie die Einstellungen', () => {
  const app = read('app/src/App.jsx');
  assert.match(app, /import \{ cleanIntroProfileName \} from '\.\/app\/introProfile\.js';/);
  assert.match(app, /const saveIntroProfile = \(\{ name = '', grade = '' \} = \{\}\) => \{[\s\S]{0,320}ownerName: cleanIntroProfileName\(name\)/);

  let notified = 0;
  const off = subscribeInputCleaned(() => {
    notified += 1;
  });
  try {
    assert.equal(cleanIntroProfileName(`  😀${HIDDEN}Alex${HIDDEN}  `), '😀Alex');
    assert.equal(cleanIntroProfileName(`   ${HIDDEN}   `), '');
    const long = cleanIntroProfileName(`😀${'a'.repeat(5000)}`);
    assert.ok(long.length <= 40);
    assert.ok(long.startsWith('😀'));
    assert.ok(notified >= 1, 'Bereinigung meldet die freundliche Meldung.');
    assert.ok(!/[\u200B-\u200D\u2060\uFEFF\u202E]/.test(long));
  } finally {
    off();
  }
});
