import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { addDays } from '../../src/lib/dates.js';
import {
  buildFinalExamOverview,
  buildFinalExamRecord,
  finalExamTitle,
  finalExamTodayHint,
  findFinalExam,
  nextFinalExamAction,
  updateFinalExamRecord,
  validateFinalExamDate,
} from '../../app/src/finalExam.js';
import {
  removeCardForUndo,
  removeTaskForUndo,
  restoreCardFromUndo,
  restoreTaskFromUndo,
} from '../../app/src/undo.js';
import {
  MODULE_CATALOG,
  hasLearningModules,
  resolvePublicAccess,
  rolePreset,
} from '../../app/src/modules.js';

const root = process.cwd();
const source = (file) => readFileSync(path.join(root, file), 'utf8');

function examState({ today = '2026-12-24', days = 6, subjectId = 'math', cards = null } = {}) {
  const date = addDays(today, days);
  const exam = buildFinalExamRecord({
    id: 'exam-final',
    subjectId,
    subjectName: subjectId === 'math' ? 'Mathematik' : 'Physik',
    date,
    now: '2026-12-20T09:00:00.000Z',
  });
  const learning = {
    subjects: [
      { id: 'math', name: 'Mathematik', color: 'violet', icon: 'math' },
      { id: 'phy', name: 'Physik', color: 'sky', icon: 'atom' },
    ],
    trainerTopics: [
      { id: 't1', subjectId: 'math', title: 'Ableitungen', status: 'cannot', source: 'manual' },
      { id: 't2', subjectId: 'math', title: 'Kettenregel', status: 'unsure', source: 'manual' },
      { id: 't3', subjectId: 'math', title: 'Integrale', status: 'safe', source: 'manual' },
      { id: 't4', subjectId: 'math', title: 'Vektoren', status: 'safe', source: 'manual' },
      { id: 'tp', subjectId: 'phy', title: 'Mechanik', status: 'cannot', source: 'manual' },
    ],
    cards:
      cards === null
        ? [
            { id: 'c1', subjectId: 'math', front: 'A', back: 'B', box: 1, dueDate: today },
            { id: 'c2', subjectId: 'math', front: 'C', back: 'D', box: 1, dueDate: addDays(today, 2) },
            { id: 'c3', subjectId: 'math', front: 'E', back: 'F', box: 1, dueDate: addDays(date, 1) },
            { id: 'cp', subjectId: 'phy', front: 'G', back: 'H', box: 1, dueDate: today },
          ]
        : cards,
    exams: [exam],
  };
  return { state: { learning }, exam, date };
}

test('Runde 11: Abschlussprüfung rechnet nur mit vorhandenen Themen und Karten', () => {
  const today = '2026-12-24';
  const { state, date } = examState({ today, days: 6 });
  const overview = buildFinalExamOverview(state, today);

  assert.equal(overview.exam.date, date);
  assert.equal(overview.subjectName, 'Mathematik');
  assert.equal(overview.daysLeft, 6);
  assert.deepEqual(overview.progress, {
    total: 4,
    safe: 2,
    open: 2,
    unsure: 1,
    cannot: 1,
    percent: 50,
  });
  assert.equal(overview.openTopics.length, 2);
  assert.equal(overview.cardsTotal, 3, 'nur Karten des Prüfungsfachs zählen');
  assert.equal(overview.cardsDueToday, 1, 'überfällige und heute fällige Karten zählen heute');

  assert.equal(overview.days.length, 7, '6 Vorbereitungstage plus Prüfungstag');
  assert.equal(overview.days[0].isToday, true);
  assert.equal(overview.days[0].topics[0].title, 'Ableitungen', 'schwächstes Thema startet heute');
  assert.equal(overview.days[5].topics[0].title, 'Kettenregel', 'letztes offenes Thema am Tag vor der Prüfung');
  assert.equal(overview.days[5].date, addDays(date, -1));
  assert.equal(overview.days[6].isExamDay, true);
  assert.equal(overview.days[6].date, date);
  assert.equal(overview.days[0].cardsDue, 1);
  assert.equal(overview.days[2].cardsDue, 1);
  assert.equal(overview.days[6].cardsDue, 0, 'Karten nach der Prüfung werden nicht eingeplant');
  assert.equal(overview.unscheduledTopics.length, 0);

  const action = nextFinalExamAction(overview);
  assert.equal(action.kind, 'topic');
  assert.equal(action.topic.title, 'Ableitungen');
  assert.equal(action.subjectName, 'Mathematik');

  const emptyState = { learning: { subjects: [], trainerTopics: [], cards: [], exams: [] } };
  const empty = buildFinalExamOverview(emptyState, today);
  assert.equal(empty.exam, null);
  assert.equal(empty.progress, null);
  assert.deepEqual(nextFinalExamAction(empty), { kind: 'none' });
});

test('Runde 11: Prüfungstag, vergangene Prüfung und ehrliche Puffer-Tage', () => {
  const today = '2026-12-24';
  const todayExam = examState({ today, days: 0 });
  const overviewToday = buildFinalExamOverview(todayExam.state, today);
  assert.equal(overviewToday.daysLeft, 0);
  assert.equal(overviewToday.days.length, 1);
  assert.equal(overviewToday.days[0].isExamDay, true);
  assert.equal(overviewToday.learnTopic, null, 'am Prüfungstag keine neuen Themen');
  assert.equal(nextFinalExamAction(overviewToday).kind, 'cards');
  assert.equal(nextFinalExamAction(overviewToday).cards.length, 1);
  assert.match(finalExamTodayHint(overviewToday), /Heute: 1 fällige Karte wiederholen/);

  const noCardsToday = examState({ today, days: 0, cards: [] });
  const overviewNoCardsToday = buildFinalExamOverview(noCardsToday.state, today);
  const actionNoCardsToday = nextFinalExamAction(overviewNoCardsToday);
  assert.equal(actionNoCardsToday.kind, 'none');
  const examDayHint = finalExamTodayHint(overviewNoCardsToday, actionNoCardsToday);
  assert.match(examDayHint, /Heute ist die Prüfung\. 2 offene Themen werden nicht mehr eingeplant; keine Karten fällig\./);
  assert.equal(examDayHint.includes('alle Themen sicher'), false, 'am Prüfungstag nicht fälschlich „alle Themen sicher“ sagen');

  const emptyOverview = buildFinalExamOverview({ learning: { subjects: [], trainerTopics: [], cards: [], exams: [] } }, today);
  assert.equal(finalExamTodayHint(emptyOverview, { kind: 'none' }), '');

  const past = examState({ today, days: -2 });
  const overviewPast = buildFinalExamOverview(past.state, today);
  assert.equal(overviewPast.exam, null);
  assert.equal(overviewPast.pastExam.date, past.date);
  assert.equal(overviewPast.progress, null);

  const noCards = examState({ today, days: 3, cards: [] });
  const overviewNoCards = buildFinalExamOverview(noCards.state, today);
  assert.equal(overviewNoCards.days.length, 4, '3 Vorbereitungstage plus Prüfungstag');
  assert.equal(overviewNoCards.days[0].topics.length, 1, 'erstes Thema heute');
  assert.equal(overviewNoCards.days[1].topics.length, 0, 'leerer Tag bleibt als Wiederholung/Puffer');
  assert.equal(overviewNoCards.days[2].topics.length, 1, 'letztes Thema am Tag vor der Prüfung');
  assert.equal(overviewNoCards.cardsTotal, 0);
  assert.equal(overviewNoCards.cardsDueToday, 0);

  const allSafe = examState({ today, days: 1 });
  allSafe.state.learning.trainerTopics = [
    { id: 's1', subjectId: 'math', title: 'Integrale', status: 'safe', source: 'manual' },
  ];
  const overviewSafe = buildFinalExamOverview(allSafe.state, today);
  assert.equal(overviewSafe.progress.safe, 1);
  assert.equal(overviewSafe.progress.open, 0);
  assert.equal(overviewSafe.days[0].topics.length, 0);

  const pastOnly = { learning: { subjects: [], exams: [] } };
  const filtered = findFinalExam(
    { learning: { ...pastOnly.learning, exams: [buildFinalExamRecord({ id: 'e', date: addDays(today, 4) })] } },
    today,
  );
  assert.equal(filtered.exam.title, 'Abschlussprüfung');
  assert.equal(filtered.upcoming.length, 1);
});

test('Runde 11: Prüfungsdatum anlegen, ändern und prüfen', () => {
  assert.equal(validateFinalExamDate('', '2026-12-24'), 'Bitte wähle das Datum deiner Abschlussprüfung.');
  assert.equal(validateFinalExamDate('24.12.2026', '2026-12-24'), 'Bitte wähle ein gültiges Datum.');
  assert.equal(validateFinalExamDate('2027-02-31', '2026-12-24'), 'Bitte wähle ein gültiges Datum.');
  assert.equal(validateFinalExamDate('2027-02-29', '2026-12-24'), 'Bitte wähle ein gültiges Datum.');
  assert.equal(validateFinalExamDate('2028-02-29', '2026-12-24'), '');
  assert.equal(
    validateFinalExamDate('2026-12-23', '2026-12-24'),
    'Das Prüfungsdatum muss heute oder später liegen.',
  );
  assert.equal(validateFinalExamDate('2026-12-24', '2026-12-24'), '');

  const record = buildFinalExamRecord({
    id: 'exam-1',
    subjectId: 'math',
    subjectName: 'Mathematik',
    date: '2027-05-12',
    now: '2026-12-24T10:00:00.000Z',
  });
  assert.equal(record.type, 'abschlusspruefung');
  assert.equal(record.title, 'Abschlussprüfung Mathematik');
  assert.equal(record.source, 'local');
  assert.equal(record.createdAt, '2026-12-24T10:00:00.000Z');
  assert.equal(buildFinalExamRecord({ id: '', date: '2027-05-12' }), null);
  assert.equal(buildFinalExamRecord({ id: 'x', date: '' }), null);
  assert.equal(buildFinalExamRecord({ id: 'x', date: '2027-02-31' }), null);
  assert.equal(finalExamTitle('  Mathematik  '), 'Abschlussprüfung Mathematik');
  assert.equal(finalExamTitle(''), 'Abschlussprüfung');

  const updated = updateFinalExamRecord(
    { ...record, note: 'Raum 204' },
    { subjectId: 'phy', subjectName: 'Physik', date: '2027-05-19', now: '2027-01-05T08:00:00.000Z' },
  );
  assert.equal(updated.title, 'Abschlussprüfung Physik');
  assert.equal(updated.subjectId, 'phy');
  assert.equal(updated.date, '2027-05-19');
  assert.equal(updated.note, 'Raum 204');
  assert.equal(updated.createdAt, record.createdAt);
  assert.equal(updated.updatedAt, '2027-01-05T08:00:00.000Z');
});

test('Runde 11: Rückgängig stellt Karten und Aufgaben an alter Stelle wieder her', () => {
  const tasks = [
    { id: 'a', title: 'Eins' },
    { id: 'b', title: 'Zwei' },
    { id: 'c', title: 'Drei' },
  ];
  const taskResult = removeTaskForUndo(tasks, 'b');
  assert.deepEqual(taskResult.tasks.map((task) => task.id), ['a', 'c']);
  assert.equal(taskResult.index, 1);
  assert.equal(taskResult.removed.title, 'Zwei');
  const restoredTasks = restoreTaskFromUndo(taskResult.tasks, taskResult.removed, taskResult.index);
  assert.deepEqual(restoredTasks.map((task) => task.id), ['a', 'b', 'c']);
  assert.deepEqual(
    restoreTaskFromUndo(restoredTasks, taskResult.removed, taskResult.index).map((task) => task.id),
    ['a', 'b', 'c'],
    'keine Duplikate beim zweiten Wiederherstellen',
  );
  assert.equal(removeTaskForUndo(tasks, 'fehlt').removed, null);
  assert.deepEqual(restoreTaskFromUndo(tasks, null, 0), tasks);

  const cards = [
    { id: 'c1', front: 'A' },
    { id: 'c2', front: 'B' },
    { id: 'c3', front: 'C' },
  ];
  const cardResult = removeCardForUndo(cards, 'c1');
  assert.deepEqual(cardResult.cards.map((card) => card.id), ['c2', 'c3']);
  assert.equal(cardResult.index, 0);
  const restoredCards = restoreCardFromUndo(cardResult.cards, cardResult.removed, cardResult.index);
  assert.deepEqual(restoredCards.map((card) => card.id), ['c1', 'c2', 'c3']);
  assert.equal(restoreCardFromUndo(restoredCards, cardResult.removed, 0).length, 3);
  assert.equal(removeCardForUndo(cards, 'fehlt').removed, null);
});

test('Runde 11: Modul Abschlussprüfung und Nachrüstung bestehender Schülerprofile', () => {
  const entry = MODULE_CATALOG.find((item) => item.id === 'finalexam');
  assert.ok(entry, 'finalexam fehlt im Modulkatalog');
  assert.equal(entry.label, 'Abschlussprüfung');
  assert.equal(entry.group, 'school');
  assert.ok(rolePreset('schueler').includes('finalexam'));

  const legacyStudent = resolvePublicAccess({
    role: 'schueler',
    modules: ['today', 'learn', 'trainer', 'cards'],
  });
  assert.ok(legacyStudent.modules.includes('finalexam'), 'alte Schülerprofile bekommen den Eintrag einmal');
  assert.equal(legacyStudent.finalExamChoice, false);

  const chosenOff = resolvePublicAccess({
    role: 'schueler',
    modules: ['today', 'learn', 'trainer', 'cards'],
    finalExamChoice: true,
  });
  assert.equal(chosenOff.modules.includes('finalexam'), false, 'bewusste Auswahl bleibt erhalten');

  const chosenOn = resolvePublicAccess({
    role: 'schueler',
    modules: ['today', 'learn', 'trainer', 'finalexam'],
    finalExamChoice: true,
  });
  assert.ok(chosenOn.modules.includes('finalexam'));
  assert.equal(chosenOn.finalExamChoice, true);

  const beruf = resolvePublicAccess({
    role: 'beruf',
    modules: ['today', 'learn', 'trainer'],
  });
  assert.equal(beruf.modules.includes('finalexam'), false);
  assert.equal(hasLearningModules(['today', 'finalexam']), true, 'Abschlussprüfung nutzt den Lernbereich');
  assert.equal(hasLearningModules(['today', 'grades', 'topics']), false);
});

test('Runde 11: Nochmal plant morgen, Undo und Anleitung sind eingebaut', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patched = (name) => {
    const item = PUBLIC_VIEW_PATCHES.find((entry) => entry.name === name);
    assert.ok(item, `Patch ${name} fehlt`);
    const raw = source(item.file);
    const result = item.patch(raw);
    assert.notEqual(result, raw, `${name}: Patch ändert nichts`);
    assert.equal(item.patch(result), result, `${name}: Patch ist nicht wiederholbar`);
    assert.ok(item.applied(result), `${name}: applied-Prüfung schlägt fehl`);
    return result;
  };

  const sharedLearning = source('src/lib/learning.js');
  assert.ok(sharedLearning.includes("if (rating === 'again') return { box: 1, days: 0 };"));
  const learning = patched('learning.js');
  assert.ok(learning.includes("if (rating === 'again') return { box: 1, days: 1 };"));
  assert.ok(learning.includes('heute erneut, dann morgen'));
  assert.ok(learning.includes('spätestens morgen') === false);
  const session = patched('PracticeSession.jsx');
  assert.ok(session.includes('danach ist sie morgen wieder fällig'));

  const cards = patched('LearnCards.jsx');
  assert.ok(cards.includes('data-undo-toast="card"'));
  assert.ok(cards.includes('removeCardForUndo'));
  assert.ok(cards.includes('restoreCardFromUndo'));
  assert.ok(cards.includes('Rückgängig'));

  const timetable = patched('Timetable.jsx');
  assert.ok(timetable.includes('data-timetable-guide'));
  assert.ok(timetable.includes('So bekommst du deinen Plan aus WebUntis'));
  assert.ok(timetable.includes('IcsImportPanel'));
  assert.ok(timetable.includes('onImportIcs'));
  assert.ok(timetable.includes('ohne Login in fremde Konten'));
  assert.ok(timetable.includes('Zugangsdaten'));
  assert.ok(timetable.includes('Stundenplan abfotografieren'));
  assert.ok(timetable.includes('Foto-Import') === false, 'Anleitung nennt den echten Knopfnamen');
  assert.ok(timetable.includes('data-timetable-origin="ics"'));

  const app = source('app/src/App.jsx');
  assert.ok(app.includes('useTaskUndo'));
  assert.ok(app.includes('undoNotice'));
  assert.ok(app.includes('undoDelete'));
  const taskUndo = source('app/src/app/useTaskUndo.js');
  assert.ok(taskUndo.includes('removeTaskForUndo'));
  assert.ok(taskUndo.includes('restoreTaskFromUndo'));
  assert.ok(taskUndo.includes('6500'));
  const overlays = source('app/src/app/AppOverlays.jsx');
  assert.ok(overlays.includes('data-undo-toast'));
  assert.ok(overlays.includes('data-undo-action'));
  assert.ok(overlays.includes('Rückgängig'));
  const views = source('app/src/app/AppViews.jsx');
  assert.ok(views.includes('FinalExamView'));
  assert.ok(views.includes('onImportIcs'));
  assert.ok(views.includes('openFinalExamCards'));
});

test('Runde 11: Light-Theme, Rechtsseiten, FinalExam- und Toast-Styles vorhanden', () => {
  const css = source('app/src/public.css');
  assert.match(
    css,
    /@media \(max-width: 860px\)\s*\{\s*html\[data-design='dayclear'\]\[data-dc-theme='light'\] \.topbar\s*\{\s*background:/,
    'mobile Topbar braucht helles Override',
  );
  assert.match(css, /\[data-dc-theme='light'\] \.dc-intro__skip/);
  assert.match(css, /\[data-dc-theme='light'\] \.dc-intro__sentence/);
  assert.match(css, /\[data-dc-theme='light'\] \.dc-intro__legal a/);
  assert.match(css, /\[data-dc-theme='light'\] \[data-status='Läuft'\]/);
  assert.match(css, /\[data-dc-theme='light'\] \.dc-probe-duration \.dc-exam-chip\.is-active/);
  assert.match(css, /\[data-dc-theme='light'\] \.dc-exam-note\.is-warn/);
  assert.match(css, /[.]dc-undo-toast\s*\{/);
  assert.match(css, /details\.dc-timetable-guide\s*\{/);
  assert.match(css, /[.]dc-finalexam-hero\s*\{/);
  assert.match(css, /[.]dc-finalexam-day\s*\{/);
  assert.match(css, /[.]dc-finalexam-progress__bar\s*\{/);
  assert.match(css, /[.]btn--primary:disabled\s*\{[^}]*opacity:\s*1/s);

  const legalDir = path.join(root, 'app/public/rechtliches');
  assert.ok(existsSync(path.join(legalDir, 'theme.js')), 'Rechtliches Theme-Skript fehlt');
  const theme = readFileSync(path.join(legalDir, 'theme.js'), 'utf8');
  assert.ok(theme.includes('dayclear.appearance.v1'));
  assert.ok(theme.includes("value.theme !== 'light'"));
  assert.ok(theme.includes("dcTheme = 'light'"));
  assert.ok(!/https?:\/\//.test(theme), 'Theme-Skript bleibt offline');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(theme), 'Theme-Skript sendet nichts');
  const legalCss = readFileSync(path.join(legalDir, 'rechtliches.css'), 'utf8');
  assert.match(legalCss, /html\[data-dc-theme='light'\]\s*\{/);
  assert.match(legalCss, /--legal-bg:\s*#ecece9/);
  assert.match(legalCss, /--legal-text:\s*#1b1e23/);
  assert.match(legalCss, /html\[data-dc-theme='light'\] a:hover/);
});
