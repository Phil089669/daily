/**
 * Material -> topic proposal -> flashcards + quiz (public-only helpers).
 *
 * The same editable topic list as the subject topic import is used here. Once
 * the user confirms the topics when saving a material, the existing AI cards
 * and quiz generators run for exactly these topics and the results are stored
 * in the normal learning state (cards + "Meine Materialien" artifacts).
 */
import {
  createCardsArtifact,
  createQuizArtifact,
  sourceHashFor,
} from '../../src/lib/library.js';
import { learnId, normalizeLearning, nowIso } from '../../src/lib/learning.js';
import { toDateKey } from '../../src/lib/dates.js';
import { cleanTopicTitle } from './topicList.js';
import { topicImportKey } from './topicImport.js';

export const MATERIAL_PRACTICE_AI_COST = 2;
export const MATERIAL_PRACTICE_TOPIC_MAX = 300;
export const MATERIAL_PRACTICE_TEXT_MAX = 36000;

/** Clean, de-duplicated topics; order stays as proposed. */
export function cleanMaterialTopics(topics) {
  const list = [];
  const seen = new Set();
  for (const raw of Array.isArray(topics) ? topics : []) {
    const title = cleanTopicTitle(raw);
    const key = topicImportKey(title);
    if (!title || !key || seen.has(key)) continue;
    seen.add(key);
    list.push(title);
    if (list.length >= 40) break;
  }
  return list;
}

/** Topic line sent to the existing cards/quiz generator for all chosen topics. */
export function buildMaterialPracticeTopic(topics) {
  return cleanMaterialTopics(topics).join(' · ').slice(0, MATERIAL_PRACTICE_TOPIC_MAX);
}

/** Text source handed to the existing cards/quiz generator. */
export function materialPracticeSources(material) {
  if (!material || !material.id) return [];
  const text = String(material.text || '').trim();
  if (!text) return [];
  return [
    {
      id: material.id,
      title: String(material.title || 'Material').trim() || 'Material',
      kind: material.kind === 'image' ? 'image' : 'text',
      text: text.slice(0, MATERIAL_PRACTICE_TEXT_MAX),
    },
  ];
}

function validCards(cards) {
  return (Array.isArray(cards) ? cards : [])
    .map((card) => ({
      front: String(card?.front ?? '').trim(),
      back: String(card?.back ?? '').trim(),
      sourceIds: Array.isArray(card?.sourceIds) ? card.sourceIds : [],
    }))
    .filter((card) => card.front && card.back);
}

/**
 * Adds the generated flashcards and quiz to the learning state. Missing or
 * failed parts (cards or quiz) are skipped without touching the material.
 */
export function applyMaterialPractice(
  learning,
  {
    material,
    subject = null,
    examTitle = '',
    topics = [],
    cards = null,
    quiz = null,
    today = toDateKey(new Date()),
    now = nowIso(),
  } = {},
) {
  const sources = materialPracticeSources(material);
  if (!sources.length) return learning;
  const chosenTopics = cleanMaterialTopics(topics);
  const topic = buildMaterialPracticeTopic(chosenTopics);
  const subjectId = material.subjectId || subject?.id || '';
  const subjectName = subject?.name || '';
  const examId = material.examId || null;
  const sourceHash = sourceHashFor(sources);
  const artifactSources = sources.map(({ id, title, kind }) => ({ id, title, kind }));
  const titleBase = (chosenTopics.length ? chosenTopics.join(', ') : material.title || 'Material').slice(
    0,
    70,
  );
  const cleanCards = validCards(cards);
  const questions = (Array.isArray(quiz) ? quiz : [])
    .filter((item) => item && typeof item === 'object')
    .map((item, index) => ({ ...item, id: item.id || `q-${index + 1}` }));

  let cardsArtifact = null;
  let cardRecords = [];
  if (cleanCards.length) {
    cardsArtifact = createCardsArtifact({
      title: `Kartenset: ${titleBase}`,
      subjectId,
      subjectName,
      examId,
      topic,
      sources: artifactSources,
      sourceHash,
      cards: [],
      createdAt: now,
    });
    cardRecords = cleanCards.map((card) => ({
      id: learnId('card'),
      front: card.front,
      back: card.back,
      subjectId,
      examId,
      noteId: null,
      materialIds: [material.id],
      libraryId: cardsArtifact.id,
      box: 1,
      dueDate: today,
      reps: 0,
      lapses: 0,
      lastReviewedAt: null,
      createdAt: now,
      updatedAt: now,
      source: 'local',
      externalId: null,
    }));
    cardsArtifact = { ...cardsArtifact, cards: cardRecords, updatedAt: now };
  }

  let quizArtifact = null;
  if (questions.length) {
    const cleanQuestions = questions.map((item) => ({ ...item, id: learnId('q') }));
    quizArtifact = createQuizArtifact({
      title: `Quiz: ${titleBase}`,
      subjectId,
      subjectName,
      examId,
      topic,
      sources: artifactSources,
      sourceHash,
      questions: cleanQuestions,
      createdAt: now,
    });
    quizArtifact = { ...quizArtifact, examTitle: examTitle || '', updatedAt: now };
  }

  if (!cardsArtifact && !quizArtifact) return learning;
  const current = normalizeLearning(learning);
  const libraryAdds = [cardsArtifact, quizArtifact].filter(Boolean);
  return {
    ...current,
    cards: cardRecords.length ? [...cardRecords, ...current.cards] : current.cards,
    library: [...libraryAdds, ...current.library].slice(0, 200),
  };
}
