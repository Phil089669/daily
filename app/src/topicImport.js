/**
 * Pure helpers for "Themen aus Foto oder Text holen".
 *
 * The AI call only proposes topics; nothing is saved until the user confirms
 * the editable list. Duplicates (inside the proposal and against the existing
 * subject list) are merged and never added twice. Works without AI: pasted
 * lines can be cleaned of bullets/numbers and used by hand.
 */
import {
  addTopicsToSubject,
  cleanTopicTitle,
  topicKey,
} from './topicList.js';

export const TOPIC_IMPORT_MAX_PROPOSALS = 40;

export const TOPIC_IMPORT_NO_TOPICS_MESSAGE =
  'Die KI hat keine Themen erkannt. Bitte prüfe das Foto oder den Text.';
export const TOPIC_IMPORT_PRIVACY_PHOTO =
  'Das Foto bleibt auf deinem Gerät. Nur wenn du die KI nutzt, wird es an deinen eingestellten KI-Anbieter geschickt.';
export const TOPIC_IMPORT_PRIVACY_TEXT =
  'Der Text bleibt auf deinem Gerät. Nur wenn du die KI nutzt, wird er an deinen eingestellten KI-Anbieter geschickt.';

const LIST_MARKER =
  /^\s*(?:[-*•·–—]\s+|\d{1,3}[.)]\s+|[a-zA-Z][.)]\s+|\(\d{1,3}\)\s*|\[\s?[xX✓]?\s?\]\s*|[☐☑]\s*)/;

function plainLine(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Removes simple bullets and numbering from pasted text, one topic per line. */
export function stripListMarkers(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      let text = plainLine(line);
      let guard = 0;
      while (LIST_MARKER.test(text) && guard < 3) {
        text = plainLine(text.replace(LIST_MARKER, ''));
        guard += 1;
      }
      return text;
    })
    .filter(Boolean)
    .join('\n');
}

export function topicLinesFromText(value) {
  const clean = stripListMarkers(value);
  return clean ? clean.split('\n') : [];
}

/** Key used to merge duplicates (case, spacing and trailing punctuation). */
export function topicImportKey(value) {
  return topicKey(value)
    .replace(/\s+/g, ' ')
    .replace(/[.!?;:]+$/g, '')
    .trim();
}

function rawTitle(item) {
  if (typeof item === 'string') return item;
  if (!item || typeof item !== 'object') return '';
  return item.title ?? item.thema ?? item.topic ?? item.name ?? '';
}

function cleanCandidate(value) {
  const text = stripListMarkers(value).replace(/\n+/g, ' ');
  return cleanTopicTitle(text);
}

function collectUniqueTitles(items) {
  const titles = [];
  const seen = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    const title = cleanCandidate(rawTitle(item));
    if (!title) continue;
    const key = topicImportKey(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    titles.push(title);
    if (titles.length >= TOPIC_IMPORT_MAX_PROPOSALS) break;
  }
  return titles;
}

/** Reads and normalises the AI response shape: { topics: [...] } or a list. */
export function normalizeTopicProposal(parsed) {
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.topics)
      ? parsed.topics
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.themen)
        ? parsed.themen
        : null;
  if (!rawList) {
    return {
      value: null,
      error: 'Die Antwort der KI konnte keinem Themenvorschlag zugeordnet werden. Bitte versuche es noch einmal.',
    };
  }
  const topics = collectUniqueTitles(rawList);
  if (!topics.length) return { value: null, error: TOPIC_IMPORT_NO_TOPICS_MESSAGE };
  return { value: { topics }, error: '' };
}

/**
 * Builds the editable proposal. Existing topics and duplicates inside the
 * suggestion are merged; every remaining item starts checked.
 */
export function buildTopicProposal(existingTitles, rawItems, { makeId = null } = {}) {
  const existing = new Set(
    (Array.isArray(existingTitles) ? existingTitles : []).map(topicImportKey).filter(Boolean),
  );
  const seen = new Set();
  const items = [];
  let existingDuplicates = 0;
  let mergedDuplicates = 0;
  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    const title = cleanCandidate(rawTitle(item));
    if (!title) continue;
    const key = topicImportKey(title);
    if (!key) continue;
    if (existing.has(key)) {
      existingDuplicates += 1;
      continue;
    }
    if (seen.has(key)) {
      mergedDuplicates += 1;
      continue;
    }
    seen.add(key);
    const index = items.length;
    const id =
      typeof makeId === 'function' ? makeId(title, index) : `proposal-${index + 1}`;
    items.push({ id, title, checked: true });
    if (items.length >= TOPIC_IMPORT_MAX_PROPOSALS) break;
  }
  return {
    items,
    duplicates: existingDuplicates + mergedDuplicates,
    existingDuplicates,
    mergedDuplicates,
  };
}

export function toggleProposalItem(items, id) {
  return (Array.isArray(items) ? items : []).map((item) =>
    item.id === id ? { ...item, checked: !item.checked } : item,
  );
}

export function updateProposalTitle(items, id, value) {
  return (Array.isArray(items) ? items : []).map((item) =>
    item.id === id ? { ...item, title: cleanTopicTitle(value) } : item,
  );
}

export function proposalSelectedCount(items) {
  return selectedProposalTitles(items).length;
}

export function selectedProposalTitles(items) {
  const selected = [];
  const seen = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || item.checked !== true) continue;
    const title = cleanTopicTitle(item.title);
    if (!title) continue;
    const key = topicImportKey(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    selected.push(title);
  }
  return selected;
}

/** Adds only the checked proposal items to the subject list (deduplicated). */
export function applyTopicProposal(learning, subjectId, items, options = {}) {
  const titles = selectedProposalTitles(items);
  if (!titles.length) {
    return {
      learning,
      added: [],
      duplicates: 0,
      error: 'Bitte wähle mindestens ein Thema aus.',
    };
  }
  return addTopicsToSubject(learning, subjectId, titles, {
    ...options,
    source: 'material',
  });
}

