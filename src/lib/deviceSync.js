/**
 * Device-to-device sync without a server. A sync code bundles tasks and the
 * learning/trainer data as compact text (optionally deflated, Base64URL).
 * The other device reads the code, sees what is inside and merges it by stable
 * ids and timestamps. Nothing is overwritten or duplicated; photos and PDFs
 * never go into the code.
 */
import { normalizeLearning } from './learning.js';
import { IS_PUBLIC_APP } from './appVariant.js';
import { inspectJson, parsePublicJson } from './publicInput.js';

const PUBLIC_SYNC_MAX_BYTES = 500000;

export const SYNC_APP = 'tagesklar';
export const SYNC_KIND = 'sync';
export const SYNC_VERSION = 1;
export const SYNC_PREFIX = 'TAGESKLAR-SYNC-1.';
export const SYNC_PREFIX_Z = 'TAGESKLAR-SYNC-1Z.';
/** Limit for the copyable text code. */
export const SYNC_MAX_CHARS = 120000;
/** QR image threshold: typical "Alles" codes still get a QR; larger codes use text. */
export const SYNC_QR_MAX_CHARS = 2000;

const LEARNING_LIST_KEYS = [
  'subjects',
  'exams',
  'materials',
  'notes',
  'cards',
  'quizzes',
  'missedQuestions',
  'mockAttempts',
  'plans',
  'sessions',
  'reviews',
  'trainerTopics',
  'trainerAttempts',
  'trainerReviews',
];

const LIST_FORMS = {
  tasks: ['Aufgabe', 'Aufgaben'],
  subjects: ['Fach', 'Fächer'],
  exams: ['Prüfung', 'Prüfungen'],
  examSubjects: ['Fachzuordnung', 'Fachzuordnungen'],
  materials: ['Textmaterial', 'Textmaterialien'],
  notes: ['Lernzettel', 'Lernzettel'],
  cards: ['Karte', 'Karten'],
  quizzes: ['Quiz', 'Quizze'],
  missedQuestions: ['Fehlerkorb-Frage', 'Fehlerkorb-Fragen'],
  mockAttempts: ['Probeklausur', 'Probeklausuren'],
  plans: ['Lernplan', 'Lernpläne'],
  sessions: ['Lerntimer-Sitzung', 'Lerntimer-Sitzungen'],
  reviews: ['Kartenwiederholung', 'Kartenwiederholungen'],
  trainerTopics: ['Trainingsthema', 'Trainingsthemen'],
  trainerAttempts: ['Trainingsaufgabe', 'Trainingsaufgaben'],
  trainerReviews: ['Trainingswiederholung', 'Trainingswiederholungen'],
};

const PAYLOAD_KEYS = {
  tasks: 't',
  subjects: 's',
  exams: 'e',
  materials: 'm',
  notes: 'n',
  cards: 'c',
  examSubjects: 'x',
  quizzes: 'q',
  missedQuestions: 'w',
  mockAttempts: 'k',
  plans: 'p',
  sessions: 'l',
  reviews: 'r',
  trainerTopics: 'tt',
  trainerAttempts: 'ta',
  trainerReviews: 'tr',
};

const IMPORTANT_OMITTED = [
  'Lernzettel',
  'Textmaterialien',
  'Quizverlauf',
  'Probeklausuren',
  'Lernpläne',
  'Lerntimer-Sitzungen',
  'Kartenverlauf',
];

const INVALID_CODE_MESSAGE =
  'Das ist kein gültiger Tagesklar-Abgleich-Code. Kopiere den ganzen Code und versuche es noch einmal.';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cleanLine = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const isValidDateKey = (value) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

function validTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  return Number.isFinite(Date.parse(value)) ? value : '';
}

function stampMs(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? time : 0;
}

function toIso(now) {
  if (now instanceof Date) return now.toISOString();
  return validTimestamp(now) || new Date().toISOString();
}

/** Timestamp used to decide which side of the same record is newer. */
function recordStamp(record) {
  if (!isObject(record)) return '';
  for (const key of [
    'updatedAt',
    'completedAt',
    'lastAttemptAt',
    'lastWrongAt',
    'lastReviewedAt',
    'endedAt',
    'startedAt',
    'at',
    'createdAt',
  ]) {
    const value = validTimestamp(record[key]);
    if (value) return value;
  }
  return '';
}

function normalizeTask(raw) {
  if (!isObject(raw)) return null;
  const id = cleanLine(raw.id, 80);
  const title = cleanLine(raw.title, 200);
  if (!id || !title) return null;
  const dueDate = isValidDateKey(raw.dueDate) ? raw.dueDate : '';
  return {
    id,
    title,
    subject: cleanLine(raw.subject, 100),
    projectId: cleanLine(raw.projectId, 80) || null,
    dueDate,
    priority: ['high', 'medium', 'normal'].includes(raw.priority) ? raw.priority : 'normal',
    repeat: ['none', 'daily', 'weekdays', 'weekly'].includes(raw.repeat) ? raw.repeat : 'none',
    done: raw.done === true,
    completedAt: validTimestamp(raw.completedAt) || null,
    createdAt: validTimestamp(raw.createdAt),
    updatedAt: validTimestamp(raw.updatedAt) || validTimestamp(raw.createdAt),
    source: raw.source === 'webuntis' ? 'webuntis' : 'local',
    externalId: typeof raw.externalId === 'string' ? raw.externalId : null,
  };
}

function newer(left, right) {
  if (!right) return true;
  return stampMs(recordStamp(left)) > stampMs(recordStamp(right));
}

function uniqueById(list) {
  const map = new Map();
  for (const item of list || []) {
    if (!isObject(item) || typeof item.id !== 'string' || !item.id) continue;
    const existing = map.get(item.id);
    if (!existing || newer(item, existing)) map.set(item.id, item);
  }
  return [...map.values()];
}

function cleanTasks(list) {
  const raw = (Array.isArray(list) ? list : []).map(normalizeTask).filter(Boolean);
  // An empty due date would break the task list; keep only real tasks.
  return uniqueById(raw.filter((task) => task.dueDate));
}

function cleanLearning(raw) {
  const learning = normalizeLearning(raw);
  return {
    ...learning,
    ...Object.fromEntries(LEARNING_LIST_KEYS.map((key) => [key, uniqueById(learning[key])])),
  };
}

function selectTextMaterials(materials) {
  return (materials || [])
    .filter((material) => material && material.kind === 'text' && typeof material.text === 'string')
    .map((material) => ({
      ...material,
      fileId: null,
      fileName: '',
      mime: '',
      size: 0,
    }));
}

/** Latest change timestamp across all data that a sync code can carry. */
export function latestDataStamp(state) {
  let best = '';
  let bestMs = 0;
  const consider = (records) => {
    for (const record of records || []) {
      const stamp = recordStamp(record);
      const ms = stampMs(stamp);
      if (stamp && ms > bestMs) {
        bestMs = ms;
        best = stamp;
      }
    }
  };
  if (!isObject(state)) return '';
  consider(cleanTasks(state.tasks));
  const learning = cleanLearning(state.learning);
  for (const key of LEARNING_LIST_KEYS) {
    // Photos and PDFs never travel in a sync code, so they do not define its date.
    if (key === 'materials') consider(selectTextMaterials(learning.materials));
    else consider(learning[key]);
  }
  return best;
}

export function syncCounts(data) {
  const learning = isObject(data?.learning) ? data.learning : {};
  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];
  const counts = { tasks: tasks.length };
  for (const key of LEARNING_LIST_KEYS) {
    counts[key] = Array.isArray(learning[key]) ? learning[key].length : 0;
  }
  return counts;
}

export function countSyncData(counts) {
  return Object.values(counts || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
}

export function hasSyncableData(state) {
  if (!isObject(state)) return false;
  const tasks = cleanTasks(state.tasks);
  const learning = cleanLearning(state.learning);
  return countSyncData(syncCounts({ tasks, learning })) > 0;
}

function buildPayloadData(state, scope, trainerAttempts = null) {
  const learning = cleanLearning(state.learning);
  const tasks = cleanTasks(state.tasks);
  const attempts = Array.isArray(trainerAttempts)
    ? trainerAttempts
    : learning.trainerAttempts;
  const data = { tasks };
  const learningPart = {};
  if (scope === 'important') {
    for (const key of [
      'subjects',
      'exams',
      'cards',
      'trainerTopics',
      'trainerReviews',
    ]) {
      learningPart[key] = learning[key];
    }
    learningPart.examSubjects = learning.examSubjects;
    learningPart.trainerAttempts = attempts;
  } else {
    for (const key of LEARNING_LIST_KEYS) {
      if (key === 'materials') learningPart.materials = selectTextMaterials(learning.materials);
      else if (key === 'trainerAttempts') learningPart.trainerAttempts = attempts;
      else learningPart[key] = learning[key];
    }
    learningPart.examSubjects = learning.examSubjects;
  }
  return { tasks, learning: learningPart };
}

function toShortPayload(state, data, { scope, exportedAt, updatedAt }) {
  const d = {};
  for (const [name, key] of Object.entries(PAYLOAD_KEYS)) {
    if (name === 'tasks') d[key] = data.tasks;
    else if (name === 'examSubjects') d[key] = data.learning.examSubjects || {};
    else d[key] = data.learning[name] || [];
  }
  return {
    a: SYNC_APP,
    k: SYNC_KIND,
    v: SYNC_VERSION,
    c: exportedAt,
    u: updatedAt,
    s: scope,
    d,
  };
}

// ---------- Text encoding ----------

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(text) {
  if (!text || !/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) {
    throw new Error(INVALID_CODE_MESSAGE);
  }
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new Error(INVALID_CODE_MESSAGE);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function pipeThroughStream(stream, bytes, maxBytes = 0) {
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  let tooLarge = false;
  let readError = null;
  const reading = (async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (maxBytes && total > maxBytes) {
          tooLarge = true;
          try {
            await reader.cancel();
          } catch {
            // The stream may already be closed.
          }
          break;
        }
        chunks.push(value);
      }
    } catch (error) {
      readError = error;
    }
  })();
  // The read side can reject before the writer finishes; keep both handled.
  try {
    await writer.write(bytes);
    await writer.close();
  } catch {
    // The read side below reports the failure.
  }
  await reading;
  if (tooLarge) throw new Error('sync_too_large');
  if (readError) throw readError;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function runCompression(bytes, compress, maxBytes = 0) {
  const format = 'deflate-raw';
  if (compress) {
    if (typeof CompressionStream !== 'function') return null;
    try {
      return await pipeThroughStream(new CompressionStream(format), bytes);
    } catch {
      return null;
    }
  }
  if (typeof DecompressionStream !== 'function') {
    throw new Error(
      'Dieser Browser kann den komprimierten Abgleich-Code nicht lesen. Bitte aktualisiere den Browser.',
    );
  }
  try {
    return await pipeThroughStream(new DecompressionStream(format), bytes, maxBytes);
  } catch {
    throw new Error(INVALID_CODE_MESSAGE);
  }
}

/** Encodes a sync payload as compact text. Uses deflate only when it is shorter. */
export async function encodeSyncPayload(payload, { preferCompress = true } = {}) {
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  const plain = SYNC_PREFIX + bytesToBase64Url(raw);
  if (!preferCompress) return plain;
  const compressedBytes = await runCompression(raw, true);
  if (!compressedBytes) return plain;
  const compressed = SYNC_PREFIX_Z + bytesToBase64Url(compressedBytes);
  return compressed.length < plain.length ? compressed : plain;
}

function normalizePayload(raw) {
  if (IS_PUBLIC_APP && !inspectJson(raw, { maxDepth: 20, maxNodes: 120000 }).ok) {
    throw new Error(INVALID_CODE_MESSAGE);
  }
  if (!isObject(raw) || raw.a !== SYNC_APP || raw.k !== SYNC_KIND) {
    throw new Error('Der Abgleich-Code enthält keine gültigen Tagesklar-Daten.');
  }
  const version = Number(raw.v);
  if (!Number.isInteger(version) || version < 1) {
    throw new Error('Der Abgleich-Code enthält keine gültigen Tagesklar-Daten.');
  }
  if (version > SYNC_VERSION) {
    throw new Error(
      'Dieser Abgleich-Code stammt aus einer neueren Version von Tagesklar. Bitte aktualisiere zuerst diese App.',
    );
  }
  if (!isObject(raw.d) || !Object.values(PAYLOAD_KEYS).some((key) => Object.hasOwn(raw.d, key))) {
    throw new Error('Der Abgleich-Code enthält keine gültigen Tagesklar-Daten.');
  }
  const d = raw.d;
  const learningRaw = {
    subjects: d.s,
    exams: d.e,
    materials: d.m,
    notes: d.n,
    cards: d.c,
    examSubjects: d.x,
    quizzes: d.q,
    missedQuestions: d.w,
    mockAttempts: d.k,
    plans: d.p,
    sessions: d.l,
    reviews: d.r,
    trainerTopics: d.tt,
    trainerAttempts: d.ta,
    trainerReviews: d.tr,
  };
  const learning = cleanLearning(learningRaw);
  // Only text materials are ever transferred; never accept file references.
  learning.materials = selectTextMaterials(learning.materials);
  const tasks = cleanTasks(d.t);
  const scope = raw.s === 'important' ? 'important' : 'full';
  const exportedAt = validTimestamp(raw.c) || '';
  const updatedAt = validTimestamp(raw.u) || latestDataStamp({ tasks, learning }) || exportedAt;
  const data = { tasks, learning };
  return {
    version: SYNC_VERSION,
    scope,
    exportedAt,
    updatedAt,
    counts: syncCounts(data),
    data,
  };
}

/** Reads and validates a pasted sync code. Throws clear German errors. */
export async function decodeSyncText(input) {
  const rawInput = String(input ?? '');
  if (IS_PUBLIC_APP && rawInput.length > SYNC_MAX_CHARS * 2) {
    throw new Error(
      `Der Abgleich-Code ist zu lang (höchstens ${SYNC_MAX_CHARS.toLocaleString('de-DE')} Zeichen).`,
    );
  }
  const compact = rawInput.replace(/\s+/g, '');
  if (!compact) throw new Error('Füge zuerst einen Abgleich-Code ein.');
  if (IS_PUBLIC_APP && compact.length > SYNC_MAX_CHARS) {
    throw new Error(
      `Der Abgleich-Code ist zu lang (höchstens ${SYNC_MAX_CHARS.toLocaleString('de-DE')} Zeichen).`,
    );
  }
  let compressed = false;
  let body = '';
  if (compact.startsWith(SYNC_PREFIX_Z)) {
    compressed = true;
    body = compact.slice(SYNC_PREFIX_Z.length);
  } else if (compact.startsWith(SYNC_PREFIX)) {
    body = compact.slice(SYNC_PREFIX.length);
  } else {
    throw new Error(INVALID_CODE_MESSAGE);
  }
  let bytes = base64UrlToBytes(body);
  if (compressed) {
    bytes = await runCompression(bytes, false, IS_PUBLIC_APP ? PUBLIC_SYNC_MAX_BYTES : 0);
  }
  let json = '';
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(INVALID_CODE_MESSAGE);
  }
  if (IS_PUBLIC_APP) {
    const parsed = parsePublicJson(json, {
      maxChars: PUBLIC_SYNC_MAX_BYTES,
      maxDepth: 20,
      maxNodes: 120000,
    });
    if (!parsed.ok) throw new Error(INVALID_CODE_MESSAGE);
    return normalizePayload(parsed.value);
  }
  let raw;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error(INVALID_CODE_MESSAGE);
  }
  return normalizePayload(raw);
}

/**
 * Builds the copyable sync code. Modes:
 * - `full`: all syncable data (text materials and notes too, never photos/PDFs)
 * - `important`: tasks, subjects, exams, cards and trainer data; trims older
 *   trainer attempts when needed to stay under the size limit.
 */
export async function buildSyncCode(state, { mode = 'full', now = new Date(), preferCompress = true } = {}) {
  if (mode !== 'full' && mode !== 'important') throw new Error('Unbekannter Abgleich-Umfang.');
  const exportedAt = toIso(now);
  const updatedAt = latestDataStamp(state) || exportedAt;
  const learning = cleanLearning(state.learning);
  const totalAttempts = learning.trainerAttempts.length;

  const makeResult = async (attempts) => {
    const data = buildPayloadData(state, mode, attempts);
    const payload = toShortPayload(state, data, {
      scope: mode,
      exportedAt,
      updatedAt,
    });
    const text = await encodeSyncPayload(payload, { preferCompress });
    return {
      ok: text.length <= SYNC_MAX_CHARS,
      tooLarge: text.length > SYNC_MAX_CHARS,
      mode,
      text,
      chars: text.length,
      limit: SYNC_MAX_CHARS,
      qrAvailable: text.length <= SYNC_QR_MAX_CHARS,
      qrLimit: SYNC_QR_MAX_CHARS,
      updatedAt,
      exportedAt,
      counts: syncCounts(data),
      omitted: mode === 'important' ? [...IMPORTANT_OMITTED] : [],
      omittedTrainerAttempts: Math.max(0, totalAttempts - attempts.length),
    };
  };

  if (mode === 'full') {
    const result = await makeResult(learning.trainerAttempts);
    if (result.tooLarge) {
      return {
        ...result,
        text: '',
        message: `Der vollständige Code wäre ${result.chars.toLocaleString('de-DE')} Zeichen groß. Die Grenze liegt bei ${SYNC_MAX_CHARS.toLocaleString('de-DE')} Zeichen. Nimm „Nur Wichtiges“ oder eine Sicherungsdatei.`,
      };
    }
    return result;
  }

  // Newest trainer attempts first; trim older ones step by step if needed.
  const sorted = [...learning.trainerAttempts].sort(
    (a, b) => stampMs(recordStamp(b)) - stampMs(recordStamp(a)) || b.id.localeCompare(a.id),
  );
  const caps = [sorted.length];
  for (const cap of [80, 40, 20, 10, 5, 0]) {
    if (cap < sorted.length && !caps.includes(cap)) caps.push(cap);
  }
  let lastResult = null;
  for (const cap of caps) {
    const result = await makeResult(sorted.slice(0, cap));
    lastResult = result;
    if (result.ok) return result;
  }
  return {
    ...lastResult,
    text: '',
    message: `Auch „Nur Wichtiges“ ist mit ${lastResult.chars.toLocaleString('de-DE')} Zeichen zu groß (Grenze ${SYNC_MAX_CHARS.toLocaleString('de-DE')} Zeichen). Nutze die Sicherungsdatei oder reduziere alte Einträge.`,
  };
}

// ---------- Comparing and merging ----------

export function compareSyncStamps(incomingStamp, localState) {
  const localStamp = latestDataStamp(localState);
  const incomingMs = stampMs(incomingStamp);
  const localMs = stampMs(localStamp);
  let relation = 'unknown';
  if (incomingMs && !localMs) relation = 'newer';
  else if (incomingMs && localMs) {
    if (incomingMs > localMs) relation = 'newer';
    else if (incomingMs < localMs) relation = 'older';
    else relation = 'same';
  }
  return { relation, incomingStamp: validTimestamp(incomingStamp), localStamp };
}

function mergeById(localList, incomingList) {
  const map = new Map();
  const order = [];
  const addedIds = new Set();
  const updatedIds = new Set();
  for (const item of localList || []) {
    if (!isObject(item) || !item.id) continue;
    map.set(item.id, item);
    order.push(item.id);
  }
  for (const item of incomingList || []) {
    if (!isObject(item) || !item.id) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      order.push(item.id);
      addedIds.add(item.id);
    } else if (newer(item, existing)) {
      map.set(item.id, item);
      updatedIds.add(item.id);
    }
  }
  return {
    list: order.map((id) => map.get(id)),
    addedIds,
    updatedIds,
  };
}

function mergeBySemanticKey(localList, incomingList, keyOf) {
  const byKey = new Map();
  const keyOrder = [];
  const updatedIds = new Set();
  for (const item of localList || []) {
    if (!isObject(item)) continue;
    const key = keyOf(item);
    if (!key) continue;
    if (!byKey.has(key)) keyOrder.push(key);
    byKey.set(key, item);
  }
  const localIds = new Set((localList || []).map((item) => item?.id).filter(Boolean));
  for (const item of incomingList || []) {
    if (!isObject(item)) continue;
    const key = keyOf(item);
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      keyOrder.push(key);
    } else if (existing.id !== item.id && newer(item, existing)) {
      byKey.set(key, item);
      updatedIds.add(item.id);
    } else if (existing.id === item.id && newer(item, existing)) {
      byKey.set(key, item);
      updatedIds.add(item.id);
    }
  }
  // Semantic replacements remove the old record; count the surviving record as updated.
  for (const id of [...updatedIds]) {
    if (localIds.has(id) && !byKeyHasId(byKey, id)) updatedIds.delete(id);
  }
  const addedIds = new Set(
    [...byKey.values()]
      .filter((item) => item?.id && !localIds.has(item.id) && !updatedIds.has(item.id))
      .map((item) => item.id),
  );
  return {
    list: keyOrder.map((key) => byKey.get(key)).filter(Boolean),
    addedIds,
    updatedIds,
  };
}

function byKeyHasId(byKey, id) {
  for (const item of byKey.values()) if (item?.id === id) return true;
  return false;
}

function countIds(list, idSet) {
  return (list || []).filter((item) => item?.id && idSet.has(item.id)).length;
}

/**
 * Merges an inspected sync bundle into a state. Local data is kept; only
 * records missing locally are added and same-id records with a newer timestamp
 * replace the older copy. Repeating the same merge changes nothing.
 */
export function mergeSyncState(state, bundle, { now = new Date() } = {}) {
  const incoming =
    bundle && bundle.data && bundle.counts ? bundle : normalizePayload(bundle);
  // Keep local tasks as they are (even legacy ones without a due date).
  const localTasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const localLearning = cleanLearning(state?.learning);
  const incomingLearning = cleanLearning(incoming.data.learning);
  const incomingTasks = cleanTasks(incoming.data.tasks);

  const taskMerge = mergeById(localTasks, incomingTasks);
  const results = {};
  for (const key of LEARNING_LIST_KEYS) {
    if (key === 'trainerTopics') {
      results[key] = mergeBySemanticKey(
        localLearning[key],
        incomingLearning[key],
        (item) => `${item.subjectId}|${String(item.title || '').trim().toLowerCase()}`,
      );
    } else if (key === 'trainerReviews') {
      results[key] = mergeBySemanticKey(
        localLearning[key],
        incomingLearning[key],
        (item) => `${item.subjectId}|${String(item.topic || '').trim().toLowerCase()}`,
      );
    } else {
      results[key] = mergeById(localLearning[key], incomingLearning[key]);
    }
  }

  const mergedRaw = { ...localLearning, examSubjects: { ...localLearning.examSubjects } };
  for (const [key, value] of Object.entries(incomingLearning.examSubjects || {})) {
    if (!Object.hasOwn(mergedRaw.examSubjects, key)) mergedRaw.examSubjects[key] = value;
  }
  for (const key of LEARNING_LIST_KEYS) mergedRaw[key] = results[key].list;
  // Keep the newest trainer attempts when the storage cap applies.
  mergedRaw.trainerAttempts = [...mergedRaw.trainerAttempts]
    .sort((a, b) => stampMs(recordStamp(b)) - stampMs(recordStamp(a)))
    .slice(0, 160);
  const mergedLearning = cleanLearning(mergedRaw);
  const mergedTasks = taskMerge.list;

  const addedExamSubjects = Object.keys(mergedLearning.examSubjects || {}).filter(
    (key) => !Object.hasOwn(localLearning.examSubjects || {}, key),
  ).length;
  const added = {
    tasks: countIds(mergedTasks, taskMerge.addedIds),
    examSubjects: addedExamSubjects,
  };
  const updated = { tasks: countIds(mergedTasks, taskMerge.updatedIds), examSubjects: 0 };
  for (const key of LEARNING_LIST_KEYS) {
    added[key] = countIds(mergedLearning[key], results[key].addedIds);
    updated[key] = countIds(mergedLearning[key], results[key].updatedIds);
  }
  const addedTotal = Object.values(added).reduce((sum, value) => sum + value, 0);
  const updatedTotal = Object.values(updated).reduce((sum, value) => sum + value, 0);

  const syncedAt = toIso(now);
  const previousSync = isObject(state?.sync) ? state.sync : {};
  const mergedState = {
    ...state,
    tasks: mergedTasks,
    learning: mergedLearning,
    meta: {
      ...(isObject(state?.meta) ? state.meta : {}),
      updatedAt: syncedAt,
    },
    sync: {
      ...previousSync,
      revision: (Number(previousSync.revision) || 0) + 1,
      lastSyncedAt: syncedAt,
    },
  };

  return {
    state: mergedState,
    summary: {
      added,
      updated,
      addedTotal,
      updatedTotal,
      changedTotal: addedTotal + updatedTotal,
    },
  };
}

/** Decodes a code and describes what a merge would do, without changing state. */
export async function previewSyncCode(code, state, { now = new Date() } = {}) {
  const bundle = await decodeSyncText(code);
  const comparison = compareSyncStamps(bundle.updatedAt, state);
  const merge = mergeSyncState(state, bundle, { now });
  return {
    bundle,
    counts: bundle.counts,
    comparison,
    summary: merge.summary,
  };
}

/** "1 Fach" / "2 Fächer" for a count and a list key. */
export function formatSyncCount(count, key) {
  const forms = LIST_FORMS[key] || [key, key];
  return `${count} ${count === 1 ? forms[0] : forms[1]}`;
}

/** Joins the non-zero counts of the given keys, e.g. "2 Aufgaben, 1 Fach". */
export function formatSyncCounts(counts, keys) {
  return (keys || [])
    .filter((key) => Number(counts?.[key]) > 0)
    .map((key) => formatSyncCount(Number(counts[key]), key))
    .join(', ');
}

export function formatSyncTimestamp(value) {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return 'unbekannt';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatSyncRelation(comparison) {
  if (!comparison) return '';
  if (comparison.relation === 'newer') return 'Der Code ist neuer als der Stand auf diesem Gerät.';
  if (comparison.relation === 'older') return 'Der Code ist älter als der Stand auf diesem Gerät.';
  if (comparison.relation === 'same') return 'Der Code ist genauso alt wie der Stand auf diesem Gerät.';
  return 'Der Stand im Code lässt sich nicht mit diesem Gerät vergleichen.';
}

/** Short description of the merge result, e.g. "2 Aufgaben und 1 Karte neu". */
export function summarizeMerge(summary) {
  if (!summary) return '';
  const addedParts = [];
  const updatedParts = [];
  for (const key of ['tasks', ...LEARNING_LIST_KEYS, 'examSubjects']) {
    if (summary.added?.[key]) addedParts.push(formatSyncCount(summary.added[key], key));
    if (summary.updated?.[key]) updatedParts.push(formatSyncCount(summary.updated[key], key));
  }
  if (!addedParts.length && !updatedParts.length) {
    return 'Nichts Neues: Alle Einträge aus dem Code sind auf diesem Gerät schon vorhanden. Es wurde nichts doppelt angelegt.';
  }
  const parts = [];
  if (addedParts.length) parts.push(`Neu: ${addedParts.join(', ')}`);
  if (updatedParts.length) parts.push(`Aktualisiert: ${updatedParts.join(', ')}`);
  return `${parts.join('. ')}. Vorhandene Einträge auf diesem Gerät bleiben erhalten, gleiche Einträge wurden zusammengeführt.`;
}
