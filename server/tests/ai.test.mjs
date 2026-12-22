import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createAppServer } from '../app.mjs';
import { AiError, createAiService, estimateCostUsd, priceFor } from '../lib/ai.mjs';

const GOOD_GEMINI_KEY = 'gemini-test-key-AAA111';
const GOOD_DEEPSEEK_KEY = 'deepseek-test-key-BBB222';
const GOOD_OPENAI_KEY = 'openai-test-key-CCC333';

let tmpRoot;
let dataDir;
let distDir;
let appServer;
let appPort;
let appBase;

/** Shared fake provider state; the fake fetch below plays all three providers. */
const mock = {
  calls: [],
  network: false,
  timeout: false,
  modelsStatus: 200,
  requireMaxCompletionTokens: false,
  emptyReply: false,
  reply: null,
  usage: { prompt: 500, completion: 200, thoughts: 50 },
};

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

/**
 * Attrappe: simulates Google Gemini, DeepSeek and an OpenAI-compatible API.
 * It deliberately echoes the received key in auth errors, so the tests can
 * prove that neither keys nor upstream texts ever reach the browser.
 */
async function fakeFetch(url, options = {}) {
  const target = String(url);
  const method = options.method || 'GET';
  const headers = options.headers || {};
  let body = null;
  if (options.body) {
    try {
      body = JSON.parse(options.body);
    } catch {
      body = null;
    }
  }
  mock.calls.push({ url: target, method, headers, body });

  if (mock.network) throw new TypeError('fetch failed');
  if (mock.timeout) {
    const error = new Error('The operation was aborted due to timeout');
    error.name = 'TimeoutError';
    throw error;
  }

  const isGemini = target.startsWith('https://generativelanguage.googleapis.com/');
  const key = isGemini
    ? headers['x-goog-api-key'] || ''
    : String(headers.Authorization || '').replace(/^Bearer\s+/i, '');
  const expected =
    isGemini || target.startsWith('https://api.deepseek.com')
      ? isGemini
        ? GOOD_GEMINI_KEY
        : GOOD_DEEPSEEK_KEY
      : GOOD_OPENAI_KEY;

  const authFailure = () =>
    jsonResponse(401, {
      error: {
        message: `Incorrect API key provided: ${key}. Check your key at the provider dashboard.`,
        type: 'invalid_request_error',
        code: 'invalid_api_key',
        status: 'UNAUTHENTICATED',
      },
    });

  // ---- Gemini ----
  if (isGemini) {
    if (key !== expected) return authFailure();
    if (method === 'GET' && target.includes('/models')) {
      return jsonResponse(200, {
        models: [
          { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-flash-tts', supportedGenerationMethods: ['generateContent'] },
        ],
      });
    }
    if (method === 'POST' && target.includes(':generateContent')) {
      const text = mock.reply ?? 'Hallo! Die Verbindung zu Tagesklar funktioniert.';
      return jsonResponse(200, {
        candidates: [{ content: { parts: mock.emptyReply ? [] : [{ text }] } }],
        usageMetadata: {
          promptTokenCount: mock.usage.prompt,
          candidatesTokenCount: mock.emptyReply ? 0 : mock.usage.completion,
          thoughtsTokenCount: mock.emptyReply ? 0 : mock.usage.thoughts,
        },
      });
    }
    return jsonResponse(404, { error: { message: 'not found' } });
  }

  // ---- OpenAI-compatible (DeepSeek and custom base URL) ----
  if (key !== expected) return authFailure();
  if (method === 'GET' && target.endsWith('/models')) {
    if (mock.modelsStatus !== 200) {
      return jsonResponse(mock.modelsStatus, { error: { message: 'Not found' } });
    }
    if (target.startsWith('https://api.deepseek.com')) {
      return jsonResponse(200, {
        data: [{ id: 'deepseek-v4-pro' }, { id: 'deepseek-flash' }],
      });
    }
    return jsonResponse(200, { data: [{ id: 'gpt-6-luna' }, { id: 'gpt-6.1-terra' }] });
  }
  if (method === 'POST' && target.endsWith('/chat/completions')) {
    if (mock.requireMaxCompletionTokens && body && body.max_tokens !== undefined) {
      return jsonResponse(400, {
        error: {
          message: 'Unsupported parameter: max_tokens is not supported with this model. Use max_completion_tokens instead.',
          type: 'invalid_request_error',
        },
      });
    }
    const text = mock.reply ?? 'Hallo! Die Verbindung zu Tagesklar funktioniert.';
    return jsonResponse(200, {
      choices: [{ message: { role: 'assistant', content: mock.emptyReply ? '' : text } }],
      usage: {
        prompt_tokens: mock.usage.prompt,
        completion_tokens: mock.emptyReply ? 0 : mock.usage.completion,
      },
    });
  }

  return jsonResponse(404, { error: { message: 'not found' } });
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function api(pathname, { method = 'GET', body } = {}) {
  const response = await fetch(`${appBase}${pathname}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data, text: JSON.stringify(data) };
}

before(async () => {
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tagesklar-ai-test-'));
  dataDir = path.join(tmpRoot, 'data');
  distDir = path.join(tmpRoot, 'dist');
  await fs.mkdir(distDir, { recursive: true });
  await fs.writeFile(path.join(distDir, 'index.html'), '<!doctype html><title>Tagesklar Test</title>');
  appServer = createAppServer({ dataDir, distDir, aiFetch: fakeFetch });
  appPort = await listen(appServer);
  appBase = `http://127.0.0.1:${appPort}`;
});

after(async () => {
  try {
    appServer?.close();
    appServer?.closeAllConnections?.();
  } catch {
    // ignore
  }
  if (tmpRoot) await fs.rm(tmpRoot, { recursive: true, force: true });
});

beforeEach(() => {
  mock.calls.length = 0;
  mock.network = false;
  mock.timeout = false;
  mock.modelsStatus = 200;
  mock.requireMaxCompletionTokens = false;
  mock.emptyReply = false;
  mock.reply = null;
  mock.usage = { prompt: 500, completion: 200, thoughts: 50 };
});

// ---------------------------------------------------------------------------

test('AI: initial state is public only, default limit 8 USD, no key needed to look', async () => {
  const state = await api('/api/ai');
  assert.equal(state.status, 200);
  assert.equal(state.data.ok, true);
  assert.equal(state.data.settings.provider, 'gemini');
  assert.equal(state.data.settings.model, 'gemini-3.8-flash');
  assert.equal(state.data.settings.limitUsd, 8);
  assert.equal(state.data.settings.hasKey, false);
  assert.deepEqual(state.data.settings.hasKeys, { gemini: false, deepseek: false, openai: false });
  assert.equal(state.data.usage.costUsd, 0);
  assert.equal(state.data.usage.requests, 0);
  assert.equal(state.data.limitReached, false);
  assert.equal('keys' in state.data, false);
  assert.ok(Array.isArray(state.data.pricing) && state.data.pricing.length > 5);
  const providers = state.data.providers.map((item) => item.id);
  assert.deepEqual(providers, ['gemini', 'deepseek', 'openai']);
  assert.match(state.data.freeKeyUrl, /aistudio\.google\.com/);

  // Price table is included and has a fallback row per provider.
  assert.ok(state.data.pricing.some((row) => row.model === 'deepseek-flash' && row.inputPerM === 0.3));
  assert.ok(state.data.pricing.some((row) => row.provider === 'openai' && row.fallback));
});

test('AI: without a key every action answers with a clear German hint and no crash', async () => {
  const generate = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Mathe bis Freitag' },
  });
  assert.equal(generate.status, 400);
  assert.equal(generate.data.code, 'missing_key');
  assert.match(generate.data.error, /Schlüssel/);

  const models = await api('/api/ai/models', { method: 'POST', body: {} });
  assert.equal(models.status, 400);
  assert.match(models.data.error, /Schlüssel/);

  const testCall = await api('/api/ai/test', { method: 'POST', body: {} });
  assert.equal(testCall.status, 400);
  assert.match(testCall.data.error, /Schlüssel/);

  const badKind = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'irgendwas', text: 'x' },
  });
  assert.equal(badKind.status, 400);
  assert.match(badKind.data.error, /Aufgaben oder ein Projekt/);

  assert.equal(mock.calls.length, 0);
});

test('AI: settings validation and monthly limit can be changed and saved', async () => {
  const saved = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 5.5 } });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.state.settings.limitUsd, 5.5);

  const negative = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: -1 } });
  assert.equal(negative.status, 400);
  assert.match(negative.data.error, /Monatslimit/);

  // Values between 0 and 0.01 are refused instead of silently becoming 0.
  const tooSmall = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 0.005 } });
  assert.equal(tooSmall.status, 400);
  assert.match(tooSmall.data.error, /mindestens 0,01 US-Dollar/);
  const stillSmall = await api('/api/ai');
  assert.equal(stillSmall.data.settings.limitUsd, 5.5);

  const tooBig = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 100000.01 } });
  assert.equal(tooBig.status, 400);
  assert.match(tooBig.data.error, /Monatslimit/);

  const badProvider = await api('/api/ai/settings', {
    method: 'PUT',
    body: { provider: 'unbekannt' },
  });
  assert.equal(badProvider.status, 400);
  assert.match(badProvider.data.error, /Anbieter/);

  const badUrl = await api('/api/ai/settings', {
    method: 'PUT',
    body: { provider: 'openai', model: 'gpt-6-luna', baseUrl: 'ftp://example.org/v1' },
  });
  assert.equal(badUrl.status, 400);
  assert.match(badUrl.data.error, /API-Adresse/);

  const credsInUrl = await api('/api/ai/settings', {
    method: 'PUT',
    body: { provider: 'openai', model: 'gpt-6-luna', baseUrl: 'https://user:pw@example.org/v1', key: 'x' },
  });
  assert.equal(credsInUrl.status, 400);
  assert.match(credsInUrl.data.error, /ohne Benutzername und Passwort/);

  const badModel = await api('/api/ai/settings', {
    method: 'PUT',
    body: { provider: 'gemini', model: 'böse modelle!' },
  });
  assert.equal(badModel.status, 400);
  assert.match(badModel.data.error, /Modellname/);

  const reset = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 8 } });
  assert.equal(reset.data.state.settings.limitUsd, 8);
  assert.equal(mock.calls.length, 0);
});

test('AI: wrong key gives a German message and never echoes the key or upstream text', async () => {
  const wrongKey = 'sk-falsch-GEHEIM-999';
  const failed = await api('/api/ai/test', {
    method: 'POST',
    body: { provider: 'gemini', model: 'gemini-3.8-flash', key: wrongKey },
  });
  assert.equal(failed.status, 401);
  assert.equal(failed.data.code, 'invalid_key');
  assert.match(failed.data.error, /Schlüssel wurde vom Anbieter nicht angenommen/);
  assert.equal(failed.text.includes(wrongKey), false);
  assert.equal(failed.text.includes('Incorrect API key'), false);
  assert.equal(failed.text.includes('UNAUTHENTICATED'), false);

  // A failed test does not store the wrong key or config.
  const state = await api('/api/ai');
  assert.equal(state.data.settings.hasKey, false);
  assert.equal(state.data.usage.requests, 0);
  assert.equal(JSON.stringify(state.data).includes(wrongKey), false);

  // Key stays out of the URL.
  const call = mock.calls[0];
  assert.equal(call.url.includes(wrongKey), false);
  assert.equal(call.headers['x-goog-api-key'], wrongKey);
  assert.equal(call.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
});

test('AI: no network and timeouts give clear German messages', async () => {
  mock.network = true;
  const offline = await api('/api/ai/test', {
    method: 'POST',
    body: { provider: 'gemini', model: 'gemini-3.8-flash', key: GOOD_GEMINI_KEY },
  });
  assert.equal(offline.status, 502);
  assert.equal(offline.data.code, 'network');
  assert.match(offline.data.error, /nicht erreichbar/);
  assert.equal(offline.text.includes(GOOD_GEMINI_KEY), false);

  mock.network = false;
  mock.timeout = true;
  const timeout = await api('/api/ai/test', {
    method: 'POST',
    body: { provider: 'gemini', model: 'gemini-3.8-flash', key: GOOD_GEMINI_KEY },
  });
  assert.equal(timeout.status, 504);
  assert.equal(timeout.data.code, 'timeout');
  assert.match(timeout.data.error, /antwortet nicht/);
  mock.timeout = false;

  const state = await api('/api/ai');
  assert.equal(state.data.settings.hasKey, false);
});

test('AI: successful connection test stores the key on the PC only and shows the reply', async () => {
  mock.reply = 'Hallo Phil, die Verbindung steht!';
  const ok = await api('/api/ai/test', {
    method: 'POST',
    body: {
      provider: 'gemini',
      model: 'gemini-3.8-flash',
      key: `  ${GOOD_GEMINI_KEY}\n`,
    },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.ok, true);
  assert.equal(ok.data.reply, 'Hallo Phil, die Verbindung steht!');
  assert.equal(ok.data.state.settings.hasKey, true);
  assert.equal(ok.data.state.settings.hasKeys.gemini, true);
  assert.equal(ok.data.state.settings.hasKeys.deepseek, false);
  assert.equal(ok.data.state.settings.model, 'gemini-3.8-flash');
  assert.equal(ok.data.estimate.kind, 'test');
  assert.equal(ok.data.estimate.inputTokens, 500);
  assert.equal(ok.data.estimate.outputTokens, 250); // candidates + thoughts
  assert.equal(ok.data.estimate.tokensEstimated, false);
  // 500/1e6*0.75 + 250/1e6*3.75 = 0.0013125
  assert.equal(ok.data.estimate.costUsd, 0.001313);
  assert.equal(ok.data.state.usage.requests, 1);
  assert.equal(ok.data.state.usage.costUsd, 0.001313);
  assert.equal(ok.data.state.usage.last.kind, 'test');

  // Key never in a response; it lives in server/.data/ai.json.
  assert.equal(ok.text.includes(GOOD_GEMINI_KEY), false);
  const pub = await api('/api/ai');
  assert.equal(pub.text.includes(GOOD_GEMINI_KEY), false);
  assert.equal(pub.text.includes('"keys"'), false);
  const stored = JSON.parse(await fs.readFile(path.join(dataDir, 'ai.json'), 'utf8'));
  assert.equal(stored.keys.gemini, GOOD_GEMINI_KEY);
  assert.equal(stored.limitUsd, 8);

  // The prompt was sent with header auth and a system instruction.
  const call = mock.calls[0];
  assert.equal(call.headers['x-goog-api-key'], GOOD_GEMINI_KEY);
  assert.equal(call.body.generationConfig.maxOutputTokens, 400);
  assert.match(call.body.systemInstruction.parts[0].text, /Verbindungstest/);
});

test('AI: model list from Gemini and OpenAI-compatible, with clear hint when unsupported', async () => {
  const gemini = await api('/api/ai/models', { method: 'POST', body: {} });
  assert.equal(gemini.status, 200);
  assert.equal(gemini.data.provider, 'gemini');
  assert.deepEqual(gemini.data.models, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);

  // OpenAI-compatible with typed key and own base URL (not saved by loading models).
  const openai = await api('/api/ai/models', {
    method: 'POST',
    body: {
      provider: 'openai',
      baseUrl: 'https://api.example.test/v1',
      key: GOOD_OPENAI_KEY,
    },
  });
  assert.equal(openai.status, 200);
  assert.deepEqual(openai.data.models, ['gpt-6-luna', 'gpt-6.1-terra']);
  const call = mock.calls.find((entry) => entry.url === 'https://api.example.test/v1/models');
  assert.ok(call);
  assert.equal(call.headers.Authorization, `Bearer ${GOOD_OPENAI_KEY}`);
  assert.equal(openai.data.state.settings.provider, 'gemini');

  // DeepSeek uses its own base URL.
  const deepseek = await api('/api/ai/models', {
    method: 'POST',
    body: { provider: 'deepseek', key: GOOD_DEEPSEEK_KEY },
  });
  assert.equal(deepseek.status, 200);
  assert.deepEqual(deepseek.data.models, ['deepseek-flash', 'deepseek-v4-pro']);

  // Provider without a model endpoint.
  mock.modelsStatus = 404;
  const unsupported = await api('/api/ai/models', {
    method: 'POST',
    body: { provider: 'openai', baseUrl: 'https://api.example.test/v1', key: GOOD_OPENAI_KEY },
  });
  assert.equal(unsupported.status, 502);
  assert.equal(unsupported.data.code, 'models_unsupported');
  assert.match(unsupported.data.error, /keine Modellliste/);
  assert.match(unsupported.data.error, /von Hand/);
  mock.modelsStatus = 200;

  // Wrong key on list gives invalid_key.
  const wrong = await api('/api/ai/models', {
    method: 'POST',
    body: { provider: 'openai', baseUrl: 'https://api.example.test/v1', key: 'falsch-123' },
  });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.code, 'invalid_key');
  assert.equal(wrong.text.includes('falsch-123'), false);
});

test('AI: tasks preview normalises dates, priorities and drops unclear items', async () => {
  mock.reply = JSON.stringify({
    tasks: [
      { title: 'Mathe-Blatt 7 lösen', dueDate: '2026-12-22', priority: 'high', subject: 'Mathematik' },
      { title: 'Vokabeln Unit 4 wiederholen', dueDate: '', priority: 'niedrig', subject: '' },
      { title: '   ', dueDate: '2026-12-23', priority: 'high', subject: 'Physik' },
      { title: 'Portfolio: Über-mich-Text schreiben', dueDate: '22.12.2026', priority: 'mittel', subject: 'Portfolio-Website' },
      { title: 'Datum testen', dueDate: '2026-02-31', priority: 'hoch', subject: '' },
    ],
  });
  const result = await api('/api/ai/generate', {
    method: 'POST',
    body: {
      kind: 'tasks',
      text: 'Mathe Blatt 7 bis Dienstag, wichtig. Vokabeln Unit 4 lernen.',
      projects: ['Portfolio-Website'],
      subjects: ['Mathematik'],
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.kind, 'tasks');
  const tasks = result.data.result.tasks;
  assert.equal(tasks.length, 4);
  assert.deepEqual(tasks[0], {
    title: 'Mathe-Blatt 7 lösen',
    dueDate: '2026-12-22',
    priority: 'high',
    subject: 'Mathematik',
  });
  assert.deepEqual(tasks[1], {
    title: 'Vokabeln Unit 4 wiederholen',
    dueDate: '',
    priority: 'normal',
    subject: '',
  });
  assert.equal(tasks[2].dueDate, '2026-12-22'); // 22.12.2026 -> ISO
  assert.equal(tasks[2].priority, 'medium');
  assert.equal(tasks[2].subject, 'Portfolio-Website');
  assert.equal(tasks[3].dueDate, ''); // impossible date -> stays empty instead of invented
  assert.equal(tasks[3].priority, 'high');

  // Prompt: JSON mode, German instructions, context names, today's date.
  const call = mock.calls[0];
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json');
  const system = call.body.systemInstruction.parts[0].text;
  assert.match(system, /"Portfolio-Website"/);
  assert.match(system, /"Mathematik"/);
  assert.match(system, /Heute ist/);
  assert.match(call.body.contents[0].parts[0].text, /Mathe Blatt 7/);

  // Usage from provider tokens (prompt 500, completion 200 + thoughts 50) at gemini-3.8-flash rates.
  assert.equal(result.data.estimate.costUsd, 0.001313);
  assert.equal(result.data.state.usage.requests, 2);
  assert.equal(result.data.state.usage.last.kind, 'tasks');
  assert.equal(result.text.includes(GOOD_GEMINI_KEY), false);

  // Tolerates code fences / prose around the JSON.
  mock.reply = 'Hier ist das Ergebnis:\n```json\n{"tasks":[{"title":"Aus Fence","dueDate":"","priority":"normal","subject":""}]}\n```';
  const fenced = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Einfach mal etwas' },
  });
  assert.equal(fenced.status, 200);
  assert.equal(fenced.data.result.tasks[0].title, 'Aus Fence');
});

test('AI: unreadable or empty answers are German errors, tokens are still counted', async () => {
  const before = await api('/api/ai');
  const requestsBefore = before.data.usage.requests;

  mock.reply = 'Tut mir leid, das habe ich nicht als JSON verstanden.';
  const bad = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Irgendein Text' },
  });
  assert.equal(bad.status, 502);
  assert.equal(bad.data.code, 'bad_ai_response');
  assert.match(bad.data.error, /konnte nicht gelesen werden/);
  assert.equal(bad.data.state.usage.requests, requestsBefore + 1);

  mock.reply = '{"tasks":[]}';
  const empty = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Nur ein Grußtext' },
  });
  assert.equal(empty.status, 422);
  assert.equal(empty.data.code, 'empty_ai_result');
  assert.match(empty.data.error, /keine Aufgaben erkannt/);
  assert.equal(empty.data.state.usage.requests, requestsBefore + 2);

  mock.reply = '{"project":{"title":"","steps":[]}}';
  const emptyProject = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'project', text: 'Irgendwas' },
  });
  assert.equal(emptyProject.status, 422);
  assert.match(emptyProject.data.error, /kein Projekt erkennen/);

  const tooLong = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'x'.repeat(8001) },
  });
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.data.error, /zu lang/);

  const nothing = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: '   ' },
  });
  assert.equal(nothing.status, 400);
  assert.match(nothing.data.error, /Liste oder einen Text/);
});

test('AI: an empty 200 reply is a German error, but its tokens are still counted', async () => {
  const before = await api('/api/ai');
  const requestsBefore = before.data.usage.requests;
  const costBefore = before.data.usage.costUsd;

  mock.emptyReply = true;
  mock.reply = null;
  const emptyTasks = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Antwort kommt leer zurück' },
  });
  assert.equal(emptyTasks.status, 502);
  assert.equal(emptyTasks.data.code, 'empty_response');
  assert.match(emptyTasks.data.error, /keine Antwort geliefert/);
  assert.equal(emptyTasks.data.state.usage.requests, requestsBefore + 1);
  assert.ok(emptyTasks.data.state.usage.costUsd > costBefore);

  const emptyTest = await api('/api/ai/test', { method: 'POST', body: {} });
  assert.equal(emptyTest.status, 502);
  assert.equal(emptyTest.data.code, 'empty_response');
  assert.match(emptyTest.data.error, /keine Antwort geliefert/);
  assert.equal(emptyTest.data.state.usage.requests, requestsBefore + 2);
  mock.emptyReply = false;
});

test('AI: cross-site and simple-form requests cannot forward a stored key', async () => {
  // Save a valid OpenAI-compatible key so the server would have one to forward.
  const saved = await api('/api/ai/settings', {
    method: 'PUT',
    body: {
      provider: 'openai',
      baseUrl: 'https://api.example.test/v1',
      model: 'gpt-6-luna',
      key: GOOD_OPENAI_KEY,
    },
  });
  assert.equal(saved.status, 200);
  mock.calls.length = 0;

  const attackBody = JSON.stringify({
    provider: 'openai',
    baseUrl: 'https://evil.example/v1',
    model: 'gpt-6-luna',
  });

  // 1. Foreign origin, simple text/plain body (no CORS preflight).
  const foreignPlain = await fetch(`${appBase}/api/ai/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Origin: 'https://evil.example' },
    body: attackBody,
  });
  assert.equal(foreignPlain.status, 403);
  const foreignPlainData = await foreignPlain.json();
  assert.equal(foreignPlainData.code, 'forbidden');
  assert.match(foreignPlainData.error, /fremden Seite/);

  // 2. Foreign origin, JSON body.
  const foreignJson = await fetch(`${appBase}/api/ai/models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: attackBody,
  });
  assert.equal(foreignJson.status, 403);

  // 3. Sandboxed/null origin.
  const nullOrigin = await fetch(`${appBase}/api/ai/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'null' },
    body: attackBody,
  });
  assert.equal(nullOrigin.status, 403);

  // 4. text/plain without any Origin (local tool) is refused as well.
  const plainLocal = await fetch(`${appBase}/api/ai/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: attackBody,
  });
  assert.equal(plainLocal.status, 415);
  const plainLocalData = await plainLocal.json();
  assert.equal(plainLocalData.code, 'unsupported_media_type');
  assert.match(plainLocalData.error, /als JSON/);

  // None of the refused requests reached the provider.
  assert.equal(mock.calls.length, 0);
  assert.equal(JSON.stringify(foreignPlainData).includes(GOOD_OPENAI_KEY), false);

  // 5. Same-origin browser request with JSON still works.
  const sameOrigin = await fetch(`${appBase}/api/ai/settings`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Origin: appBase,
    },
    body: JSON.stringify({ limitUsd: 8 }),
  });
  assert.equal(sameOrigin.status, 200);

  // 6. Bodyless POST from the app (e.g. calendar sync) is not blocked.
  const bodyless = await fetch(`${appBase}/api/sync/calendar`, { method: 'POST' });
  assert.equal(bodyless.status, 400);
  assert.equal((await bodyless.json()).code, 'not_connected');
});

test('AI: project preview via DeepSeek (V4.1 Flash) with description and first steps', async () => {
  // Save DeepSeek config + key (without a test call).
  const saved = await api('/api/ai/settings', {
    method: 'PUT',
    body: { provider: 'deepseek', model: '', key: GOOD_DEEPSEEK_KEY },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.state.settings.provider, 'deepseek');
  assert.equal(saved.data.state.settings.model, 'deepseek-flash');
  assert.equal(saved.data.state.settings.hasKey, true);
  assert.equal(saved.text.includes(GOOD_DEEPSEEK_KEY), false);

  mock.reply = JSON.stringify({
    project: {
      title: 'Portfolio-Website',
      note: 'Persönliche Seite mit Projekten und Über-mich; Design steht, Inhalte fehlen.',
      steps: [
        { title: 'Über-mich-Text schreiben', dueDate: '', priority: 'normal' },
        { title: 'Projekte auswählen und beschreiben', dueDate: '2026-12-31', priority: 'medium' },
        { title: '   ', dueDate: '', priority: 'normal' },
      ],
      links: ['https://sollte-ignoriert-werden.example'],
    },
  });
  const result = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'project', text: 'Ich will eine Portfolio-Website bauen. Design steht, Inhalte fehlen.' },
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.kind, 'project');
  assert.deepEqual(result.data.result.project, {
    title: 'Portfolio-Website',
    note: 'Persönliche Seite mit Projekten und Über-mich; Design steht, Inhalte fehlen.',
    steps: [
      { title: 'Über-mich-Text schreiben', dueDate: '', priority: 'normal' },
      { title: 'Projekte auswählen und beschreiben', dueDate: '2026-12-31', priority: 'medium' },
    ],
  });
  assert.equal('links' in result.data.result.project, false);

  // Request went to DeepSeek's OpenAI-compatible endpoint with the deepseek-flash model.
  const call = mock.calls.find((entry) => entry.url === 'https://api.deepseek.com/chat/completions');
  assert.ok(call);
  assert.equal(call.headers.Authorization, `Bearer ${GOOD_DEEPSEEK_KEY}`);
  assert.equal(call.body.model, 'deepseek-flash');
  assert.equal(call.body.response_format.type, 'json_object');
  assert.equal(call.body.max_tokens, 3000);
  assert.match(call.body.messages[0].content, /Projekt/);

  // DeepSeek V4.1 Flash price: 0.30 / 1.20 per million tokens; 500 in, 200 out (fake usage).
  assert.equal(result.data.estimate.inputTokens, 500);
  assert.equal(result.data.estimate.outputTokens, 200);
  assert.equal(result.data.estimate.costUsd, 0.00039);
  assert.equal(result.text.includes(GOOD_DEEPSEEK_KEY), false);
  assert.equal(JSON.stringify((await api('/api/ai')).data).includes(GOOD_DEEPSEEK_KEY), false);
});

test('AI: OpenAI-compatible provider with own address and max_completion_tokens fallback', async () => {
  const saved = await api('/api/ai/settings', {
    method: 'PUT',
    body: {
      provider: 'openai',
      baseUrl: 'https://api.example.test/v1',
      model: 'gpt-6-luna',
      key: GOOD_OPENAI_KEY,
    },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.state.settings.baseUrl, 'https://api.example.test/v1');
  assert.equal(saved.data.state.settings.model, 'gpt-6-luna');
  assert.equal(saved.data.state.settings.hasKey, true);

  mock.requireMaxCompletionTokens = true;
  mock.reply = JSON.stringify({
    tasks: [{ title: 'Bericht schreiben', dueDate: '', priority: 'normal', subject: '' }],
  });
  const result = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Bericht schreiben' },
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.result.tasks[0].title, 'Bericht schreiben');

  const chatCalls = mock.calls.filter((entry) => entry.url === 'https://api.example.test/v1/chat/completions');
  assert.equal(chatCalls.length, 2);
  assert.equal(chatCalls[0].body.max_tokens, 2600);
  assert.equal(chatCalls[1].body.max_tokens, undefined);
  assert.equal(chatCalls[1].body.max_completion_tokens, 2600);
  assert.equal(chatCalls[1].body.temperature, undefined);
  assert.equal('response_format' in chatCalls[1].body, false);

  // gpt-6-luna price: 0.10 / 0.50 per million; usage 500 in, 200 out -> 0.00015.
  assert.equal(result.data.estimate.costUsd, 0.00015);
  assert.equal(priceFor('openai', 'irgendein-modell').fallback, true);
  assert.equal(priceFor('gemini', 'models/gemini-3.8-flash').fallback, false);
  assert.equal(priceFor('openai', 'deepseek-flash').inputPerM, 0.3);
  assert.equal(
    estimateCostUsd({ provider: 'deepseek', model: 'deepseek-flash', inputTokens: 1e6, outputTokens: 1e6 }).costUsd,
    1.5,
  );
});

test('AI: wrong key at generate is German, clean and does not count usage', async () => {
  const before = await api('/api/ai');
  const requestsBefore = before.data.usage.requests;

  // Save a wrong key for the OpenAI-compatible provider.
  await api('/api/ai/settings', {
    method: 'PUT',
    body: {
      provider: 'openai',
      baseUrl: 'https://api.example.test/v1',
      model: 'gpt-6-luna',
      key: 'sk-falsch-GENERATE-777',
    },
  });
  const failed = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Aufgabe mit falschem Schlüssel' },
  });
  assert.equal(failed.status, 401);
  assert.equal(failed.data.code, 'invalid_key');
  assert.match(failed.data.error, /Schlüssel wurde vom Anbieter nicht angenommen/);
  assert.equal(failed.text.includes('sk-falsch-GENERATE-777'), false);
  assert.equal(failed.text.includes('Incorrect API key'), false);

  const after = await api('/api/ai');
  assert.equal(after.data.usage.requests, requestsBefore);
  assert.equal(after.data.settings.hasKey, true);
});

test('AI: monthly limit blocks all AI requests before anything is sent', async () => {
  // A bigger request pushes this month's estimate clearly above 0.01 USD.
  await api('/api/ai/settings', {
    method: 'PUT',
    body: {
      provider: 'gemini',
      model: 'gemini-3.8-flash',
      key: GOOD_GEMINI_KEY,
    },
  });
  mock.usage = { prompt: 60000, completion: 3000, thoughts: 1000 };
  mock.reply = JSON.stringify({
    tasks: [{ title: 'Große Anfrage', dueDate: '', priority: 'normal', subject: '' }],
  });
  const big = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Große Anfrage mit vielen Tokens' },
  });
  assert.equal(big.status, 200);
  assert.ok(big.data.state.usage.costUsd > 0.01);

  const limited = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 0.01 } });
  assert.equal(limited.status, 200);
  assert.equal(limited.data.state.limitReached, true);

  mock.calls.length = 0;
  const blocked = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Das darf nicht mehr rausgehen.' },
  });
  assert.equal(blocked.status, 402);
  assert.equal(blocked.data.code, 'limit_reached');
  assert.match(blocked.data.error, /Monatslimit von 0,01\s+\$\s+ist erreicht/);
  assert.match(blocked.data.error, /keine KI-Anfragen mehr/);
  assert.equal(blocked.text.includes(GOOD_GEMINI_KEY), false);

  const testBlocked = await api('/api/ai/test', { method: 'POST', body: {} });
  assert.equal(testBlocked.status, 402);
  assert.equal(testBlocked.data.code, 'limit_reached');

  // Absolutely no provider call happened while the limit was reached.
  assert.equal(mock.calls.length, 0);

  // Loading the model list costs no tokens and still works.
  const models = await api('/api/ai/models', { method: 'POST', body: {} });
  assert.equal(models.status, 200);
  assert.ok(models.data.models.length > 0);

  // Raising the limit unlocks requests again.
  const raised = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 8 } });
  assert.equal(raised.data.state.limitReached, false);
  mock.reply = JSON.stringify({
    tasks: [{ title: 'Wieder erlaubt', dueDate: '', priority: 'normal', subject: '' }],
  });
  mock.calls.length = 0;
  const allowed = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Jetzt wieder erlaubt' },
  });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.data.result.tasks[0].title, 'Wieder erlaubt');
  assert.equal(mock.calls.length, 1);
  assert.ok(allowed.data.state.usage.costUsd > 0.001);
  assert.equal(allowed.data.state.limitReached, false);

  // A limit of 0 blocks immediately.
  const zero = await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 0 } });
  assert.equal(zero.data.state.limitReached, true);
  await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 8 } });
});

test('AI: removing a key deletes it from this PC and keeps the other provider key', async () => {
  const removed = await api('/api/ai/key', { method: 'DELETE', body: { provider: 'gemini' } });
  assert.equal(removed.status, 200);
  assert.equal(removed.data.state.settings.hasKey, false);
  assert.equal(removed.data.state.settings.hasKeys.gemini, false);
  assert.equal(removed.data.state.settings.hasKeys.deepseek, true);
  assert.equal(removed.data.state.settings.hasKeys.openai, true);

  const stored = JSON.parse(await fs.readFile(path.join(dataDir, 'ai.json'), 'utf8'));
  assert.equal(stored.keys.gemini, undefined);
  assert.equal(stored.keys.deepseek, GOOD_DEEPSEEK_KEY);

  const blocked = await api('/api/ai/generate', {
    method: 'POST',
    body: { kind: 'tasks', text: 'Ohne Schlüssel' },
  });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.data.code, 'missing_key');
  assert.equal(mock.calls.length, 0);
});

test('AI: usage is counted per month, a new month unlocks the budget and keeps the key', async () => {
  const dir = path.join(tmpRoot, 'rollover');
  let clock = new Date(2026, 11, 31, 12, 0, 0); // local time, 31 December 2026
  let replyText = 'Hallo! Test im Dezember.';
  const svc = createAiService({
    dataDir: dir,
    fetchImpl: async (url, options) => {
      const request = JSON.parse(options.body);
      if (request.systemInstruction?.parts?.[0]?.text?.includes('Verbindungstest')) {
        return jsonResponse(200, {
          candidates: [{ content: { parts: [{ text: replyText }] } }],
          usageMetadata: { promptTokenCount: 8000, candidatesTokenCount: 4000 },
        });
      }
      throw new Error('unexpected call');
    },
    now: () => clock,
  });

  await svc.updateSettings({
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    key: GOOD_GEMINI_KEY,
    limitUsd: 0.01,
  });
  const december = await svc.testConnection({});
  assert.equal(december.state.usage.month, '2026-12');
  assert.equal(december.state.usage.requests, 1);
  assert.equal(december.state.usage.costUsd, 0.021); // 0.75/3.75 per million, 8000 in + 4000 out
  assert.equal(december.state.limitReached, true);
  await assert.rejects(
    () => svc.testConnection({}),
    (error) => error instanceof AiError && error.status === 402 && error.code === 'limit_reached',
  );

  // New month, same stored key, fresh budget.
  clock = new Date(2027, 0, 1, 0, 0, 5);
  replyText = 'Hallo! Test im Januar.';
  const januaryState = await svc.getState();
  assert.equal(januaryState.usage.month, '2027-01');
  assert.equal(januaryState.usage.requests, 0);
  assert.equal(januaryState.usage.costUsd, 0);
  assert.equal(januaryState.usage.last, null);
  assert.equal(januaryState.limitReached, false);
  assert.equal(januaryState.settings.hasKey, true);

  const january = await svc.testConnection({});
  assert.equal(january.state.usage.month, '2027-01');
  assert.equal(january.state.usage.requests, 1);
  assert.equal(january.state.usage.costUsd, 0.021);

  // Both months are kept on disk, the key is still there and only on disk.
  const stored = JSON.parse(await fs.readFile(svc.file, 'utf8'));
  assert.deepEqual(Object.keys(stored.usage).sort(), ['2026-12', '2027-01']);
  assert.equal(stored.keys.gemini, GOOD_GEMINI_KEY);
  assert.equal(JSON.stringify(january.state).includes(GOOD_GEMINI_KEY), false);
});

test('AI: two parallel requests cannot both pass the limit check', async () => {
  const dir = path.join(tmpRoot, 'race');
  let calls = 0;
  const delayedFetch = async (url, options) => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 80));
    const request = JSON.parse(options.body);
    const isTest = request.systemInstruction?.parts?.[0]?.text?.includes('Verbindungstest');
    const text = isTest
      ? 'Hallo! Paralleler Test.'
      : JSON.stringify({
          tasks: [{ title: 'Eine Aufgabe', dueDate: '', priority: 'normal', subject: '' }],
        });
    return jsonResponse(200, {
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 8000, candidatesTokenCount: 4000 },
    });
  };
  const svc = createAiService({ dataDir: dir, fetchImpl: delayedFetch });
  await svc.updateSettings({
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    key: GOOD_GEMINI_KEY,
    limitUsd: 0.01,
  });

  const settled = await Promise.allSettled([
    svc.generate({ kind: 'tasks', text: 'Erster Auftrag' }),
    svc.generate({ kind: 'tasks', text: 'Zweiter Auftrag' }),
  ]);
  const fulfilled = settled.filter((item) => item.status === 'fulfilled');
  const rejected = settled.filter((item) => item.status === 'rejected');
  assert.equal(calls, 1);
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.code, 'limit_reached');
  assert.equal(rejected[0].reason.status, 402);
  const state = await svc.getState();
  assert.equal(state.usage.requests, 1);
  assert.equal(state.usage.costUsd, 0.021); // 8000 in + 4000 out at 0.75/3.75 per million
  assert.equal(state.limitReached, true);
});
