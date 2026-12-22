import { addDays, toDateKey } from '../lib/dates.js';
import { emptyLearning } from '../lib/learning.js';
import { emptyTrading } from '../lib/trading.js';

export const SCHEMA_VERSION = 1;

function makeId(prefix) {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

function baseState(now) {
  const iso = now.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      ownerName: '',
      sampleData: false,
      onboardingDone: true,
      createdAt: iso,
      updatedAt: iso,
    },
    // Prepared for a later phone <-> PC sync. Every record has a stable id,
    // updatedAt and source; imported records can carry externalId/calendarId.
    sync: {
      deviceId: makeId('device'),
      revision: 0,
      lastSyncedAt: null,
    },
    // Connection state and credentials live on the local server (server/.data);
    // these placeholders stay for older data structures.
    sources: {
      calendar: { status: 'planned', accounts: [] },
      iserv: { status: 'planned', accounts: [] },
      webuntis: { status: 'planned', accounts: [] },
      other: { status: 'planned', accounts: [] },
    },
    tasks: [],
    timetable: { mon: [], tue: [], wed: [], thu: [], fri: [] },
    projects: [],
    priorities: {},
    events: [],
    // Evening closure per day (key YYYY-MM-DD): achieved, hard, tomorrow.
    dayClosures: {},
    // Imported school data (WebUntis): date-specific lessons and absences.
    schoolLessons: [],
    absences: [],
    // Learning area: subjects, exams, materials, notes and flashcards.
    learning: emptyLearning(),
    // Trading area: manual trades (Futures / Meme Coins) and a Kraken snapshot.
    trading: emptyTrading(),
  };
}

export function createEmptyState(now = new Date()) {
  return baseState(now);
}

/** First start: empty content, no sample data, setup not yet done. */
export function createFirstRunState(now = new Date()) {
  const state = baseState(now);
  state.meta = {
    ...state.meta,
    ownerName: '',
    sampleData: false,
    onboardingDone: false,
  };
  return state;
}

/** Removes all content, but keeps profile, schema and sync metadata. */
export function clearAllContent(state, now = new Date()) {
  const empty = baseState(now);
  return {
    ...empty,
    meta: {
      ...empty.meta,
      ownerName: state.meta?.ownerName || '',
      onboardingDone: state.meta?.onboardingDone !== false,
      sampleData: false,
      createdAt: state.meta?.createdAt || empty.meta.createdAt,
      updatedAt: now.toISOString(),
    },
    sync: {
      ...(state.sync || empty.sync),
      revision: (state.sync?.revision || 0) + 1,
    },
  };
}

/** Sample learning content with dates relative to `now`. */
export function createSampleLearning(now = new Date()) {
  const iso = now.toISOString();
  const today = toDateKey(now);
  const record = { createdAt: iso, updatedAt: iso };

  const subjects = [
    { id: 'subject-math', name: 'Mathematik', color: 'blue', icon: 'calculator', ...record },
    { id: 'subject-physics', name: 'Physik', color: 'teal', icon: 'atom', ...record },
    { id: 'subject-english', name: 'Englisch', color: 'amber', icon: 'languages', ...record },
    { id: 'subject-history', name: 'Geschichte', color: 'violet', icon: 'landmark', ...record },
  ];

  const exams = [
    {
      id: 'exam-math',
      title: 'Klassenarbeit: Ableitungen',
      subjectId: 'subject-math',
      date: addDays(today, 5),
      type: 'klassenarbeit',
      note: 'Kapitel 5 bis 7: Ableitungsregeln und ihre Anwendung.',
      ...record,
      source: 'local',
      externalId: null,
    },
    {
      id: 'exam-history',
      title: 'Mündliche Prüfung: Französische Revolution',
      subjectId: 'subject-history',
      date: addDays(today, 2),
      type: 'muendlich',
      note: 'Ursachen, Verlauf und Folgen der Revolution.',
      ...record,
      source: 'local',
      externalId: null,
    },
    {
      id: 'exam-physics',
      title: 'Test: Elektrische Felder',
      subjectId: 'subject-physics',
      date: addDays(today, 12),
      type: 'test',
      note: 'Feldstärke, Plattenkondensator und Bewegungen im Feld.',
      ...record,
      source: 'local',
      externalId: null,
    },
  ];

  const materialRecord = (kind, extra) => ({
    kind,
    text: '',
    fileId: null,
    fileName: '',
    mime: '',
    size: 0,
    textOrigin: kind === 'text' ? 'manual' : 'none',
    ...record,
    source: 'local',
    externalId: null,
    ...extra,
  });

  const materials = [
    materialRecord('text', {
      id: 'mat-math-rules',
      title: 'Merkblatt: Ableitungsregeln',
      subjectId: 'subject-math',
      examId: 'exam-math',
      text: 'Ableitungsregeln\nDie Ableitung einer Funktion f an der Stelle x gibt die Steigung der Tangente an dieser Stelle an.\nPotenzregel: f(x) = x^n hat die Ableitung f\'(x) = n · x^(n−1).\nFaktorregel: Ein konstanter Faktor bleibt beim Ableiten erhalten: (c · f)\'(x) = c · f\'(x).\nSummenregel: (f + g)\'(x) = f\'(x) + g\'(x).\nKettenregel: (f(g(x)))\' = f\'(g(x)) · g\'(x).',
    }),
    materialRecord('text', {
      id: 'mat-math-example',
      title: 'Übungsblatt: Beispiele',
      subjectId: 'subject-math',
      examId: 'exam-math',
      text: 'Übungsblatt: Beispiele\nBeispiel Potenzregel: f(x) = x^3 → f\'(x) = 3x^2.\nBeispiel Kettenregel: f(x) = (2x + 1)^2 → f\'(x) = 4 · (2x + 1).\nHinweis: An Extremstellen ist f\'(x) = 0.',
    }),
    materialRecord('text', {
      id: 'mat-physics-fields',
      title: 'Skript: Elektrische Felder',
      subjectId: 'subject-physics',
      examId: 'exam-physics',
      text: 'Elektrische Felder\nEin elektrisches Feld beschreibt die Kraftwirkung auf elektrische Ladungen.\nDie elektrische Feldstärke ist E = F / q (Kraft pro Ladung). Ihre Einheit ist Volt pro Meter (V/m).\nIm Plattenkondensator ist das Feld zwischen den Platten näherungsweise homogen: E = U / d.',
    }),
    materialRecord('text', {
      id: 'mat-english-vocab',
      title: 'Vokabeln Unit 4',
      subjectId: 'subject-english',
      examId: null,
      text: 'Unit 4 – Vocabulary\nto achieve: erreichen, erzielen\nreliable: zuverlässig\ndemand: Nachfrage, Anforderung\nimpact: Auswirkung, Einfluss',
    }),
  ];

  const notes = [
    {
      id: 'note-math',
      title: 'Klassenarbeit: Ableitungen – Überblick',
      subjectId: 'subject-math',
      examId: 'exam-math',
      origin: 'ai',
      sourceMaterials: [
        { id: 'mat-math-rules', title: 'Merkblatt: Ableitungsregeln', kind: 'text', code: 'M1' },
        { id: 'mat-math-example', title: 'Übungsblatt: Beispiele', kind: 'text', code: 'M2' },
      ],
      sections: [
        {
          heading: 'Grundlagen',
          points: [
            {
              text: 'Die Ableitung an einer Stelle x gibt die Steigung der Tangente an.',
              sourceIds: ['mat-math-rules'],
              supplement: false,
            },
            {
              text: 'Beispiel: f(x) = x^3 ergibt f\'(x) = 3x^2.',
              sourceIds: ['mat-math-example'],
              supplement: false,
            },
          ],
        },
        {
          heading: 'Ableitungsregeln',
          points: [
            {
              text: 'Potenzregel: f(x) = x^n → f\'(x) = n · x^(n−1).',
              sourceIds: ['mat-math-rules', 'mat-math-example'],
              supplement: false,
            },
            {
              text: 'Faktorregel: (c · f)\'(x) = c · f\'(x).',
              sourceIds: ['mat-math-rules'],
              supplement: false,
            },
            {
              text: 'Summenregel: (f + g)\'(x) = f\'(x) + g\'(x).',
              sourceIds: ['mat-math-rules'],
              supplement: false,
            },
            {
              text: 'Kettenregel: (f(g(x)))\' = f\'(g(x)) · g\'(x).',
              sourceIds: ['mat-math-rules'],
              supplement: false,
            },
            {
              text: 'An Extremstellen gilt f\'(x) = 0.',
              sourceIds: ['mat-math-example'],
              supplement: false,
            },
            {
              text: 'Die zweite Ableitung beschreibt die Krümmung des Graphen.',
              sourceIds: [],
              supplement: true,
            },
          ],
        },
      ],
      definitions: [
        {
          term: 'Ableitung',
          definition: 'Steigung der Tangente an der Stelle x.',
          sourceIds: ['mat-math-rules'],
          supplement: false,
        },
        {
          term: 'Kettenregel',
          definition: '(f(g(x)))\' = f\'(g(x)) · g\'(x) – äußere Ableitung mal innere Ableitung.',
          sourceIds: ['mat-math-rules'],
          supplement: false,
        },
      ],
      questions: [
        {
          question: 'Was gibt die Ableitung an einer Stelle an?',
          answer: 'Die Steigung der Tangente an dieser Stelle.',
          sourceIds: ['mat-math-rules'],
          supplement: false,
        },
        {
          question: 'Wie lautet die Potenzregel?',
          answer: 'f(x) = x^n → f\'(x) = n · x^(n−1).',
          sourceIds: ['mat-math-rules'],
          supplement: false,
        },
        {
          question: 'Wie leitet man f(x) = (2x + 1)^2 ab?',
          answer: 'Mit der Kettenregel: f\'(x) = 4 · (2x + 1).',
          sourceIds: ['mat-math-example'],
          supplement: false,
        },
      ],
      ...record,
    },
  ];

  const card = (id, front, back, extra) => ({
    id,
    front,
    back,
    subjectId: '',
    examId: null,
    noteId: null,
    materialIds: [],
    box: 1,
    dueDate: today,
    reps: 0,
    lapses: 0,
    lastReviewedAt: null,
    ...record,
    source: 'local',
    externalId: null,
    ...extra,
  });

  const cards = [
    card('card-math-1', 'Was gibt die Ableitung an der Stelle x an?', 'Die Steigung der Tangente an dieser Stelle.', {
      subjectId: 'subject-math',
      examId: 'exam-math',
      noteId: 'note-math',
      materialIds: ['mat-math-rules'],
    }),
    card('card-math-2', 'Wie lautet die Potenzregel?', 'f(x) = x^n → f\'(x) = n · x^(n−1)', {
      subjectId: 'subject-math',
      examId: 'exam-math',
      noteId: 'note-math',
      materialIds: ['mat-math-rules'],
    }),
    card('card-math-3', 'Wie lautet die Kettenregel?', '(f(g(x)))\' = f\'(g(x)) · g\'(x)', {
      subjectId: 'subject-math',
      examId: 'exam-math',
      noteId: 'note-math',
      materialIds: ['mat-math-rules'],
      box: 2,
      dueDate: addDays(today, 3),
      reps: 2,
      lastReviewedAt: iso,
    }),
    card('card-physics-1', 'Wie ist die elektrische Feldstärke definiert?', 'E = F / q (Kraft pro Ladung), Einheit Volt pro Meter (V/m).', {
      subjectId: 'subject-physics',
      examId: 'exam-physics',
      materialIds: ['mat-physics-fields'],
    }),
    card('card-english-1', 'to achieve', 'erreichen, erzielen', {
      subjectId: 'subject-english',
      materialIds: ['mat-english-vocab'],
      box: 3,
      dueDate: addDays(today, 7),
      reps: 3,
      lastReviewedAt: iso,
    }),
  ];

  return { subjects, exams, materials, notes, cards, examSubjects: {} };
}

/** Sample trades with dates relative to `now`, covering gains, losses and open trades. */
export function createSampleTrading(now = new Date()) {
  const iso = now.toISOString();
  const today = toDateKey(now);
  const trade = (id, market, symbol, direction, entry, exit, size, offset, strategy, reason, note) => ({
    id: `sample-trade-${id}`,
    market,
    direction,
    symbol,
    entry,
    exit,
    size,
    date: addDays(today, offset),
    strategy,
    note,
    reason,
    source: 'manual',
    externalId: '',
    createdAt: iso,
    updatedAt: iso,
  });

  const trades = [
    trade(
      'btc-breakout',
      'future',
      'BTC/USD',
      'long',
      61200,
      62450,
      0.05,
      -1,
      'Breakout',
      'Ausbruch über die Konsolidierung der letzten Tage mit steigendem Volumen.',
      'Einstieg sauber, Ausstieg etwas zu früh. Teilgewinn hätte gereicht, der Rest lief weiter.',
    ),
    trade(
      'btc-verlust',
      'future',
      'BTC/USD',
      'long',
      63500,
      62840,
      0.04,
      0,
      'Breakout',
      'Fehlausbruch über dem Widerstand – zu früh eingestiegen.',
      'Kein Plan für den Rücksetzer. Nächstes Mal auf den Retest warten.',
    ),
    trade(
      'eth-short',
      'future',
      'ETH/USD',
      'short',
      3120,
      3040,
      0.6,
      -2,
      'Pullback',
      'Schwäche nach dem gescheiterten Ausbruch, Abwärtstrend intakt.',
      'Geduldig geblieben und am Unterstützungsbereich geschlossen.',
    ),
    trade(
      'sol-verlust',
      'future',
      'SOL/USD',
      'long',
      182,
      175.5,
      12,
      -4,
      'Momentum',
      'Momentum-Kauf am Tageshoch – zu spät dran.',
      'Ohne Stop losgelaufen, Verlust größer als geplant. Stop künftig vorher festlegen.',
    ),
    trade(
      'eth-long',
      'future',
      'ETH/USD',
      'long',
      2980,
      3032,
      1.2,
      -6,
      'Trendfolge',
      'Höhere Tiefs im 4-Stunden-Chart, Einstieg am gleitenden Durchschnitt.',
      'Plan eingehalten, Ausstieg am nächsten Widerstand.',
    ),
    trade(
      'sol-short',
      'future',
      'SOL/USD',
      'short',
      171,
      164,
      15,
      -8,
      'Trendfolge',
      'Bruch der Unterstützung im Abwärtstrend.',
      'Lief wie geplant, Gewinn teilweise mitgenommen.',
    ),
    trade(
      'btc-short',
      'future',
      'BTC/USD',
      'short',
      64100,
      63600,
      0.03,
      -11,
      'Scalp',
      'Kurzer Gegentrade am Widerstand.',
      'Schnell raus, kleiner Gewinn. Passt zum Scalp-Plan.',
    ),
    trade(
      'pepe-long',
      'coin',
      'PEPE/USD',
      'long',
      0.000012,
      0.0000142,
      200000000,
      -2,
      'Momentum',
      'Auffälliges Volumen und höhere Tiefs nach dem Rücksetzer.',
      'Mit Teilgewinn raus, Rest lief weiter. Regeln für Meme Coins haben funktioniert.',
    ),
    trade(
      'doge-verlust',
      'coin',
      'DOGE/USD',
      'long',
      0.32,
      0.295,
      4000,
      -4,
      'News',
      'Kauf in eine kurze News-Welle hinein.',
      'Welle war schnell vorbei. News-Trades nur noch mit klarem Ausstieg.',
    ),
    trade(
      'wif-short',
      'coin',
      'WIF/USD',
      'short',
      3.2,
      2.75,
      350,
      -6,
      'Pullback',
      'Überdehnte Rally, Rücksetzer erwartet.',
      'Sauber am Support geschlossen.',
    ),
    trade(
      'pepe-verlust',
      'coin',
      'PEPE/USD',
      'long',
      0.000015,
      0.0000135,
      150000000,
      -8,
      'Breakout',
      'Ausbruch über das Hoch der Vorwoche.',
      'Falscher Ausbruch. Zu groß für einen Meme-Coin-Trade.',
    ),
    trade(
      'shib-long',
      'coin',
      'SHIB/USD',
      'long',
      0.000024,
      0.0000275,
      50000000,
      -11,
      'Trendfolge',
      'Bodenbildung mit steigenden Käufern.',
      'Geduld hat sich gelohnt, Ausstieg in Etappen.',
    ),
    trade(
      'wif-open',
      'coin',
      'WIF/USD',
      'long',
      2.85,
      null,
      500,
      -1,
      'Range',
      'Unterkante der Handelsspanne mit kleinem Risiko.',
      'Noch offen – Ausstieg am oberen Rand der Spanne geplant.',
    ),
    trade(
      'btc-open',
      'future',
      'BTC/USD',
      'long',
      62700,
      null,
      0.03,
      0,
      'Pullback',
      'Retest der gebrochenen Marke, Einstieg in zwei Teilen.',
      'Noch offen – Stop unter dem letzten Tief.',
    ),
  ];

  return { ...emptyTrading(), trades };
}

/** First-run content. Clearly marked as sample data and removable with one click. */
export function createSampleState(now = new Date()) {
  const state = baseState(now);
  const iso = now.toISOString();
  const today = toDateKey(now);
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const inTwoDays = addDays(today, 2);
  const inThreeDays = addDays(today, 3);

  const record = { source: 'local', externalId: null, createdAt: iso, updatedAt: iso };

  state.meta.sampleData = true;

  state.projects = [
    {
      id: 'project-school',
      title: 'Schulsachen',
      note: 'Alles für die Woche: Unterlagen, Hausaufgaben und Prüfungstermine an einem Ort.',
      link: '',
      status: 'Läuft',
      ...record,
    },
    {
      id: 'project-portfolio',
      title: 'Portfolio-Website',
      note: 'Persönliche Seite mit meinen Projekten und einem kurzen Über-mich. Das Design steht, die Inhalte fehlen noch.',
      link: 'https://claude.ai/',
      status: 'Läuft',
      ...record,
    },
    {
      id: 'project-referat',
      title: 'Referat: Erneuerbare Energien',
      note: 'Gliederung, Quellen und eine kurze Präsentation für den Physikunterricht vorbereiten.',
      link: 'https://chatgpt.com/',
      status: 'Geplant',
      ...record,
    },
    {
      id: 'project-python',
      title: 'Python: Notenrechner',
      note: 'Kleines Lernprojekt: Noten eingeben, Schnitt berechnen und später vielleicht als App nutzen.',
      link: '',
      status: 'Idee',
      ...record,
    },
  ];

  const task = (
    id,
    title,
    subject,
    projectId,
    dueDate,
    priority,
    done = false,
    completedAt = null,
    repeat = 'none',
  ) => ({
    id,
    title,
    subject,
    projectId,
    dueDate,
    priority,
    repeat,
    done,
    completedAt,
    ...record,
  });

  state.tasks = [
    task('task-math', 'Mathe-Blatt 7: Ableitungen', 'Mathematik', null, today, 'high'),
    task('task-physics', 'Physik-Protokoll zu Ende schreiben', 'Physik', null, today, 'medium'),
    task(
      'task-vocab',
      'Vokabeln Unit 4 wiederholen',
      'Englisch',
      null,
      today,
      'normal',
      false,
      null,
      'daily',
    ),
    task(
      'task-referat',
      'Referat-Gliederung anlegen',
      'Referat: Erneuerbare Energien',
      'project-referat',
      today,
      'medium',
      true,
      iso,
    ),
    task(
      'task-school-bag',
      'Schulsachen für morgen richten',
      'Schulsachen',
      'project-school',
      today,
      'normal',
      true,
      iso,
    ),
    task(
      'task-history',
      'Geschichte-Zusammenfassung lesen',
      'Geschichte',
      null,
      yesterday,
      'normal',
    ),
    task(
      'task-portfolio',
      'Portfolio: „Über mich“-Text schreiben',
      'Portfolio-Website',
      'project-portfolio',
      tomorrow,
      'medium',
    ),
    task(
      'task-german',
      'Deutsch: Lektüre vorbereiten',
      'Deutsch',
      null,
      inTwoDays,
      'normal',
    ),
    task(
      'task-python',
      'Notenrechner: Eingabefelder planen',
      'Python: Notenrechner',
      'project-python',
      inThreeDays,
      'normal',
    ),
  ];

  state.priorities = {
    [today]: [
      'Mathe-Blatt 7 fertig lösen',
      'Physik-Protokoll abgeben',
      '20 Minuten am Portfolio-Text schreiben',
    ],
  };

  const lesson = (id, subject, room, start, end) => ({
    id,
    subject,
    room,
    start,
    end,
    ...record,
  });

  state.timetable = {
    mon: [
      lesson('mon-1', 'Mathematik', 'B204', '08:00', '08:45'),
      lesson('mon-2', 'Deutsch', 'B204', '08:50', '09:35'),
      lesson('mon-3', 'Englisch', 'A112', '09:50', '10:35'),
      lesson('mon-4', 'Physik', 'P101', '10:40', '11:25'),
      lesson('mon-5', 'Informatik', 'R203', '11:40', '12:25'),
    ],
    tue: [
      lesson('tue-1', 'Mathematik', 'B204', '08:00', '08:45'),
      lesson('tue-2', 'Geschichte', 'A018', '08:50', '09:35'),
      lesson('tue-3', 'Englisch', 'A112', '09:50', '10:35'),
      lesson('tue-4', 'Sport', 'TH1', '10:40', '11:25'),
    ],
    wed: [
      lesson('wed-1', 'Deutsch', 'B204', '08:00', '08:45'),
      lesson('wed-2', 'Physik', 'P101', '08:50', '09:35'),
      lesson('wed-3', 'Mathematik', 'B204', '09:50', '10:35'),
      lesson('wed-4', 'Informatik', 'R203', '10:40', '11:25'),
      lesson('wed-5', 'Politik', 'A021', '11:40', '12:25'),
    ],
    thu: [
      lesson('thu-1', 'Englisch', 'A112', '08:00', '08:45'),
      lesson('thu-2', 'Chemie', 'C105', '08:50', '09:35'),
      lesson('thu-3', 'Mathematik', 'B204', '09:50', '10:35'),
      lesson('thu-4', 'Kunst', 'K012', '10:40', '11:25'),
    ],
    fri: [
      lesson('fri-1', 'Geschichte', 'A018', '08:00', '08:45'),
      lesson('fri-2', 'Deutsch', 'B204', '08:50', '09:35'),
      lesson('fri-3', 'Physik', 'P101', '09:50', '10:35'),
      lesson('fri-4', 'Informatik', 'R203', '10:40', '11:25'),
    ],
  };

  state.events = [
    {
      id: 'event-study',
      title: 'Lernrunde Mathe',
      date: today,
      start: '16:30',
      end: '17:30',
      note: 'Aufgabenblatt 7 zusammen durchgehen',
      calendarId: null,
      ...record,
    },
    {
      id: 'event-sport',
      title: 'Fußballtraining',
      date: today,
      start: '18:00',
      end: '19:30',
      note: 'Sportzeug nicht vergessen',
      calendarId: null,
      ...record,
    },
    {
      id: 'event-tutor',
      title: 'Nachhilfe Physik',
      date: tomorrow,
      start: '15:00',
      end: '16:00',
      note: 'Protokoll und offene Fragen mitbringen',
      calendarId: null,
      ...record,
    },
  ];

  state.learning = createSampleLearning(now);
  state.trading = createSampleTrading(now);

  return state;
}
