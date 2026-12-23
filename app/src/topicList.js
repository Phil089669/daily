/**
 * Stoffliste pro Fach – pure helpers around learning.trainerTopics.
 *
 * The existing trainer topic list is extended with a self-assessment status
 * ("kann ich", "unsicher", "kann ich nicht") instead of creating a second
 * topic store. Everything stays in the local learning state and is therefore
 * part of the normal backup. No DOM, no network.
 */
export const TOPIC_STATUSES = ['safe', 'unsure', 'cannot'];
export const TOPIC_STATUS_LABELS = Object.freeze({
  safe: 'kann ich',
  unsure: 'unsicher',
  cannot: 'kann ich nicht',
});
export const TOPIC_STATUS_RANK = Object.freeze({ cannot: 0, unsure: 1, safe: 2 });
export const isWeakTopicStatus = (value) => value === 'cannot' || value === 'unsure';
export const topicStatusRank = (value) => TOPIC_STATUS_RANK[value] ?? 9;
export const TOPIC_TITLE_MAX = 90;
export const TOPIC_LIST_MAX = 400;

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function topicText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanTopicTitle(value) {
  return topicText(value).slice(0, TOPIC_TITLE_MAX);
}

export function topicKey(value) {
  return topicText(value).toLowerCase();
}

export function normalizeTopicStatus(value) {
  return TOPIC_STATUSES.includes(value) ? value : 'unsure';
}

export function topicStatusLabel(value) {
  return TOPIC_STATUS_LABELS[normalizeTopicStatus(value)];
}

export function nextTopicStatus(value) {
  const index = TOPIC_STATUSES.indexOf(normalizeTopicStatus(value));
  return TOPIC_STATUSES[(index + 1) % TOPIC_STATUSES.length];
}

function defaultMakeId() {
  return `topic-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Keeps status values when another module normalises the learning state.
 * This works in Node tests against the untouched shared normaliser too.
 */
export function withTopicStatuses(rawLearning, normalizedLearning = rawLearning) {
  const raw = isObject(rawLearning) ? rawLearning : {};
  const base = isObject(normalizedLearning) ? normalizedLearning : {};
  const rawTopics = Array.isArray(raw.trainerTopics) ? raw.trainerTopics : [];
  if (!rawTopics.length) return base;
  const byId = new Map();
  const byKey = new Map();
  for (const topic of rawTopics) {
    if (!isObject(topic)) continue;
    const id = String(topic.id || '');
    if (id) byId.set(id, topic);
    const key = `${String(topic.subjectId || '')}|${topicKey(topic.title)}`;
    if (key !== '|') byKey.set(key, topic);
  }
  const topics = (Array.isArray(base.trainerTopics) ? base.trainerTopics : []).map((topic) => {
    if (topic.status) return { ...topic, status: normalizeTopicStatus(topic.status) };
    const source =
      byId.get(String(topic.id || '')) ||
      byKey.get(`${String(topic.subjectId || '')}|${topicKey(topic.title)}`);
    return { ...topic, status: normalizeTopicStatus(source?.status) };
  });
  return { ...base, trainerTopics: topics };
}

export function allTopics(learning) {
  const raw = isObject(learning) ? learning : {};
  return (Array.isArray(raw.trainerTopics) ? raw.trainerTopics : [])
    .filter(isObject)
    .map((topic) => ({
      ...topic,
      id: String(topic.id || ''),
      subjectId: String(topic.subjectId || ''),
      title: cleanTopicTitle(topic.title),
      status: normalizeTopicStatus(topic.status),
    }))
    .filter((topic) => topic.id && topic.subjectId && topic.title);
}

export function getSubjectTopics(learning, subjectId) {
  if (!subjectId) return [];
  return allTopics(learning).filter((topic) => topic.subjectId === subjectId);
}

export function topicStatusFor(learning, subjectId, topicName) {
  const key = topicKey(topicName);
  if (!subjectId || !key) return '';
  const match = getSubjectTopics(learning, subjectId).find((topic) => topicKey(topic.title) === key);
  return match ? normalizeTopicStatus(match.status) : '';
}

function progressFromTopics(topics) {
  const total = topics.length;
  let safe = 0;
  let unsure = 0;
  let cannot = 0;
  for (const topic of topics) {
    const status = normalizeTopicStatus(topic.status);
    if (status === 'safe') safe += 1;
    else if (status === 'unsure') unsure += 1;
    else cannot += 1;
  }
  return {
    total,
    safe,
    unsure,
    cannot,
    hasTopics: total > 0,
    percent: total > 0 ? Math.round((safe / total) * 100) : 0,
  };
}

export function topicProgressForSubject(learning, subjectId) {
  return progressFromTopics(getSubjectTopics(learning, subjectId));
}

export function topicProgressOverall(learning) {
  const raw = isObject(learning) ? learning : {};
  const topics = allTopics(raw);
  const subjects = Array.isArray(raw.subjects) ? raw.subjects : null;
  const visible = subjects
    ? topics.filter((topic) => subjects.some((subject) => subject?.id === topic.subjectId))
    : topics;
  return progressFromTopics(visible);
}

export function weakestTopicForSubject(learning, subjectId) {
  const topics = getSubjectTopics(learning, subjectId)
    .map((topic, index) => ({ topic, index }))
    .filter(({ topic }) => topic.status !== 'safe')
    .sort(
      (a, b) => topicStatusRank(a.topic.status) - topicStatusRank(b.topic.status) || a.index - b.index,
    );
  return topics[0]?.topic || null;
}

/**
 * Adds one topic or a whole pasted list (one topic per line). Duplicates in
 * the same subject are skipped; invalid input returns a calm German error.
 */
export function addTopicsToSubject(
  learning,
  subjectId,
  rawInput,
  { now = new Date().toISOString(), makeId = defaultMakeId, source = 'manual' } = {},
) {
  const current = isObject(learning) ? learning : {};
  const bulkInput = Array.isArray(rawInput)
    ? rawInput.length > 1
    : String(rawInput ?? '').includes('\n');
  const rawLines = Array.isArray(rawInput)
    ? rawInput.map((line) => String(line ?? ''))
    : String(rawInput ?? '').split(/\r?\n/);
  const lines = rawLines.map((line) => topicText(line)).filter(Boolean);
  if (!lines.length) {
    return {
      learning: current,
      added: [],
      duplicates: 0,
      error: bulkInput ? 'Bitte gib mindestens ein Thema ein.' : 'Bitte gib ein Thema ein.',
    };
  }
  if (lines.some((line) => line.length > TOPIC_TITLE_MAX)) {
    return {
      learning: current,
      added: [],
      duplicates: 0,
      error: `Ein Thema darf höchstens ${TOPIC_TITLE_MAX} Zeichen lang sein.`,
    };
  }
  const topics = Array.isArray(current.trainerTopics) ? [...current.trainerTopics] : [];
  if (!subjectId) {
    return {
      learning: current,
      added: [],
      duplicates: 0,
      error: 'Das Fach wurde nicht gefunden.',
    };
  }
  const existing = getSubjectTopics(current, subjectId);
  const seen = new Set(existing.map((topic) => topicKey(topic.title)));
  const usedIds = new Set(allTopics(current).map((topic) => topic.id));
  const pending = [];
  let duplicates = 0;
  for (const line of lines) {
    const key = topicKey(line);
    if (!key) continue;
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    pending.push(line);
  }
  if (!pending.length) {
    return {
      learning: current,
      added: [],
      duplicates,
      error:
        duplicates > 1 || bulkInput
          ? 'Diese Themen stehen schon auf der Liste.'
          : 'Dieses Thema steht schon auf der Liste.',
    };
  }
  if (allTopics(current).length + pending.length > TOPIC_LIST_MAX) {
    return {
      learning: current,
      added: [],
      duplicates,
      error: `Es sind höchstens ${TOPIC_LIST_MAX} Themen möglich.`,
    };
  }
  const safeSource = ['manual', 'note', 'material', 'package'].includes(source)
    ? source
    : 'manual';
  const added = pending.map((title) => {
    let id = makeId();
    let guard = 0;
    while (usedIds.has(id) && guard < 30) {
      id = makeId();
      guard += 1;
    }
    usedIds.add(id);
    return {
      id,
      subjectId,
      title,
      source: safeSource,
      status: 'unsure',
      createdAt: now,
      updatedAt: now,
    };
  });
  return {
    learning: { ...current, trainerTopics: [...topics, ...added] },
    added,
    duplicates,
    error: '',
  };
}

function replaceTopic(current, id, updater) {
  const topics = Array.isArray(current.trainerTopics) ? current.trainerTopics : [];
  let found = false;
  const nextTopics = topics.map((topic) => {
    if (!isObject(topic) || String(topic.id || '') !== id) return topic;
    found = true;
    return updater(topic);
  });
  return { found, learning: found ? { ...current, trainerTopics: nextTopics } : current };
}

export function renameTopicInLearning(
  learning,
  id,
  rawTitle,
  { now = new Date().toISOString() } = {},
) {
  const current = isObject(learning) ? learning : {};
  const title = topicText(rawTitle);
  if (!title) {
    return { learning: current, topic: null, error: 'Bitte gib einen Namen für das Thema ein.' };
  }
  if (title.length > TOPIC_TITLE_MAX) {
    return {
      learning: current,
      topic: null,
      error: `Ein Thema darf höchstens ${TOPIC_TITLE_MAX} Zeichen lang sein.`,
    };
  }
  const existing = allTopics(current).find((topic) => topic.id === id);
  if (!existing) {
    return { learning: current, topic: null, error: 'Das Thema wurde nicht gefunden.' };
  }
  const duplicate = getSubjectTopics(current, existing.subjectId).some(
    (topic) => topic.id !== id && topicKey(topic.title) === topicKey(title),
  );
  if (duplicate) {
    return { learning: current, topic: null, error: 'Dieses Thema steht schon auf der Liste.' };
  }
  let updatedTopic = null;
  const result = replaceTopic(current, id, (topic) => {
    updatedTopic = { ...topic, title, status: normalizeTopicStatus(topic.status), updatedAt: now };
    return updatedTopic;
  });
  if (!result.found) {
    return { learning: current, topic: null, error: 'Das Thema wurde nicht gefunden.' };
  }
  return { learning: result.learning, topic: updatedTopic, error: '' };
}

export function deleteTopicFromLearning(learning, id) {
  const current = isObject(learning) ? learning : {};
  const topics = Array.isArray(current.trainerTopics) ? current.trainerTopics : [];
  const removed = topics.find((topic) => isObject(topic) && String(topic.id || '') === id) || null;
  if (!removed) {
    return { learning: current, removed: null, error: 'Das Thema wurde nicht gefunden.' };
  }
  return {
    learning: {
      ...current,
      trainerTopics: topics.filter((topic) => !(isObject(topic) && String(topic.id || '') === id)),
    },
    removed,
    error: '',
  };
}

export function setTopicStatusInLearning(
  learning,
  id,
  status,
  { now = new Date().toISOString() } = {},
) {
  const current = isObject(learning) ? learning : {};
  const nextStatus = normalizeTopicStatus(status);
  let updatedTopic = null;
  const result = replaceTopic(current, id, (topic) => {
    updatedTopic = { ...topic, status: nextStatus, updatedAt: now };
    return updatedTopic;
  });
  if (!result.found) {
    return { learning: current, topic: null, error: 'Das Thema wurde nicht gefunden.' };
  }
  return { learning: result.learning, topic: updatedTopic, error: '' };
}

export function cycleTopicStatusInLearning(
  learning,
  id,
  { now = new Date().toISOString() } = {},
) {
  const current = isObject(learning) ? learning : {};
  const existing = allTopics(current).find((topic) => topic.id === id);
  if (!existing) {
    return { learning: current, topic: null, error: 'Das Thema wurde nicht gefunden.' };
  }
  return setTopicStatusInLearning(current, id, nextTopicStatus(existing.status), { now });
}

/**
 * Moves a topic one step up or down inside its own subject list. The global
 * order stays intact, so other subjects are not affected.
 */
export function moveTopicInLearning(learning, id, direction) {
  const current = isObject(learning) ? learning : {};
  const topics = Array.isArray(current.trainerTopics) ? [...current.trainerTopics] : [];
  const index = topics.findIndex((topic) => isObject(topic) && String(topic.id || '') === id);
  if (index < 0) return { learning: current, moved: false, error: 'Das Thema wurde nicht gefunden.' };
  const subjectId = String(topics[index].subjectId || '');
  const slots = [];
  topics.forEach((topic, slot) => {
    if (isObject(topic) && String(topic.subjectId || '') === subjectId) slots.push(slot);
  });
  const position = slots.indexOf(index);
  const targetPosition = position + (Number(direction) < 0 ? -1 : 1);
  if (targetPosition < 0 || targetPosition >= slots.length) {
    return { learning: current, moved: false, error: '' };
  }
  const targetSlot = slots[targetPosition];
  [topics[index], topics[targetSlot]] = [topics[targetSlot], topics[index]];
  return { learning: { ...current, trainerTopics: topics }, moved: true, error: '' };
}
