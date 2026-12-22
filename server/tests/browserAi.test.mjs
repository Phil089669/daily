import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PROVIDERS,
  BROWSER_AI_STORAGE_KEY,
  BrowserAiError,
  createBrowserAiService,
  estimateCostUsd,
} from '../../src/lib/browserAi.js';
import {
  browserFileUrl,
  deleteBrowserFile,
  readBrowserFile,
  resetBrowserFilesForTests,
  saveBrowserFile,
} from '../../src/lib/browserFiles.js';
import { normalizeLearning } from '../../src/lib/learning.js';

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const SOURCE = {
  id: 'mat-1',
  title: 'Pythagoras',
  kind: 'material',
  text: 'Satz des Pythagoras: a² + b² = c². In einem rechtwinkligen Dreieck ist die Summe der Kathetenquadrate gleich dem Hypotenusenquadrat.',
};

const GOOD_GEMINI_KEY = 'gemini-browser-test-key-123';
const GOOD_OPENAI_KEY = 'openai-browser-test-key-456';

function geminiReply(text) {
  return jsonResponse(200, {
    candidates: [{ content: { parts: [{ text }] } }],
    usageMetadata: {
      promptTokenCount: 100,
      candidatesTokenCount: 50,
      thoughtsTokenCount: 10,
      totalTokenCount: 160,
    },
  });
}

function createGeminiFetch(mock) {
  return async (url, options = {}) => {
    const target = String(url);
    const body = options.body ? JSON.parse(options.body) : null;
    mock.calls.push({ url: target, options, body });
    if (mock.network) throw new TypeError('Failed to fetch');
    const key = options.headers?.['x-goog-api-key'];
    if (key !== GOOD_GEMINI_KEY) {
      return jsonResponse(400, {
        error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' },
      });
    }
    const system = body?.systemInstruction?.parts?.[0]?.text || '';
    const parts = body?.contents?.[0]?.parts || [];
    const user = parts[0]?.text || '';

    if (options.method === 'GET' && target.includes('/models')) {
      return jsonResponse(200, {
        models: [
          { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
        ],
      });
    }
    if (system.includes('Verbindungstest')) return geminiReply('Hallo, die Verbindung funktioniert.');
    if (parts[1]?.inlineData) {
      return geminiReply(
        'Satz des Pythagoras: a² + b² = c². In einem rechtwinkligen Dreieck ist die Summe der Kathetenquadrate gleich dem Hypotenusenquadrat.',
      );
    }
    if (system.includes('Lernzettel für die Prüfungsvorbereitung')) {
      return geminiReply(
        JSON.stringify({
          title: 'Pythagoras kompakt',
          sections: [
            {
              heading: 'Der Satz',
              points: [
                { text: 'Im rechtwinkligen Dreieck gilt a² + b² = c².', sources: ['M1'], supplement: false },
                { text: 'Allgemeinwissen ohne Quelle.', sources: [], supplement: true },
              ],
            },
          ],
          definitions: [{ term: 'Hypotenuse', definition: 'Längste Seite gegenüber dem rechten Winkel.', sources: ['M1'] }],
          questions: [{ question: 'Wie lautet der Satz?', answer: 'a² + b² = c²', sources: ['M1'] }],
        }),
      );
    }
    if (system.includes('Du erstellst Karteikarten')) {
      return geminiReply(
        JSON.stringify({
          cards: [
            { front: 'Wie lautet der Satz des Pythagoras?', back: 'a² + b² = c²', sources: ['M1'] },
            { front: 'Doppelt?', back: 'Wird verworfen', sources: ['M1'] },
            { front: 'Doppelt?', back: 'Wird verworfen', sources: ['M1'] },
          ],
        }),
      );
    }
    if (system.includes('Du erstellst ein Quiz')) {
      return geminiReply(
        JSON.stringify({
          questions: [
            {
              type: 'mc',
              topic: 'Pythagoras',
              prompt: 'Welche Gleichung beschreibt den Satz des Pythagoras?',
              options: ['a² + b² = c²', 'a + b = c', 'a² - b² = c²', 'a · b = c'],
              correctIndex: 0,
              explanation: 'Die Kathetenquadrate addieren sich zum Hypotenusenquadrat.',
              sources: ['M1'],
              sourceQuote: 'Satz des Pythagoras: a² + b² = c²',
            },
            {
              type: 'open',
              topic: 'Pythagoras',
              prompt: 'Was besagt der Satz des Pythagoras?',
              answer: 'Die Summe der Kathetenquadrate ist gleich dem Hypotenusenquadrat.',
              explanation: 'Auf die Kernaussage kommt es an.',
              sources: ['M1'],
              sourceQuote: 'kein wörtlicher Beleg',
            },
            {
              type: 'mc',
              topic: 'Pythagoras',
              prompt: 'In welchem Dreieck gilt der Satz direkt?',
              options: ['Rechtwinkliges Dreieck', 'Gleichseitiges Dreieck', 'Stumpfwinkliges Dreieck', 'Beliebiges Dreieck'],
              correctIndex: 0,
              explanation: 'Der Satz gilt für rechtwinklige Dreiecke.',
              sources: ['M1'],
            },
            {
              type: 'open',
              topic: 'Pythagoras',
              prompt: 'Welche Seite liegt dem rechten Winkel gegenüber?',
              answer: 'Die Hypotenuse.',
              explanation: 'Sie ist die längste Seite.',
              sources: ['M1'],
            },
          ],
        }),
      );
    }
    if (system.includes('Du bewertest in der App Tagesklar die freie Antwort')) {
      return geminiReply(JSON.stringify({ correct: true, feedback: 'Inhaltlich richtig.' }));
    }
    if (system.includes('genau eine Aufgabe')) {
      return geminiReply(
        JSON.stringify({
          title: 'Pythagoras – Prüfungsaufgabe',
          durationMinutes: 20,
          instructions: 'Rechenweg angeben.',
          tasks: [
            {
              topic: 'Satz des Pythagoras',
              prompt: 'Berechne die Hypotenuse bei a = 3 cm und b = 4 cm.',
              points: 8,
              minutes: 20,
              answer: 'c = 5 cm',
              explanation: 'Satz des Pythagoras anwenden und die Wurzel ziehen.',
              sources: ['M1'],
              sourceQuote: 'Satz des Pythagoras: a² + b² = c²',
            },
          ],
        }),
      );
    }
    if (system.includes('Erstelle 4 bis 6 Aufgaben')) {
      return geminiReply(
        JSON.stringify({
          title: 'Pythagoras Abschlussprüfung',
          durationMinutes: 70,
          instructions: 'Alle Aufgaben bearbeiten.',
          tasks: [
            { topic: 'Satz des Pythagoras', prompt: 'Aufgabe 1', points: 8, minutes: 15, answer: 'c = 5 cm', explanation: 'Formel', sources: ['M1'] },
            { topic: 'Höhensatz', prompt: 'Aufgabe 2', points: 6, minutes: 12, answer: 'h² = p · q', explanation: 'Höhensatz', sources: ['M1'] },
            { topic: 'Kathetensatz', prompt: 'Aufgabe 3', points: 6, minutes: 12, answer: 'a² = c · p', explanation: 'Kathetensatz', sources: ['M1'] },
            { topic: 'Anwendung', prompt: 'Aufgabe 4', points: 5, minutes: 15, answer: '5 m', explanation: 'Skizze', sources: ['M1'] },
          ],
        }),
      );
    }
    if (system.includes('Du erstellst eine Probeklausur')) {
      return geminiReply(
        JSON.stringify({
          title: 'Pythagoras Arbeit',
          durationMinutes: 30,
          instructions: 'Rechenweg angeben.',
          tasks: [
            { topic: 'Satz', prompt: 'Aufgabe 1', points: 4, answer: 'a² + b² = c²', explanation: 'Formel nennen', sources: ['M1'], sourceQuote: 'Satz des Pythagoras: a² + b² = c²' },
            { topic: 'Satz', prompt: 'Aufgabe 2', points: 3, answer: 'c ist die Hypotenuse', explanation: 'Benennen', sources: ['M1'] },
            { topic: 'Satz', prompt: 'Aufgabe 3', points: 5, answer: 'Im rechtwinkligen Dreieck', explanation: 'Bedingung', sources: ['M1'] },
          ],
        }),
      );
    }
    if (system.includes('Du bewertest in der App Tagesklar die Lösungen')) {
      return geminiReply(
        JSON.stringify({
          results: [
            { id: 'T1', points: 4, feedback: 'Stimmt.', missing: '', repeat: '' },
            { id: 'T2', points: 1.5, feedback: 'Teilweise.', missing: 'Der Rechenweg fehlt.', repeat: 'Satz des Pythagoras wiederholen.' },
            { id: 'T3', points: 5, feedback: 'Gut.', missing: '', repeat: '' },
          ],
        }),
      );
    }
    if (system.includes('beim Planen von Projekten') || user.startsWith('Projektbeschreibung')) {
      return geminiReply(
        JSON.stringify({
          project: {
            title: 'Website',
            note: 'Portfolio bauen',
            steps: [{ title: 'Design prüfen', priority: 'medium' }],
          },
        }),
      );
    }
    return geminiReply(
      JSON.stringify({
        tasks: [{ title: 'Mathe lernen', dueDate: '2026-12-24', priority: 'high', subject: 'Mathematik' }],
      }),
    );
  };
}

test('Browser-KI: Grundzustand, Sicherheitsform und fehlender Schlüssel', async () => {
  const storage = memoryStorage();
  const mock = { calls: [], network: false };
  const service = createBrowserAiService({
    storage,
    fetchImpl: createGeminiFetch(mock),
    now: () => new Date('2026-12-22T10:00:00Z'),
  });

  const initial = await service.getState();
  assert.equal(initial.settings.provider, 'gemini');
  assert.equal(initial.settings.hasKey, false);
  assert.equal(initial.settings.limitUsd, 8);
  assert.equal(initial.defaultLimitUsd, 8);
  assert.equal(initial.limitReached, false);
  assert.equal(initial.mode, 'browser');
  assert.equal(Object.keys(AI_PROVIDERS).length, 3);

  const attempts = [
    () => service.testConnection({}),
    () => service.generate({ kind: 'tasks', text: 'Mathe lernen' }),
    () => service.createStudyNotes({ sources: [SOURCE] }),
    () => service.createFlashcards({ sources: [SOURCE] }),
    () => service.extractText({ mime: 'image/jpeg', base64: 'aGVsbG8=' }),
  ];
  for (const attempt of attempts) {
    await assert.rejects(attempt, (error) => {
      assert.ok(error instanceof BrowserAiError);
      assert.equal(error.code, 'missing_key');
      assert.match(error.message, /KI-Schlüssel/);
      return true;
    });
  }
  assert.equal(mock.calls.length, 0, 'ohne Schlüssel wird keine Anfrage geschickt');

  const saved = await service.updateSettings({ key: GOOD_GEMINI_KEY });
  assert.equal(saved.settings.hasKey, true);
  assert.equal(JSON.stringify(saved).includes(GOOD_GEMINI_KEY), false, 'öffentlicher Zustand enthält nie den Schlüssel');
  assert.equal(JSON.parse(storage.getItem(BROWSER_AI_STORAGE_KEY)).keys.gemini, GOOD_GEMINI_KEY);
});

test('Browser-KI: Gemini komplett – Test, Aufgaben, Lernen, Quiz, Probeklausur und Kosten', async () => {
  const storage = memoryStorage();
  const mock = { calls: [], network: false };
  const now = () => new Date('2026-12-22T10:00:00Z');
  const service = createBrowserAiService({ storage, fetchImpl: createGeminiFetch(mock), now });

  await service.updateSettings({ provider: 'gemini', model: 'gemini-3.8-flash', key: GOOD_GEMINI_KEY });
  const tested = await service.testConnection({});
  assert.equal(tested.reply, 'Hallo, die Verbindung funktioniert.');
  assert.equal(tested.estimate.kind, 'test');
  assert.equal(tested.estimate.inputTokens, 100);
  assert.equal(tested.estimate.outputTokens, 60);
  assert.equal(tested.estimate.tokensEstimated, false);
  assert.equal(tested.estimate.costUsd, estimateCostUsd({ provider: 'gemini', model: 'gemini-3.8-flash', inputTokens: 100, outputTokens: 60 }).costUsd);
  assert.equal(tested.state.usage.requests, 1);
  assert.equal(tested.state.usage.costUsd, 0.0003);

  const models = await service.listModels({});
  assert.deepEqual(models.models, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);

  const tasks = await service.generate({ kind: 'tasks', text: 'Mathe lernen bis Donnerstag', subjects: ['Mathematik'] });
  assert.equal(tasks.kind, 'tasks');
  assert.deepEqual(tasks.result.tasks, [
    { title: 'Mathe lernen', dueDate: '2026-12-24', priority: 'high', subject: 'Mathematik' },
  ]);
  assert.equal(tasks.state.usage.requests, 2);

  const project = await service.generate({ kind: 'project', text: 'Portfolio-Website bauen' });
  assert.equal(project.result.project.title, 'Website');
  assert.equal(project.result.project.steps.length, 1);

  const extracted = await service.extractText({ mime: 'image/jpeg', base64: 'aGVsbG8=', fileName: 'foto.jpg' });
  assert.match(extracted.text, /Satz des Pythagoras/);
  assert.equal(extracted.fileName, 'foto.jpg');

  const notes = await service.createStudyNotes({
    subjectName: 'Mathematik',
    examTitle: 'Abschlussprüfung',
    sources: [SOURCE],
  });
  assert.equal(notes.result.title, 'Pythagoras kompakt');
  assert.equal(notes.result.sections[0].points[0].sourceIds[0], 'mat-1');
  assert.equal(notes.result.sections[0].points[0].supplement, false);
  assert.equal(notes.result.sections[0].points[1].supplement, true);
  assert.equal(notes.result.sections[0].points[1].sourceIds.length, 0);
  assert.deepEqual(notes.sourceMaterials, [{ id: 'mat-1', title: 'Pythagoras', kind: 'material', code: 'M1' }]);

  const cards = await service.createFlashcards({ topic: 'Mathematik', sources: [SOURCE] });
  assert.equal(cards.result.cards.length, 2, 'doppelte Karten werden verworfen');
  assert.equal(cards.result.cards[0].sourceIds[0], 'mat-1');
  assert.deepEqual(cards.sources, [{ id: 'mat-1', title: 'Pythagoras', kind: 'material', code: 'M1' }]);

  const quiz = await service.createQuiz({
    topic: 'Pythagoras',
    subjectName: 'Mathematik',
    examTitle: '',
    sources: [SOURCE],
  });
  assert.equal(quiz.result.questions.length, 4);
  assert.deepEqual(
    quiz.result.questions.map((question) => question.type),
    ['mc', 'open', 'mc', 'open'],
  );
  assert.equal(quiz.result.questions[0].answer, 'a² + b² = c²');
  assert.equal(quiz.result.questions[0].sourceQuote, 'Satz des Pythagoras: a² + b² = c²');
  assert.equal(quiz.result.questions[1].sourceQuote, '', 'erfundener Beleg wird verworfen');

  const graded = await service.gradeQuizAnswer({
    prompt: 'Was besagt der Satz des Pythagoras?',
    modelAnswer: 'Die Summe der Kathetenquadrate ist gleich dem Hypotenusenquadrat.',
    userAnswer: 'Kathetenquadrate addieren sich zum Hypotenusenquadrat.',
  });
  assert.equal(graded.result.correct, true);
  assert.equal(graded.result.feedback, 'Inhaltlich richtig.');

  const emptyGrade = await service.gradeQuizAnswer({
    prompt: 'Frage',
    modelAnswer: 'Antwort',
    userAnswer: '',
  });
  assert.equal(emptyGrade.result.correct, false);
  assert.equal(emptyGrade.estimate, null);

  const mockExam = await service.createMockExam({ subjectName: 'Mathematik', sources: [SOURCE] });
  assert.equal(mockExam.result.tasks.length, 3);
  assert.equal(mockExam.result.tasks[1].id, 'T2');

  const mockGrade = await service.gradeMockExam({
    subjectName: 'Mathematik',
    tasks: mockExam.result.tasks,
    answers: { T1: 'a² + b² = c²', T2: 'Halb richtig', T3: 'Im rechtwinkligen Dreieck' },
  });
  assert.equal(mockGrade.result.results[1].points, 1.5);
  assert.equal(mockGrade.result.results[0].criteria.length >= 2, true);
  assert.equal(mockGrade.result.results[0].maxPoints, 4);
  assert.equal(mockGrade.result.results[0].grade >= 1 && mockGrade.result.results[0].grade <= 6, true);

  const state = await service.getState();
  assert.ok(state.usage.costUsd > 0);
  assert.equal(state.usage.month, '2026-12');
  assert.equal(JSON.stringify(state).includes(GOOD_GEMINI_KEY), false);
});

test('Browser-KI: Prüfungstrainer – Einzelaufgabe, Durchlauf, allgemeines Wissen und Lücken', async () => {
  const storage = memoryStorage();
  const mock = { calls: [], network: false };
  const service = createBrowserAiService({
    storage,
    fetchImpl: createGeminiFetch(mock),
    now: () => new Date('2026-12-22T10:00:00Z'),
  });
  await service.updateSettings({ provider: 'gemini', model: 'gemini-3.8-flash', key: GOOD_GEMINI_KEY });

  const general = await service.createMockExam({
    trainerMode: 'single',
    focusTopic: 'Satz des Pythagoras',
    subjectName: 'Mathematik',
    examTitle: 'Abschlussprüfung (10. Klasse)',
    examType: 'Abschlussprüfung',
    allowGeneralKnowledge: true,
    sources: [],
  });
  assert.equal(general.result.tasks.length, 1);
  assert.equal(general.result.tasks[0].minutes, 20);
  assert.equal(general.result.durationMinutes, 20);
  assert.deepEqual(general.sources, []);
  assert.deepEqual(general.result.tasks[0].sourceIds, [], 'erfundene Quelle ohne Material wird verworfen');
  assert.equal(general.result.tasks[0].sourceQuote, '');
  const generalCall = mock.calls.at(-1).body;
  assert.match(generalCall.systemInstruction.parts[0].text, /allgemeinem Lehrplanwissen/);
  assert.match(generalCall.systemInstruction.parts[0].text, /Abschlussprüfung \(10\. Klasse\)/);
  assert.match(generalCall.contents[0].parts[0].text, /keine Materialien vor/);
  assert.match(generalCall.contents[0].parts[0].text, /Konzentriere dich auf das Thema/);

  const gradeSeven = await service.createMockExam({
    trainerMode: 'single',
    focusTopic: 'Terme und Gleichungen',
    subjectName: 'Mathematik',
    examTitle: 'Abschlussprüfung (Klasse 7)',
    examType: 'Abschlussprüfung',
    allowGeneralKnowledge: true,
    sources: [],
    grade: '7',
  });
  assert.equal(gradeSeven.result.tasks.length, 1);
  const gradeSevenCall = mock.calls.at(-1).body;
  const gradeSevenSystem = gradeSevenCall.systemInstruction.parts[0].text;
  const gradeSevenUser = gradeSevenCall.contents[0].parts[0].text;
  assert.match(gradeSevenSystem, /Klasse 7/);
  assert.doesNotMatch(gradeSevenSystem, /10\. Klasse/);
  assert.match(gradeSevenUser, /Niveau: Klasse 7/);
  assert.match(gradeSevenUser, /Lehrplanwissen der Klasse 7/);
  assert.doesNotMatch(gradeSevenUser, /10\. Klasse/);

  await assert.rejects(
    () =>
      service.createMockExam({
        trainerMode: 'single',
        subjectName: 'Mathematik',
        allowGeneralKnowledge: true,
        sources: [],
      }),
    (error) => error instanceof BrowserAiError && error.code === 'validation' && /Thema/.test(error.message),
  );
  await assert.rejects(
    () =>
      service.createMockExam({
        trainerMode: 'single',
        focusTopic: 'Satz des Pythagoras',
        sources: [],
      }),
    (error) => error instanceof BrowserAiError && error.code === 'validation' && /Material/.test(error.message),
  );

  const sourced = await service.createMockExam({
    trainerMode: 'single',
    focusTopic: 'Satz des Pythagoras',
    subjectName: 'Mathematik',
    allowGeneralKnowledge: true,
    sources: [SOURCE],
  });
  assert.equal(sourced.sources.length, 1);
  assert.equal(sourced.result.tasks[0].sourceIds[0], 'mat-1');
  assert.match(mock.calls.at(-1).body.contents[0].parts[0].text, /nur aus diesen Quellen/);

  const full = await service.createMockExam({
    trainerMode: 'full',
    subjectName: 'Mathematik',
    examType: 'Abschlussprüfung',
    allowGeneralKnowledge: true,
    sources: [],
  });
  assert.equal(full.result.tasks.length, 4);
  assert.equal(full.result.durationMinutes, 70);
  assert.deepEqual(full.result.tasks.map((task) => task.minutes), [15, 12, 12, 15]);
  assert.match(mock.calls.at(-1).body.contents[0].parts[0].text, /ganzen Durchlauf/);

  const graded = await service.gradeMockExam({
    subjectName: 'Mathematik',
    tasks: full.result.tasks,
    answers: { T1: 'c = 5 cm', T2: 'h² = p · q', T3: '', T4: '' },
  });
  assert.equal(graded.result.results.length, 4);
  assert.equal(graded.result.results[1].points, 1.5);
  assert.equal(graded.result.results[1].missing, 'Der Rechenweg fehlt.');
  assert.equal(graded.result.results[1].repeat, 'Satz des Pythagoras wiederholen.');
  assert.equal(graded.result.results[0].missing, '');
  const gradeSystem = mock.calls.at(-1).body.systemInstruction.parts[0].text;
  assert.match(gradeSystem, /missing/);
  assert.match(gradeSystem, /repeat/);

  const emptyGrade = await service.gradeMockExam({
    tasks: [full.result.tasks[0]],
    answers: {},
  });
  assert.equal(emptyGrade.result.results[0].points, 0);
  assert.match(emptyGrade.result.results[0].feedback, /Keine Antwort/);
  assert.equal(emptyGrade.result.results[0].missing, 'Die Aufgabe wurde nicht bearbeitet.');
});

test('Browser-KI: Monatslimit stoppt Anfragen und schützt das Budget', async () => {
  const storage = memoryStorage();
  let calls = 0;
  // Expensive fake reply: 100,000 input + 100,000 output tokens cost about 0.45 $.
  const expensiveFetch = async () => {
    calls += 1;
    return jsonResponse(200, {
      candidates: [{ content: { parts: [{ text: 'Hallo, die Verbindung funktioniert.' }] } }],
      usageMetadata: { promptTokenCount: 100000, candidatesTokenCount: 100000 },
    });
  };
  const service = createBrowserAiService({
    storage,
    fetchImpl: expensiveFetch,
    now: () => new Date('2026-12-22T10:00:00Z'),
  });
  await service.updateSettings({ key: GOOD_GEMINI_KEY, limitUsd: 0.01 });

  const first = await service.testConnection({});
  assert.equal(first.estimate.costUsd, 0.45);
  assert.equal(first.state.limitReached, true, 'nach der teuren Anfrage ist das Limit erreicht');
  assert.equal(calls, 1);

  await assert.rejects(() => service.testConnection({}), (error) => {
    assert.equal(error.code, 'limit_reached');
    assert.match(error.message, /Monatslimit/);
    return true;
  });
  await assert.rejects(() => service.createStudyNotes({ sources: [SOURCE] }), (error) => {
    assert.equal(error.code, 'limit_reached');
    return true;
  });
  assert.equal(calls, 1, 'am Limit geht keine Anfrage an den Anbieter');

  await service.updateSettings({ limitUsd: 8 });
  const tested = await service.testConnection({});
  assert.match(tested.reply, /Verbindung funktioniert/);
  assert.equal(calls, 2);
  assert.equal(tested.state.limitReached, false);
});

test('Browser-KI: OpenAI-kompatibel mit CORS-Fall (ungültiger Schlüssel) und Erfolg', async () => {
  const storage = memoryStorage();
  const calls = [];
  let mode = 'invalid';
  const fakeFetch = async (url, options = {}) => {
    const target = String(url);
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url: target, method: options.method || 'GET', headers: options.headers || {}, body });
    if (mode === 'invalid') {
      // Like a browser: the 401 error response has no CORS header, so fetch throws.
      if (target.endsWith('/chat/completions')) throw new TypeError('Failed to fetch');
      return jsonResponse(401, { error: { message: 'Incorrect API key provided.' } });
    }
    if (mode === 'retry400' && body && 'response_format' in body) {
      return jsonResponse(400, { error: { message: 'Unsupported parameter: response_format' } });
    }
    const system = Array.isArray(body?.messages)
      ? String(body.messages.find((message) => message.role === 'system')?.content || '')
      : '';
    const content = system.includes('Verbindungstest')
      ? 'Hallo, die Verbindung funktioniert.'
      : JSON.stringify({ cards: [{ front: 'F', back: 'B', sources: ['M1'] }] });
    return jsonResponse(200, {
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 120, completion_tokens: 30 },
    });
  };
  const service = createBrowserAiService({ storage, fetchImpl: fakeFetch });
  await service.updateSettings({
    provider: 'openai',
    model: 'gpt-6-luna',
    baseUrl: 'https://api.openai.com/v1',
    key: 'wrong-key',
  });

  await assert.rejects(() => service.testConnection({}), (error) => {
    assert.equal(error.code, 'invalid_key');
    assert.match(error.message, /Schlüssel wurde vom Anbieter nicht angenommen/);
    return true;
  });
  assert.ok(calls.some((call) => call.url === 'https://api.openai.com/v1/models'));

  mode = 'retry400';
  const cards = await service.createFlashcards({ sources: [SOURCE] });
  assert.equal(cards.result.cards.length, 1);
  const posts = calls.filter((call) => call.url.endsWith('/chat/completions'));
  assert.equal(posts.at(-2).headers.Authorization, 'Bearer wrong-key');
  assert.ok('response_format' in posts.at(-2).body);
  assert.ok('max_completion_tokens' in posts.at(-1).body, '400 mit altem Parameter nutzt den neuen Parameter');

  mode = 'ok';
  await service.updateSettings({ key: GOOD_OPENAI_KEY, provider: 'openai' });
  const tested = await service.testConnection({});
  assert.match(tested.reply, /Verbindung funktioniert/);
  assert.equal(tested.state.settings.provider, 'openai');
});

test('Browser-KI: Netzfehler, Timeout und ungültiger Schlüssel ergeben klare Meldungen', async () => {
  const storage = memoryStorage();
  let mode = 'network';
  const fakeFetch = async (url, options = {}) => {
    if (mode === 'network') throw new TypeError('Failed to fetch');
    if (mode === 'timeout') {
      return new Promise((resolve, reject) => {
        options.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    }
    return jsonResponse(400, { error: { message: 'API key not valid.' } });
  };
  const service = createBrowserAiService({ storage, fetchImpl: fakeFetch, timeoutMs: 25 });
  await service.updateSettings({ key: GOOD_GEMINI_KEY });

  await assert.rejects(() => service.testConnection({}), (error) => {
    assert.equal(error.code, 'network');
    assert.match(error.message, /nicht erreichbar/);
    return true;
  });

  mode = 'timeout';
  const started = Date.now();
  await assert.rejects(() => service.testConnection({}), (error) => {
    assert.equal(error.code, 'timeout');
    assert.match(error.message, /antwortet nicht/);
    return true;
  });
  assert.ok(Date.now() - started < 2000, 'Timeout beendet den Ladezustand schnell');

  mode = 'badkey';
  await assert.rejects(() => service.testConnection({}), (error) => {
    assert.equal(error.code, 'invalid_key');
    return true;
  });

  // Ungültige Eingaben werden vor jedem Netzzugriff abgefangen.
  await service.updateSettings({ provider: 'openai', baseUrl: 'http://example.com/v1', key: GOOD_OPENAI_KEY }).then(
    () => assert.fail('http im Online-Betrieb muss abgelehnt werden'),
    (error) => {
      assert.equal(error.code, 'validation');
      assert.match(error.message, /https/);
    },
  );
  await assert.rejects(
    () => service.updateSettings({ provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'bad model!' }),
    (error) => {
      assert.equal(error.code, 'validation');
      return true;
    },
  );
});

test('Browser-Dateien: Fotos bleiben lokal und liefern eine Vorschau-URL', async () => {
  await resetBrowserFilesForTests();
  const saved = await saveBrowserFile({
    name: 'tafel.jpg',
    mime: 'image/jpeg',
    dataBase64: 'aGVsbG8=',
  });
  assert.equal(saved.file.kind, 'image');
  assert.equal(saved.file.mime, 'image/jpeg');
  assert.match(saved.file.fileId, /^[a-f0-9]{24}\.jpg$/, 'Kennung passt zum Dateimuster der Lern-Normalisierung');
  const learning = normalizeLearning({
    subjects: [],
    materials: [
      {
        id: 'material-1',
        subjectId: '',
        title: 'Tafel',
        kind: 'image',
        text: '',
        fileId: saved.file.fileId,
        fileName: 'tafel.jpg',
        mime: 'image/jpeg',
        size: saved.file.size,
        textOrigin: 'none',
        createdAt: '2026-12-22T10:00:00.000Z',
        updatedAt: '2026-12-22T10:00:00.000Z',
      },
    ],
  });
  assert.equal(learning.materials[0].fileId, saved.file.fileId, 'Normalisierung behält die Browser-Datei-ID');
  assert.equal(browserFileUrl(saved.file.fileId), 'data:image/jpeg;base64,aGVsbG8=');
  assert.equal(readBrowserFile(saved.file.fileId)?.name, 'tafel.jpg');

  await assert.rejects(
    () => saveBrowserFile({ name: 'skript.pdf', mime: 'application/pdf', dataBase64: 'aGVsbG8=' }),
          /PDFs lädst du in der PC-App/,
  );

  await deleteBrowserFile(saved.file.fileId);
  assert.equal(browserFileUrl(saved.file.fileId), '');
  assert.equal(readBrowserFile(saved.file.fileId), null);
  await resetBrowserFilesForTests();
});

after(async () => {
  await resetBrowserFilesForTests();
});
