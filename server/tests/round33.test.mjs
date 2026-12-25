import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chooseReturnFocus, isInsideOpenDialog } from '../../src/components/modalFocus.js';
import { examFocusKey, nextDailyPlanRoundOnClose } from '../../app/src/publicRoundState.js';

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');

function assertIncludes(source, markers, label) {
  for (const marker of markers) {
    assert.ok(source.includes(marker), `${label}: "${marker}" fehlt.`);
  }
}

test('R33 Modal: Fokusfalle, Escape, Rückgabe und Beschreibung', () => {
  const modal = readSource('src/components/Modal.jsx');
  assertIncludes(
    modal,
    [
      '<dialog',
      'ref={dialogRef}',
      'tabIndex={-1}',
      'aria-labelledby={titleId}',
      'aria-describedby={subtitle ? subtitleId : undefined}',
      'onCancel={(event) => {',
      'if (onEscape) onEscape();',
      'const handleTab = (event) => {',
      "if (event.key !== 'Tab') return;",
      'const list = getFocusable();',
      'if (event.shiftKey && active === first) {',
      'else if (!event.shiftKey && active === last) {',
      'const activeNow = document.activeElement;',
      'isInsideOpenDialog(activeNow)',
      'const selector = returnFocusSelectorRef.current;',
      'const fallback = selector ? document.querySelector(selector) : null;',
      'chooseReturnFocus({',
      'isUsable: (node) =>',
      'focus({ preventScroll: true })',
      'window.setTimeout(restore, 60)',
      'aria-label="Schließen"',
    ],
    'Modal.jsx',
  );
  assert.equal(modal.includes('autoFocus'), false, 'Modal.jsx darf sich nicht auf autoFocus verlassen.');
  assert.equal(
    modal.includes("querySelector('[data-modal-return-focus]')"),
    false,
    'Modal.jsx darf kein globales data-modal-return-focus suchen.',
  );
  const patch = readSource('app/publicViewPatch.js');
  assert.match(
    patch,
    /const patchPublicModal = \(code\) => \{[\s\S]*?'const handleTab = \(event\) => \{'[\s\S]*?'returnFocusSelectorRef'[\s\S]*?'chooseReturnFocus'[\s\S]*?'focus\(\{ preventScroll: true \}\)'[\s\S]*?'onEscape'[\s\S]*?'aria-describedby'[\s\S]*?\};/,
    'Der Public-Patch muss die neuen Modal-Merkmale prüfen.',
  );
  assert.match(patch, /has\('onEscape'\)\(code\)/, 'PUBLIC_VIEW_PATCHES muss onEscape prüfen.');
  assert.match(patch, /has\('chooseReturnFocus'\)\(code\)/, 'PUBLIC_VIEW_PATCHES muss chooseReturnFocus prüfen.');
});

test('R33 Einstieg: Startfokus, Tab-Falle und Escape', () => {
  const intro = readSource('app/src/IntroSlides.jsx');
  assertIncludes(
    intro,
    [
      'const introRef = useRef(null);',
      'primaryRef.current?.focus({ preventScroll: true })',
      'const moveFocus = (event) => {',
      "if (event.key !== 'Tab') return;",
      'event.shiftKey && active === first',
      '!event.shiftKey && active === last',
      'ref={introRef}',
      'role="dialog"',
      'aria-modal="true"',
      'aria-labelledby="dc-intro-title"',
      "if (event.key === 'Escape') {",
      'skipIntro();',
      'moveFocus(event);',
    ],
    'IntroSlides.jsx',
  );
});

test('R33 Übungen: Fokus auf Frage, Rückmeldung und Ergebnis mit Live-Ansage', () => {
  const bank = readSource('app/src/PublicExerciseBank.jsx');
  assertIncludes(
    bank,
    [
      'useEffect',
      'useRef',
      'const questionRef = useRef(null);',
      'const feedbackRef = useRef(null);',
      'const resultRef = useRef(null);',
      'resultRef.current?.focus({ preventScroll: true })',
      'feedbackRef.current?.focus({ preventScroll: true })',
      'questionRef.current?.focus({ preventScroll: true })',
      'onEscape={closeSession}',
      'data-bank-question',
      'data-bank-feedback',
      'data-bank-result',
      'tabIndex={-1}',
      'data-autofocus',
      'role="status"',
      'aria-live="polite"',
      'aria-label="Ergebnis der Übungsrunde"',
      'className="dc-sr-only"',
      'Runde abgeschlossen: {result.correct} von {result.total} richtig.',
      "'Richtig!'",
      "'Noch nicht richtig.'",
      '<b>Richtige Antwort:</b>',
      '<b>Deine Antwort:</b>',
      '<b>Richtig:</b>',
    ],
    'PublicExerciseBank.jsx',
  );
});

test('R33 Lernplan: Tagesliste mit Pfeiltasten, Fokus und Escape', () => {
  const plan = readSource('app/src/PublicDailyPlan.jsx');
  assertIncludes(
    plan,
    [
      'function handleDaysKeyDown(event) {',
      "event.key === 'ArrowRight'",
      "event.key === 'ArrowLeft'",
      "event.key === 'Home'",
      "event.key === 'End'",
      'data-dplan-day-start={day.date}',
      "import { nextDailyPlanRoundOnClose } from './publicRoundState.js';",
      'setRound(nextDailyPlanRoundOnClose(round));',
      'returnFocusSelector="[data-dplan-day-start]"',
      'data-dplan-keys',
      'id="dc-dplan-keys"',
      'aria-describedby="dc-dplan-keys"',
      'aria-label="Lerntage bis zur Prüfung"',
      'onKeyDown={handleDaysKeyDown}',
      'onEscape={requestCloseRound}',
      'data-dplan-round-question',
      'data-dplan-feedback',
      'data-dplan-result',
      'tabIndex={-1}',
      'data-autofocus',
      'aria-live="polite"',
      'aria-label="Ergebnis der Lernplan-Runde"',
      'Runde abgeschlossen: {round.result.correct} von {round.result.total} richtig.',
      '<b>Deine Antwort:</b>',
      '<b>Richtig:</b>',
    ],
    'PublicDailyPlan.jsx',
  );
  assert.equal(plan.includes('data-modal-return-focus'), false, 'Lernplan darf sich nicht auf den globalen Fokus-Fallback verlassen.');
});

test('R33 Simulation: Blättern mit Pfeiltasten, Ansage und Zeit abgelaufen', () => {
  const sim = readSource('app/src/PublicExamSim.jsx');
  assertIncludes(
    sim,
    [
      'function handleRunKeyDown(event) {',
      "event.key === 'ArrowRight'",
      "event.key === 'ArrowLeft'",
      'onKeyDown={handleRunKeyDown}',
      'aria-keyshortcuts="ArrowLeft"',
      'aria-keyshortcuts="ArrowRight"',
      'className="dc-exam-keys"',
      'Pfeiltasten ← → blättern',
      'onEscape={result ? closeResult : hideRunning}',
      "returnFocusSelector={result ? '[data-exam-start]' : '[data-exam-resume]'}",
      'const focusKey = examFocusKey(session, result);',
      '}, [modalOpen, focusKey]);',
      'data-exam-question',
      'data-exam-result',
      'tabIndex={-1}',
      'data-autofocus',
      'aria-live="polite"',
      'aria-label="Ergebnis der Simulation"',
      'Simulation abgeschlossen: {result.points} von {result.maxPoints} Punkten,',
      "Zeit abgelaufen. Simulation automatisch abgegeben.",
      "Die Zeit ist abgelaufen. Die Simulation wurde automatisch abgegeben.",
      'data-exam-auto-note',
      "import { examFocusKey } from './publicRoundState.js';",
    ],
    'PublicExamSim.jsx',
  );
  assert.equal(sim.includes('data-modal-return-focus'), false, 'Simulation darf sich nicht auf den globalen Fokus-Fallback verlassen.');
  assert.equal(sim.includes('}, [modalOpen, session, session?.id, session?.index, result]);'), false, 'Der Simulationsfokus darf nicht bei jeder Antwort neu gesetzt werden.');
});

test('R33 Fehlerheft: echte Beschreibungsliste, Fokus und Live-Zusammenfassung', () => {
  const view = readSource('app/src/MistakeBookView.jsx');
  assertIncludes(
    view,
    [
      '<dl className="dc-mb-stats">',
      '<dt>Einträge</dt>',
      '<dt>Offen</dt>',
      '<dt>Gesessen</dt>',
      'data-mistake-add-toggle',
      'returnFocusSelector="[data-mistake-add-toggle]"',
      'data-mistake-start',
      'data-mistake-practice',
      'data-mistake-practice-answer',
      'data-mistake-practice-feedback',
      'role="status"',
      'data-mistake-practice-next',
      'data-mistake-practice-summary',
      'ref={summaryRef}',
      'tabIndex={-1}',
      'summaryRef.current?.isConnected',
      'summaryRef.current.focus({ preventScroll: true })',
      'className="dc-sr-only"',
      'aria-live="polite"',
      'Übungsrunde beendet: {roundCorrect} von {roundResults.length} Aufgaben richtig',
      "{item.correct ? 'Richtig' : 'Noch nicht'}",
    ],
    'MistakeBookView.jsx',
  );
  assert.equal(/<dl[^>]*role="group"/.test(view), false, 'Die dl im Fehlerheft darf keine role="group" tragen.');
  assert.equal(view.includes('data-modal-return-focus'), false, 'Fehlerheft darf sich nicht auf den globalen Fokus-Fallback verlassen.');
});

test('R33 Verhalten: Fokus-Rückgabe, Escape-Zustand und Simulationsfokus', () => {
  const makeNode = ({ usable = true, inOpenDialog = false } = {}) => ({
    usable,
    closest(selector) {
      return selector === 'dialog[open]' && inOpenDialog ? {} : null;
    },
  });
  const opener = makeNode();
  const fallback = makeNode();
  const gone = makeNode({ usable: false });
  const isUsable = (node) => node.usable;

  assert.equal(isInsideOpenDialog(makeNode({ inOpenDialog: true })), true);
  assert.equal(isInsideOpenDialog(makeNode()), false);
  assert.equal(
    chooseReturnFocus({ opener, fallback, activeNow: makeNode({ inOpenDialog: true }), isUsable }),
    null,
    'Ein neuer offener Dialog darf den Fokus nicht verlieren.',
  );
  assert.equal(
    chooseReturnFocus({ opener, fallback: gone, activeNow: makeNode(), isUsable }),
    opener,
    'Der Öffner hat Vorrang vor dem expliziten Fallback.',
  );
  assert.equal(
    chooseReturnFocus({ opener: gone, fallback, activeNow: makeNode(), isUsable }),
    fallback,
    'Ist der Öffner weg, übernimmt nur der übergebene Fallback.',
  );
  assert.equal(
    chooseReturnFocus({ opener: gone, fallback: gone, activeNow: makeNode(), isUsable }),
    null,
    'Ohne nutzbares Ziel wird kein Fokus erzwungen.',
  );

  const answered = { dayDate: '2026-12-26', index: 1, answers: { a: 0 }, closeAsk: false, result: null };
  const asking = nextDailyPlanRoundOnClose(answered);
  assert.equal(asking.closeAsk, true);
  assert.deepEqual(asking.answers, { a: 0 });
  assert.equal(asking.index, 1);
  const cancelled = nextDailyPlanRoundOnClose(asking);
  assert.equal(cancelled.closeAsk, false);
  assert.deepEqual(cancelled.answers, { a: 0 });
  assert.equal(nextDailyPlanRoundOnClose({ ...answered, answers: {} }), null);
  assert.equal(nextDailyPlanRoundOnClose({ ...answered, result: { correct: 1 } }), null);

  const session = { id: 'sim-1', index: 2, answers: { a1: 0 }, flagged: [] };
  const key = examFocusKey(session, null);
  assert.equal(key, 'question:sim-1:2');
  assert.equal(examFocusKey({ ...session, answers: { a1: 1 }, flagged: ['a1'] }, null), key);
  assert.notEqual(examFocusKey({ ...session, index: 3 }, null), key);
  assert.equal(examFocusKey(session, { points: 1 }), 'result:sim-1');
  assert.equal(examFocusKey(null, null), 'none');
});

test('R33 Einstellungen: KI-Reiter mit Pfeiltasten und Fokus auf Zurück', () => {
  const view = readSource('app/src/PublicSettingsView.jsx');
  assertIncludes(
    view,
    [
      'const backBtnRef = useRef(null);',
      "if (section !== 'overview') backBtnRef.current?.focus();",
      'const moveAiTab = (event) => {',
      "event.key === 'ArrowRight'",
      "event.key === 'ArrowLeft'",
      "event.key === 'Home'",
      "event.key === 'End'",
      'role="tablist"',
      'aria-label="KI-Einstellungen"',
      'onKeyDown={moveAiTab}',
      'role="tab"',
      'aria-selected={aiTab === tab.id}',
      'tabIndex={aiTab === tab.id ? 0 : -1}',
      'const goOverview = () => {',
      'document.querySelector(`[data-settings-tile="${lastTileRef.current}"]`)?.focus();',
    ],
    'PublicSettingsView.jsx',
  );
});

test('R33 Topbar: Datum-Popover schließt mit Escape und gibt Fokus zurück', () => {
  const topbar = readSource('src/components/Topbar.jsx');
  assertIncludes(
    topbar,
    [
      'const dateNavRef = useRef(null);',
      'const dateButtonRef = useRef(null);',
      "if (event.key !== 'Escape') return;",
      'setOpen(false);',
      'window.requestAnimationFrame(() => dateButtonRef.current?.focus());',
      'ref={dateButtonRef}',
      'aria-expanded={open}',
      'aria-haspopup="dialog"',
      'aria-controls="date-popover"',
      'id="date-popover"',
      'role="dialog"',
      'aria-label="Datum wählen"',
    ],
    'Topbar.jsx',
  );
});

test('R33 CSS: 44-px-Ziele, sichtbarer Fokus, reduzierte Bewegung und Druck', () => {
  const css = readSource('app/src/publicPolish.css');
  const start = css.indexOf('Runde 33: Tastatur, Screenreader, 44-px-Ziele, Fokus und Zoom');
  assert.ok(start > 0, 'R33-CSS-Block fehlt.');
  const block = css.slice(start);
  assertIncludes(
    block,
    [
      '.dc-sr-only',
      'min-width: 44px !important;',
      'min-height: 44px !important;',
      'input:not([type=\'checkbox\']):not([type=\'radio\']):not([type=\'hidden\'])',
      'label:has(> input[type=\'checkbox\'])',
      'label:has(> input[type=\'radio\'])',
      '.topbar__search',
      '.dc-bank-filter select',
      '.dc-bank-session__question:focus',
      '.dc-bank-feedback:focus',
      '.dc-bank-result:focus',
      '.dc-dplan-result:focus',
      '.dc-exam-question:focus',
      '.dc-exam-result:focus',
      '.dc-mb-practice__summary:focus',
      "[data-dc-theme='light']",
      '.dc-exam-keys',
      '.dc-dplan-keys',
      '@media print',
      'display: none;',
    ],
    'R33-CSS',
  );
  for (const marker of ['prefers-reduced-motion: reduce', "data-dc-motion='reduce'", 'animation: none !important', 'transition: none !important']) {
    assert.ok(css.includes(marker), `Reduzierte Bewegung: "${marker}" fehlt im CSS.`);
  }
  const html = readSource('app/index.html');
  assert.ok(html.includes('<html lang="de"'), 'Die App muss auf Deutsch gesetzt sein.');
});

test('R33 Rahmen: App.jsx klein, Testlauf enthält R33, keine KI im Prüfpfad', () => {
  const app = readSource('app/src/App.jsx');
  assert.ok(app.split('\n').length < 1200, 'App.jsx muss unter 1200 Zeilen bleiben.');
  const pkg = JSON.parse(readSource('package.json'));
  assert.ok(pkg.scripts.test.includes('server/tests/round33.test.mjs'), 'round33.test.mjs fehlt im Testlauf.');
  for (const file of ['app/src/IntroSlides.jsx', 'app/src/PublicExerciseBank.jsx', 'app/src/PublicDailyPlan.jsx', 'app/src/PublicExamSim.jsx', 'app/src/MistakeBookView.jsx', 'app/src/PublicSettingsView.jsx']) {
    assert.equal(readSource(file).includes('fetch('), false, `${file} darf im R33-Pfad kein Netz aufrufen.`);
  }
});
