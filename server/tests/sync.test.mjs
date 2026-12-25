import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../../src/data/sampleData.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  SYNC_MAX_CHARS,
  SYNC_PREFIX,
  SYNC_PREFIX_Z,
  SYNC_QR_MAX_CHARS,
  SYNC_VERSION,
  buildSyncCode,
  compareSyncStamps,
  decodeSyncText,
  encodeSyncPayload,
  formatSyncRelation,
  hasSyncableData,
  latestDataStamp,
  mergeSyncState,
  previewSyncCode,
  summarizeMerge,
  syncCounts,
} from '../../src/lib/deviceSync.js';
import {
  createQrMatrix,
  qrByteCapacityForVersion,
  qrSvgMarkup,
  qrSvgPath,
} from '../../src/lib/qr.js';
import {
  BACKUP_REMINDER_DAYS,
  BACKUP_STATUS_KEY,
  backupStatusInfo,
  hasBackupWorthyData,
  loadBackupStatus,
  markBackupDone,
  markRestoreDone,
} from '../../src/lib/backupStatus.js';

class MemoryStorage {
  constructor(initial = {}) {
    this.map = new Map(Object.entries(initial));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

function pseudoRandom(seed, length) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_';
  let state = seed >>> 0;
  let out = '';
  for (let i = 0; i < length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out += chars[state % chars.length];
  }
  return out;
}

function seedFullState() {
  const state = createEmptyState(new Date('2026-12-20T09:00:00.000Z'));
  state.meta.ownerName = 'Phil';
  state.events.push({
    id: 'event-local',
    title: 'Nur lokal',
    date: '2026-12-23',
    start: '10:00',
    end: '11:00',
  });
  state.projects.push({ id: 'project-local', title: 'Nur lokal' });
  state.trading.trades.push({ id: 'trade-local', symbol: 'ES' });
  state.tasks.push(
    {
      id: 't1',
      title: 'Mathe üben',
      subject: 'Mathematik',
      projectId: null,
      dueDate: '2026-12-23',
      priority: 'high',
      repeat: 'none',
      done: false,
      completedAt: null,
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T09:00:00.000Z',
      source: 'local',
      externalId: null,
    },
    {
      id: 't2',
      title: 'Deutsch lernen',
      subject: 'Deutsch',
      projectId: null,
      dueDate: '2026-12-24',
      priority: 'normal',
      repeat: 'daily',
      done: true,
      completedAt: '2026-12-22T07:00:00.000Z',
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-22T07:00:00.000Z',
      source: 'local',
      externalId: null,
    },
  );
  const raw = {
    subjects: [
      {
        id: 's1',
        name: 'Mathematik',
        color: 'blue',
        icon: 'calculator',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
    ],
    exams: [
      {
        id: 'e1',
        title: 'Mathe-Arbeit',
        subjectId: 's1',
        date: '2026-12-25',
        type: 'klassenarbeit',
        note: 'Kapitel 1',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
    ],
    materials: [
      {
        id: 'm-text',
        title: 'Merkblatt Text',
        subjectId: 's1',
        kind: 'text',
        text: 'Satz des Pythagoras: a² + b² = c².',
        textOrigin: 'manual',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
      {
        id: 'm-photo',
        title: 'Foto Tafel',
        subjectId: 's1',
        kind: 'image',
        text: '',
        fileId: `${'a'.repeat(24)}.jpg`,
        fileName: 'tafel.jpg',
        mime: 'image/jpeg',
        size: 1234,
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-22T09:00:00.000Z',
      },
      {
        id: 'm-pdf',
        title: 'PDF Skript',
        subjectId: 's1',
        kind: 'pdf',
        text: '',
        fileId: `${'b'.repeat(24)}.pdf`,
        fileName: 'skript.pdf',
        mime: 'application/pdf',
        size: 4321,
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-22T09:00:00.000Z',
      },
    ],
    notes: [
      {
        id: 'n1',
        title: 'Lernzettel Mathe',
        subjectId: 's1',
        origin: 'manual',
        sourceMaterials: [{ id: 'm-text', title: 'Merkblatt Text', kind: 'text', code: 'M1' }],
        sections: [
          {
            heading: 'Grundlagen',
            points: [{ text: 'a² + b² = c²', sourceIds: ['m-text'], supplement: false }],
          },
        ],
        definitions: [],
        questions: [],
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T11:00:00.000Z',
      },
    ],
    cards: [
      {
        id: 'c1',
        front: 'Was besagt Pythagoras?',
        back: 'a² + b² = c²',
        subjectId: 's1',
        box: 2,
        dueDate: '2026-12-23',
        reps: 3,
        lapses: 1,
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T12:00:00.000Z',
      },
    ],
    quizzes: [
      {
        id: 'q1',
        title: 'Quiz Mathe',
        subjectId: 's1',
        questions: [
          {
            id: 'qq1',
            type: 'mc',
            prompt: 'Wie heißt der Satz?',
            options: ['Pythagoras', 'Newton'],
            correctIndex: 0,
            points: 2,
            correct: true,
            earnedPoints: 2,
          },
        ],
        createdAt: '2026-12-21T13:00:00.000Z',
        completedAt: '2026-12-21T13:00:00.000Z',
      },
    ],
    mockAttempts: [
      {
        id: 'ma1',
        title: 'Probeklausur Mathe',
        subjectId: 's1',
        tasks: [
          {
            id: 'T1',
            topic: 'Pythagoras',
            prompt: 'Berechne c.',
            points: 4,
            answer: 'c = 5',
            userAnswer: '5',
            earnedPoints: 3,
            feedback: 'Fast richtig.',
          },
        ],
        durationMinutes: 30,
        timeUsedSeconds: 120,
        createdAt: '2026-12-21T14:00:00.000Z',
        completedAt: '2026-12-21T14:00:00.000Z',
      },
    ],
    plans: [
      {
        id: 'p1',
        examDate: '2026-12-25',
        subjectId: 's1',
        topics: ['Pythagoras'],
        entries: [{ id: 'pe1', date: '2026-12-24', kind: 'learn', topic: 'Pythagoras' }],
        createdAt: '2026-12-21T15:00:00.000Z',
        updatedAt: '2026-12-21T15:00:00.000Z',
      },
    ],
    sessions: [
      {
        id: 'se1',
        subjectId: 's1',
        focusSeconds: 600,
        breakSeconds: 60,
        startedAt: '2026-12-21T16:00:00.000Z',
        endedAt: '2026-12-21T16:11:00.000Z',
        day: '2026-12-21',
      },
    ],
    reviews: [
      {
        id: 'rv1',
        cardId: 'c1',
        subjectId: 's1',
        rating: 'good',
        at: '2026-12-21T17:00:00.000Z',
        day: '2026-12-21',
      },
    ],
    trainerTopics: [
      {
        id: 'tt1',
        subjectId: 's1',
        title: 'Satz des Pythagoras',
        source: 'manual',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T18:00:00.000Z',
      },
    ],
    trainerAttempts: [
      {
        id: 'ta1',
        runId: 'ta1',
        subjectId: 's1',
        mode: 'single',
        title: 'Pythagoras',
        topic: 'Satz des Pythagoras',
        prompt: 'Berechne die Hypotenuse.',
        points: 8,
        answer: 'c = 5 cm',
        explanation: 'a² + b² = c²',
        userAnswer: '5 cm',
        earnedPoints: 6,
        feedback: 'Guter Ansatz.',
        missing: 'Einheit fehlt.',
        repeat: 'Pythagoras wiederholen.',
        durationMinutes: 10,
        timeUsedSeconds: 200,
        createdAt: '2026-12-21T19:00:00.000Z',
        completedAt: '2026-12-21T19:03:20.000Z',
      },
    ],
    trainerReviews: [
      {
        id: 'tr1',
        subjectId: 's1',
        topic: 'Satz des Pythagoras',
        step: 1,
        nextDueDate: '2026-12-23',
        lastPct: 75,
        lastAttemptAt: '2026-12-21T19:03:20.000Z',
        updatedAt: '2026-12-21T19:03:20.000Z',
      },
    ],
  };
  state.learning = normalizeLearning(raw);
  return state;
}

test('device sync: full code carries all listed data, never photos or PDFs', async () => {
  const state = seedFullState();
  const now = new Date('2026-12-22T10:00:00.000Z');
  const result = await buildSyncCode(state, { mode: 'full', now });
  assert.equal(result.ok, true);
  assert.equal(result.tooLarge, false);
  assert.equal(result.mode, 'full');
  assert.match(result.text, /^TAGESKLAR-SYNC-1Z?\./);
  assert.ok(result.chars <= SYNC_MAX_CHARS);
  assert.equal(result.qrAvailable, result.chars <= SYNC_QR_MAX_CHARS);
  assert.equal(result.qrAvailable, true);
  assert.equal(result.limit, SYNC_MAX_CHARS);
  assert.equal(result.updatedAt, '2026-12-22T07:00:00.000Z');
  assert.equal(latestDataStamp(state), '2026-12-22T07:00:00.000Z');
  assert.equal(hasSyncableData(state), true);

  const bundle = await decodeSyncText(result.text);
  assert.equal(bundle.version, SYNC_VERSION);
  assert.equal(bundle.scope, 'full');
  assert.equal(bundle.updatedAt, '2026-12-22T07:00:00.000Z');
  assert.equal(bundle.exportedAt, now.toISOString());
  assert.deepEqual(bundle.counts, {
    tasks: 2,
    subjects: 1,
    cards: 1,
    exams: 1,
    trainerTopics: 1,
    trainerAttempts: 1,
    trainerReviews: 1,
    notes: 1,
    materials: 1,
    quizzes: 1,
    missedQuestions: 0,
    mockAttempts: 1,
    plans: 1,
    sessions: 1,
    reviews: 1,
  });
  assert.equal(bundle.data.tasks.length, 2);
  assert.equal(bundle.data.learning.cards[0].front, 'Was besagt Pythagoras?');
  assert.equal(bundle.data.learning.trainerAttempts[0].missing, 'Einheit fehlt.');
  assert.equal(bundle.data.learning.trainerReviews[0].step, 1);
  assert.equal(bundle.data.learning.materials.length, 1);
  assert.equal(bundle.data.learning.materials[0].id, 'm-text');
  assert.equal(bundle.data.learning.materials[0].fileId, null);
  const serialized = JSON.stringify(bundle);
  assert.equal(serialized.includes('Foto Tafel'), false);
  assert.equal(serialized.includes('PDF Skript'), false);
  assert.equal(serialized.includes('tafel.jpg'), false);
  assert.equal(serialized.includes('event-local'), false);
  assert.equal(serialized.includes('project-local'), false);
  assert.equal(serialized.includes('trade-local'), false);
  assert.equal(serialized.includes('Phil'), false);

  // Plain Base64 variant (without deflate) decodes to the same content.
  const plain = await buildSyncCode(state, {
    mode: 'full',
    now,
    preferCompress: false,
  });
  assert.ok(plain.text.startsWith(SYNC_PREFIX));
  assert.equal(plain.text.startsWith(SYNC_PREFIX_Z), false);
  const plainBundle = await decodeSyncText(plain.text);
  assert.deepEqual(plainBundle.counts, bundle.counts);
  assert.equal(plainBundle.data.tasks[0].title, 'Mathe üben');

  // Copied text with line breaks still works.
  const wrapped = `${result.text.slice(0, 40)}\n${result.text.slice(40)}`;
  assert.equal((await decodeSyncText(wrapped)).counts.cards, 1);
});

test('device sync: empty state has no data; QR flag appears for small codes', async () => {
  const empty = createEmptyState(new Date('2026-12-22T10:00:00.000Z'));
  assert.equal(hasSyncableData(empty), false);
  const small = createEmptyState(new Date('2026-12-22T10:00:00.000Z'));
  small.tasks.push({
    id: 't1',
    title: 'Kurz',
    dueDate: '2026-12-23',
    priority: 'normal',
    repeat: 'none',
    done: false,
    createdAt: '2026-12-22T09:00:00.000Z',
    updatedAt: '2026-12-22T09:00:00.000Z',
  });
  const result = await buildSyncCode(small, {
    mode: 'full',
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  assert.equal(result.ok, true);
  assert.equal(result.qrAvailable, true);
  assert.ok(result.chars <= SYNC_QR_MAX_CHARS);
  const matrix = createQrMatrix(result.text);
  assert.ok(matrix.version >= 1 && matrix.version <= 40);
  assert.equal(matrix.size, matrix.version * 4 + 17);
});

test('device sync: merge adds missing data, keeps local newer copies and creates no duplicates', async () => {
  const deviceA = seedFullState();
  const deviceB = createEmptyState(new Date('2026-12-19T09:00:00.000Z'));
  deviceB.meta.ownerName = 'Phil PC';
  deviceB.events.push({ id: 'event-b', title: 'Termin B', date: '2026-12-24' });
  deviceB.projects.push({ id: 'project-b', title: 'Projekt B' });
  deviceB.tasks.push({
    id: 'tb1',
    title: 'Lokale Aufgabe',
    subject: '',
    projectId: null,
    dueDate: '2026-12-26',
    priority: 'normal',
    repeat: 'none',
    done: false,
    completedAt: null,
    createdAt: '2026-12-22T08:00:00.000Z',
    updatedAt: '2026-12-22T09:00:00.000Z',
    source: 'local',
    externalId: null,
  });
  deviceB.learning = normalizeLearning({
    subjects: [
      {
        id: 's1',
        name: 'Mathe lokal',
        color: 'blue',
        icon: 'calculator',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T20:00:00.000Z',
      },
    ],
    cards: [
      {
        id: 'c1',
        front: 'Lokale Karte',
        back: 'Lokale Antwort',
        subjectId: 's1',
        box: 4,
        dueDate: '2026-12-28',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T21:00:00.000Z',
      },
    ],
    trainerTopics: [
      {
        id: 'tt-local',
        subjectId: 's1',
        title: 'Satz des Pythagoras',
        source: 'manual',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-21T21:30:00.000Z',
      },
    ],
    trainerReviews: [
      {
        id: 'tr-local',
        subjectId: 's1',
        topic: 'Satz des Pythagoras',
        step: 2,
        nextDueDate: '2026-12-24',
        lastPct: 80,
        lastAttemptAt: '2026-12-21T21:00:00.000Z',
        updatedAt: '2026-12-21T21:00:00.000Z',
      },
    ],
  });

  const codeA = await buildSyncCode(deviceA, {
    mode: 'full',
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  const preview = await previewSyncCode(codeA.text, deviceB, {
    now: new Date('2026-12-22T10:01:00.000Z'),
  });
  assert.equal(preview.comparison.relation, 'older');
  assert.equal(preview.comparison.incomingStamp, '2026-12-22T07:00:00.000Z');
  assert.equal(preview.comparison.localStamp, '2026-12-22T09:00:00.000Z');
  assert.equal(formatSyncRelation(preview.comparison), 'Der Code ist älter als der Stand auf diesem Gerät.');
  assert.equal(preview.summary.added.tasks, 2);
  assert.equal(preview.summary.added.subjects, 0);
  assert.equal(preview.summary.updated.subjects, 0);
  assert.equal(preview.summary.updated.cards, 0);
  assert.equal(preview.summary.added.trainerAttempts, 1);
  assert.equal(preview.summary.added.trainerReviews, 0);
  assert.equal(preview.summary.updated.trainerTopics, 0);

  const merged = mergeSyncState(deviceB, preview.bundle, {
    now: new Date('2026-12-22T10:01:00.000Z'),
  });
  const next = merged.state;
  assert.deepEqual(
    next.tasks.map((task) => task.id),
    ['tb1', 't1', 't2'],
  );
  assert.equal(next.learning.subjects.length, 1);
  assert.equal(next.learning.subjects[0].name, 'Mathe lokal');
  assert.equal(next.learning.cards.length, 1);
  assert.equal(next.learning.cards[0].box, 4);
  assert.equal(next.learning.cards[0].front, 'Lokale Karte');
  // Local newer topic/review win by semantic key; no duplicate topics appear.
  assert.equal(next.learning.trainerTopics.length, 1);
  assert.equal(next.learning.trainerTopics[0].id, 'tt-local');
  assert.equal(next.learning.trainerReviews.length, 1);
  assert.equal(next.learning.trainerReviews[0].step, 2);
  assert.equal(next.learning.materials.length, 1);
  assert.equal(next.learning.materials[0].id, 'm-text');
  assert.equal(next.learning.notes.length, 1);
  assert.equal(next.learning.trainerAttempts.length, 1);
  assert.equal(next.events[0].id, 'event-b');
  assert.equal(next.projects[0].id, 'project-b');
  assert.equal(next.meta.ownerName, 'Phil PC');
  assert.equal(next.sync.lastSyncedAt, '2026-12-22T10:01:00.000Z');
  assert.equal(next.sync.revision, 1);
  assert.match(summarizeMerge(merged.summary), /Neu: 2 Aufgaben, 1 Prüfung/);
  assert.match(summarizeMerge(merged.summary), /Vorhandene Einträge/);

  // Importing the same code again changes nothing and stays duplicate-free.
  const again = mergeSyncState(next, preview.bundle, {
    now: new Date('2026-12-22T10:02:00.000Z'),
  });
  assert.equal(again.summary.addedTotal, 0);
  assert.equal(again.summary.updatedTotal, 0);
  assert.deepEqual(
    again.state.tasks.map((task) => task.id),
    ['tb1', 't1', 't2'],
  );
  assert.equal(again.state.learning.cards.length, 1);
  assert.equal(again.state.learning.trainerTopics.length, 1);
  assert.equal(again.state.learning.trainerReviews.length, 1);
  assert.match(summarizeMerge(again.summary), /Nichts Neues/);
});

test('device sync: newer incoming records and codes win, older copies do not overwrite', async () => {
  const deviceA = seedFullState();
  deviceA.learning.cards[0] = {
    ...deviceA.learning.cards[0],
    box: 4,
    front: 'Neuere Karte',
    updatedAt: '2026-12-22T08:00:00.000Z',
  };
  deviceA.learning.trainerTopics[0] = {
    ...deviceA.learning.trainerTopics[0],
    title: 'Pythagoras neu',
    updatedAt: '2026-12-22T08:00:00.000Z',
  };
  const deviceB = createEmptyState(new Date('2026-12-19T09:00:00.000Z'));
  deviceB.learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathe', updatedAt: '2026-12-20T09:00:00.000Z' }],
    cards: [
      {
        id: 'c1',
        front: 'Alte Karte',
        back: 'Alt',
        subjectId: 's1',
        box: 1,
        dueDate: '2026-12-21',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
      {
        id: 'c-only-b',
        front: 'Nur B',
        back: 'B',
        subjectId: 's1',
        box: 1,
        dueDate: '2026-12-21',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
    ],
    trainerTopics: [
      {
        id: 'tt-old',
        subjectId: 's1',
        title: 'Pythagoras neu',
        source: 'manual',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
      {
        id: 'tt-old-2',
        subjectId: 's1',
        title: 'Satz des Pythagoras',
        source: 'manual',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
    ],
    trainerReviews: [
      {
        id: 'tr-old',
        subjectId: 's1',
        topic: 'Satz des Pythagoras',
        step: 1,
        nextDueDate: '2026-12-23',
        updatedAt: '2026-12-20T09:00:00.000Z',
      },
    ],
  });
  const codeA = await buildSyncCode(deviceA, {
    mode: 'full',
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  const preview = await previewSyncCode(codeA.text, deviceB);
  assert.equal(preview.comparison.relation, 'newer');
  assert.equal(formatSyncRelation(preview.comparison), 'Der Code ist neuer als der Stand auf diesem Gerät.');
  const merged = mergeSyncState(deviceB, preview.bundle).state;
  const card = merged.learning.cards.find((entry) => entry.id === 'c1');
  assert.equal(card.front, 'Neuere Karte');
  assert.equal(card.box, 4);
  assert.ok(merged.learning.cards.some((entry) => entry.id === 'c-only-b'));
  // The old topic has the same title as the incoming newer one and is replaced, not duplicated.
  const sameTitle = merged.learning.trainerTopics.filter(
    (entry) => entry.title.toLowerCase() === 'pythagoras neu',
  );
  assert.equal(sameTitle.length, 1);
  assert.equal(sameTitle[0].id, 'tt1');
  assert.equal(formatSyncRelation(compareSyncStamps(codeA.updatedAt, deviceA)), 'Der Code ist genauso alt wie der Stand auf diesem Gerät.');
  assert.equal(compareSyncStamps('', deviceB).relation, 'unknown');
});

test('device sync: limit is named and "Nur Wichtiges" trims to the important data', async () => {
  const state = seedFullState();
  const attempts = [];
  for (let i = 0; i < 45; i += 1) {
    const stamp = `2026-12-21T${String(10 + (i % 12)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00.000Z`;
    attempts.push({
      id: `ta-${String(i).padStart(2, '0')}`,
      runId: `ta-${String(i).padStart(2, '0')}`,
      subjectId: 's1',
      mode: 'single',
      title: `Aufgabe ${i}`,
      topic: 'Satz des Pythagoras',
      prompt: pseudoRandom(1000 + i, 1500),
      points: 8,
      answer: pseudoRandom(2000 + i, 2400),
      explanation: pseudoRandom(3000 + i, 500),
      userAnswer: pseudoRandom(4000 + i, 1900),
      earnedPoints: 5,
      feedback: pseudoRandom(5000 + i, 300),
      missing: pseudoRandom(6000 + i, 280),
      repeat: pseudoRandom(7000 + i, 280),
      durationMinutes: 10,
      timeUsedSeconds: 300,
      createdAt: stamp,
      completedAt: stamp,
    });
  }
  attempts.push({
    id: 'ta-newest',
    runId: 'ta-newest',
    subjectId: 's1',
    mode: 'single',
    title: 'Neueste Aufgabe',
    topic: 'Satz des Pythagoras',
    prompt: 'Neueste Aufgabe?',
    points: 5,
    answer: 'Antwort',
    userAnswer: 'Meine Antwort',
    earnedPoints: 4,
    durationMinutes: 5,
    timeUsedSeconds: 60,
    createdAt: '2026-12-22T08:00:00.000Z',
    completedAt: '2026-12-22T08:01:00.000Z',
  });
  state.learning.trainerAttempts = normalizeLearning({ ...state.learning, trainerAttempts: attempts })
    .trainerAttempts;
  state.learning.notes[0] = {
    ...state.learning.notes[0],
    sections: [
      {
        heading: 'Groß',
        points: Array.from({ length: 4 }, (_, index) => ({
          text: pseudoRandom(9000, 780),
          sourceIds: [],
          supplement: true,
        })),
      },
    ],
  };

  const now = new Date('2026-12-22T10:00:00.000Z');
  const full = await buildSyncCode(state, { mode: 'full', now });
  assert.equal(full.ok, false);
  assert.equal(full.tooLarge, true);
  assert.equal(full.text, '');
  assert.match(full.message, /Grenze/);
  assert.ok(full.chars > SYNC_MAX_CHARS);

  const important = await buildSyncCode(state, { mode: 'important', now });
  assert.equal(important.ok, true);
  assert.equal(important.tooLarge, false);
  assert.ok(important.chars <= SYNC_MAX_CHARS);
  assert.equal(important.mode, 'important');
  assert.equal(important.qrAvailable, false);
  assert.ok(important.omittedTrainerAttempts > 0);
  assert.ok(important.omitted.includes('Lernzettel'));
  assert.equal(important.counts.tasks, 2);
  assert.equal(important.counts.subjects, 1);
  assert.equal(important.counts.exams, 1);
  assert.equal(important.counts.cards, 1);
  assert.equal(important.counts.trainerTopics, 1);
  assert.equal(important.counts.trainerReviews, 1);
  assert.equal(important.counts.notes, 0);
  assert.equal(important.counts.materials, 0);
  assert.ok(important.counts.trainerAttempts > 0);
  assert.ok(important.counts.trainerAttempts < 46);

  const bundle = await decodeSyncText(important.text);
  assert.equal(bundle.scope, 'important');
  assert.equal(bundle.counts.tasks, 2);
  assert.equal(bundle.counts.notes, 0);
  assert.ok(bundle.data.learning.trainerAttempts.some((entry) => entry.id === 'ta-newest'));
  assert.equal(bundle.data.learning.trainerAttempts.some((entry) => entry.id === 'ta-00'), false);
});

test('device sync: even the important scope reports the limit when it cannot fit', async () => {
  const state = createEmptyState(new Date('2026-12-22T09:00:00.000Z'));
  state.learning = normalizeLearning({
    subjects: [{ id: 's1', name: 'Mathematik', updatedAt: '2026-12-22T09:00:00.000Z' }],
  });
  for (let i = 0; i < 900; i += 1) {
    state.tasks.push({
      id: `task-${String(i).padStart(4, '0')}`,
      title: pseudoRandom(30000 + i, 200),
      subject: 'Mathematik',
      projectId: null,
      dueDate: '2026-12-23',
      priority: 'normal',
      repeat: 'none',
      done: false,
      completedAt: null,
      createdAt: '2026-12-22T09:00:00.000Z',
      updatedAt: '2026-12-22T09:00:00.000Z',
      source: 'local',
      externalId: null,
    });
  }
  const result = await buildSyncCode(state, {
    mode: 'important',
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  assert.equal(result.ok, false);
  assert.equal(result.tooLarge, true);
  assert.equal(result.text, '');
  assert.match(result.message, /Auch „Nur Wichtiges“/);
});

test('device sync: broken, foreign and newer codes give clear German errors', async () => {
  await assert.rejects(() => decodeSyncText(''), /Füge zuerst einen Abgleich-Code ein/);
  await assert.rejects(() => decodeSyncText('   '), /Füge zuerst einen Abgleich-Code ein/);
  await assert.rejects(() => decodeSyncText('Hallo Welt'), /kein gültiger Tagesklar-Abgleich-Code/);
  await assert.rejects(() => decodeSyncText(`${SYNC_PREFIX}!!!`), /kein gültiger Tagesklar-Abgleich-Code/);
  await assert.rejects(() => decodeSyncText(`${SYNC_PREFIX_Z}AAAA`), /kein gültiger Tagesklar-Abgleich-Code/);
  const notJson = `${SYNC_PREFIX}${Buffer.from('kein json').toString('base64url')}`;
  await assert.rejects(() => decodeSyncText(notJson), /kein gültiger Tagesklar-Abgleich-Code/);
  const foreign = await encodeSyncPayload({ a: 'andere', k: 'sync', v: 1, d: {} }, { preferCompress: false });
  await assert.rejects(() => decodeSyncText(foreign), /keine gültigen Tagesklar-Daten/);
  const emptyData = await encodeSyncPayload(
    { a: 'tagesklar', k: 'sync', v: 1, d: {} },
    { preferCompress: false },
  );
  await assert.rejects(() => decodeSyncText(emptyData), /keine gültigen Tagesklar-Daten/);
  const newer = await encodeSyncPayload(
    { a: 'tagesklar', k: 'sync', v: 99, d: { t: [] } },
    { preferCompress: false },
  );
  await assert.rejects(() => decodeSyncText(newer), /neueren Version von Tagesklar/);
});

test('QR encoder: capacities, function patterns, svg output and size guard', () => {
  assert.equal(qrByteCapacityForVersion(1), 17);
  assert.equal(qrByteCapacityForVersion(10), 271);
  assert.equal(qrByteCapacityForVersion(40), 2953);

  const matrix = createQrMatrix('TAGESKLAR-SYNC-1.test');
  assert.equal(matrix.size, matrix.version * 4 + 17);
  assert.ok(matrix.version >= 2);
  // Finder pattern top-left: dark border, light ring, dark 3x3 center.
  assert.equal(matrix.modules[0][0], true);
  assert.equal(matrix.modules[0][6], true);
  assert.equal(matrix.modules[1][1], false);
  assert.equal(matrix.modules[2][2], true);
  assert.equal(matrix.modules[3][3], true);
  // Dark module below the top-left format area.
  assert.equal(matrix.modules[matrix.size - 8][8], true);
  // Timing pattern alternates between the finder patterns.
  assert.equal(matrix.modules[6][10], true);
  assert.equal(matrix.modules[6][11], false);
  assert.equal(matrix.modules[6][12], true);
  assert.equal(matrix.modules[10][6], true);
  assert.equal(matrix.modules[11][6], false);

  const again = createQrMatrix('TAGESKLAR-SYNC-1.test');
  assert.deepEqual(again.modules, matrix.modules);
  const larger = createQrMatrix('x'.repeat(300));
  assert.ok(larger.version > matrix.version);
  assert.equal(larger.size, larger.version * 4 + 17);
  assert.throws(() => createQrMatrix('x'.repeat(2954)), /zu groß für ein QR-Bild/);
  assert.doesNotThrow(() => createQrMatrix('x'.repeat(2953)));
  const maxCode = createQrMatrix('x'.repeat(SYNC_QR_MAX_CHARS));
  assert.ok(maxCode.version >= 1 && maxCode.version <= 40);
  assert.equal(maxCode.size, maxCode.version * 4 + 17);

  const path = qrSvgPath(matrix);
  assert.match(path, /^M\d+ \d+h1v1h-1z/);
  const svg = qrSvgMarkup(matrix);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.ok(svg.includes('fill="#ffffff"'));
  assert.ok(svg.includes('fill="#000000"'));
  assert.ok(svg.endsWith('</svg>'));
});

test('backup status: honest "Letzte Sicherung" label and reminder after 14 days', () => {
  const storage = new MemoryStorage();
  const day0 = new Date(2026, 11, 22, 10, 0, 0);
  const initial = loadBackupStatus(storage);
  assert.deepEqual(initial, { lastBackupAt: null, lastRestoreAt: null });
  let info = backupStatusInfo(initial, day0);
  assert.equal(info.label, 'Letzte Sicherung: noch nie');
  assert.equal(info.never, true);
  assert.equal(info.due, true);
  assert.match(info.reminder, /Noch keine Sicherung/);

  markBackupDone(day0, storage);
  info = backupStatusInfo(loadBackupStatus(storage), day0);
  assert.equal(info.label, 'Letzte Sicherung: heute');
  assert.equal(info.days, 0);
  assert.equal(info.due, false);
  assert.equal(storage.getItem(BACKUP_STATUS_KEY).includes('lastBackupAt'), true);

  const day1 = new Date(2026, 11, 23, 10, 0, 0);
  info = backupStatusInfo(loadBackupStatus(storage), day1);
  assert.equal(info.label, 'Letzte Sicherung: vor 1 Tag');
  assert.equal(info.due, false);

  const day3 = new Date(2026, 11, 25, 10, 0, 0);
  info = backupStatusInfo(loadBackupStatus(storage), day3);
  assert.equal(info.label, 'Letzte Sicherung: vor 3 Tagen');
  assert.equal(info.due, false);
  assert.equal(info.reminder, '');

  assert.equal(BACKUP_REMINDER_DAYS, 14);
  const day13 = new Date(2026, 11, 22 + BACKUP_REMINDER_DAYS - 1, 10, 0, 0);
  info = backupStatusInfo(loadBackupStatus(storage), day13);
  assert.equal(info.days, 13);
  assert.equal(info.due, false);
  assert.equal(info.reminder, '');

  const dueDay = new Date(2026, 11, 22 + BACKUP_REMINDER_DAYS, 10, 0, 0);
  info = backupStatusInfo(loadBackupStatus(storage), dueDay);
  assert.equal(info.days, 14);
  assert.equal(info.label, 'Letzte Sicherung: vor 14 Tagen');
  assert.equal(info.due, true);
  assert.match(info.reminder, /14 Tage her/);

  const later = new Date(2027, 0, 10, 10, 0, 0);
  info = backupStatusInfo(loadBackupStatus(storage), later);
  assert.equal(info.label, 'Letzte Sicherung: vor 19 Tagen');
  assert.equal(info.due, true);

  // Future timestamps (clock change) never show negative days.
  const future = backupStatusInfo({ lastBackupAt: '2026-12-30T10:00:00.000Z' }, day0);
  assert.equal(future.days, 0);
  assert.equal(future.due, false);

  // Restore on a fresh device uses the backup date from the file.
  const fresh = new MemoryStorage();
  markRestoreDone({ exportedAt: '2026-12-20T10:00:00.000Z', now: day0 }, fresh);
  const restored = loadBackupStatus(fresh);
  assert.equal(restored.lastBackupAt, '2026-12-20T10:00:00.000Z');
  assert.equal(restored.lastRestoreAt, day0.toISOString());
  assert.equal(backupStatusInfo(restored, day0).label, 'Letzte Sicherung: vor 2 Tagen');

  // An older backup file does not overwrite a newer known backup date.
  markRestoreDone({ exportedAt: '2026-12-01T10:00:00.000Z', now: day0 }, storage);
  assert.equal(loadBackupStatus(storage).lastBackupAt, day0.toISOString());
  markRestoreDone({ exportedAt: '', now: day0 }, fresh);
  assert.equal(loadBackupStatus(fresh).lastBackupAt, '2026-12-20T10:00:00.000Z');

  // Corrupt data and blocked storage never crash the app.
  const broken = new MemoryStorage({ [BACKUP_STATUS_KEY]: '{kaputt' });
  assert.deepEqual(loadBackupStatus(broken), { lastBackupAt: null, lastRestoreAt: null });
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('full');
    },
  };
  assert.deepEqual(loadBackupStatus(blocked), { lastBackupAt: null, lastRestoreAt: null });
  assert.equal(markBackupDone(day0, blocked).lastBackupAt, day0.toISOString());
});

test('backup status: real data in any area triggers the reminder, empty state does not', () => {
  const fresh = () => createEmptyState(new Date('2026-12-22T10:00:00.000Z'));
  assert.equal(hasBackupWorthyData(fresh()), false);
  assert.equal(hasBackupWorthyData(null), false);
  const mutations = [
    (state) => state.tasks.push({ id: 't1', title: 'Aufgabe' }),
    (state) => state.events.push({ id: 'e1', title: 'Termin' }),
    (state) => state.projects.push({ id: 'p1', title: 'Projekt' }),
    (state) => state.trading.trades.push({ id: 'tr1', symbol: 'ES' }),
    (state) => state.learning.materials.push({ id: 'm1', kind: 'image' }),
    (state) => state.learning.reviews.push({ id: 'rv1', cardId: 'c1' }),
    (state) => state.learning.missedQuestions.push({ id: 'mq1' }),
    (state) => {
      state.learning.examSubjects = { 'webuntis-1': 's1' };
    },
    (state) => state.learning.trainerTopics.push({ id: 'tt1', title: 'Thema' }),
  ];
  for (const apply of mutations) {
    const state = fresh();
    apply(state);
    assert.equal(hasBackupWorthyData(state), true);
  }
});

test('device sync: counts helper covers all lists', () => {
  const counts = syncCounts({
    tasks: [{ id: 't1' }],
    learning: normalizeLearning({ cards: [{ id: 'c1', front: 'F', back: 'B' }] }),
  });
  assert.equal(counts.tasks, 1);
  assert.equal(counts.cards, 1);
  assert.equal(counts.subjects, 0);
  assert.equal(counts.trainerAttempts, 0);
});

test('device sync: examSubjects additions are reported and local tasks without due date stay', async () => {
  const source = seedFullState();
  source.learning = normalizeLearning({
    ...source.learning,
    examSubjects: { 'wu:42': 's1' },
  });
  assert.equal(source.learning.examSubjects['wu:42'], 's1');
  const code = await buildSyncCode(source, {
    mode: 'full',
    now: new Date('2026-12-22T10:00:00.000Z'),
  });
  assert.equal(code.ok, true);
  const target = createEmptyState(new Date('2026-12-20T09:00:00.000Z'));
  target.tasks.push({ id: 'legacy-task', title: 'Ohne Datum', done: false });
  const preview = await previewSyncCode(code.text, target, {
    now: new Date('2026-12-22T10:05:00.000Z'),
  });
  assert.equal(preview.summary.added.examSubjects, 1);
  assert.ok(preview.summary.changedTotal > 0);
  const merged = mergeSyncState(target, preview.bundle, {
    now: new Date('2026-12-22T10:05:00.000Z'),
  });
  assert.equal(merged.state.learning.examSubjects['wu:42'], 's1');
  assert.ok(merged.state.tasks.some((task) => task.id === 'legacy-task'));
  assert.match(summarizeMerge(merged.summary), /Fachzuordnung/);
  const again = mergeSyncState(merged.state, preview.bundle, {
    now: new Date('2026-12-22T10:06:00.000Z'),
  });
  assert.equal(again.summary.added.examSubjects, 0);
  assert.match(summarizeMerge(again.summary), /Nichts Neues/);
});
