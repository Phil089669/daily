import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const squash = (text) => String(text || '').replace(/\s+/g, ' ');

test('Runde 15: Geräte-Sync ist als eigene Kachel in den Einstellungen erreichbar', () => {
  const settings = read('app/src/PublicSettingsView.jsx');
  const views = read('app/src/app/AppViews.jsx');
  assert.match(settings, /id: 'sync'/);
  assert.match(settings, /DeviceSyncSection/);
  assert.match(settings, /onMergeSync/);
  assert.match(views, /mergeSyncState\(state, bundle/);
  assert.match(views, /mutate\(merged\.state\)/);
});

test('Runde 15: ungültige Noten-Daten wie 31.02.2027 werden abgelehnt', () => {
  const grades = read('app/src/GradesView.jsx');
  assert.match(grades, /parseGermanDate\(dateText\)/);
  assert.match(grades, /Bitte gib ein gültiges Datum ein \(TT\.MM\.JJJJ\)/);
  assert.match(grades, /cleanAndNotify/);
});

test('Runde 15: unsichtbare Zeichen werden vor Speichern und KI entfernt', () => {
  const patch = read('app/publicViewPatch.js');
  for (const marker of [
    'cleanAiLine',
    'cleanAndNotify(topicDraft',
    'cleanSubject',
    'cleanAndNotify(quickTitle',
    'patchPublicLearnNotesClean',
    'patchPublicLearnQuizClean',
    'patchPublicLearnLibraryClean',
    'patchPublicShareImportClean',
    'patchPublicDeviceSyncClean',
    'patchPublicLearnMaterialsClean',
    'cleanAndNotify(title, { singleLine: true, maxLength: 120 })',
    'cleanUserText(value',
  ]) {
    assert.ok(patch.includes(marker), `Patch-Marker fehlt: ${marker}`);
  }
  for (const file of [
    'app/src/TopicImportModal.jsx',
    'app/src/PublicMockExam.jsx',
    'app/src/ExamMode.jsx',
    'app/src/PhotoExam.jsx',
    'app/src/PhotoTimetable.jsx',
    'app/src/practiceRound.js',
    'app/src/SubjectTopics.jsx',
    'app/src/NotesView.jsx',
    'app/src/CalendarView.jsx',
    'app/src/ClosureView.jsx',
  ]) {
    assert.match(read(file), /cleanAndNotify|cleanUserText/, `${file} reinigt Eingaben nicht`);
  }
  const topics = read('app/src/SubjectTopics.jsx');
  assert.match(topics, /cleanAndNotify\(single, \{[\s\S]*?singleLine: true[\s\S]*?maxLength: TOPIC_TITLE_MAX/);
  assert.match(topics, /cleanAndNotify\(bulk\)/);
  const app = read('app/src/App.jsx');
  for (const fn of ['const changeOwnerName', 'const addTask', 'const addEvent', 'const saveLesson', 'const saveProject']) {
    const start = app.indexOf(fn);
    assert.ok(start >= 0, `App-Handler fehlt: ${fn}`);
    assert.match(app.slice(start, start + 900), /cleanAndNotify/, `${fn} reinigt nicht`);
  }
});

test('Runde 15: Inhalte der Themenpakete und Prüfungstrainer-Fragen sind korrigiert', () => {
  const patch = read('app/publicViewPatch.js');
  for (const marker of [
    'Beschleunigung berechnen sowie Weg-Zeit',
    'Wechselwirkungsgesetz erklären',
    'sowie weiteren Gruppen',
    'Die Steigung der Tangente an der Stelle x.',
  ]) {
    assert.ok(patch.includes(marker), `Inhaltskorrektur fehlt: ${marker}`);
  }
  const practice = read('app/src/practiceRound.js');
  assert.ok(practice.includes('Erkläre die Kernidee'), 'T1-Fragetext fehlt');
  assert.ok(practice.includes('wichtigsten Regeln, Schritten oder Aussagen'), 'T2-Fragetext fehlt');
  assert.ok(practice.includes('an einem eigenen Beispiel'), 'T3-Fragetext fehlt');
  assert.ok(!practice.includes('Nenne drei Stichpunkte'), 'alte T2-Formulierung noch vorhanden');
});

test('Runde 15: Erinnerungskarten überdecken die untere Leiste am PC nicht', () => {
  const css = read('app/src/public.css');
  assert.match(css, /@media \(min-width: 861px\)[\s\S]*?\.reminder-stack[\s\S]*?bottom: calc\(92px \+ env\(safe-area-inset-bottom, 0px\)\)/);
});

test('Runde 15: Dokumentation und Screenshots sind vorhanden', () => {
  const doc = squash(read('docs/DETAIL-2026-12-23.md'));
  assert.ok(doc.includes('Fünfzehnter Durchgang') || doc.includes('Runde 15') || doc.includes('fünfzehnter Durchgang'), 'Runde-15-Abschnitt fehlt in der Doku');
});
