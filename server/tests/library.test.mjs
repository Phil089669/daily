import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLearning, contentChecksum, learnId } from '../../src/lib/learning.js';
import {
  addSharedArtifact,
  applyMockAttempt,
  applyQuizAttempt,
  artifactContentPreview,
  artifactFingerprint,
  artifactMockAttempts,
  artifactQuizAttempts,
  bestAttempt,
  buildGenerationContext,
  buildShareLink,
  cleanupPreview,
  createCardsArtifact,
  createMockArtifact,
  createNoteArtifact,
  createQuizArtifact,
  decodeShareCode,
  encodeShareCode,
  fileChecksumFor,
  findDuplicateFileMaterial,
  findDuplicateMaterial,
  findDuplicateSharedArtifact,
  findExistingArtifact,
  groupLibraryArtifacts,
  libraryStorageSummary,
  removeLibraryArtifact,
  removeLibraryArtifacts,
  renameLibraryArtifact,
  selectQuizQuestions,
  quizSessionFromArtifact,
  shareSupported,
  sourceHashFor,
  SHARE_MAX_CARDS,
  SHARE_MAX_CODE_CHARS,
  SHARE_MAX_INPUT_CHARS,
  SHARE_MAX_QUESTIONS,
  wrongQuestionsForArtifact,
} from '../../src/lib/library.js';
import { resolveNavigation } from '../../app/src/modules.js';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const TODAY = '2026-12-22';

function mcQuestion(id, prompt = 'Was ist eine Ableitung?') {
  return {
    id,
    type: 'mc',
    topic: 'Ableitungen',
    prompt,
    options: ['Steigung', 'Fläche', 'Volumen'],
    correctIndex: 0,
    answer: 'Steigung',
    explanation: 'Die Ableitung beschreibt die Steigung.',
    sourceIds: ['m1'],
    sourceQuote: 'Ableitung = Steigung',
    points: 1,
  };
}

function openQuestion(id, prompt = 'Erkläre die Kettenregel.') {
  return {
    id,
    type: 'open',
    topic: 'Ableitungen',
    prompt,
    options: [],
    correctIndex: -1,
    answer: 'Innere mal äußere Ableitung.',
    explanation: 'Kettenregel',
    sourceIds: ['m1'],
    sourceQuote: '',
    points: 2,
  };
}

function baseRaw() {
  return {
    subjects: [
      { id: 's-math', name: 'Mathematik', color: 'blue', icon: 'calculator' },
      { id: 's-phys', name: 'Physik', color: 'teal', icon: 'atom' },
    ],
    materials: [
      {
        id: 'm1',
        title: 'Merkblatt Ableitungen',
        subjectId: 's-math',
        kind: 'text',
        text: 'Die Ableitung beschreibt die Steigung einer Funktion.   Kettenregel: innere mal äußere Ableitung.',
        textOrigin: 'manual',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    notes: [
      {
        id: 'n1',
        title: 'Ableitungen Überblick',
        subjectId: 's-math',
        sourceMaterials: [{ id: 'm1', title: 'Merkblatt Ableitungen', kind: 'text', code: 'M1' }],
        sections: [{ heading: 'Kern', points: [{ text: 'Ableitung = Steigung', sourceIds: ['m1'], supplement: false }] }],
        definitions: [],
        questions: [],
        origin: 'ai',
        createdAt: '2026-12-02T10:00:00.000Z',
        updatedAt: '2026-12-02T10:00:00.000Z',
      },
    ],
    cards: [
      {
        id: 'card-1',
        front: 'Ableitung?',
        back: 'Steigung',
        subjectId: 's-math',
        box: 1,
        dueDate: TODAY,
        createdAt: '2026-12-03T10:00:00.000Z',
        updatedAt: '2026-12-03T10:00:00.000Z',
      },
    ],
  };
}

function seededRng(seed = 7) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function buildLibrary() {
  const raw = baseRaw();
  const sources = [{ id: 'm1', title: 'Merkblatt Ableitungen', kind: 'material', code: 'M1' }];
  const sourceHash = sourceHashFor([
    { id: 'm1', title: 'Merkblatt Ableitungen', kind: 'material', text: raw.materials[0].text },
  ]);
  const quiz = createQuizArtifact({
    title: 'Quiz: Ableitungen',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    topic: 'Ableitungen',
    sources,
    sourceHash,
    questions: [mcQuestion('q1'), openQuestion('q2')],
    createdAt: '2026-12-10T10:00:00.000Z',
  });
  const cards = createCardsArtifact({
    title: 'Kartenset: Ableitungen',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    topic: 'Ableitungen',
    sources,
    sourceHash,
    cards: [
      { id: 'card-a', front: 'Ableitung?', back: 'Steigung', box: 1, dueDate: TODAY },
      { id: 'card-b', front: 'Kettenregel?', back: 'innere mal äußere', box: 1, dueDate: TODAY },
    ],
    createdAt: '2026-12-11T10:00:00.000Z',
  });
  const mock = createMockArtifact({
    title: 'Probeklausur Ableitungen',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    topic: 'Ableitungen',
    sources,
    sourceHash,
    tasks: [
      {
        id: 'T1',
        topic: 'Ableitungen',
        prompt: 'Berechne die Ableitung von x^2.',
        points: 5,
        answer: '2x',
        explanation: 'Potenzregel',
        sourceIds: ['m1'],
        sourceQuote: '',
      },
    ],
    durationMinutes: 45,
    instructions: 'Nur Stift und Papier.',
    createdAt: '2026-12-12T10:00:00.000Z',
  });
  const note = createNoteArtifact({
    noteId: 'n1',
    title: 'Ableitungen Überblick',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    topic: 'Ableitungen',
    sources,
    sourceHash,
    createdAt: '2026-12-02T10:00:00.000Z',
  });
  const quizAttemptRaw = {
    id: 'quiz-attempt-1',
    libraryId: quiz.id,
    mode: 'library-same',
    title: quiz.title,
    subjectId: 's-math',
    sources,
    questions: [
      { ...mcQuestion('q1'), userAnswer: 'Steigung', correct: true },
      { ...openQuestion('q2'), userAnswer: 'falsch', correct: false },
    ],
    createdAt: '2026-12-15T10:00:00Z',
    completedAt: '2026-12-15T10:05:00Z',
  };
  const quizAttemptRaw2 = {
    id: 'quiz-attempt-2',
    libraryId: quiz.id,
    mode: 'library-shuffle',
    title: quiz.title,
    subjectId: 's-math',
    sources,
    questions: [
      { ...mcQuestion('q1'), userAnswer: 'Steigung', correct: true },
      { ...openQuestion('q2'), userAnswer: 'innere mal äußere', correct: true },
    ],
    createdAt: '2026-12-16T10:00:00Z',
    completedAt: '2026-12-16T10:05:00Z',
  };
  const mockAttemptRaw = {
    id: 'mock-attempt-1',
    libraryId: mock.id,
    title: mock.title,
    subjectId: 's-math',
    sources,
    tasks: [
      {
        id: 'T1',
        topic: 'Ableitungen',
        prompt: 'Berechne die Ableitung von x^2.',
        points: 5,
        answer: '2x',
        explanation: 'Potenzregel',
        sourceIds: ['m1'],
        sourceQuote: '',
        userAnswer: '2x',
        earnedPoints: 5,
        feedback: 'Richtig.',
      },
    ],
    durationMinutes: 45,
    timeUsedSeconds: 300,
    instructions: 'Nur Stift und Papier.',
    createdAt: '2026-12-17T10:00:00Z',
    completedAt: '2026-12-17T10:05:00Z',
  };
  const learning = normalizeLearning({
    ...raw,
    library: [quiz, cards, mock, note],
    quizzes: [quizAttemptRaw, quizAttemptRaw2],
    mockAttempts: [mockAttemptRaw],
  });
  return { learning, quiz: learning.library[0], cards: learning.library[1], mock: learning.library[2], note: learning.library[3] };
}

// ---------------------------------------------------------------------------
// Speichern und Normalisieren
// ---------------------------------------------------------------------------

test('Meine Materialien: Ergebnisse werden normalisiert, begrenzt und mit Prüfsummen gespeichert', () => {
  const raw = baseRaw();
  const { learning, quiz, cards, mock, note } = buildLibrary();
  assert.equal(learning.library.length, 4);
  assert.equal(learning.materials[0].checksum, contentChecksum(raw.materials[0].text));
  assert.equal(learning.notes.length, 1);
  assert.equal(note.noteId, 'n1');
  assert.equal(quiz.kind, 'quiz');
  assert.equal(quiz.questions.length, 2);
  assert.equal(cards.kind, 'cards');
  assert.equal(cards.cards.length, 2);
  assert.equal(mock.kind, 'mock');
  assert.equal(mock.tasks.length, 1);
  assert.equal(mock.durationMinutes, 45);
  assert.equal(learning.quizzes[0].libraryId, quiz.id);
  assert.equal(learning.quizzes[0].mode, 'library-same');
  assert.equal(learning.mockAttempts[0].libraryId, mock.id);

  const bad = normalizeLearning({
    library: [
      null,
      { id: '', kind: 'quiz', title: 'x' },
      { id: 'bad-kind', kind: 'video', title: 'x' },
      { id: 'broken-note', kind: 'note', title: 'x', noteId: 'missing' },
      { id: 'broken-quiz', kind: 'quiz', title: 'x', questions: [{ type: 'mc', prompt: 'x' }] },
      { id: 'broken-cards', kind: 'cards', title: 'x', cards: [] },
      { id: 'broken-mock', kind: 'mock', title: 'x', tasks: [] },
    ],
  });
  assert.equal(bad.library.length, 0);

  const tooMany = normalizeLearning({
    library: Array.from({ length: 230 }, (_, index) => ({
      id: `lib-${index}`,
      kind: 'cards',
      title: `Satz ${index}`,
      cards: [{ id: `c-${index}`, front: 'F', back: 'B' }],
    })),
  });
  assert.equal(tooMany.library.length, 200);
  assert.equal(tooMany.library[0].origin, 'ai');
  assert.equal(tooMany.library[0].cards[0].libraryId, 'lib-0');
});

test('Meine Materialien: Speicheranzeige wächst mit gespeicherten Sachen', () => {
  const empty = normalizeLearning({});
  const { learning, cards } = buildLibrary();
  const small = libraryStorageSummary(empty);
  const full = libraryStorageSummary(learning);
  assert.equal(small.totalBytes, 0);
  assert.equal(full.artifactCount, 4);
  assert.ok(full.libraryBytes > 0);
  assert.equal(full.totalBytes, full.libraryBytes + full.sourceBytes + full.historyBytes);
  assert.ok(full.totalBytes > small.totalBytes);

  const withLinkedCard = normalizeLearning({
    ...learning,
    cards: [
      ...learning.cards,
      { id: 'active-linked', front: 'Frage', back: 'Antwort', subjectId: 's-math', libraryId: cards.id },
    ],
  });
  const linked = libraryStorageSummary(withLinkedCard);
  assert.ok(linked.libraryBytes > full.libraryBytes);
  assert.equal(withLinkedCard.cards.find((card) => card.id === 'active-linked').libraryId, cards.id);

  const withLongNote = normalizeLearning({
    ...learning,
    notes: learning.notes.map((note) => ({
      ...note,
      sections: [{ heading: 'Lang', points: [{ text: 'x'.repeat(800), sourceIds: ['m1'] }] }],
    })),
  });
  assert.ok(libraryStorageSummary(withLongNote).totalBytes > full.totalBytes + 500);
});

// ---------------------------------------------------------------------------
// Material-Dubletten
// ---------------------------------------------------------------------------

test('Materialien: gleicher Inhalt wird per Prüfsumme erkannt, Whitespace zählt nicht', () => {
  const { learning } = buildLibrary();
  const same = findDuplicateMaterial(
    learning,
    '  Die Ableitung beschreibt die Steigung einer Funktion.\n Kettenregel:   innere mal äußere Ableitung. ',
  );
  assert.equal(same.id, 'm1');
  assert.equal(findDuplicateMaterial(learning, 'Die Ableitung beschreibt die Steigung.', 'm1'), null);
  assert.equal(findDuplicateMaterial(learning, ' ganz anderer Text '), null);
  assert.equal(contentChecksum('   '), '');
  assert.equal(contentChecksum('A  B'), contentChecksum('A B'));
  assert.notEqual(contentChecksum('A B'), contentChecksum('A C'));
});

test('Materialien: gleiche Foto- oder PDF-Datei wird per Datei-Prüfsumme erkannt', () => {
  const { learning } = buildLibrary();
  const base64 = 'aGVsbG8gd29ybGQ=';
  const withFile = normalizeLearning({
    ...learning,
    materials: [
      ...learning.materials,
      {
        id: 'm-file',
        title: 'Foto',
        subjectId: 's-math',
        kind: 'image',
        text: '',
        textOrigin: 'none',
        fileChecksum: fileChecksumFor(base64),
        fileId: `${'a'.repeat(24)}.jpg`,
        fileName: 'foto.jpg',
        mime: 'image/jpeg',
        size: 12,
        createdAt: '2026-12-05T10:00:00.000Z',
      },
    ],
  });
  const stored = withFile.materials.find((material) => material.id === 'm-file');
  assert.equal(stored.fileChecksum, fileChecksumFor(base64));
  assert.equal(findDuplicateFileMaterial(withFile, base64).id, 'm-file');
  assert.equal(findDuplicateFileMaterial(withFile, base64, 'm-file'), null);
  assert.equal(findDuplicateFileMaterial(withFile, 'ZGlmZmVyZW50'), null);
  assert.equal(findDuplicateMaterial(withFile, ''), null);
});

// ---------------------------------------------------------------------------
// Wiederfinden und Gruppieren
// ---------------------------------------------------------------------------

test('Wiederfinden: gleiches Fach+Thema oder gleicher Materialtext findet das gespeicherte Ergebnis', () => {
  const { learning, quiz } = buildLibrary();
  const byTopic = findExistingArtifact(
    learning,
    buildGenerationContext({
      kind: 'quiz',
      subjectId: 's-math',
      topic: '  ABLEITUNGEN ',
      sources: [{ id: 'm-other', text: 'anderer Text' }],
    }),
  );
  assert.equal(byTopic.id, quiz.id);

  const bySource = findExistingArtifact(
    learning,
    buildGenerationContext({
      kind: 'quiz',
      subjectId: 's-phys',
      topic: 'Kraft',
      sources: [
        {
          id: 'm1',
          text: 'Die Ableitung beschreibt die Steigung einer Funktion. Kettenregel: innere mal äußere Ableitung.',
        },
      ],
    }),
  );
  assert.equal(bySource.id, quiz.id);

  const otherKind = findExistingArtifact(
    learning,
    buildGenerationContext({ kind: 'mock', subjectId: 's-math', topic: 'Ableitungen' }),
  );
  assert.equal(otherKind.kind, 'mock');
  assert.equal(
    findExistingArtifact(
      learning,
      buildGenerationContext({
        kind: 'quiz',
        subjectId: 's-phys',
        topic: 'Ableitungen',
        sources: [{ id: 'x', text: 'völlig anderer Text' }],
      }),
    ),
    null,
  );
});

test('Wiederfinden: Quelle-Hash ist unabhängig von der Reihenfolge der Materialien', () => {
  const first = sourceHashFor([
    { id: 'a', text: 'Text A' },
    { id: 'b', text: 'Text B' },
  ]);
  const second = sourceHashFor([
    { id: 'b', text: 'Text B' },
    { id: 'a', text: 'Text A' },
  ]);
  assert.ok(first);
  assert.equal(first, second);
  assert.notEqual(first, sourceHashFor([{ id: 'a', text: 'Text C' }]));
  assert.equal(sourceHashFor([]), '');
});

test('Meine Materialien: Suche, Fachgruppen und Inhaltszeile', () => {
  const { learning } = buildLibrary();
  const all = groupLibraryArtifacts(learning, '');
  assert.equal(all.total, 4);
  assert.equal(all.groups.length, 1);
  assert.equal(all.groups[0].subjectId, 's-math');
  assert.equal(all.groups[0].items.length, 4);

  const searchSource = groupLibraryArtifacts(learning, 'merkblatt');
  assert.equal(searchSource.visible, 4);
  const searchTitle = groupLibraryArtifacts(learning, 'kartenset');
  assert.equal(searchTitle.visible, 1);
  assert.equal(searchTitle.groups[0].items[0].kind, 'cards');
  const searchNoteContent = groupLibraryArtifacts(learning, 'steigung');
  assert.ok(searchNoteContent.visible >= 1);
  const none = groupLibraryArtifacts(learning, 'gibtesnicht');
  assert.equal(none.visible, 0);
  assert.equal(none.groups.length, 0);

  const quiz = all.groups[0].items.find((entry) => entry.kind === 'quiz');
  const preview = artifactContentPreview(quiz, learning);
  assert.match(preview, /2 Fragen/);
  assert.match(preview, /Bestwert 100 %/);
  const cards = all.groups[0].items.find((entry) => entry.kind === 'cards');
  assert.match(artifactContentPreview(cards, learning), /2 Karten/);

  // Search covers every question, answer, option and card, not only the first item.
  const secondQuestion = groupLibraryArtifacts(learning, 'Erkläre die Kettenregel');
  assert.equal(secondQuestion.visible, 1);
  assert.equal(secondQuestion.groups[0].items[0].id, quiz.id);
  const questionAnswer = groupLibraryArtifacts(learning, 'Innere mal äußere Ableitung');
  assert.ok(questionAnswer.visible >= 1);
  assert.ok(questionAnswer.groups[0].items.some((entry) => entry.id === quiz.id));
  const secondCardBack = groupLibraryArtifacts(learning, 'innere mal äußere');
  assert.ok(secondCardBack.groups[0].items.some((entry) => entry.id === cards.id));
});

// ---------------------------------------------------------------------------
// Wiederholen ohne KI
// ---------------------------------------------------------------------------

test('Wiederholen: gleiche, gemischte und nur falsche Fragen ohne KI-Aufruf', () => {
  const { learning, quiz } = buildLibrary();
  const attempts = artifactQuizAttempts(learning, quiz.id);
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].id, 'quiz-attempt-2');

  const same = selectQuizQuestions(quiz, attempts, 'same');
  assert.deepEqual(same.map((question) => question.id), ['q1', 'q2']);
  const shuffleA = selectQuizQuestions(quiz, attempts, 'shuffle', seededRng(3));
  const shuffleB = selectQuizQuestions(quiz, attempts, 'shuffle', seededRng(3));
  assert.deepEqual(shuffleA.map((question) => question.id), shuffleB.map((question) => question.id));
  assert.deepEqual([...shuffleA.map((question) => question.id)].sort(), ['q1', 'q2']);

  // Latest attempt (Dec 16) had everything right.
  assert.equal(wrongQuestionsForArtifact(quiz, attempts).length, 0);
  assert.equal(selectQuizQuestions(quiz, attempts, 'wrong').length, 0);

  // Only looking at the older attempt yields the open question as wrong.
  const olderOnly = [attempts[1]];
  const wrong = selectQuizQuestions(quiz, olderOnly, 'wrong');
  assert.deepEqual(wrong.map((question) => question.id), ['q2']);
  assert.equal(selectQuizQuestions(quiz, olderOnly, 'same')[0].userAnswer, undefined);

  const best = bestAttempt(attempts);
  assert.equal(best.id, 'quiz-attempt-2');
  assert.match(artifactContentPreview(quiz, learning), /Bestwert 100 %/);

  const session = quizSessionFromArtifact(quiz, 'shuffle', attempts, { rng: seededRng(5) });
  assert.equal(session.libraryId, quiz.id);
  assert.equal(session.selfCheck, true);
  assert.match(session.mode, /^library-shuffle$/);
  assert.equal(session.questions.length, 2);
  assert.equal(session.questions[0].userAnswer, undefined);

  const wrongSession = quizSessionFromArtifact(quiz, 'wrong', olderOnly);
  assert.equal(wrongSession.questions.length, 1);
  assert.equal(wrongSession.questions[0].id, 'q2');
  assert.equal(quizSessionFromArtifact(quiz, 'wrong', attempts), null);
});

test('Wiederholen: neue Quiz- und Klausurversuche hängen am gespeicherten Material', () => {
  const { learning, quiz, mock } = buildLibrary();
  const attempt = {
    id: 'quiz-attempt-3',
    libraryId: quiz.id,
    mode: 'library-wrong',
    title: quiz.title,
    subjectId: 's-math',
    examId: null,
    sources: quiz.sources,
    questions: [
      {
        ...mcQuestion('q1'),
        userAnswer: 'Fläche',
        correct: false,
        earnedPoints: 0,
      },
    ],
    totalPoints: 1,
    earnedPoints: 0,
    createdAt: '2026-12-20T10:00:00Z',
    completedAt: '2026-12-20T10:01:00Z',
  };
  const next = normalizeLearning(applyQuizAttempt(learning, attempt, TODAY));
  const history = artifactQuizAttempts(next, quiz.id);
  assert.equal(history[0].id, 'quiz-attempt-3');
  assert.equal(history.length, 3);
  const wrongAgain = selectQuizQuestions(quiz, history, 'wrong');
  assert.deepEqual(wrongAgain.map((question) => question.id), ['q1']);
  assert.ok(next.missedQuestions.some((entry) => entry.prompt === mcQuestion('q1').prompt));

  const mockAttempt = {
    id: 'mock-attempt-2',
    libraryId: mock.id,
    title: mock.title,
    subjectId: 's-math',
    sources: mock.sources,
    tasks: [
      {
        ...mock.tasks[0],
        userAnswer: 'x',
        earnedPoints: 2,
        feedback: 'Teilweise.',
      },
    ],
    totalPoints: 5,
    earnedPoints: 2,
    durationMinutes: 45,
    timeUsedSeconds: 120,
    createdAt: '2026-12-20T11:00:00Z',
    completedAt: '2026-12-20T11:02:00Z',
  };
  const nextMock = normalizeLearning(applyMockAttempt(next, mockAttempt));
  const mockHistory = artifactMockAttempts(nextMock, mock.id);
  assert.equal(mockHistory.length, 2);
  assert.equal(mockHistory[0].id, 'mock-attempt-2');
  assert.equal(mockHistory[0].libraryId, mock.id);
  assert.equal(mockHistory[1].createdAt, '2026-12-17T10:00:00Z');
});

// ---------------------------------------------------------------------------
// Teilen
// ---------------------------------------------------------------------------

test('Teilen: Quiz und Kartenset reisen als Code oder Link mit, ohne Generieren', () => {
  const { learning, quiz, cards, mock, note } = buildLibrary();
  assert.equal(shareSupported('quiz'), true);
  assert.equal(shareSupported('cards'), true);
  assert.equal(shareSupported('note'), false);
  assert.equal(shareSupported('mock'), false);

  const quizCode = encodeShareCode(quiz);
  assert.equal(quizCode.ok, true);
  assert.match(quizCode.code, /^DCL1\.[A-Za-z0-9_-]+$/);
  const decodedQuiz = decodeShareCode(quizCode.code, { now: '2026-12-22T12:00:00.000Z' });
  assert.equal(decodedQuiz.ok, true);
  assert.notEqual(decodedQuiz.artifact.id, quiz.id);
  assert.equal(decodedQuiz.artifact.origin, 'shared');
  assert.equal(decodedQuiz.artifact.title, quiz.title);
  assert.equal(decodedQuiz.artifact.subjectName, 'Mathematik');
  assert.equal(decodedQuiz.artifact.topic, 'Ableitungen');
  assert.equal(decodedQuiz.artifact.createdAt, quiz.createdAt);
  assert.equal(decodedQuiz.artifact.questions.length, 2);
  assert.equal(decodedQuiz.artifact.questions[1].type, 'open');
  assert.equal(decodedQuiz.artifact.questions[1].answer, openQuestion('q2').answer);
  assert.equal(decodedQuiz.artifact.questions[0].correctIndex, 0);
  assert.equal(decodedQuiz.artifact.sources[0].title, 'Merkblatt Ableitungen');

  const link = buildShareLink('https://phil089669.github.io/daily/app/?foo=1#hash', quizCode.code);
  assert.match(link, /^https:\/\/phil089669\.github\.io\/daily\/app\/\?foo=1&material=DCL1\./);
  assert.equal(new URL(link).hash, '');
  const decodedLink = decodeShareCode(link);
  assert.equal(decodedLink.ok, true);
  assert.equal(decodedLink.artifact.questions.length, 2);
  const decodedQuery = decodeShareCode(`?material=${encodeURIComponent(quizCode.code)}`);
  assert.equal(decodedQuery.ok, true);

  const cardsCode = encodeShareCode(cards);
  assert.equal(cardsCode.ok, true);
  const decodedCards = decodeShareCode(cardsCode.code);
  assert.equal(decodedCards.ok, true);
  assert.equal(decodedCards.artifact.kind, 'cards');
  assert.equal(decodedCards.artifact.cards.length, 2);
  assert.equal(decodedCards.artifact.cards[1].front, 'Kettenregel?');
  assert.equal(decodedCards.artifact.cards[0].box, 1);
  assert.equal(decodedCards.artifact.origin, 'shared');

  assert.equal(encodeShareCode(mock).ok, false);
  assert.equal(encodeShareCode(note).ok, false);
});

test('Teilen: Übernehmen legt eine Kopie an und erkennt Dubletten', () => {
  const { learning, quiz } = buildLibrary();
  const decoded = decodeShareCode(encodeShareCode(quiz).code);
  assert.equal(decoded.ok, true);
  const existing = findDuplicateSharedArtifact(learning, decoded.artifact);
  assert.equal(existing.id, quiz.id);
  const base = { ...learning, library: [] };
  assert.equal(findDuplicateSharedArtifact(base, decoded.artifact), null);
  const next = addSharedArtifact(base, decoded.artifact);
  assert.equal(next.library.length, 1);
  const imported = next.library[0];
  assert.equal(imported.origin, 'shared');
  assert.notEqual(imported.id, quiz.id);
  assert.equal(imported.questions.length, 2);
  const again = decodeShareCode(encodeShareCode(quiz).code);
  assert.equal(findDuplicateSharedArtifact(next, again.artifact).id, imported.id);
  assert.equal(artifactFingerprint(quiz), artifactFingerprint(again.artifact));

  // Imported card sets get fresh ids, active cards and survive deleting the set
  // without touching an unrelated local card with the same old id.
  const raw = buildLibrary();
  const cardsDecoded = decodeShareCode(encodeShareCode(raw.cards).code);
  assert.equal(cardsDecoded.ok, true);
  const collisionId = raw.cards.cards[0].id;
  const withCollision = normalizeLearning({
    ...raw.learning,
    cards: [
      ...raw.learning.cards,
      { id: collisionId, front: 'Lokale Karte', back: 'Bleibt', subjectId: 's-math', libraryId: null },
    ],
  });
  const withCards = addSharedArtifact(withCollision, cardsDecoded.artifact);
  const setArtifact = withCards.library[0];
  assert.equal(setArtifact.kind, 'cards');
  const activeImported = withCards.cards.filter((card) => card.libraryId === setArtifact.id);
  assert.equal(activeImported.length, 2);
  assert.equal(activeImported.some((card) => card.id === collisionId), false);
  assert.ok(withCards.cards.some((card) => card.front === 'Lokale Karte'));
  const afterDelete = removeLibraryArtifact(withCards, setArtifact.id);
  assert.equal(afterDelete.cards.some((card) => card.libraryId === setArtifact.id), false);
  assert.ok(afterDelete.cards.some((card) => card.front === 'Lokale Karte'));
});

function encodeRawShare(value) {
  const json = typeof value === 'string' ? value : JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `DCL1.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

function validSharePayload() {
  return {
    v: 1,
    k: 'quiz',
    t: 'Geteiltes Quiz',
    s: 'Mathematik',
    tp: 'Ableitungen',
    src: [{ id: 'm1', title: 'Merkblatt', kind: 'material', code: 'M1' }],
    c: '2026-12-10T10:00:00.000Z',
    q: [
      {
        id: 'q1',
        type: 'mc',
        topic: 'Ableitungen',
        prompt: 'Was ist eine Ableitung?',
        options: ['Steigung', 'Fläche'],
        correctIndex: 0,
        answer: 'Steigung',
        explanation: '',
        sourceIds: ['m1'],
        sourceQuote: '',
        points: 1,
      },
    ],
  };
}

test('Teilen: fremde Codes werden nach Länge, Typen und Grenzen sicher abgelehnt', () => {
  const reject = (input) => {
    const result = decodeShareCode(input);
    assert.equal(result.ok, false);
    assert.equal(typeof result.error, 'string');
    assert.ok(result.error.length > 8);
  };
  const acceptRaw = (payload) => decodeShareCode(encodeRawShare(payload));

  assert.equal(acceptRaw(validSharePayload()).ok, true);

  // Längen und Grundtypen
  reject(null);
  reject(123);
  reject({});
  reject('');
  reject('   ');
  reject('DCL1.');
  reject('DCL1.abc');
  reject('DCL1.!!!!!!!!!!!!!!!!');
  reject(`DCL1.${'A'.repeat(SHARE_MAX_CODE_CHARS)}`);
  reject('X'.repeat(SHARE_MAX_INPUT_CHARS + 1));
  reject(`https://example.com/?material=${'A'.repeat(SHARE_MAX_CODE_CHARS + 10)}`);
  reject('TAGESKLAR-SYNC-1.abc');
  reject('DCL2.' + encodeRawShare(validSharePayload()).slice(5));
  reject('DCL1.' + 'A'.repeat(200000));

  // Ungültiges UTF-8 / JSON / Prototypenschmuggel
  reject(`DCL1.${Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url')}`);
  reject(`DCL1.${Buffer.from('{kaputt').toString('base64url')}`);
  reject(
    `DCL1.${Buffer.from('{"v":1,"k":"quiz","__proto__":{"polluted":true}}').toString('base64url')}`,
  );
  reject(encodeRawShare('{"__proto__":{"x":1}}'));
  const secret = validSharePayload();
  secret.t = `AIza${'A'.repeat(35)}`;
  reject(encodeRawShare(secret));

  // Falsche Version, Art, Typen und zusätzliche Schlüssel
  for (const mutate of [
    (p) => { p.v = 2; },
    (p) => { p.v = '1'; },
    (p) => { p.k = 'note'; },
    (p) => { p.k = 'mock'; },
    (p) => { p.t = 42; },
    (p) => { p.t = ''; },
    (p) => { p.t = 'x'.repeat(300); },
    (p) => { p.s = 5; },
    (p) => { p.s = 'x'.repeat(200); },
    (p) => { p.tp = []; },
    (p) => { p.c = 123; },
    (p) => { p.c = ''; },
    (p) => { p.c = 'not-a-date'; },
    (p) => { p.c = '2026-13-40T99:99:99Z'; },
    (p) => { p.src = 'keine Liste'; },
    (p) => { p.src = Array.from({ length: 9 }, () => ({ id: 'm', title: 'M', kind: 'material', code: 'M1' })); },
    (p) => { p.src = [{ id: 'm', title: 'M', kind: 'video', code: 'M1' }]; },
    (p) => { p.src = [{ id: 1, title: 'M', kind: 'material', code: 'M1' }]; },
    (p) => { p.src = [{ id: 'm', title: 'M', kind: 'material', code: 'M1', extra: true }]; },
    (p) => { p.extra = true; },
    (p) => { delete p.q; },
    (p) => { p.q = 'keine Liste'; },
    (p) => { p.q = []; },
    (p) => { p.q = Array.from({ length: SHARE_MAX_QUESTIONS + 1 }, (_, i) => ({ ...validSharePayload().q[0], id: `q${i}` })); },
    (p) => { delete p.q[0].prompt; },
    (p) => { p.q[0].prompt = 12; },
    (p) => { p.q[0].prompt = 'x'.repeat(700); },
    (p) => { p.q[0].type = 'essay'; },
    (p) => { p.q[0].options = 'A,B'; },
    (p) => { p.q[0].options = ['A']; },
    (p) => { p.q[0].options = ['A', 'B', 'C', 'D', 'E', 'F', 'G']; },
    (p) => { p.q[0].options = [1, 2]; },
    (p) => { p.q[0].correctIndex = 9; },
    (p) => { p.q[0].correctIndex = '0'; },
    (p) => { p.q[0].points = '1'; },
    (p) => { p.q[0].points = 50; },
    (p) => { p.q[0].sourceIds = 'm1'; },
    (p) => { p.q[0].sourceIds = Array.from({ length: 9 }, () => 'm1'); },
    (p) => { p.q[0].sourceIds = [5]; },
    (p) => { p.q[0].answer = 7; },
    (p) => { p.q[0].explanation = 'x'.repeat(700); },
    (p) => { p.q[0].sourceQuote = 'x'.repeat(400); },
    (p) => { p.q.push({ ...validSharePayload().q[0] }); },
    (p) => { p.q[0].extra = 'x'; },
    (p) => {
      p.q = [{
        id: 'open1', type: 'open', topic: 'T', prompt: 'Erkläre.', options: [],
        correctIndex: -1, answer: '', explanation: '', sourceIds: [], sourceQuote: '', points: 2,
      }];
    },
  ]) {
    const payload = validSharePayload();
    mutate(payload);
    reject(encodeRawShare(payload));
  }

  // Karten: Grenzen und Typen
  const cardsPayload = {
    v: 1,
    k: 'cards',
    t: 'Kartenset',
    s: '',
    tp: '',
    src: [],
    c: '2026-12-10T10:00:00.000Z',
    cards: [{ id: 'c1', front: 'Frage', back: 'Antwort' }],
  };
  assert.equal(acceptRaw(cardsPayload).ok, true);
  for (const mutate of [
    (p) => { p.cards = []; },
    (p) => { p.cards = Array.from({ length: SHARE_MAX_CARDS + 1 }, (_, i) => ({ id: `c${i}`, front: 'F', back: 'B' })); },
    (p) => { p.cards[0].front = ''; },
    (p) => { p.cards[0].front = 'x'.repeat(301); },
    (p) => { p.cards[0].back = 'x'.repeat(801); },
    (p) => { p.cards[0].front = 4; },
    (p) => { p.cards[0].id = 4; },
    (p) => { p.cards[0].extra = true; },
    (p) => { p.cards.push({ id: 'c1', front: 'F', back: 'B' }); },
    (p) => { p.q = []; },
  ]) {
    const payload = JSON.parse(JSON.stringify(cardsPayload));
    mutate(payload);
    reject(encodeRawShare(payload));
  }
  reject(encodeRawShare({ ...cardsPayload, k: 'quiz' }));
  reject(encodeRawShare({ ...validSharePayload(), k: 'cards', cards: cardsPayload.cards }));
});

// ---------------------------------------------------------------------------
// Umbenennen, Löschen, Aufräumen
// ---------------------------------------------------------------------------

test('Meine Materialien: Umbenennen aktualisiert Lernzettel und Verlauf', () => {
  const { learning, quiz, note } = buildLibrary();
  const renamed = normalizeLearning(renameLibraryArtifact(learning, quiz.id, '  Neues Quiz  '));
  const renamedQuiz = renamed.library.find((entry) => entry.id === quiz.id);
  assert.equal(renamedQuiz.title, 'Neues Quiz');
  assert.ok(renamed.quizzes.every((attempt) => attempt.title === 'Neues Quiz'));

  const renamedNote = normalizeLearning(renameLibraryArtifact(renamed, note.id, 'Neuer Titel'));
  assert.equal(renamedNote.notes[0].title, 'Neuer Titel');
  assert.equal(renamedNote.library.find((entry) => entry.id === note.id).title, 'Neuer Titel');
  assert.equal(renameLibraryArtifact(renamed, quiz.id, '   ').library.find((entry) => entry.id === quiz.id).title, 'Neues Quiz');
});

test('Meine Materialien: Löschen entfernt Material, Verlauf, falsche Fragen, Karten und Lernzettel', () => {
  const { learning, quiz, cards, mock, note } = buildLibrary();
  const withWrong = normalizeLearning(
    applyQuizAttempt(
      learning,
      {
        id: 'quiz-attempt-wrong',
        libraryId: quiz.id,
        mode: 'library-same',
        title: quiz.title,
        subjectId: 's-math',
        sources: quiz.sources,
        questions: [{ ...mcQuestion('q1'), userAnswer: 'Fläche', correct: false }],
        createdAt: '2026-12-21T10:00:00Z',
        completedAt: '2026-12-21T10:05:00Z',
      },
      TODAY,
    ),
  );
  assert.ok(withWrong.missedQuestions.length > 0);
  const withoutQuiz = removeLibraryArtifact(withWrong, quiz.id);
  assert.equal(withoutQuiz.library.some((entry) => entry.id === quiz.id), false);
  assert.equal(withoutQuiz.quizzes.length, 0);
  assert.equal(withoutQuiz.missedQuestions.length, 0);

  const withoutMock = removeLibraryArtifact(withoutQuiz, mock.id);
  assert.equal(withoutMock.mockAttempts.length, 0);

  // A local card with the same id as a shared card and a card linked to the set.
  const collisionId = cards.cards[0].id;
  const preparedCards = normalizeLearning({
    ...withoutMock,
    cards: [
      ...withoutMock.cards,
      { id: collisionId, front: 'Lokale Karte', back: 'Bleibt', subjectId: 's-math', libraryId: null },
      { id: 'active-linked', front: 'Aktiv', back: 'Weg', subjectId: 's-math', libraryId: cards.id },
    ],
  });
  const withoutCards = removeLibraryArtifact(preparedCards, cards.id);
  assert.equal(withoutCards.library.some((entry) => entry.id === cards.id), false);
  assert.equal(withoutCards.cards.some((card) => card.id === 'active-linked'), false);
  assert.ok(withoutCards.cards.some((card) => card.front === 'Lokale Karte'));
  assert.ok(withoutCards.cards.some((card) => card.id === 'card-1'));

  const withoutNote = removeLibraryArtifact(withoutCards, note.id);
  assert.equal(withoutNote.notes.length, 0);
  assert.equal(withoutNote.library.length, 0);
  // Unrelated cards stay; cards linked to the note keep only their content.
  assert.equal(withoutNote.cards.length, 2);
  assert.ok(withoutNote.cards.every((card) => card.noteId === null));
  assert.equal(removeLibraryArtifact(withoutNote, 'missing').library.length, 0);
});

test('Aufräumen: Vorschau zeigt nur alte Sachen mit Datum und Größe', () => {
  const raw = baseRaw();
  const oldQuiz = createQuizArtifact({
    title: 'Altes Quiz',
    subjectId: 's-math',
    subjectName: 'Mathematik',
    topic: 'Ableitungen',
    questions: [mcQuestion('old-q')],
    createdAt: '2026-10-01T10:00:00.000Z',
  });
  const oldCards = createCardsArtifact({
    title: 'Altes Kartenset',
    subjectId: 's-math',
    topic: 'Ableitungen',
    cards: [{ id: 'old-card', front: 'Alt', back: 'Karte' }],
    createdAt: '2026-11-01T10:00:00.000Z',
  });
  const recentMock = createMockArtifact({
    title: 'Neue Probeklausur',
    subjectId: 's-math',
    topic: 'Ableitungen',
    tasks: [{ id: 'T1', topic: 'Ableitungen', prompt: 'Neu', points: 5, answer: 'A' }],
    createdAt: '2026-12-20T10:00:00.000Z',
  });
  const learning = normalizeLearning({
    ...raw,
    library: [oldQuiz, oldCards, recentMock],
  });
  const preview = cleanupPreview(learning, { olderThanDays: 30, now: NOW });
  assert.equal(preview.days, 30);
  assert.equal(preview.count, 2);
  assert.deepEqual(preview.items.map((artifact) => artifact.title), ['Altes Quiz', 'Altes Kartenset']);
  assert.ok(preview.bytes > 0);
  assert.ok(preview.bytes < libraryStorageSummary(learning).totalBytes);

  const sevenDays = cleanupPreview(learning, { olderThanDays: 7, now: NOW });
  assert.equal(sevenDays.count, 2);
  const previewAgain = cleanupPreview(learning, { olderThanDays: 365, now: NOW });
  assert.equal(previewAgain.count, 0);
  assert.equal(previewAgain.bytes, 0);

  const beforeBytes = libraryStorageSummary(learning).totalBytes;
  const cleaned = removeLibraryArtifacts(learning, preview.items.map((artifact) => artifact.id));
  assert.equal(cleaned.library.length, 1);
  assert.equal(cleaned.library[0].title, 'Neue Probeklausur');
  assert.equal(cleanupPreview(cleaned, { olderThanDays: 30, now: NOW }).count, 0);
  assert.equal(beforeBytes - libraryStorageSummary(cleaned).totalBytes, preview.bytes);
});

// ---------------------------------------------------------------------------
// Navigation für "Meine Materialien"
// ---------------------------------------------------------------------------

test('Navigation: Meine Materialien ist in jedem öffentlichen Lernmodul erreichbar', () => {
  assert.deepEqual(resolveNavigation(['learn'], 'learn', 'library'), {
    view: 'learn',
    tab: 'library',
  });
  assert.deepEqual(resolveNavigation(['cards'], 'learn', 'library'), {
    view: 'cards',
    tab: 'library',
  });
  assert.deepEqual(resolveNavigation(['quiz'], 'quiz', 'library'), {
    view: 'quiz',
    tab: 'library',
  });
  assert.deepEqual(resolveNavigation(['trainer'], 'learn', 'library'), {
    view: 'trainer',
    tab: 'library',
  });
  assert.equal(resolveNavigation(['today'], 'learn', 'library'), null);
});
