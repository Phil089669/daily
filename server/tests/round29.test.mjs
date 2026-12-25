import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');

test('Runde 29: Pläne sind aus den Einstellungen erreichbar', () => {
  const settings = readSource('app/src/PublicSettingsView.jsx');
  assert.match(settings, /\{ id: 'plans', title: 'Pläne', description: 'Preise, Grenzen und Warteliste'/);
  assert.match(settings, /data-settings-tile=\{tile\.id\}/);
  assert.match(settings, /if \(id === 'plans'\) \{\s*if \(onNavigate\) onNavigate\('plans'\);\s*return;\s*\}/);
  const appViews = readSource('app/src/app/AppViews.jsx');
  assert.match(appViews, /view === 'settings'[\s\S]*?<SettingsView[\s\S]*?onNavigate=\{navigate\}/);
  const pro = readSource('app/src/ProView.jsx');
  assert.match(pro, /Die fünf Pläne/);
  const waitlist = readSource('app/src/PaymentWaitlistCard.jsx');
  assert.match(waitlist, /Warteliste/);
});

test('Runde 29: 320-px-Regeln schützen Erinnerungen und Schlüssel-Selbsttest', () => {
  const polish = readSource('app/src/publicPolish.css');
  for (const snippet of [
    'html[data-design=\'dayclear\'] .settings-section.dc-keytest',
    'grid-template-columns: minmax(0, 1fr);',
    'html[data-design=\'dayclear\'] .dc-keytest__help .btn',
    'white-space: normal;',
    '@media (max-width: 420px)',
    'html[data-design=\'dayclear\'] .reminder-leads .segmented__btn',
    'flex: 1 1 0;',
    'font-size: 12px;',
  ]) {
    assert.ok(polish.includes(snippet), `${snippet} fehlt im R29-CSS.`);
  }
});

test('Runde 29: Kein sichtbarer Doku-Pfad im Kalender-Import', () => {
  const panel = readSource('app/src/IcsImportPanel.jsx');
  assert.equal(panel.includes('docs/testdateien/round27'), false);
  assert.equal(panel.includes('Testdatei:'), false);
  assert.match(panel, /Liest Fächer, Räume und Zeiten lokal\. Unklare Stellen fragt die App ab, statt zu\s+raten\./);
});

test('Runde 29: ICS-Import mit 0 erkannten Terminen meldet das klar', async () => {
  const { parseIcsCalendar } = await import('../../app/src/icsImport.js');
  const empty = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Dayclear Test//DE\r\nEND:VCALENDAR\r\n';
  const parsed = parseIcsCalendar(empty, { today: '2027-01-04', timeZone: 'Europe/Berlin' });
  assert.equal(parsed.ok, false);
  assert.equal(parsed.code, 'empty-calendar');
  assert.equal(parsed.message, 'Der Kalender enthält keine Termine.');
  assert.ok(existsSync(path.join(root, 'docs/testdateien/round29/ohne-termine.ics')));
});

test('Runde 29: Zwei Klausuren am selben Tag behalten ihre eigenen Titel', () => {
  const view = readSource('app/src/ExamPathView.jsx');
  assert.equal(view.includes('item.date === path.examDate'), false);
  assert.match(view, /upcomingExams\.find\(\(item\) => \(item\.id \|\| item\.refId\) === path\.examId\)/);
  const focus = readSource('app/src/ExamPathFocus.jsx');
  assert.match(focus, /dc-path-focus__date[^>]*>\{formatShortDate\(nextExam\.date\)\}/);
  assert.equal(/dc-path-focus__date[^>]*>\{nextExam\.date\}/.test(focus), false);
});

test('Runde 29: KI-Kostenbremse nennt die echten Aufrufgrenzen', () => {
  const patch = readSource('app/publicViewPatch.js');
  assert.ok(patch.includes('({dailyLimit} am Tag, {monthlyLimit} im Monat)'));
  assert.equal(patch.includes('(8 am Tag, 248 im Monat)'), false);
  assert.equal(patch.includes('(20 am Tag, 100 im Monat)'), false);
  assert.ok(patch.includes('budgetInfo?.dailyLimit || AI_FAIR_DAILY_CALLS'));
  assert.ok(patch.includes('budgetInfo?.monthlyLimit || AI_FAIR_MONTHLY_MAX_CALLS'));
});

test('Runde 29: Klare, knappe Sprache ohne Überclaims', () => {
  const simulation = readSource('app/src/ExamSimulation.jsx');
  assert.equal(simulation.includes('Echte Simulation unter Prüfungsbedingungen'), false);
  assert.match(simulation, /Simulation unter Prüfungsbedingungen: Zeitlimit läuft/);
  const today = readSource('app/src/TodayPage.jsx');
  assert.equal(today.includes('Heute steht oben im Lernweg.'), false);
  assert.match(today, /Deine eine Sache für heute steht oben im Lernweg\./);
  const ics = readSource('app/src/IcsImportPanel.jsx');
  assert.equal(ics.includes('Dann klappt der Datei-Weg immer.'), false);
  assert.match(ics, /Der Datei-Weg funktioniert auch dann\./);
});

test('Runde 29: Lernweg-Pausen nennen Daten in Alltagssprache', async () => {
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const state = {
    events: [],
    learning: {
      subjects: [{ id: 's', name: 'Mathe' }],
      exams: [{ id: 'e', title: 'K', subjectId: 's', date: '2027-01-18', type: 'klassenarbeit' }],
      trainerTopics: [
        { id: 't1', subjectId: 's', title: 'Ableitungen', status: 'unsure', source: 'trainer' },
        { id: 't2', subjectId: 's', title: 'Vektoren', status: 'cannot', source: 'trainer' },
      ],
      materials: [], notes: [], cards: [], library: [], trainerAttempts: [], mockAttempts: [], plans: [], gradeHistory: [],
    },
  };
  const result = buildExamLearningPaths(state, { today: '2027-01-13' });
  assert.equal(result.todayFocus.kind, 'pause');
  assert.match(result.todayFocus.detail, /^Nächste Einheit: .+ am \d{1,2}\. [A-Za-zÄÖÜäöüß]+\. · \d+ Min$/);
  assert.equal(/\d{4}-\d{2}-\d{2}/.test(`${result.todayFocus.detail} ${result.todayFocus.note}`), false);
  const source = readSource('app/src/examLearningPath.js');
  assert.match(source, /nächste Fehlerheft-Wiederholung am \$\{formatShortDate\(mistakeStats\.nextReviewOn\)\}/);
  assert.match(source, /Keine Einheit mehr vor der Klausur am \$\{formatShortDate\(activePath\.examDate\)\}/);
});

test('Runde 29: Pläne-Kopf nennt die festen Grenzen aus aiPlans.js', () => {
  const pro = readSource('app/src/ProView.jsx');
  assert.match(pro, /AI_CALL_LIMITS_SENTENCE/);
  assert.match(pro, /\{AI_CALL_LIMITS_SENTENCE\}/);
  assert.equal(/faire Tagesgrenze|KI-Anfragen/.test(pro), false);
});

test('Runde 29: Vergangene Klausur im Lernweg heißt im Singular richtig', async () => {
  const view = readSource('app/src/ExamPathView.jsx');
  assert.match(view, /pathData\.pastExamCount === 1 \? 'Die gespeicherte Klausur liegt'/);
  assert.match(view, /Alle \$\{pathData\.pastExamCount\} gespeicherten Klausuren liegen/);
  assert.equal(view.includes('Alle 1 gespeicherten'), false);
  const { buildExamLearningPaths } = await import('../../app/src/examLearningPath.js');
  const state = {
    events: [],
    learning: {
      subjects: [{ id: 's', name: 'Mathe' }],
      exams: [{ id: 'e1', title: 'Klausur 1', subjectId: 's', date: '2026-12-01', type: 'klassenarbeit' }],
      trainerTopics: [], materials: [], notes: [], cards: [], library: [], trainerAttempts: [], mockAttempts: [], plans: [], gradeHistory: [],
    },
  };
  const one = buildExamLearningPaths(state, { today: '2026-12-25' });
  assert.equal(one.pastExamCount, 1);
  assert.equal(one.hasUpcoming, false);
  state.learning.exams.push({ id: 'e2', title: 'Klausur 2', subjectId: 's', date: '2026-12-02', type: 'klassenarbeit' });
  const two = buildExamLearningPaths(state, { today: '2026-12-25' });
  assert.equal(two.pastExamCount, 2);
});

test('Runde 29: Sichtbare Texte ohne Hype- und Werbefloskeln', () => {
  const files = [
    'app/src/IcsImportPanel.jsx',
    'app/src/PublicSettingsView.jsx',
    'app/src/ProView.jsx',
    'app/src/TodayPage.jsx',
    'app/src/KeySelfTestCard.jsx',
  ];
  const banned = [/revolutionär/i, /ganz einfach/i, /mühelos/i, /blitzschnell/i, /Traumnoten/i];
  for (const file of files) {
    const source = readSource(file);
    for (const pattern of banned) {
      assert.equal(pattern.test(source), false, `${file} enthält eine Werbefloskel (${pattern}).`);
    }
  }
});
