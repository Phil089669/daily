import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (file) => fs.readFileSync(file, 'utf8');

test('Runde 17: Viewport erlaubt Zoom auf Mobilgeräten', () => {
  const html = read('app/index.html');
  const meta = html.match(/<meta\s+name="viewport"[\s\S]*?\/>/);
  assert.ok(meta, 'Viewport-Meta fehlt');
  assert.match(meta[0], /width=device-width/);
  assert.match(meta[0], /viewport-fit=cover/);
  assert.equal(/user-scalable\s*=\s*no/.test(meta[0]), false);
  assert.equal(/maximum-scale/.test(meta[0]), false);
});

test('Runde 17: Einführung lädt ihren kleinen CSS-Block statt lazy.css', () => {
  const intro = read('app/src/IntroSlides.jsx');
  assert.ok(intro.includes("import './css/intro.css';"));
  assert.equal(intro.includes("import './css/lazy.css';"), false);
  const introCss = read('app/src/css/intro.css');
  assert.ok(introCss.includes('.dc-intro {'));
  assert.ok(introCss.includes('.dc-wordmark'));
  assert.equal(read('app/src/css/lazy.css').includes('.dc-intro'), false);
  assert.equal(read('app/src/css/lazy.css').includes('.dc-wordmark'), false);
  const main = read('app/src/main.jsx');
  assert.ok(main.includes("import './sharedBase.css';"));
  assert.ok(main.includes("import './publicBase.css';"));
  assert.ok(fs.existsSync('app/scripts/split-dayclear-css.mjs'));
});

test('Runde 17: Idle-Nachladen wartet, solange die Einführung offen ist', () => {
  const app = read('app/src/App.jsx');
  assert.ok(app.includes('!hasLearningModules(selectedModules) || showIntro) return undefined;'));
  assert.ok(app.includes('selectedModulesKey, showIntro]'));
  assert.ok(app.split('\n').length <= 1200, 'App.jsx bleibt unter 1200 Zeilen');
});

test('Runde 17: Fokus- und Escape-Fixes sind im Quelltext verankert', () => {
  const picker = read('app/src/PublicFilePicker.jsx');
  assert.ok(picker.includes('pickButtonRef'));
  assert.ok(picker.includes('handlePicked'));
  assert.ok(picker.includes('restorePickFocus'));
  const practice = read('app/src/StudyPlanPractice.jsx');
  assert.ok(practice.includes('cancelOpenRef'));
  assert.ok(practice.includes('resultCloseRef'));
  assert.ok(practice.includes('if (cancelConfirm) {'));
  assert.ok(read('app/src/StudyPlanView.jsx').includes('data-modal-return-focus="plan-practice"'));
  const exam = read('app/src/ExamMode.jsx');
  assert.ok(exam.includes('closeButtonRef'));
  assert.ok(exam.includes("event.key !== 'Escape'"));
  assert.ok(exam.includes("document.querySelector('dialog[open]')"));
  assert.ok(read('app/src/app/AppViews.jsx').includes("document.querySelector('[data-open-exam]')"));
});
