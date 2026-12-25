import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CHECK_DELAY_MS,
  COUNT_MAX,
  COUNT_UP_MS,
  INSERT_MAX,
  INSERT_MS,
  formatCountFrame,
  parseCountTarget,
  resolveMotionMode,
} from '../../app/src/publicMotion.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

function relativeLuminance(hex) {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const app = read('app/src/App.jsx');
const motion = read('app/src/publicMotion.js');
const polish = read('app/src/publicPolish.css');
const r26Start = polish.indexOf('Runde 26: Bewegung mit Gefühl');
assert.ok(r26Start > 0, 'Runde-26-Block ist in publicPolish.css vorhanden.');
const r26Css = polish.slice(polish.lastIndexOf('/*', r26Start));

test('Runde 26: Motion-Regeln sind rein, kurz und respektieren Schwachgeräte', () => {
  assert.equal(resolveMotionMode(), 'full');
  assert.equal(resolveMotionMode({ reduced: true, cores: 1 }), 'reduce');
  assert.equal(resolveMotionMode({ cores: 2 }), 'low');
  assert.equal(resolveMotionMode({ cores: 4, memory: 2 }), 'low');
  assert.equal(resolveMotionMode({ cores: 8, memory: 8, saveData: true }), 'low');
  assert.equal(resolveMotionMode({ effectiveType: '2g' }), 'low');
  assert.equal(resolveMotionMode({ effectiveType: '4g', cores: 8, memory: 8 }), 'full');

  for (const duration of [COUNT_UP_MS, INSERT_MS, CHECK_DELAY_MS]) {
    assert.ok(duration > 0 && duration <= 260, `Dauer ${duration} ms bleibt unter 260 ms.`);
  }
  assert.ok(COUNT_MAX >= 1 && COUNT_MAX <= 4, 'Höchstens vier Zahlen gleichzeitig.');
  assert.ok(INSERT_MAX >= 1 && INSERT_MAX <= 3, 'Höchstens drei Einschübe gleichzeitig.');

  const parsed = parseCountTarget(' 12 %');
  assert.deepEqual(parsed, { prefix: ' ', target: 12, suffix: ' %', finalText: ' 12 %' });
  assert.equal(parseCountTarget('Keine'), null);
  assert.equal(parseCountTarget('–'), null);

  const days = parseCountTarget('4 Tage');
  assert.equal(formatCountFrame(days, 4), '4 Tage');
  assert.equal(formatCountFrame(days, 1), '1 Tag', 'Während des Hochzählens bleibt der Plural korrekt.');
  assert.equal(formatCountFrame(days, 0.4), '0 Tage');
  const percent = parseCountTarget('50 %');
  assert.equal(formatCountFrame(percent, 12.6), '13 %');
  assert.equal(formatCountFrame(percent, 999), '50 %', 'Nie über den Endwert hinausschießen.');
  assert.equal(formatCountFrame(null, 3), '');
});

test('Runde 26: Motion-Engine zählt, schiebt ein, hakt sichtbar ab und bleibt CSP-sicher', () => {
  for (const selector of ['.weekly-stat > strong', '.ring__center > strong', '.today-tile__value', '[data-dc-count]']) {
    assert.ok(motion.includes(selector), `Zählziel ${selector} ist verdrahtet.`);
  }
  assert.match(motion, /COUNT_MAX/);
  assert.match(motion, /activeCounts\.size >= COUNT_MAX/);
  assert.match(motion, /activeInserts >= INSERT_MAX/);
  assert.match(motion, /IntersectionObserver/);
  assert.match(motion, /requestAnimationFrame/);
  assert.match(motion, /dataset\.dcCounting/);
  assert.match(motion, /dataset\.dcCounted/);
  assert.match(motion, /row\.animate\(/);
  assert.match(motion, /dc-r26-insert/);
  assert.match(motion, /dataset\.dcInserting/);
  assert.match(motion, /dcChecking/);
  assert.match(motion, /dc-r26-just-done/);
  assert.match(motion, /addEventListener\('click', onDocumentClick, true\)/);
  assert.match(motion, /stopPropagation\(\)/);
  assert.match(motion, /preventDefault\(\)/);
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /data-dc-appearance-motion/);
  assert.match(motion, /dcPerf = 'low'/);
  assert.match(motion, /__dcMotionStats/);
  assert.match(motion, /previous === 'full' && mode !== 'full'/);
  assert.match(motion, /calmActiveEffects/);
  assert.match(motion, /record\.animation\.cancel/);
  assert.match(motion, /finishCheck\(pending\)/);

  assert.equal(/\.style\.[a-zA-Z]+\s*=/.test(motion), false, 'Kein Inline-Style per JS (CSP style-src self).');
  assert.equal(/setAttribute\(['"]style/.test(motion), false, 'Kein style-Attribut per JS.');
  assert.equal(/localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon/.test(motion), false, 'Motion ist rein visuell und schickt nichts.');
});

test('Runde 26: Schneller Start ohne Start-Animation, Zugriff einmal, Motion nachgeladen', () => {
  assert.match(app, /const \[navDir, setNavDir\] = useState\(''\)/);
  assert.equal(app.includes("const [navDir, setNavDir] = useState('next')"), false, 'Kein Seitenwechsel-Effekt beim allerersten Bild.');
  assert.equal((app.match(/resolvePublicAccess\(state\.meta\)/g) || []).length, 1, 'Zugriff wird einmal pro Zustand berechnet.');
  assert.match(app, /const access = useMemo\(/);
  assert.match(app, /import\('\.\/publicMotion\.js'\)/);
  assert.match(app, /initPublicMotion/);
  assert.match(app, /performance\.mark\?\.\('dayclear:ready'\)/);
  assert.ok(app.split('\n').length < 1200, 'App.jsx bleibt unter 1200 Zeilen.');
  assert.match(app, /import IntroSlides from '\.\/IntroSlides\.jsx';/, 'R23: Intro bleibt statisch eingebunden.');
  assert.equal(app.includes("lazy(() => import('../IntroSlides.jsx'))"), false);
});

test('Runde 26: Doppelte Neuberechnungen vermieden, Hintergrundarbeit spät und Schrift vorgeladen', () => {
  const glance = read('app/src/DayGlance.jsx');
  assert.match(glance, /const minuteKey = Math\.floor\(now\.getTime\(\) \/ 60000\)/);
  assert.match(glance, /const glance = useMemo\(/);
  assert.match(glance, /buildDayGlance\(state, today, new Date\(minuteKey \* 60000\)/);
  assert.equal((glance.match(/buildDayGlance\(/g) || []).length, 1, 'Tagesblick wird nicht doppelt je Render berechnet.');

  const hooks = read('app/src/app/hooks.js');
  assert.match(hooks, /\{ timeout: 8000, fallbackDelay: 2500, delay: 2200 \}/);
  assert.match(hooks, /return whenIdle\(\(\) => \{[\s\S]{0,80}void prefetchSettingsView\(\);/);
  const idle = read('app/src/app/idle.js');
  assert.match(idle, /\{ timeout = 3000, fallbackDelay = 400, delay = 0 \} = \{\}/, 'Default von whenIdle bleibt für R23/R25 erhalten.');
  assert.match(idle, /if \(delay > 0\) timer = window\.setTimeout\(schedule, delay\)/);
  assert.match(idle, /window\.requestIdleCallback\(\(\) => task\(\), \{ timeout \}\)/);
  assert.match(idle, /window\.setTimeout\(\(\) => task\(\), fallbackDelay\)/);

  const vite = read('app/vite.config.js');
  assert.match(vite, /function dayclearFontPreload\(base\)/);
  assert.match(vite, /rel="preload" href="\$\{href\}" as="font" type="font\/woff2" crossorigin/);
  assert.match(vite, /manrope-latin-wght-normal-/);
  assert.match(vite, /dayclearFontPreload\(base\)/);

  // Der Preload entsteht beim Build; die Quelle oben und die Live-/Build-Prüfung
  // belegen ihn. Ein Unit-Test hängt nicht von einem eventuell alten dist/ ab.
});

test('Runde 26: Jede neue Bewegung ist höchstens 260 ms lang und weich auslaufend', () => {
  assert.match(r26Css, /--dc-r26-ease: cubic-bezier\(0\.22, 0\.8, 0\.24, 1\)/);
  const durations = [];
  for (const match of r26Css.matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)) {
    const value = match[2] === 's' ? Number(match[1]) * 1000 : Number(match[1]);
    durations.push({ raw: match[0], value });
  }
  assert.ok(durations.length >= 25, 'Der R26-Block enthält echte Animationsdauern.');
  const tooLong = durations.filter((entry) => entry.value > 260);
  assert.deepEqual(tooLong, [], 'Keine Dauer im R26-Block über 260 ms.');
  for (const name of ['dc-r26-card-in', 'dc-r26-dialog-in', 'dc-r26-pop-in', 'dc-r26-fade-in', 'dc-r26-insert-in', 'dc-r26-check-pop', 'dc-r26-check-draw', 'dc-r26-stage-low']) {
    assert.ok(r26Css.includes(`@keyframes ${name}`), `Keyframes ${name} vorhanden.`);
  }
  assert.match(r26Css, /:nth-child\(-n \+ 3\)[\s\S]{0,160}animation: dc-r26-card-in 190ms var\(--dc-r26-ease\) both;/);
  assert.match(r26Css, /animation-delay: 24ms;/);
  assert.match(r26Css, /animation-delay: 48ms;/);
  assert.ok(190 + 48 <= 260, 'Kartenstaffel endet vor 260 ms.');
  assert.match(r26Css, /dialog\[open\] \.modal__panel[\s\S]{0,160}dc-r26-dialog-in 200ms/);
  assert.match(r26Css, /\.date-popover[\s\S]{0,160}dc-r26-pop-in 160ms/);
  assert.match(r26Css, /\.task-row\.dc-r26-insert[\s\S]{0,400}dc-r26-insert-in 220ms/);
  assert.match(r26Css, /\.dc-intro__slide--next,[\s\S]{0,120}\.dc-intro__slide--prev[\s\S]{0,80}animation-duration: 240ms/);
  assert.match(r26Css, /\.closure-ring__fill[\s\S]{0,120}stroke-dashoffset 260ms/);
  assert.match(r26Css, /\.dc-ring-fill[\s\S]{0,160}stroke-dashoffset 240ms var\(--dc-r26-ease\)/);
  assert.match(r26Css, /html\[data-design='dayclear'\] \.grade-bar > span \{\s*transition: width 240ms var\(--dc-r26-ease\);/);
  // R26: Auch bestehende Übergänge (View, Dock-Linse, Schalter) bleiben ≤ 260 ms.
  assert.match(r26Css, /html\[data-design='dayclear'\] \.view \{\s*animation: none;/);
  assert.match(r26Css, /html\[data-design='dayclear'\] \.dc-dock__lens \{\s*transition-duration: 220ms;/);
  assert.match(r26Css, /html\[data-design='dayclear'\] \.switch__thumb \{\s*transition-duration: 200ms;/);
  assert.equal(r26Css.includes('--dc-r26-ring'), false, 'Kein toter Token mehr.');
});

test('Runde 26: Fokusringe sind in hell und dunkel sichtbar und kontrastreich', () => {
  assert.match(r26Css, /--dc-r26-focus: #f4f7fb/);
  assert.match(r26Css, /--dc-r26-focus: #171c24/);
  assert.match(r26Css, /:focus-visible \{\s*outline: 2px solid var\(--dc-r26-focus, #f4f7fb\);\s*outline-offset: 3px;/);
  assert.match(r26Css, /\[data-dc-theme='light'\] :focus-visible \{\s*outline-color: var\(--dc-r26-focus, #171c24\);/);
  assert.match(r26Css, /\[data-dc-appearance-contrast='high'\] :focus-visible[\s\S]{0,80}outline-width: 3px/);
  const darkRing = contrast('#f4f7fb', '#060708');
  const lightRing = contrast('#171c24', '#ecece9');
  assert.ok(darkRing >= 7, `Dunkler Fokusring hat Kontrast ${darkRing.toFixed(2)}:1.`);
  assert.ok(lightRing >= 7, `Heller Fokusring hat Kontrast ${lightRing.toFixed(2)}:1.`);
});

test('Runde 26: Premium-Flächen einheitlich, 320 px ohne Abschneiden', () => {
  assert.match(r26Css, /\.card\.glass,\s*html\[data-design='dayclear'\] \.dc-today-essential,\s*html\[data-design='dayclear'\] \.weekly-stat,\s*html\[data-design='dayclear'\] \.task-list--card \{[\s\S]{0,300}border: 1px solid var\(--g-line\);[\s\S]{0,120}border-radius: var\(--dc-radius-card, 18px\);[\s\S]{0,120}box-shadow: var\(--g-card-shadow, none\);/);
  assert.match(r26Css, /html\[data-design='dayclear'\] \.dc-more-tile \{[\s\S]{0,180}border-radius: var\(--dc-radius-tile, 16px\)/);

  const narrowStart = r26Css.indexOf('@media (max-width: 340px)');
  assert.ok(narrowStart > 0, 'Schmale-Breite-Regeln vorhanden.');
  const narrow = r26Css.slice(narrowStart, r26Css.indexOf('/* Langsame Geräte', narrowStart));
  for (const rule of [
    /\.main \{\s*padding-right: 12px;\s*padding-left: 12px;/,
    /\.dc-today-essential \{\s*padding: 13px;/,
    /\.task-row__meta \{\s*flex-wrap: wrap;/,
    /\.task-row__delete \{\s*flex: 0 0 40px;\s*width: 40px;\s*height: 40px;/,
    /\.weekly-summary \{\s*grid-template-columns: minmax\(0, 1fr\);/,
    /\.weekly-stat \{\s*min-width: 0;/,
    /\.modal \{\s*width: calc\(100vw - 16px\);/,
    /\.modal__panel \{\s*max-width: 100%;/,
    /overflow-wrap: anywhere;/,
  ]) {
    assert.match(narrow, rule, `320-px-Regel ${rule} vorhanden.`);
  }
  assert.match(narrow, /\.weekly-stat strong \{\s*font-size: 26px;/);
});

test('Runde 26: Ruhig bei System-Reduzierung, App-Schalter und langsamen Geräten', () => {
  assert.match(r26Css, /\[data-dc-motion='reduce'\] \*[\s\S]{0,900}animation: none !important;[\s\S]{0,120}transition: none !important;/);
  assert.match(r26Css, /\[data-dc-appearance-motion='reduce'\] \*[\s\S]{0,160}animation: none !important;[\s\S]{0,120}transition: none !important;/);
  assert.match(r26Css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]{0,3000}animation: none !important;/);
  assert.match(r26Css, /\.dc-ring-fill \{\s*transition: none !important;/);
  assert.match(r26Css, /html\[data-design='dayclear'\] \*,[\s\S]{0,220}animation: none !important;\s*transition: none !important;\s*scroll-behavior: auto !important;/);
  assert.match(r26Css, /\[data-dc-perf='low'\] \.dc-dock__lens \{\s*transition-duration: 140ms;/);
  assert.match(r26Css, /@keyframes dc-r26-stage-low[\s\S]{0,160}opacity: 0\.35/);
  assert.match(r26Css, /\[data-dc-perf='low'\] \.dc-stage--next,[\s\S]{0,160}animation: dc-r26-stage-low 140ms ease-out both;/);
  assert.match(r26Css, /\[data-dc-perf='low'\] \.dc-stage--next > \.dc-today-top,[\s\S]{0,1500}animation: none !important;/);
  assert.match(r26Css, /\[data-dc-perf='low'\] \.grade-bar > span,[\s\S]{0,500}transition-duration: 120ms !important;/);
});

test('Runde 26: Bericht, Screenshots, PDFs und WebM-Aufnahmen liegen vollständig vor', () => {
  const dir = 'docs/screenshots/round26';
  assert.ok(exists(`${dir}/BERICHT.md`), 'R26-Bericht vorhanden.');
  const bericht = read(`${dir}/BERICHT.md`);
  assert.match(bericht, /Runde 26/);
  assert.match(bericht, /LCP/);
  assert.match(bericht, /CLS/);
  assert.match(bericht, /WebM/);
  const detail = read('docs/DETAIL-2026-12-23.md');
  assert.match(detail, /Runde 26/);
  assert.match(detail, /publicMotion\.js/);
  assert.match(detail, /Vorher\/Nachher|A\/B/);

  const walk = (folder) =>
    fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.join(folder, entry.name)],
    );
  const files = walk(dir).map((file) => file.split(path.sep).join('/'));
  const of = (ext) => files.filter((file) => file.endsWith(ext));
  const pngs = of('.png');
  const pdfs = of('.pdf');
  const webm = of('.webm');

  assert.ok(pngs.length >= 190, `Mindestens 190 PNG vorhanden (${pngs.length}).`);
  assert.ok(pdfs.length >= 9, `Mindestens 9 Druck-PDFs vorhanden (${pdfs.length}).`);
  assert.ok(webm.length >= 2, 'Zwei Übergangs-WebMs vorhanden.');
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    const motionShots = pngs.filter((file) => file.includes(`/motion/${engine}-`));
    assert.equal(motionShots.length, 28, `28 Motion-Screenshots für ${engine}.`);
  }
  for (const file of [...pngs, ...pdfs]) {
    const stat = fs.statSync(path.join(root, file));
    assert.ok(stat.size > 5000, `${file} ist kein leeres Bild (${stat.size} Bytes).`);
  }
  for (const file of pngs) {
    const head = fs.readFileSync(path.join(root, file)).subarray(0, 8);
    assert.equal(head.toString('hex'), '89504e470d0a1a0a', `${file} hat eine gültige PNG-Signatur.`);
  }
  for (const file of pdfs) {
    const head = fs.readFileSync(path.join(root, file)).subarray(0, 5).toString('ascii');
    assert.equal(head, '%PDF-', `${file} ist ein echtes PDF.`);
  }
  for (const file of webm) {
    const stat = fs.statSync(path.join(root, file));
    const head = fs.readFileSync(path.join(root, file)).subarray(0, 4).toString('hex');
    assert.equal(head, '1a45dfa3', `${file} ist ein echtes WebM.`);
    assert.ok(stat.size > 200000, `${file} enthält eine echte Aufnahme (${stat.size} Bytes).`);
  }
  assert.ok(webm.some((file) => file.includes('dunkel')), 'Dunkle Übergangsaufnahme vorhanden.');
  assert.ok(webm.some((file) => file.includes('hell')), 'Helle Übergangsaufnahme vorhanden.');
});
