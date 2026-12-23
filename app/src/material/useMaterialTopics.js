import { useEffect, useState } from 'react';
import { aiApi } from '../../../src/lib/aiApi.js';
import { learnApi } from '../../../src/lib/learnApi.js';
import { examDisplayTitle } from '../../../src/lib/learning.js';
import { buildTopicProposal } from '../topicImport.js';
import {
  applyMaterialPractice,
  buildMaterialPracticeTopic,
  materialPracticeSources,
} from '../materialPractice.js';

/**
 * Optional AI topic proposal and the follow-up cards/quiz generation for a
 * saved material. Without a key or quota the section stays visible but calm.
 */
export function useMaterialTopics({
  mode,
  subjectId,
  sourceText,
  aiReady,
  hasKey,
  quotaBlocked,
  selectedSubject,
  learning,
  exams,
  onRunAiAction,
  onAiState,
  onPracticeStatus,
  mutate,
}) {
  const [topicProposal, setTopicProposal] = useState(null);
  const [topicBusy, setTopicBusy] = useState(false);
  const [topicError, setTopicError] = useState(null);
  const [topicNotice, setTopicNotice] = useState('');
  const [autoPractice, setAutoPractice] = useState(true);

  // A changed source invalidates an old topic proposal.
  useEffect(() => {
    setTopicProposal(null);
    setTopicError(null);
    setTopicNotice('');
  }, [mode, subjectId, sourceText]);

  const suggestTopics = async () => {
    setTopicError(null);
    setTopicNotice('');
    if (!sourceText.trim()) {
      setTopicNotice(
        mode === 'files'
          ? 'Erkenne zuerst den Text aus dem Foto oder PDF. Danach kann die KI Themen vorschlagen.'
          : 'Füge zuerst Text ein. Danach kann die KI Themen vorschlagen.',
      );
      return;
    }
    if (!aiReady) {
      setTopicError({
        message: !hasKey
          ? 'Für den Themenvorschlag fehlt ein KI-Schlüssel. Du kannst das Material normal speichern.'
          : 'Für den Themenvorschlag sind gerade keine KI-Aktionen verfügbar. Du kannst das Material normal speichern.',
        code: !hasKey ? 'missing_key' : quotaBlocked ? 'quota_exhausted' : 'unavailable',
      });
      return;
    }
    setTopicBusy(true);
    const task = () =>
      aiApi.proposeTopics({
        subjectName: selectedSubject?.name || '',
        text: sourceText.slice(0, 12000),
      });
    try {
      const data = await (onRunAiAction ? onRunAiAction('topics', task) : task());
      if (data?.state) onAiState?.(data.state);
      const built = buildTopicProposal([], data?.result?.topics || []);
      if (!built.items.length) {
        setTopicProposal(null);
        setTopicError({
          message: built.duplicates
            ? 'Die KI hat nur doppelte Themen vorgeschlagen. Bitte versuche es noch einmal.'
            : 'Die KI hat keine Themen erkannt. Bitte prüfe das Material oder füge mehr Text ein.',
          code: 'empty_ai_result',
        });
        return;
      }
      setTopicProposal({ ...built, items: built.items });
      setAutoPractice(true);
      setTopicNotice(
        built.mergedDuplicates
          ? `${built.mergedDuplicates} ${
              built.mergedDuplicates === 1 ? 'doppelter Vorschlag wurde' : 'doppelte Vorschläge wurden'
            } zusammengelegt.`
          : '',
      );
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      setTopicError({
        message:
          err?.message ||
          'Die KI konnte keine Themen vorschlagen. Bitte versuche es noch einmal.',
        code: err?.code || 'error',
      });
    } finally {
      setTopicBusy(false);
    }
  };

  const runPracticeForRecords = async (records, topicsSnapshot) => {
    const saved = Array.isArray(records) ? records : [];
    const material = saved.find((record) => record && String(record.text || '').trim());
    const topics = Array.isArray(topicsSnapshot) ? topicsSnapshot : [];
    if (!material || !topics.length) return;
    if (typeof mutate !== 'function') return;
    const sources = materialPracticeSources(material);
    if (!sources.length) return;
    const subject = learning.subjects.find((entry) => entry.id === material.subjectId) || null;
    const exam = exams.find((entry) => entry.id === material.examId) || null;
    const examTitle = exam ? examDisplayTitle(exam) : '';
    const topic = buildMaterialPracticeTopic(topics);
    onPracticeStatus?.(
      'Material gespeichert. Karteikarten und Quiz für die gewählten Themen werden erstellt …',
    );
    let cardsData = null;
    let quizData = null;
    const failures = [];
    try {
      const task = () => learnApi.generateCards({ topic, sources });
      const data = await (onRunAiAction ? onRunAiAction('cards', task) : task());
      if (data?.state) onAiState?.(data.state);
      cardsData = data;
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      failures.push(`Karteikarten: ${err?.message || 'Die Karteikarten konnten nicht erstellt werden.'}`);
    }
    try {
      const task = () =>
        learnApi.generateQuiz({
          topic,
          subjectName: subject?.name || '',
          examTitle,
          sources,
        });
      const data = await (onRunAiAction ? onRunAiAction('quiz', task) : task());
      if (data?.state) onAiState?.(data.state);
      quizData = data;
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      failures.push(`Quiz: ${err?.message || 'Das Quiz konnte nicht erstellt werden.'}`);
    }
    const cards = cardsData?.result?.cards || [];
    const questions = quizData?.result?.questions || [];
    if (!cards.length && !questions.length) {
      onPracticeStatus?.(
        `Material gespeichert. Karteikarten und Quiz konnten nicht erstellt werden.${failures.length ? ` ${failures.join(' ')}` : ''}`,
      );
      return;
    }
    mutate((previous) => ({
      learning: applyMaterialPractice(previous.learning, {
        material,
        subject,
        examTitle,
        topics,
        cards,
        quiz: questions,
      }),
    }));
    const parts = [];
    if (cards.length) {
      parts.push(`${cards.length} ${cards.length === 1 ? 'Karteikarte' : 'Karteikarten'}`);
    }
    if (questions.length) {
      parts.push(`Quiz mit ${questions.length} ${questions.length === 1 ? 'Frage' : 'Fragen'}`);
    }
    const topicLabel = topics.length === 1 ? `„${topics[0]}“` : `${topics.length} Themen`;
    onPracticeStatus?.(
      `Material gespeichert. ${parts.join(' und ')} für ${topicLabel} erstellt.${
        failures.length ? ` Nicht geklappt: ${failures.join(' ')}` : ''
      }`,
    );
  };

  return {
    topicProposal,
    setTopicProposal,
    topicBusy,
    topicError,
    setTopicError,
    topicNotice,
    setTopicNotice,
    autoPractice,
    setAutoPractice,
    suggestTopics,
    runPracticeForRecords,
  };
}
