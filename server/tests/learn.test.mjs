import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createAppServer } from '../app.mjs';
import {
  normalizeFlashcards,
  normalizeMockExam,
  normalizeMockGrade,
  normalizeQuiz,
  normalizeQuizGrade,
  normalizeStudyNote,
} from '../lib/ai.mjs';

const GEMINI_KEY = 'gemini-learn-key-AAA111';
const OPENAI_KEY = 'openai-learn-key-CCC333';

let tmpRoot;
let dataDir;
let distDir;
let appServer;
let appPort;
let appBase;

const mock = {
  calls: [],
  reply: null,
  rejectFile: false,
  network: false,
};

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'latin1');

function jsonResponse(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

/** Attrappe for Gemini and an OpenAI-compatible provider. */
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

  const isGemini = target.startsWith('https://generativelanguage.googleapis.com/');
  const key = isGemini
    ? headers['x-goog-api-key'] || ''
    : String(headers.Authorization || '').replace(/^Bearer\s+/i, '');
  if (isGemini && key !== GEMINI_KEY) {
    return jsonResponse(401, { error: { message: `Incorrect API key: ${key}`, status: 'UNAUTHENTICATED' } });
  }
  if (!isGemini && key !== OPENAI_KEY) {
    return jsonResponse(401, { error: { message: `Incorrect API key: ${key}` } });
  }

  if (isGemini && method === 'POST' && target.includes(':generateContent')) {
    const text = mock.reply ?? 'Standardantwort';
    const meta = { promptTokenCount: 400, candidatesTokenCount: 120, thoughtsTokenCount: 0 };
    return jsonResponse(200, {
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: meta,
    });
  }
  if (!isGemini && method === 'POST' && target.endsWith('/chat/completions')) {
    const last = Array.isArray(body?.messages) ? body.messages[body.messages.length - 1] : null;
    if (mock.rejectFile && last && Array.isArray(last.content)) {
      return jsonResponse(400, { error: { message: 'file parts are not supported' } });
    }
    const text = mock.reply ?? 'Standardantwort';
    return jsonResponse(200, {
      choices: [{ message: { role: 'assistant', content: text } }],
      usage: { prompt_tokens: 300, completion_tokens: 90 },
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

async function api(pathname, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${appBase}${pathname}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const buffer = Buffer.from(await response.arrayBuffer());
    return { status: response.status, data: null, buffer, headers: response.headers };
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data, text: JSON.stringify(data), headers: response.headers };
}

async function configure(provider = 'gemini') {
  const payload =
    provider === 'gemini'
      ? { provider: 'gemini', key: GEMINI_KEY, limitUsd: 8 }
      : {
          provider: 'openai',
          key: OPENAI_KEY,
          baseUrl: 'https://mock.example.test/v1',
          model: 'gpt-6-luna',
          limitUsd: 8,
        };
  const result = await api('/api/ai/settings', { method: 'PUT', body: payload });
  assert.equal(result.status, 200, result.text);
}

async function upload(bytes, name, mime) {
  const result = await api('/api/learn/files', {
    method: 'POST',
    body: { name, mime, dataBase64: bytes.toString('base64') },
  });
  return result;
}

before(async () => {
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tagesklar-learn-test-'));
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
  mock.reply = null;
  mock.rejectFile = false;
  mock.network = false;
});

// ---------------------------------------------------------------------------
// Dateien
// ---------------------------------------------------------------------------

test('Lernen: Datei-Upload prüft echte Bytes, Abruf liefert die Datei, Löschen entfernt sie', async () => {
  const up = await upload(PDF_BYTES, 'Skript Ableitungen.pdf', 'application/pdf');
  assert.equal(up.status, 200, up.text);
  assert.equal(up.data.ok, true);
  assert.match(up.data.file.fileId, /^[a-f0-9]{24}\.pdf$/);
  assert.equal(up.data.file.mime, 'application/pdf');
  assert.equal(up.data.file.kind, 'pdf');
  assert.equal(up.data.file.size, PDF_BYTES.length);
  assert.equal(up.data.file.name, 'Skript Ableitungen.pdf');
  const { fileId } = up.data.file;

  const stored = await fs.readFile(path.join(dataDir, 'learn', 'files', fileId));
  assert.deepEqual(stored, PDF_BYTES);

  const got = await api(`/api/learn/files/${fileId}`);
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'application/pdf');
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(got.headers.get('cache-control'), 'private, max-age=3600');
  assert.deepEqual(got.buffer, PDF_BYTES);

  const head = await fetch(`${appBase}/api/learn/files/${fileId}`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(PDF_BYTES.length));

  const del = await api(`/api/learn/files/${fileId}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.equal(del.data.ok, true);
  const gone = await api(`/api/learn/files/${fileId}`);
  assert.equal(gone.status, 404);
  assert.equal(gone.data.code, 'not_found');
  assert.match(gone.data.error, /nicht mehr/);

  const again = await api(`/api/learn/files/${fileId}`, { method: 'DELETE' });
  assert.equal(again.status, 200);
});

test('Lernen: Bild-Upload, abgelehnte Dateien, Pfadschutz und fremde Herkunft', async () => {
  const img = await upload(JPEG_BYTES, 'IMG_2041.HEIC', 'image/heic');
  assert.equal(img.status, 200, img.text);
  assert.match(img.data.file.fileId, /\.jpg$/);
  assert.equal(img.data.file.mime, 'image/jpeg');
  assert.equal(img.data.file.kind, 'image');
  assert.equal(img.data.file.name, 'IMG_2041.HEIC');
  const preview = await api(`/api/learn/files/${img.data.file.fileId}`);
  assert.equal(preview.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(preview.buffer, JPEG_BYTES);
  await api(`/api/learn/files/${img.data.file.fileId}`, { method: 'DELETE' });

  // Text bytes declared as image: real bytes decide.
  const fake = await api('/api/learn/files', {
    method: 'POST',
    body: { name: 'trick.jpg', mime: 'image/jpeg', dataBase64: Buffer.from('kein bild').toString('base64') },
  });
  assert.equal(fake.status, 400);
  assert.match(fake.data.error, /JPG, PNG, WebP und PDF/);

  const empty = await api('/api/learn/files', {
    method: 'POST',
    body: { name: 'leer.txt', mime: 'text/plain', dataBase64: 'aGVsbG8=' },
  });
  assert.equal(empty.status, 400);

  const badId = await api('/api/learn/files/..%2Fai.json');
  assert.equal(badId.status, 404);
  const badId2 = await api('/api/learn/files/not-a-real-id.pdf');
  assert.equal(badId2.status, 404);

  const otherOrigin = await api('/api/learn/files', {
    method: 'POST',
    headers: { Origin: 'https://example.com' },
    body: { name: 'x.jpg', mime: 'image/jpeg', dataBase64: JPEG_BYTES.toString('base64') },
  });
  assert.equal(otherOrigin.status, 403);
  assert.equal(otherOrigin.data.code, 'forbidden');

  const notJson = await fetch(`${appBase}/api/learn/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'hallo',
  });
  assert.equal(notJson.status, 415);
});

// ---------------------------------------------------------------------------
// Text aus Fotos und PDFs holen
// ---------------------------------------------------------------------------

test('Lernen: Text aus Foto mit Gemini, Zählung als Extraktion, ohne Schlüssel und mit Limit 0', async () => {
  await configure('gemini');
  const img = await upload(JPEG_BYTES, 'Tafelbild.jpg', 'image/jpeg');
  const { fileId } = img.data.file;

  const before = await api('/api/ai');
  mock.reply = 'Ableitungsregeln\nPotenzregel: f(x) = x^n';
  const res = await api('/api/learn/extract', { method: 'POST', body: { fileId, name: 'Tafelbild.jpg' } });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.text, 'Ableitungsregeln\nPotenzregel: f(x) = x^n');
  assert.equal(res.data.estimate.kind, 'extract');
  assert.equal(res.data.state.usage.last.kind, 'extract');
  assert.ok(res.data.state.usage.costUsd > before.data.usage.costUsd);
  assert.equal(res.data.state.usage.requests, before.data.usage.requests + 1);

  assert.equal(mock.calls.length, 1);
  const call = mock.calls[0];
  assert.equal(call.body.generationConfig.maxOutputTokens, 6000);
  const parts = call.body.contents[0].parts;
  assert.equal(parts[0].text, 'Gib den gesamten Text aus diesem Dokument wieder.');
  assert.equal(parts[1].inlineData.mimeType, 'image/jpeg');
  assert.equal(parts[1].inlineData.data, JPEG_BYTES.toString('base64'));
  assert.match(call.body.systemInstruction.parts[0].text, /KEIN_TEXT_ERKANNT/);

  // No readable text: honest error, tokens still counted.
  mock.calls.length = 0;
  mock.reply = 'KEIN_TEXT_ERKANNT';
  const requestsBefore = res.data.state.usage.requests;
  const none = await api('/api/learn/extract', { method: 'POST', body: { fileId } });
  assert.equal(none.status, 422);
  assert.equal(none.data.code, 'empty_ai_result');
  assert.match(none.data.error, /kein lesbarer Text erkannt/);
  assert.equal(none.data.state.usage.requests, requestsBefore + 1);

  // Missing key: no provider call, clear German hint.
  await api('/api/ai/key', { method: 'DELETE', body: { provider: 'gemini' } });
  mock.calls.length = 0;
  const noKey = await api('/api/learn/extract', { method: 'POST', body: { fileId } });
  assert.equal(noKey.status, 400);
  assert.equal(noKey.data.code, 'missing_key');
  assert.equal(mock.calls.length, 0);

  // Limit 0 blocks before any provider call.
  await configure('gemini');
  await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 0 } });
  mock.calls.length = 0;
  const limited = await api('/api/learn/extract', { method: 'POST', body: { fileId } });
  assert.equal(limited.status, 402);
  assert.equal(limited.data.code, 'limit_reached');
  assert.equal(mock.calls.length, 0);
  await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 8 } });

  // Unknown file id.
  const missing = await api('/api/learn/extract', { method: 'POST', body: { fileId: 'a'.repeat(24) + '.jpg' } });
  assert.equal(missing.status, 404);
  await api(`/api/learn/files/${fileId}`, { method: 'DELETE' });
});

test('Lernen: PDF mit Gemini und mit OpenAI-kompatibel (PDF dort nicht lesbar)', async () => {
  await configure('gemini');
  const pdf = await upload(PDF_BYTES, 'Skript.pdf', 'application/pdf');
  const { fileId } = pdf.data.file;

  mock.reply = 'Text aus dem PDF';
  const gem = await api('/api/learn/extract', { method: 'POST', body: { fileId, name: 'Skript.pdf' } });
  assert.equal(gem.status, 200, gem.text);
  assert.equal(gem.data.text, 'Text aus dem PDF');
  const gemPart = mock.calls[0].body.contents[0].parts[1];
  assert.equal(gemPart.inlineData.mimeType, 'application/pdf');
  assert.equal(gemPart.inlineData.data, PDF_BYTES.toString('base64'));

  await configure('openai');
  mock.calls.length = 0;
  mock.reply = 'Text aus PDF über OpenAI';
  mock.rejectFile = true;
  const rejected = await api('/api/learn/extract', { method: 'POST', body: { fileId, name: 'Skript.pdf' } });
  assert.equal(rejected.status, 400, rejected.text);
  assert.equal(rejected.data.code, 'file_unsupported');
  assert.match(rejected.data.error, /PDF-Datei nicht auslesen/);
  assert.match(rejected.data.error, /Google Gemini/);
  // Failed calls are not charged and never echo provider texts.
  assert.ok(!JSON.stringify(rejected.data).includes('file parts'));

  mock.calls.length = 0;
  mock.rejectFile = false;
  const ok = await api('/api/learn/extract', { method: 'POST', body: { fileId, name: 'Skript.pdf' } });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.data.text, 'Text aus PDF über OpenAI');
  assert.equal(mock.calls.length, 1);
  const userContent = mock.calls[0].body.messages[1].content;
  assert.equal(userContent[0].type, 'text');
  assert.equal(userContent[1].type, 'file');
  assert.equal(userContent[1].file.filename, 'Skript.pdf');
  assert.equal(userContent[1].file.file_data, `data:application/pdf;base64,${PDF_BYTES.toString('base64')}`);

  // OpenAI-compatible image goes as image_url data URL.
  const img = await upload(JPEG_BYTES, 'Foto.jpg', 'image/jpeg');
  mock.calls.length = 0;
  const withImage = await api('/api/learn/extract', { method: 'POST', body: { fileId: img.data.file.fileId } });
  assert.equal(withImage.status, 200, withImage.text);
  const imageContent = mock.calls[0].body.messages[1].content;
  assert.equal(imageContent[1].type, 'image_url');
  assert.match(imageContent[1].image_url.url, /^data:image\/jpeg;base64,/);

  await api(`/api/learn/files/${fileId}`, { method: 'DELETE' });
  await api(`/api/learn/files/${img.data.file.fileId}`, { method: 'DELETE' });
});

test('Lernen: Extraktion meldet Netzfehler und behält die Datei', async () => {
  await configure('gemini');
  const img = await upload(JPEG_BYTES, 'Foto.jpg', 'image/jpeg');
  mock.network = true;
  const res = await api('/api/learn/extract', { method: 'POST', body: { fileId: img.data.file.fileId } });
  assert.equal(res.status, 502);
  assert.equal(res.data.code, 'network');
  assert.match(res.data.error, /nicht erreichbar/);
  const still = await api(`/api/learn/files/${img.data.file.fileId}`);
  assert.equal(still.status, 200);
  await api(`/api/learn/files/${img.data.file.fileId}`, { method: 'DELETE' });
});

// ---------------------------------------------------------------------------
// Lernzettel
// ---------------------------------------------------------------------------

const NOTE_SOURCES = [
  { id: 'mat-1', title: 'Merkblatt Ableitungen', kind: 'material', text: 'Die Potenzregel lautet: f(x) = x^n hat die Ableitung n · x^(n−1).' },
  { id: 'mat-2', title: 'Alter Lernzettel', kind: 'note', text: 'Die Ableitung gibt die Steigung der Tangente an.' },
];

test('Lernen: Lernzettel ordnet Quellen zu, kennzeichnet Unbelegtes als Ergänzung', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({
    title: 'Ableitungen – Überblick',
    sections: [
      {
        heading: 'Regeln',
        points: [
          { text: 'Potenzregel: f(x) = x^n ergibt abgeleitet n · x^(n−1).', sources: ['M1'], supplement: false },
          { text: 'Die Kettenregel ist das A und O.', sources: ['M9'] },
          { text: 'Merke: Übung hilft.', sources: ['M1'], supplement: true },
          'Punkt ohne Quellenangabe',
        ],
      },
      { heading: 'Leerer Abschnitt', points: [] },
    ],
    definitions: [
      { term: 'Ableitung', definition: 'Steigung der Tangente an der Stelle x.', sources: ['M2'] },
      { term: 'Ohne Quelle', definition: 'Nicht belegt.' },
    ],
    questions: [
      { question: 'Was ist die Ableitung von x^3?', answer: '3x^2.', sources: ['M1', 'mat-2'] },
      { question: 'Ohne Antwort', answer: '' },
    ],
  });
  const res = await api('/api/learn/notes', {
    method: 'POST',
    body: { subjectName: 'Mathematik', examTitle: 'Klassenarbeit: Ableitungen', sources: NOTE_SOURCES },
  });
  assert.equal(res.status, 200, res.text);
  const { result } = res.data;
  assert.equal(result.title, 'Ableitungen – Überblick');
  assert.equal(result.sections.length, 1);
  assert.equal(result.sections[0].heading, 'Regeln');
  const points = result.sections[0].points;
  assert.equal(points.length, 4);
  assert.deepEqual(points[0], { text: 'Potenzregel: f(x) = x^n ergibt abgeleitet n · x^(n−1).', sourceIds: ['mat-1'], supplement: false });
  assert.deepEqual(points[1], { text: 'Die Kettenregel ist das A und O.', sourceIds: [], supplement: true });
  assert.deepEqual(points[2], { text: 'Merke: Übung hilft.', sourceIds: [], supplement: true });
  assert.deepEqual(points[3], { text: 'Punkt ohne Quellenangabe', sourceIds: [], supplement: true });
  assert.deepEqual(result.definitions[0], { term: 'Ableitung', definition: 'Steigung der Tangente an der Stelle x.', sourceIds: ['mat-2'], supplement: false });
  assert.deepEqual(result.definitions[1], { term: 'Ohne Quelle', definition: 'Nicht belegt.', sourceIds: [], supplement: true });
  assert.deepEqual(result.questions[0].sourceIds, ['mat-1', 'mat-2']);
  assert.equal(result.questions.length, 2);

  assert.deepEqual(
    res.data.sourceMaterials.map((item) => [item.id, item.code, item.kind]),
    [
      ['mat-1', 'M1', 'material'],
      ['mat-2', 'M2', 'note'],
    ],
  );
  assert.equal(res.data.estimate.kind, 'notes');
  assert.equal(res.data.state.usage.last.kind, 'notes');
  assert.ok(res.data.state.usage.costUsd > 0);

  assert.equal(mock.calls.length, 1);
  const call = mock.calls[0];
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json');
  const prompt = call.body.contents[0].parts[0].text;
  assert.match(prompt, /--- M1 · "Merkblatt Ableitungen" \(Material\) ---/);
  assert.match(prompt, /--- M2 · "Alter Lernzettel" \(Lernzettel\) ---/);
  assert.match(prompt, /Potenzregel lautet/);
  assert.match(prompt, /Fach: Mathematik · Arbeit: Klassenarbeit: Ableitungen/);
  const system = call.body.systemInstruction.parts[0].text;
  assert.match(system, /supplement/);
  assert.match(system, /Quellenverweis/);
});

test('Lernen: Lernzettel prüft Eingaben, ungültige Antworten und Limit', async () => {
  await configure('gemini');
  const noSources = await api('/api/learn/notes', { method: 'POST', body: { sources: [] } });
  assert.equal(noSources.status, 400);
  assert.match(noSources.data.error, /mindestens ein Material/);
  const emptyText = await api('/api/learn/notes', { method: 'POST', body: { sources: [{ id: 'a', title: 'A', text: '   ' }] } });
  assert.equal(emptyText.status, 400);
  const tooLong = await api('/api/learn/notes', {
    method: 'POST',
    body: { sources: [{ id: 'a', title: 'A', text: 'x'.repeat(36001) }] },
  });
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.data.error, /36\.000 Zeichen/);
  const tooMany = await api('/api/learn/notes', {
    method: 'POST',
    body: { sources: Array.from({ length: 7 }, (_, i) => ({ id: `m${i}`, title: `M${i}`, text: 'Text' })) },
  });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.data.error, /höchstens 6/);
  const overTotal = await api('/api/learn/notes', {
    method: 'POST',
    body: {
      sources: [
        { id: 'a', title: 'A', text: 'x'.repeat(18001) },
        { id: 'b', title: 'B', text: 'y'.repeat(18000) },
      ],
    },
  });
  assert.equal(overTotal.status, 400);
  assert.match(overTotal.data.error, /zu lang/);

  // Unreadable JSON: costs counted, clear error.
  mock.reply = 'Das ist kein JSON.';
  const before = await api('/api/ai');
  const bad = await api('/api/learn/notes', { method: 'POST', body: { sources: NOTE_SOURCES } });
  assert.equal(bad.status, 502);
  assert.equal(bad.data.code, 'bad_ai_response');
  assert.equal(bad.data.state.usage.requests, before.data.usage.requests + 1);

  mock.reply = JSON.stringify({ title: 'Leer', sections: [], definitions: [], questions: [] });
  const empty = await api('/api/learn/notes', { method: 'POST', body: { sources: NOTE_SOURCES } });
  assert.equal(empty.status, 422);
  assert.equal(empty.data.code, 'empty_ai_result');
  assert.match(empty.data.error, /keinen belegbaren Lernzettel/);

  mock.reply = '';
  const blank = await api('/api/learn/notes', { method: 'POST', body: { sources: NOTE_SOURCES } });
  assert.equal(blank.status, 502);
  assert.equal(blank.data.code, 'empty_response');

  await configure('gemini');
  await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 0 } });
  mock.calls.length = 0;
  const limited = await api('/api/learn/notes', { method: 'POST', body: { sources: NOTE_SOURCES } });
  assert.equal(limited.status, 402);
  assert.equal(limited.data.code, 'limit_reached');
  assert.equal(mock.calls.length, 0);
  await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 8 } });

  await api('/api/ai/key', { method: 'DELETE', body: { provider: 'gemini' } });
  const noKey = await api('/api/learn/notes', { method: 'POST', body: { sources: NOTE_SOURCES } });
  assert.equal(noKey.status, 400);
  assert.equal(noKey.data.code, 'missing_key');
});

test('Lernen: normalizeStudyNote nutzt Ersatztitel und verwirft leere Abschnitte', () => {
  const sources = [{ id: 'm1', title: 'A', kind: 'material', text: 'x', code: 'M1' }];
  const out = normalizeStudyNote(
    { sections: [{ heading: '', points: ['Nur Text'] }] },
    sources,
    'Mathematik',
  );
  assert.equal(out.value.title, 'Mathematik');
  assert.equal(out.value.sections[0].heading, 'Abschnitt 1');
  assert.equal(out.value.sections[0].points[0].supplement, true);
  assert.equal(normalizeStudyNote(null, sources).error.length > 0, true);
  assert.equal(normalizeStudyNote({ sections: [{ heading: 'X', points: [] }] }, sources).error.length > 0, true);
});

// ---------------------------------------------------------------------------
// Karteikarten
// ---------------------------------------------------------------------------

test('Lernen: Karteikarten bereinigt, ordnet Quellen zu und zählt als eigene Aufgabe', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({
    cards: [
      { front: 'Was gibt die Ableitung an?', back: 'Die Steigung der Tangente.', sources: ['M1'] },
      { front: 'Was gibt die Ableitung an?', back: 'Doppelt, wird verworfen.', sources: ['M1'] },
      { front: 'Potenzregel?', back: 'n · x^(n−1) für x^n.', sources: ['M9', 'M2'] },
      { front: 'Ohne Rückseite', back: '' },
      { front: '', back: 'Ohne Vorderseite' },
      { front: 'Kette?', back: 'Äußere mal innere Ableitung.', sources: 'M2' },
    ],
  });
  const res = await api('/api/learn/cards', {
    method: 'POST',
    body: {
      topic: 'Ableitungen',
      sources: [{ id: 'note-1', title: 'Ableitungen – Überblick', kind: 'note', text: 'Kernpunkte: Potenzregel, Kettenregel...' }],
    },
  });
  assert.equal(res.status, 200, res.text);
  const { cards } = res.data.result;
  assert.equal(cards.length, 3);
  // Only M1 exists (the note) -> mapped to the note id.
  assert.deepEqual(cards[0], { front: 'Was gibt die Ableitung an?', back: 'Die Steigung der Tangente.', sourceIds: ['note-1'] });
  // Unknown code M9 is dropped; M2 does not exist with one source.
  assert.deepEqual(cards[1], { front: 'Potenzregel?', back: 'n · x^(n−1) für x^n.', sourceIds: [] });
  // Source given as a plain string.
  assert.deepEqual(cards[2].sourceIds, []);
  assert.equal(res.data.sources[0].code, 'M1');
  assert.equal(res.data.sources[0].kind, 'note');
  assert.equal(res.data.estimate.kind, 'cards');
  assert.equal(res.data.state.usage.last.kind, 'cards');
  assert.ok(res.data.state.usage.costUsd > 0);

  const call = mock.calls[0];
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json');
  const prompt = call.body.contents[0].parts[0].text;
  assert.match(prompt, /Thema: Ableitungen/);
  assert.match(prompt, /"Ableitungen – Überblick" \(Lernzettel\)/);
  assert.match(call.body.systemInstruction.parts[0].text, /front/);
});

test('Lernen: Karteikarten prüft Fehler, leere Antworten und Quellen aus Materialien', async () => {
  await configure('gemini');
  const noSources = await api('/api/learn/cards', { method: 'POST', body: { sources: [] } });
  assert.equal(noSources.status, 400);

  mock.reply = JSON.stringify({ cards: [{ front: 'A', back: 'B', sources: ['M2'] }, { front: 'C', back: 'D' }] });
  const two = await api('/api/learn/cards', {
    method: 'POST',
    body: {
      sources: [
        { id: 'mat-1', title: 'Merkblatt', text: 'Text eins' },
        { id: 'mat-2', title: 'Buchauszug', text: 'Text zwei' },
      ],
    },
  });
  assert.equal(two.status, 200, two.text);
  assert.equal(two.data.result.cards.length, 2);
  assert.deepEqual(two.data.result.cards[0].sourceIds, ['mat-2']);
  assert.deepEqual(two.data.result.cards[1].sourceIds, []);

  mock.reply = JSON.stringify({ cards: [] });
  const empty = await api('/api/learn/cards', {
    method: 'POST',
    body: { sources: [{ id: 'mat-1', title: 'M', text: 'Text' }] },
  });
  assert.equal(empty.status, 422);
  assert.equal(empty.data.code, 'empty_ai_result');

  mock.reply = 'kein json';
  const bad = await api('/api/learn/cards', {
    method: 'POST',
    body: { sources: [{ id: 'mat-1', title: 'M', text: 'Text' }] },
  });
  assert.equal(bad.status, 502);
  assert.equal(bad.data.code, 'bad_ai_response');

  mock.reply = JSON.stringify({ cards: [{ front: 'Frage', back: 'Antwort' }] });
  mock.calls.length = 0;
  const before = await api('/api/ai');
  await api('/api/ai/settings', { method: 'PUT', body: { limitUsd: 1 } });
  const ok = await api('/api/learn/cards', {
    method: 'POST',
    body: { sources: [{ id: 'mat-1', title: 'M', text: 'Text' }] },
  });
  assert.equal(ok.status, 200, ok.text);
  assert.ok(ok.data.state.usage.costUsd >= before.data.usage.costUsd);

  const direct = normalizeFlashcards({ cards: [{ front: 'F', back: 'B', sources: 'M1' }] }, [{ id: 'x', code: 'M1' }]);
  assert.deepEqual(direct.value.cards[0], { front: 'F', back: 'B', sourceIds: ['x'] });
  assert.equal(normalizeFlashcards({ foo: 1 }, []).error.length > 0, true);
});

test('Lernen: Lernzettel und Karten vertragen die volle Textmenge und lehnen zu große Anfragen mit 413 ab', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({
    title: 'Volltext',
    sections: [{ heading: 'A', points: [{ text: 'Punkt aus dem Material.', sources: ['M1'] }] }],
  });
  // 36,000 umlauts are more than 64 KiB as UTF-8, but within the advertised limit.
  const largeSources = Array.from({ length: 6 }, (_, i) => ({
    id: `m${i + 1}`,
    title: `Material ${i + 1}`,
    kind: 'material',
    text: 'ä'.repeat(6000),
  }));
  const full = await api('/api/learn/notes', { method: 'POST', body: { sources: largeSources } });
  assert.equal(full.status, 200, full.text);
  assert.equal(full.data.ok, true);

  const tooBig = await api('/api/learn/notes', {
    method: 'POST',
    body: { sources: largeSources, extra: 'x'.repeat(300 * 1024) },
  });
  assert.equal(tooBig.status, 413);
  assert.equal(tooBig.data.code, 'too_large');

  const tooBigCards = await api('/api/learn/cards', {
    method: 'POST',
    body: { sources: largeSources, extra: 'x'.repeat(300 * 1024) },
  });
  assert.equal(tooBigCards.status, 413);
  assert.equal(tooBigCards.data.code, 'too_large');
});

// ---------------------------------------------------------------------------
// Quiz (Schritt 2)
// ---------------------------------------------------------------------------

const QUIZ_SOURCES = [
  {
    id: 'm1',
    title: 'Merkblatt Ableitungen',
    kind: 'material',
    text: 'Ableitungsregeln\nDie Ableitung einer Funktion f an der Stelle x gibt die Steigung der Tangente an dieser Stelle an.\nPotenzregel: f(x) = x^n hat die Ableitung f\'(x) = n · x^(n−1).\nKettenregel: (f(g(x)))\' = f\'(g(x)) · g\'(x).',
  },
];

test('Lernen: Quiz mischt Multiple Choice und freie Fragen und prüft Quellen', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({
    questions: [
      {
        type: 'mc',
        topic: 'Ableitung',
        prompt: 'Was gibt die Ableitung an einer Stelle an?',
        options: ['Die Steigung der Tangente', 'Die Fläche unter dem Graphen', 'Den Umfang', 'Die Nullstelle'],
        correctIndex: 0,
        explanation: 'Die Ableitung ist die Steigung der Tangente.',
        sources: ['M1'],
        sourceQuote: 'Steigung der Tangente an dieser Stelle',
      },
      {
        type: 'open',
        topic: 'Potenzregel',
        prompt: 'Wie lautet die Potenzregel?',
        answer: "f(x) = x^n → f'(x) = n · x^(n−1)",
        explanation: 'Der Exponent kommt als Faktor nach vorne.',
        sources: ['M1'],
        sourceQuote: 'Potenzregel: f(x) = x^n hat die Ableitung',
      },
      {
        type: 'mc',
        topic: 'Kettenregel',
        prompt: 'Wann braucht man die Kettenregel?',
        options: ['Bei verketteten Funktionen', 'Bei Summen', 'Bei Konstanten', 'Bei Nullstellen'],
        correctIndex: 0,
        explanation: 'Die Kettenregel gilt für innere und äußere Ableitung.',
        sources: ['M1'],
        sourceQuote: 'Dieser Satz steht nicht im Merkblatt.',
      },
      {
        type: 'open',
        topic: 'Kettenregel',
        prompt: 'Wie leitet man (2x + 1)^2 ab?',
        answer: "f'(x) = 4 · (2x + 1)",
        explanation: 'Äußere mal innere Ableitung.',
        sources: ['M9'],
        sourceQuote: 'Kettenregel',
      },
    ],
  });
  const res = await api('/api/learn/quiz', {
    method: 'POST',
    body: {
      topic: 'Ableitungen',
      subjectName: 'Mathematik',
      examTitle: 'Klassenarbeit: Ableitungen',
      sources: QUIZ_SOURCES,
    },
  });
  assert.equal(res.status, 200, res.text);
  const questions = res.data.result.questions;
  assert.equal(questions.length, 4);
  assert.deepEqual(questions.map((question) => question.type), ['mc', 'open', 'mc', 'open']);
  assert.deepEqual(questions.map((question) => question.points), [1, 2, 1, 2]);
  assert.equal(questions[0].answer, 'Die Steigung der Tangente');
  assert.deepEqual(questions[0].sourceIds, ['m1']);
  assert.equal(questions[0].sourceQuote, 'Steigung der Tangente an dieser Stelle');
  assert.deepEqual(questions[1].sourceIds, ['m1']);
  assert.equal(questions[1].sourceQuote, 'Potenzregel: f(x) = x^n hat die Ableitung');
  // Invented quote is removed, unknown source is dropped.
  assert.equal(questions[2].sourceQuote, '');
  assert.deepEqual(questions[2].sourceIds, ['m1']);
  assert.deepEqual(questions[3].sourceIds, []);
  assert.equal(questions[3].sourceQuote, '');
  assert.equal(res.data.sources[0].code, 'M1');
  assert.equal(res.data.estimate.kind, 'quiz');
  assert.equal(res.data.state.usage.last.kind, 'quiz');
  const call = mock.calls[0];
  assert.equal(call.body.generationConfig.responseMimeType, 'application/json');
  const prompt = call.body.contents[0].parts[0].text;
  assert.match(prompt, /Fach: Mathematik · Arbeit: Klassenarbeit: Ableitungen/);
  assert.match(prompt, /--- M1 · "Merkblatt Ableitungen" \(Material\) ---/);
  assert.match(call.body.systemInstruction.parts[0].text, /sourceQuote/);
});

test('Lernen: normalizeQuiz verwirft Ungültiges und verlangt beide Fragetypen', () => {
  const mixed = normalizeQuiz(
    {
      questions: [
        { type: 'mc', prompt: 'Gute Frage?', options: ['A', 'B', 'C', 'A'], correctIndex: 2 },
        { type: 'mc', prompt: 'Gute Frage?', options: ['A', 'B', 'C'], correctIndex: 0 },
        { type: 'mc', prompt: 'Kaputter Index?', options: ['A', 'B', 'C'], correctIndex: 7 },
        { type: 'open', prompt: 'Offene Frage?', answer: 'Musterantwort', explanation: '' },
        { type: 'open', prompt: 'Zweite offene Frage?', answer: 'Zweite Antwort' },
        { type: 'mc', prompt: 'Zweite MC-Frage?', options: ['X', 'Y', 'Z'], correctIndex: 1 },
      ],
    },
    QUIZ_SOURCES,
  );
  assert.equal(mixed.value.questions.length, 4);
  assert.deepEqual(mixed.value.questions.map((question) => question.type), ['mc', 'open', 'mc', 'open']);
  assert.deepEqual(mixed.value.questions[0].options, ['A', 'B', 'C']);
  assert.equal(mixed.value.questions[0].answer, 'C');
  assert.equal(mixed.value.questions[0].explanation, 'Richtig ist: C');
  assert.equal(mixed.value.questions[1].explanation, 'Richtig ist: Musterantwort');
  assert.equal(mixed.value.questions[2].answer, 'Y');
  assert.equal(mixed.value.questions[3].prompt, 'Zweite offene Frage?');

  const onlyMc = normalizeQuiz(
    [
      { type: 'mc', prompt: 'F1', options: ['A', 'B', 'C'], correctIndex: 0 },
      { type: 'mc', prompt: 'F2', options: ['A', 'B', 'C'], correctIndex: 1 },
      { type: 'mc', prompt: 'F3', options: ['A', 'B', 'C'], correctIndex: 2 },
      { type: 'mc', prompt: 'F4', options: ['A', 'B', 'C'], correctIndex: 0 },
    ],
    QUIZ_SOURCES,
  );
  assert.match(onlyMc.error, /kein brauchbares Quiz/);
  assert.match(normalizeQuiz(null, QUIZ_SOURCES).error, /kein brauchbares Quiz/);
});

test('Lernen: freie Quiz-Antworten werden nach dem Sinn bewertet', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({ correct: true, feedback: 'Inhaltlich richtig: Wandel der Bevölkerung meint dasselbe.' });
  const res = await api('/api/learn/quiz/grade', {
    method: 'POST',
    body: {
      prompt: 'Was beschreibt der demografische Wandel?',
      modelAnswer: 'Der demografische Wandel beschreibt die Veränderung der Altersstruktur der Bevölkerung.',
      explanation: 'Es geht um die Entwicklung der Altersgruppen.',
      userAnswer: 'im Wandel der Bevölkerung',
      maxPoints: 2,
    },
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.data.result.correct, true);
  assert.match(res.data.result.feedback, /Wandel der Bevölkerung/);
  assert.ok(res.data.state.usage.costUsd > 0);
  assert.equal(res.data.state.usage.last.kind, 'grade');
  const call = mock.calls[0];
  const prompt = call.body.contents[0].parts[0].text;
  assert.match(prompt, /im Wandel der Bevölkerung/);
  assert.match(prompt, /Musterantwort:/);
  const system = call.body.systemInstruction.parts[0].text;
  assert.match(system, /nicht nach dem Wortlaut/);
  assert.match(system, /demografischer Wandel/);

  mock.reply = JSON.stringify({ correct: 'false', feedback: 'Die Kernaussage fehlt.' });
  const wrong = await api('/api/learn/quiz/grade', {
    method: 'POST',
    body: { prompt: 'Frage?', modelAnswer: 'Antwort', userAnswer: 'Etwas anderes' },
  });
  assert.equal(wrong.status, 200, wrong.text);
  assert.equal(wrong.data.result.correct, false);

  mock.calls.length = 0;
  const empty = await api('/api/learn/quiz/grade', {
    method: 'POST',
    body: { prompt: 'Frage?', modelAnswer: 'Antwort', userAnswer: '   ' },
  });
  assert.equal(empty.status, 200, empty.text);
  assert.equal(empty.data.result.correct, false);
  assert.match(empty.data.result.feedback, /Keine Antwort/);
  assert.equal(mock.calls.length, 0);
  assert.ok(empty.data.state);

  mock.reply = 'das ist kein json';
  const bad = await api('/api/learn/quiz/grade', {
    method: 'POST',
    body: { prompt: 'Frage?', modelAnswer: 'Antwort', userAnswer: 'Versuch' },
  });
  assert.equal(bad.status, 502);
  assert.equal(bad.data.code, 'bad_ai_response');

  const invalid = await api('/api/learn/quiz/grade', {
    method: 'POST',
    body: { prompt: '', modelAnswer: 'Antwort', userAnswer: 'Versuch' },
  });
  assert.equal(invalid.status, 400);
  assert.equal(normalizeQuizGrade({ foo: 1 }).error.length > 0, true);
  assert.deepEqual(normalizeQuizGrade({ verdict: 'richtig', feedback: 'Passt.' }).value, {
    correct: true,
    feedback: 'Passt.',
  });
});

// ---------------------------------------------------------------------------
// Probeklausur (Schritt 2)
// ---------------------------------------------------------------------------

test('Lernen: Probeklausur liefert Aufgaben mit Zeit, Punkten und Quellen', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({
    title: 'Ableitungen – Übungsklausur',
    durationMinutes: 45,
    instructions: 'Rechenweg angeben, Stichpunkte genügen.',
    tasks: [
      {
        topic: 'Ableitungsbegriff',
        prompt: 'Erkläre, was die Ableitung an einer Stelle angibt.',
        points: 4,
        answer: 'Die Steigung der Tangente an dieser Stelle.',
        explanation: 'Auf Steigung und Tangente achten.',
        sources: ['M1'],
        sourceQuote: 'Steigung der Tangente an dieser Stelle',
      },
      {
        topic: 'Potenzregel',
        prompt: 'Leite f(x) = x^5 ab.',
        points: 6,
        answer: "f'(x) = 5x^4",
        explanation: 'Potenzregel anwenden.',
        sources: ['M1'],
        sourceQuote: 'falscher Beleg',
      },
      {
        topic: 'Kettenregel',
        prompt: 'Leite f(x) = (2x + 1)^2 ab.',
        points: 5.5,
        answer: "f'(x) = 4 · (2x + 1)",
        explanation: 'Innere Ableitung nicht vergessen.',
        sources: ['M9'],
        sourceQuote: 'Kettenregel',
      },
    ],
  });
  const res = await api('/api/learn/mock', {
    method: 'POST',
    body: {
      subjectName: 'Mathematik',
      examTitle: 'Klassenarbeit: Ableitungen',
      examType: 'Klassenarbeit',
      sources: QUIZ_SOURCES,
    },
  });
  assert.equal(res.status, 200, res.text);
  const result = res.data.result;
  assert.equal(result.title, 'Ableitungen – Übungsklausur');
  assert.equal(result.durationMinutes, 45);
  assert.equal(result.tasks.length, 3);
  assert.deepEqual(result.tasks.map((task) => task.id), ['T1', 'T2', 'T3']);
  assert.deepEqual(result.tasks.map((task) => task.points), [4, 6, 5.5]);
  assert.equal(result.tasks[0].sourceQuote, 'Steigung der Tangente an dieser Stelle');
  assert.equal(result.tasks[1].sourceQuote, '');
  assert.deepEqual(result.tasks[2].sourceIds, []);
  assert.equal(res.data.estimate.kind, 'mock');
  assert.equal(res.data.state.usage.last.kind, 'mock');
  const prompt = mock.calls[0].body.contents[0].parts[0].text;
  assert.match(prompt, /Art: Klassenarbeit/);
  assert.match(prompt, /Erstelle die Probeklausur nur aus diesen Quellen/);

  const tooShort = normalizeMockExam(
    { tasks: [{ prompt: 'A', answer: 'B', points: 5 }] },
    QUIZ_SOURCES,
    'Mathematik',
  );
  assert.match(tooShort.error, /keine brauchbare Probeklausur/);
  const clamped = normalizeMockExam(
    {
      durationMinutes: 999,
      tasks: [
        { prompt: 'A', answer: 'B', points: 99 },
        { prompt: 'C', answer: 'D', points: 0 },
        { prompt: 'E', answer: 'F' },
      ],
    },
    QUIZ_SOURCES,
    'Mathematik',
  );
  assert.equal(clamped.value.durationMinutes, 180);
  assert.equal(clamped.value.title, 'Probeklausur: Mathematik');
  assert.deepEqual(clamped.value.tasks.map((task) => task.points), [20, 1, 5]);
});

test('Lernen: Probeklausur wird je Aufgabe ausgewertet, leere Abgabe ohne KI', async () => {
  await configure('gemini');
  const tasks = [
    { id: 'T1', prompt: 'Aufgabe 1', answer: 'Lösung 1', points: 6, topic: 'A' },
    { id: 'T2', prompt: 'Aufgabe 2', answer: 'Lösung 2', points: 4, topic: 'B' },
    { id: 'T3', prompt: 'Aufgabe 3', answer: 'Lösung 3', points: 2, topic: 'C' },
  ];
  mock.reply = JSON.stringify({
    results: [
      { id: 'T1', points: 5, feedback: 'Fast vollständig.' },
      { id: 'T2', points: 99, feedback: 'Zu viele Punkte.' },
    ],
  });
  const res = await api('/api/learn/mock/grade', {
    method: 'POST',
    body: {
      tasks,
      answers: { T1: 'meine Antwort', T2: 'viel Text', T3: '' },
      subjectName: 'Mathematik',
      examTitle: 'Klassenarbeit: Ableitungen',
    },
  });
  assert.equal(res.status, 200, res.text);
  const results = res.data.result.results;
  assert.equal(results.length, 3);
  assert.deepEqual(results.map((entry) => entry.id), ['T1', 'T2', 'T3']);
  assert.deepEqual(results.map((entry) => entry.points), [5, 4, 0]);
  assert.equal(results[0].feedback, 'Fast vollständig.');
  assert.equal(results[2].feedback, 'Keine Bewertung erhalten.');
  assert.equal(res.data.state.usage.last.kind, 'mock-grade');
  const call = mock.calls[0];
  const prompt = call.body.contents[0].parts[0].text;
  assert.match(prompt, /meine Antwort/);
  assert.match(prompt, /T3 · C · 2 Punkte/);
  assert.match(prompt, /\(keine Antwort\)/);
  assert.match(call.body.systemInstruction.parts[0].text, /Teilpunkte/);

  mock.calls.length = 0;
  const empty = await api('/api/learn/mock/grade', {
    method: 'POST',
    body: { tasks, answers: {}, subjectName: 'Mathematik' },
  });
  assert.equal(empty.status, 200, empty.text);
  assert.deepEqual(empty.data.result.results.map((entry) => entry.points), [0, 0, 0]);
  assert.match(empty.data.result.results[0].feedback, /Keine Antwort/);
  assert.equal(mock.calls.length, 0);
  assert.ok(empty.data.state);

  mock.reply = JSON.stringify({ foo: 1 });
  const bad = await api('/api/learn/mock/grade', {
    method: 'POST',
    body: { tasks, answers: { T1: 'Antwort' } },
  });
  assert.equal(bad.status, 422);
  assert.equal(bad.data.code, 'empty_ai_result');

  const noTasks = await api('/api/learn/mock/grade', {
    method: 'POST',
    body: { tasks: [], answers: {} },
  });
  assert.equal(noTasks.status, 400);
  assert.ok(normalizeMockGrade({ results: [] }, tasks).error);
  assert.deepEqual(normalizeMockGrade({ results: [{ id: 'T1', points: 3, feedback: 'Gut' }] }, tasks).value.results[0], {
    id: 'T1',
    points: 3,
    feedback: 'Gut',
    missing: '',
    repeat: '',
  });
  // An explicit id never awards points to a different task; a typo id is ignored.
  const shifted = normalizeMockGrade(
    { results: [{ id: 'T2', points: 2, feedback: 'Für T2' }, { id: 'T9', points: 4, feedback: 'Fremd' }] },
    tasks,
  );
  assert.deepEqual(shifted.value.results, [
    { id: 'T1', points: 0, feedback: 'Keine Bewertung erhalten.', missing: '', repeat: '' },
    { id: 'T2', points: 2, feedback: 'Für T2', missing: '', repeat: '' },
    { id: 'T3', points: 0, feedback: 'Keine Bewertung erhalten.', missing: '', repeat: '' },
  ]);
  // Without any ids, the order of the results matches the task order.
  const positional = normalizeMockGrade(
    { results: [{ points: 1, feedback: 'Erste' }, { points: 2, feedback: 'Zweite' }, { points: 2, feedback: 'Dritte' }] },
    tasks,
  );
  assert.deepEqual(positional.value.results.map((entry) => entry.points), [1, 2, 2]);

  // Grading accepts requests larger than the default 64 KiB body limit.
  const large = await api('/api/learn/mock/grade', {
    method: 'POST',
    body: { tasks, answers: {}, padding: 'x'.repeat(70 * 1024) },
  });
  assert.equal(large.status, 200, large.text);
  assert.deepEqual(large.data.result.results.map((entry) => entry.feedback), [
    'Keine Antwort abgegeben.',
    'Keine Antwort abgegeben.',
    'Keine Antwort abgegeben.',
  ]);
});

test('Lernen: Prüfungstrainer erzeugt Einzelaufgabe und Durchlauf im Abschlussprüfungs-Stil', async () => {
  await configure('gemini');
  mock.reply = JSON.stringify({
    title: 'Ableitung – Prüfungsaufgabe',
    durationMinutes: 20,
    instructions: 'Rechenweg angeben.',
    tasks: [
      {
        topic: 'Ableitungsbegriff',
        prompt: 'Erkläre die Ableitung an einer Stelle und berechne f\'(2) für f(x) = x².',
        points: 8,
        minutes: 20,
        answer: 'Die Ableitung ist die Tangentensteigung. f\'(x) = 2x, also f\'(2) = 4.',
        explanation: 'Steigung und Rechenweg prüfen.',
        sources: ['M1'],
        sourceQuote: 'Steigung der Tangente an dieser Stelle',
      },
    ],
  });
  const single = await api('/api/learn/mock', {
    method: 'POST',
    body: {
      trainerMode: 'single',
      focusTopic: 'Ableitungsbegriff',
      subjectName: 'Mathematik',
      examTitle: 'Abschlussprüfung (10. Klasse)',
      examType: 'Abschlussprüfung',
      allowGeneralKnowledge: true,
      sources: [],
    },
  });
  assert.equal(single.status, 200, single.text);
  assert.equal(single.data.result.tasks.length, 1);
  assert.equal(single.data.result.tasks[0].minutes, 20);
  assert.equal(single.data.result.tasks[0].sourceQuote, '');
  assert.deepEqual(single.data.sources, []);
  assert.equal(single.data.estimate.kind, 'mock');
  const singleCall = mock.calls.at(-1);
  const singlePrompt = singleCall.body.contents[0].parts[0].text;
  const singleSystem = singleCall.body.systemInstruction.parts[0].text;
  assert.match(singlePrompt, /keine Materialien vor/);
  assert.match(singlePrompt, /allgemeinem Lehrplanwissen der 10\. Klasse/);
  assert.match(singlePrompt, /Konzentriere dich auf das Thema/);
  assert.match(singleSystem, /Abschlussprüfung \(10\. Klasse\)/);
  assert.match(singleSystem, /genau eine Aufgabe/);
  assert.match(singleSystem, /allgemeinem Lehrplanwissen/);

  mock.calls.length = 0;
  const noTopic = await api('/api/learn/mock', {
    method: 'POST',
    body: { trainerMode: 'single', subjectName: 'Mathematik', allowGeneralKnowledge: true, sources: [] },
  });
  assert.equal(noTopic.status, 400);
  assert.match(noTopic.data.error, /Thema/);
  assert.equal(mock.calls.length, 0);

  const noSourcesAllowed = await api('/api/learn/mock', {
    method: 'POST',
    body: { trainerMode: 'single', focusTopic: 'Ableitung', sources: [] },
  });
  assert.equal(noSourcesAllowed.status, 400);
  assert.equal(mock.calls.length, 0);

  const SOURCE = {
    id: 'mat-1',
    title: 'Ableitungen',
    kind: 'material',
    text: 'Die Ableitung gibt die Steigung der Tangente an dieser Stelle an.',
  };
  mock.reply = JSON.stringify({
    title: 'Ableitung – Prüfungsaufgabe',
    durationMinutes: 20,
    instructions: 'Rechenweg angeben.',
    tasks: [
      {
        topic: 'Ableitungsbegriff',
        prompt: 'Erkläre die Ableitung.',
        points: 8,
        minutes: 18,
        answer: 'Steigung der Tangente.',
        explanation: 'Auf die Steigung achten.',
        sources: ['M1'],
        sourceQuote: 'Steigung der Tangente an dieser Stelle',
      },
      { topic: 'Zusatz', prompt: 'Wird bei Einzelaufgabe verworfen.', points: 4, answer: 'x', sources: ['M1'] },
    ],
  });
  const sourced = await api('/api/learn/mock', {
    method: 'POST',
    body: {
      trainerMode: 'single',
      focusTopic: 'Ableitungsbegriff',
      subjectName: 'Mathematik',
      allowGeneralKnowledge: true,
      sources: [SOURCE],
    },
  });
  assert.equal(sourced.status, 200, sourced.text);
  assert.equal(sourced.data.result.tasks.length, 1, 'Einzelaufgabe liefert genau eine Aufgabe');
  assert.equal(sourced.data.result.tasks[0].sourceIds[0], 'mat-1');
  assert.equal(sourced.data.result.tasks[0].sourceQuote, 'Steigung der Tangente an dieser Stelle');
  assert.equal(sourced.data.result.tasks[0].minutes, 18);
  assert.equal(sourced.data.sources.length, 1);
  assert.match(mock.calls.at(-1).body.contents[0].parts[0].text, /Erstelle die Probeklausur nur aus diesen Quellen/);
  assert.match(mock.calls.at(-1).body.contents[0].parts[0].text, /Konzentriere dich auf das Thema/);

  mock.reply = JSON.stringify({
    title: 'Ableitungen Abschlussprüfung',
    durationMinutes: 75,
    instructions: 'Alle Aufgaben bearbeiten.',
    tasks: [
      { topic: 'Ableitungsbegriff', prompt: 'Aufgabe 1', points: 8, minutes: 15, answer: 'A1', explanation: 'Hinweis 1' },
      { topic: 'Potenzregel', prompt: 'Aufgabe 2', points: 6, minutes: 12, answer: 'A2', explanation: 'Hinweis 2' },
      { topic: 'Kettenregel', prompt: 'Aufgabe 3', points: 6, minutes: 12, answer: 'A3', explanation: 'Hinweis 3' },
      { topic: 'Anwendung', prompt: 'Aufgabe 4', points: 5, minutes: 15, answer: 'A4', explanation: 'Hinweis 4' },
    ],
  });
  const full = await api('/api/learn/mock', {
    method: 'POST',
    body: {
      trainerMode: 'full',
      subjectName: 'Mathematik',
      examType: 'Abschlussprüfung',
      allowGeneralKnowledge: true,
      sources: [],
    },
  });
  assert.equal(full.status, 200, full.text);
  assert.equal(full.data.result.tasks.length, 4);
  assert.equal(full.data.result.durationMinutes, 75);
  assert.deepEqual(full.data.result.tasks.map((task) => task.minutes), [15, 12, 12, 15]);
  assert.match(mock.calls.at(-1).body.contents[0].parts[0].text, /ganzen Durchlauf/);
  assert.match(mock.calls.at(-1).body.systemInstruction.parts[0].text, /Erstelle 4 bis 6 Aufgaben/);

  const limited = normalizeMockExam(
    {
      durationMinutes: 20,
      tasks: [
        { prompt: 'A', answer: 'B', points: 8, minutes: 99 },
        { prompt: 'C', answer: 'D', points: 5 },
      ],
    },
    [],
    'Thema',
    { minTasks: 1, maxTasks: 1, defaultDuration: 20 },
  );
  assert.equal(limited.value.tasks.length, 1);
  assert.equal(limited.value.tasks[0].minutes, 90);
  assert.equal(limited.value.durationMinutes, 20);

  mock.reply = JSON.stringify({
    results: [
      {
        id: 'T1',
        points: 4,
        feedback: 'Fast richtig, der Rechenweg fehlt.',
        missing: 'Der Rechenweg und die Einheit fehlen.',
        repeat: 'Ableitungsbegriff und Tangentensteigung wiederholen.',
      },
    ],
  });
  const graded = await api('/api/learn/mock/grade', {
    method: 'POST',
    body: {
      tasks: [{ id: 'T1', prompt: 'Erkläre die Ableitung.', answer: 'Steigung der Tangente.', points: 8, topic: 'Ableitungsbegriff' }],
      answers: { T1: 'Das ist die Steigung.' },
      subjectName: 'Mathematik',
      examTitle: 'Abschlussprüfung (10. Klasse) · Mathematik',
    },
  });
  assert.equal(graded.status, 200, graded.text);
  assert.deepEqual(graded.data.result.results[0], {
    id: 'T1',
    points: 4,
    feedback: 'Fast richtig, der Rechenweg fehlt.',
    missing: 'Der Rechenweg und die Einheit fehlen.',
    repeat: 'Ableitungsbegriff und Tangentensteigung wiederholen.',
  });
  const gradeSystem = mock.calls.at(-1).body.systemInstruction.parts[0].text;
  assert.match(gradeSystem, /nach Sinn, nicht nach Wortlaut/);
  assert.match(gradeSystem, /missing/);
  assert.match(gradeSystem, /repeat/);
});
