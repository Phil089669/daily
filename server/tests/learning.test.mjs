import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aiSummaryFromState,
  BOX_INTERVALS,
  cardSourceLabels,
  costLine,
  dueCards,
  examCountdown,
  examDisplayTitle,
  flattenNoteText,
  getAllExams,
  guessSubjectId,
  inferExamType,
  isCardDue,
  materialKindLabel,
  materialsForScope,
  normalizeLearning,
  normalizeNoteDraft,
  noteHasContent,
  noteStats,
  previewIntervalDays,
  previewRating,
  scheduleCard,
  sortExamsByDate,
  textPreview,
} from '../../src/lib/learning.js';
import { createSampleLearning } from '../../src/data/sampleData.js';

const TODAY = '2026-12-21';

function baseState() {
  return {
    events: [],
    learning: {
      subjects: [
        { id: 's-math', name: 'Mathematik', color: 'blue', icon: 'calculator' },
        { id: 's-phys', name: 'Physik', color: 'teal', icon: 'atom' },
        { id: 's-de', name: 'Deutsch', color: 'violet', icon: 'book' },
      ],
      exams: [
        { id: 'e-own', title: 'Klassenarbeit: Ableitungen', subjectId: 's-math', date: '2026-12-24', type: 'klassenarbeit', note: '' },
        { id: 'e-other', title: 'Gedichtanalyse', subjectId: 's-de', date: '2026-12-10', type: 'test', note: '' },
      ],
      materials: [],
      notes: [],
      cards: [],
      examSubjects: {},
    },
  };
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

test('Lernen: normalizeLearning füllt Fehlendes und verwirft Ungültiges', () => {
  assert.deepEqual(normalizeLearning(null), {
    subjects: [],
    exams: [],
    materials: [],
    notes: [],
    cards: [],
    examSubjects: {},
    quizzes: [],
    missedQuestions: [],
    mockAttempts: [],
    library: [],
    plans: [],
    sessions: [],
    reviews: [],
    trainerTopics: [],
    trainerAttempts: [],
    trainerReviews: [],
  });

  const learning = normalizeLearning({
    subjects: [
      { id: 's1', name: '  Mathematik  ', color: 'pink', icon: 'rocket' },
      { id: 's2', name: '' },
      { id: 's1', name: 'Doppelt' },
      { id: 's3', name: 'Physik', color: 'teal', icon: 'atom' },
    ],
    exams: [
      { id: 'e1', title: 'KA', subjectId: 's1', date: '2026-12-24', type: 'muendlich', note: ' Notiz ' },
      { id: 'e2', title: 'Ohne Datum', subjectId: 's1', date: 'morgen' },
      { id: 'e3', title: 'Falsches Fach', subjectId: 'fehlt', date: '2026-12-25', type: 'quatsch' },
    ],
    materials: [
      { id: 'm1', title: 'Foto', subjectId: 's1', kind: 'image', fileId: 'a'.repeat(24) + '.jpg', text: 'Text' },
      { id: 'm2', title: 'Unsicher', subjectId: 's2', kind: 'video', fileId: '../../etc/passwd' },
    ],
    notes: [
      {
        id: 'n1',
        title: 'Zettel',
        subjectId: 's1',
        sourceMaterials: [{ id: 'm1', title: 'Foto', kind: 'image' }, { id: '', title: 'kaputt' }],
        sections: [
          {
            heading: 'Abschnitt',
            points: [
              { text: 'Belegt', sourceIds: ['m1', 'fremd'], supplement: false },
              { text: 'Ergänzt', sourceIds: ['m1'], supplement: true },
              { text: '   ' },
            ],
          },
          { heading: 'Leer', points: [] },
        ],
        definitions: [{ term: 'Begriff', definition: 'Erklärung', sourceIds: ['m1'] }, { term: '', definition: 'x' }],
        questions: [{ question: 'Frage?', answer: 'Antwort', sources: ['m1'] }],
      },
    ],
    cards: [
      { id: 'c1', front: 'Vorne', back: 'Hinten', subjectId: 's1', box: 9, dueDate: '2026-12-21', materialIds: ['m1', 'weg'] },
      { id: 'c2', front: '', back: 'Leer' },
      { id: 'c3', front: 'Ohne Datum', back: 'Back', box: 0, dueDate: 'bald', noteId: 'n1' },
    ],
    examSubjects: {
      'wu:webuntis:exam:1': 's1',
      'wu:webuntis:exam:2': '',
      'wu:webuntis:exam:3': 'gelöscht',
      'falsch:key': 's1',
    },
  });

  assert.deepEqual(
    learning.subjects.map((subject) => [subject.id, subject.name, subject.color, subject.icon]),
    [
      ['s1', 'Mathematik', 'blue', 'book'],
      ['s3', 'Physik', 'teal', 'atom'],
    ],
  );
  assert.equal(learning.exams.length, 2);
  assert.equal(learning.exams[0].type, 'muendlich');
  assert.equal(learning.exams[0].note, 'Notiz');
  assert.equal(learning.exams[1].subjectId, '');
  assert.equal(learning.exams[1].type, 'klassenarbeit');
  assert.equal(learning.materials.length, 2);
  assert.equal(learning.materials[0].fileId, 'a'.repeat(24) + '.jpg');
  assert.equal(learning.materials[1].kind, 'text');
  assert.equal(learning.materials[1].fileId, null);
  assert.equal(learning.materials[1].subjectId, '');

  const note = learning.notes[0];
  assert.deepEqual(note.sourceMaterials, [{ id: 'm1', title: 'Foto', kind: 'image', code: 'M1' }]);
  assert.equal(note.sections.length, 1);
  assert.deepEqual(note.sections[0].points, [
    { text: 'Belegt', sourceIds: ['m1'], supplement: false },
    { text: 'Ergänzt', sourceIds: [], supplement: true },
  ]);
  assert.equal(note.definitions.length, 1);
  assert.deepEqual(note.definitions[0].sourceIds, ['m1']);
  assert.equal(note.questions[0].supplement, true);
  assert.equal(note.questions[0].answer, 'Antwort');

  assert.deepEqual(
    learning.cards.map((card) => [card.id, card.box, card.dueDate]),
    [
      ['c1', 5, '2026-12-21'],
      ['c3', 1, ''],
    ],
  );
  assert.deepEqual(learning.cards[0].materialIds, ['m1']);
  assert.equal(learning.cards[1].noteId, 'n1');

  assert.deepEqual(learning.examSubjects, {
    'wu:webuntis:exam:1': 's1',
    'wu:webuntis:exam:2': '',
  });
});

// ---------------------------------------------------------------------------
// WebUntis exams
// ---------------------------------------------------------------------------

test('Lernen: WebUntis-Prüfungen erscheinen automatisch und lassen sich einem Fach zuordnen', () => {
  const state = baseState();
  state.events = [
    {
      id: 'wu-evt-1',
      source: 'webuntis',
      externalId: 'webuntis:exam:101',
      title: 'Arbeit: Mathematik – Ableitungen',
      date: '2026-12-23',
      note: 'Test, Raum 204',
    },
    {
      id: 'wu-evt-2',
      source: 'webuntis',
      externalId: 'webuntis:exam:102',
      title: 'Arbeit: Chemie – Atombindung',
      date: '2026-12-22',
      note: '',
    },
    {
      id: 'wu-evt-3',
      source: 'webuntis',
      externalId: 'webuntis:exam:103',
      title: 'Arbeit: Mathematik – Wiederholung',
      date: '2026-12-25',
      note: 'Mündliche Prüfung',
    },
    {
      id: 'wu-evt-4',
      source: 'webuntis',
      externalId: 'webuntis:exam:104',
      title: 'Arbeit: Mathematik – Ohne Fach',
      date: '2026-12-26',
      note: '',
    },
    {
      id: 'wu-evt-ignored',
      source: 'webuntis',
      externalId: 'webuntis:exam:105',
      title: 'Arbeit ohne Datum',
      date: '',
      note: '',
    },
    {
      id: 'wu-evt-lesson',
      source: 'webuntis',
      externalId: 'webuntis:lesson:9',
      title: 'Mathematik',
      date: '2026-12-23',
      note: '',
    },
    { id: 'local-event', source: 'local', externalId: null, title: 'Termin', date: '2026-12-23', note: '' },
  ];
  // Explicit mapping overrides the automatic subject; "" means "explicitly no subject".
  state.learning.examSubjects = {
    'wu:webuntis:exam:103': 's-phys',
    'wu:webuntis:exam:104': '',
    'wu:webuntis:exam:999': 's-phys',
  };

  const exams = getAllExams(state);
  assert.equal(exams.length, 6); // 2 own + 4 imported
  const imported = exams.filter((exam) => exam.imported);
  assert.equal(imported.length, 4);

  const auto = exams.find((exam) => exam.id === 'wu:webuntis:exam:101');
  assert.equal(auto.refId, 'wu:webuntis:exam:101');
  assert.equal(auto.subjectId, 's-math');
  assert.equal(auto.subjectAuto, true);
  assert.equal(auto.type, 'test');
  assert.equal(auto.note, 'Test, Raum 204');
  assert.equal(examDisplayTitle(auto), 'Mathematik – Ableitungen');

  const unassigned = exams.find((exam) => exam.id === 'wu:webuntis:exam:102');
  assert.equal(unassigned.subjectId, '');
  assert.equal(unassigned.subjectAuto, false);
  assert.equal(unassigned.type, '');

  const mapped = exams.find((exam) => exam.id === 'wu:webuntis:exam:103');
  assert.equal(mapped.subjectId, 's-phys');
  assert.equal(mapped.subjectAuto, false);
  assert.equal(mapped.type, 'muendlich');

  const blocked = exams.find((exam) => exam.id === 'wu:webuntis:exam:104');
  assert.equal(blocked.subjectId, '');
  assert.equal(blocked.subjectAuto, false);

  // Own exam whose subject was removed stays visible without subject.
  const orphan = getAllExams({ ...state, learning: { ...state.learning, subjects: [{ id: 's-math', name: 'Mathematik', color: 'blue', icon: 'book' }] } });
  assert.equal(orphan.find((exam) => exam.id === 'e-other').subjectId, '');

  // Sorting: upcoming by date, independent of source.
  const upcoming = sortExamsByDate(exams.filter((exam) => exam.date >= TODAY));
  assert.deepEqual(
    upcoming.map((exam) => exam.id),
    ['wu:webuntis:exam:102', 'wu:webuntis:exam:101', 'e-own', 'wu:webuntis:exam:103', 'wu:webuntis:exam:104'],
  );
  assert.equal(exams.find((exam) => exam.id === 'e-own').imported, false);
});

test('Lernen: Fach automatisch erkennen und Prüfungsart ableiten', () => {
  const subjects = [
    { id: 's1', name: 'Mathematik' },
    { id: 's2', name: 'Mathe' },
    { id: 's3', name: 'Deutsch' },
    { id: 's4', name: 'Ethik' },
  ];
  assert.equal(guessSubjectId({ title: 'Arbeit: Mathematik – Ableitungen' }, subjects), 's1');
  assert.equal(guessSubjectId({ title: 'Arbeit: Mathe – Test' }, subjects), 's2');
  assert.equal(guessSubjectId({ title: 'Arbeit: Sport' }, subjects), '');
  assert.equal(guessSubjectId({ title: 'Arbeit', note: 'Deutsch Lektüre' }, subjects), 's3');
  // Two-letter names are too risky for automatic matching.
  assert.equal(guessSubjectId({ title: 'Arbeit: Ethik' }, [{ id: 'x', name: 'Ethik' }, { id: 'y', name: 'Th' }]), 'x');

  assert.equal(inferExamType('Arbeit: Mathe – Klassenarbeit'), 'klassenarbeit');
  assert.equal(inferExamType('Klausur Physik'), 'klassenarbeit');
  assert.equal(inferExamType('Mündliche Prüfung Geschichte'), 'muendlich');
  assert.equal(inferExamType('Referat Biologie'), 'praesentation');
  assert.equal(inferExamType('Test: Elektrische Felder'), 'test');
  assert.equal(inferExamType('Arbeit: Mathe'), '');
});

test('Lernen: Countdown in Tagen', () => {
  assert.deepEqual(examCountdown(TODAY, TODAY), {
    days: 0,
    past: false,
    long: 'Heute',
    short: 'Heute',
    urgent: true,
    near: true,
  });
  const tomorrow = examCountdown('2026-12-22', TODAY);
  assert.equal(tomorrow.long, 'Morgen');
  assert.equal(tomorrow.short, 'Morgen');
  assert.equal(tomorrow.urgent, true);
  const inFive = examCountdown('2026-12-26', TODAY);
  assert.equal(inFive.days, 5);
  assert.equal(inFive.long, 'in 5 Tagen');
  assert.equal(inFive.short, '5 Tage');
  assert.equal(inFive.urgent, false);
  assert.equal(inFive.near, true);
  const later = examCountdown('2027-01-15', TODAY);
  assert.equal(later.near, false);
  const past = examCountdown('2026-12-20', TODAY);
  assert.equal(past.past, true);
  assert.equal(past.long, 'Vorbei');
});

// ---------------------------------------------------------------------------
// Materials & scope
// ---------------------------------------------------------------------------

test('Lernen: Materialien für ein Fach oder eine Arbeit filtern', () => {
  const learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    materials: [
      { id: 'm1', title: 'Nur Fach', subjectId: 's1', examId: null, text: 'a' },
      { id: 'm2', title: 'Arbeit 1', subjectId: 's1', examId: 'e1', text: 'b' },
      { id: 'm3', title: 'Arbeit 2', subjectId: 's1', examId: 'e2', text: 'c' },
      { id: 'm4', title: 'Anderes Fach', subjectId: 's2', examId: null, text: 'd' },
    ],
  });
  assert.deepEqual(
    materialsForScope(learning, 's1', '').map((m) => m.id),
    ['m1', 'm2', 'm3'],
  );
  assert.deepEqual(
    materialsForScope(learning, 's1', 'e1').map((m) => m.id),
    ['m1', 'm2'],
  );
  assert.deepEqual(
    materialsForScope(learning, 's1', 'e2').map((m) => m.id),
    ['m1', 'm3'],
  );
  assert.equal(materialKindLabel('image'), 'Foto');
  assert.equal(materialKindLabel('pdf'), 'PDF');
  assert.equal(materialKindLabel('note'), 'Lernzettel');
  assert.equal(materialKindLabel('text'), 'Text');
  assert.equal(textPreview('  Hallo   Welt  ', 8), 'Hallo W…');
  assert.equal(textPreview('  Kurz  ', 20), 'Kurz');
});

// ---------------------------------------------------------------------------
// Study notes
// ---------------------------------------------------------------------------

test('Lernen: Lernzettel normalisieren, Quellen prüfen und Kennzeichnung erzwingen', () => {
  const draft = normalizeNoteDraft({
    id: 'n1',
    title: '  ',
    subjectId: 's1',
    sourceMaterials: [{ id: 'm1', title: 'Merkblatt', kind: 'text', code: 'M1' }],
    origin: 'ai',
    sections: [
      {
        heading: '',
        points: [
          { text: ' Mit Quelle ', sourceIds: ['m1'], supplement: false },
          { text: 'Ohne Quelle', sourceIds: [], supplement: false },
          { text: 'Ergänzung mit Quelle', sourceIds: ['m1'], supplement: true },
          { text: 'Fremde Quelle', sourceIds: ['weg'], supplement: false },
          { text: '   ', sourceIds: ['m1'] },
        ],
      },
      { heading: 'Leer', points: [] },
    ],
    definitions: [{ term: ' Begriff ', definition: ' Erklärung ', sourceIds: [], supplement: false }],
    questions: [{ question: ' Frage? ', answer: '', sourceIds: ['m1'], supplement: false }],
  });

  assert.equal(draft.title, 'Lernzettel');
  assert.equal(draft.sections.length, 1);
  assert.equal(draft.sections[0].heading, 'Abschnitt 1');
  assert.deepEqual(draft.sections[0].points, [
    { text: 'Mit Quelle', sourceIds: ['m1'], supplement: false },
    { text: 'Ohne Quelle', sourceIds: [], supplement: true },
    { text: 'Ergänzung mit Quelle', sourceIds: [], supplement: true },
    { text: 'Fremde Quelle', sourceIds: [], supplement: true },
  ]);
  assert.deepEqual(draft.definitions[0], {
    term: 'Begriff',
    definition: 'Erklärung',
    sourceIds: [],
    supplement: true,
  });

  // Manual note without any source materials: own statements stay normal notes.
  const manual = normalizeNoteDraft({
    title: 'Eigener Zettel',
    origin: 'manual',
    sections: [{ heading: 'Thema', points: [{ text: 'Eigene Notiz', sourceIds: [], supplement: false }] }],
  });
  assert.deepEqual(manual.sections[0].points[0], {
    text: 'Eigene Notiz',
    sourceIds: [],
    supplement: false,
  });
  assert.equal(manual.origin, 'manual');

  assert.equal(noteHasContent(manual), true);
  assert.equal(noteHasContent({ sections: [], definitions: [], questions: [] }), false);
  assert.deepEqual(noteStats(draft), { sections: 1, points: 4, definitions: 1, questions: 1 });
});

test('Lernen: Lernzettel als Kartengrundlage und Kartenquellen', () => {
  const learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik' }],
    materials: [{ id: 'm1', title: 'Merkblatt', subjectId: 's1', text: 'Inhalt' }],
    notes: [
      {
        id: 'n1',
        title: 'Ableitungen',
        subjectId: 's1',
        sourceMaterials: [{ id: 'm1', title: 'Merkblatt', kind: 'text' }],
        sections: [
          {
            heading: 'Regeln',
            points: [
              { text: 'Potenzregel', sourceIds: ['m1'], supplement: false },
              { text: 'Krümmung', sourceIds: [], supplement: true },
            ],
          },
        ],
        definitions: [{ term: 'Ableitung', definition: 'Steigung', sourceIds: ['m1'], supplement: false }],
        questions: [{ question: 'Was ist f\'(x)?', answer: 'Ableitung', sourceIds: ['m1'], supplement: false }],
      },
    ],
    cards: [
      { id: 'c1', front: 'Frage', back: 'Antwort', noteId: 'n1' },
      { id: 'c2', front: 'Frage 2', back: 'Antwort 2', materialIds: ['m1', 'weg'] },
      { id: 'c3', front: 'Frage 3', back: 'Antwort 3' },
    ],
  });
  const note = learning.notes[0];
  const text = flattenNoteText(note);
  assert.match(text, /## Regeln/);
  assert.match(text, /- Potenzregel \[M1\]/);
  assert.match(text, /- Krümmung \[Ergänzung\]/);
  assert.match(text, /Ableitung: Steigung \[M1\]/);
  assert.match(text, /Frage: Was ist f'\(x\)\? Antwort: Ableitung \[M1\]/);

  assert.deepEqual(cardSourceLabels(learning.cards[0], learning), ['Lernzettel: Ableitungen']);
  assert.deepEqual(cardSourceLabels(learning.cards[1], learning), ['Merkblatt']);
  assert.deepEqual(cardSourceLabels(learning.cards[2], learning), []);
});

// ---------------------------------------------------------------------------
// Spaced repetition (Leitner box)
// ---------------------------------------------------------------------------

test('Lernen: Karteikasten plant Wiederholungen nach Bewertung', () => {
  const card = { id: 'c1', box: 1, dueDate: TODAY, reps: 0, lapses: 0 };
  assert.equal(BOX_INTERVALS.length, 5);
  assert.equal(isCardDue(card, TODAY), true);
  assert.equal(isCardDue({ ...card, dueDate: '2026-12-22' }, TODAY), false);
  assert.equal(isCardDue({ ...card, dueDate: '' }, TODAY), true);

  assert.deepEqual(previewRating(card, 'again'), { box: 1, days: 0 });
  assert.deepEqual(previewRating(card, 'hard'), { box: 1, days: 1 });
  assert.deepEqual(previewRating(card, 'good'), { box: 2, days: 3 });
  assert.deepEqual(previewRating(card, 'easy'), { box: 3, days: 7 });
  assert.equal(previewIntervalDays(card, 'good'), 3);

  const good = scheduleCard(card, 'good', TODAY, '2026-12-21T18:00:00.000Z');
  assert.equal(good.box, 2);
  assert.equal(good.dueDate, '2026-12-24');
  assert.equal(good.reps, 1);
  assert.equal(good.lapses, 0);
  assert.equal(good.lastReviewedAt, '2026-12-21T18:00:00.000Z');

  // Good twice more: 3 -> 4 -> 5, then stays in box 5.
  const box3 = scheduleCard(good, 'good', TODAY);
  assert.equal(box3.box, 3);
  assert.equal(box3.dueDate, '2026-12-28');
  const box4 = scheduleCard(box3, 'good', TODAY);
  assert.equal(box4.box, 4);
  assert.equal(box4.dueDate, '2027-01-06');
  const box5 = scheduleCard(box4, 'good', TODAY);
  assert.equal(box5.box, 5);
  assert.equal(box5.dueDate, '2027-01-25');
  const stay = scheduleCard(box5, 'good', TODAY);
  assert.equal(stay.box, 5);
  assert.equal(stay.dueDate, '2027-01-25');

  // Easy from box 1 skips to box 3 (7 days); easy from box 4 reaches box 5 (35 days).
  const easy = scheduleCard(card, 'easy', TODAY);
  assert.equal(easy.box, 3);
  assert.equal(easy.dueDate, '2026-12-28');
  const easyHigh = scheduleCard({ ...card, box: 4 }, 'easy', TODAY);
  assert.equal(easyHigh.box, 5);
  assert.equal(easyHigh.dueDate, '2027-01-25');

  // Hard keeps the box and repeats after the current interval.
  const hard = scheduleCard({ ...card, box: 3 }, 'hard', TODAY);
  assert.equal(hard.box, 3);
  assert.equal(hard.dueDate, '2026-12-28');
  assert.equal(hard.reps, 1);

  // Again: back to box 1, due today, counted as a lapse.
  const again = scheduleCard({ ...card, box: 4, reps: 5, lapses: 1 }, 'again', TODAY);
  assert.equal(again.box, 1);
  assert.equal(again.dueDate, TODAY);
  assert.equal(again.reps, 6);
  assert.equal(again.lapses, 2);

  // Durable fields of the card are kept.
  const rich = scheduleCard({ ...card, front: 'Frage', back: 'Antwort', subjectId: 's1', extra: 1 }, 'good', TODAY);
  assert.equal(rich.front, 'Frage');
  assert.equal(rich.subjectId, 's1');
  assert.equal(rich.extra, 1);

  assert.deepEqual(
    dueCards(
      [
        { id: 'a', dueDate: TODAY },
        { id: 'b', dueDate: '2026-12-20' },
        { id: 'c', dueDate: '2026-12-22' },
      ],
      TODAY,
    ).map((entry) => entry.id),
    ['a', 'b'],
  );
});

// ---------------------------------------------------------------------------
// AI state helpers & sample data
// ---------------------------------------------------------------------------

test('Lernen: KI-Status und Kostenzeilen für die Anzeige', () => {
  const summary = aiSummaryFromState({
    providers: [
      { id: 'gemini', name: 'Google Gemini' },
      { id: 'openai', name: 'OpenAI-kompatibel' },
    ],
    settings: { provider: 'gemini', model: 'gemini-3.8-flash', hasKey: true, limitUsd: 8 },
    usage: { costUsd: 0.00123, last: { kind: 'notes' } },
    limitReached: false,
  });
  assert.equal(summary.hasKey, true);
  assert.equal(summary.providerName, 'Google Gemini');
  assert.equal(summary.limitUsd, 8);
  assert.equal(summary.costUsd, 0.00123);
  assert.equal(summary.last.kind, 'notes');
  assert.equal(summary.loading, false);

  const defaults = aiSummaryFromState(null);
  assert.equal(defaults.hasKey, false);
  assert.equal(defaults.limitReached, false);
  assert.match(costLine({ costUsd: 0.00123 }), /0,0012 \$/);
  assert.match(costLine({ costUsd: 0.25 }), /0,25\s\$/);
  assert.equal(costLine(null), '');
});

test('Lernen: Beispieldaten sind in sich stimmig', () => {
  const sample = createSampleLearning(new Date(2026, 11, 21, 12));
  const learning = normalizeLearning(sample);
  assert.equal(learning.subjects.length, 4);
  assert.equal(learning.exams.length, 3);
  assert.equal(learning.materials.length, 4);
  assert.equal(learning.notes.length, 1);
  assert.equal(learning.cards.length, 5);

  // Every note source points to an existing sample material; every reference uses a known source id.
  const materialIds = new Set(learning.materials.map((material) => material.id));
  const note = learning.notes[0];
  for (const source of note.sourceMaterials) assert.equal(materialIds.has(source.id), true);
  const noteSourceIds = new Set(note.sourceMaterials.map((source) => source.id));
  for (const point of note.sections.flatMap((section) => section.points)) {
    for (const id of point.sourceIds) assert.equal(noteSourceIds.has(id), true);
  }
  assert.equal(note.sections.flatMap((section) => section.points).some((point) => point.supplement), true);

  for (const card of learning.cards) {
    assert.ok(card.front.length > 0);
    assert.ok(card.back.length > 0);
    assert.equal(card.createdAt.length > 0, true);
  }
  const due = dueCards(learning.cards, '2026-12-21');
  assert.equal(due.length, 3);
  assert.equal(learning.exams[1].date, '2026-12-23');
  assert.equal(learning.exams[1].subjectId, 'subject-history');
});

test('Lernen: alter Prüfungstitel ohne Fach bekommt auf der Startseite das Fach dazu', () => {
  const state = {
    learning: {
      subjects: [{ id: 's1', name: 'Deutsch', color: 'violet', icon: 'book' }],
      exams: [
        {
          id: 'e1',
          title: 'Abschlussprüfung',
          subjectId: 's1',
          date: '2027-01-20',
          type: 'abschlusspruefung',
        },
      ],
    },
    events: [],
  };
  const exams = getAllExams(state);
  assert.equal(exams[0].title, 'Abschlussprüfung Deutsch');
  assert.equal(examDisplayTitle(exams[0]), 'Abschlussprüfung Deutsch');
  assert.equal(examDisplayTitle({ title: 'Abschlussprüfung' }, 'Mathematik'), 'Abschlussprüfung Mathematik');
});
