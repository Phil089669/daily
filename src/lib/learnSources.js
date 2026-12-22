/**
 * Shared helpers for AI generation from a study note or materials
 * (quiz, mock exam). Mirrors the sources used for flashcards.
 */
import {
  examDisplayTitle,
  flattenNoteText,
  getAllExams,
  materialsForScope,
  noteHasContent,
} from './learning.js';

export const MAX_SOURCE_CHARS = 36000;
export const MAX_SOURCES = 6;

export function notesWithContent(learning) {
  return [...(learning?.notes || [])]
    .filter(noteHasContent)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export function eligibleMaterials(learning, subjectId, examId = '') {
  if (!subjectId) return [];
  return materialsForScope(learning, subjectId, examId).filter((material) => material.text.trim());
}

export function defaultMaterialSelection(materials) {
  const ids = new Set();
  let total = 0;
  for (const material of materials || []) {
    if (ids.size >= MAX_SOURCES) break;
    const length = material.text.trim().length;
    if (ids.size > 0 && total + length > MAX_SOURCE_CHARS) continue;
    ids.add(material.id);
    total += length;
  }
  return ids;
}

export function noteIsTruncated(note) {
  return flattenNoteText(note).length > MAX_SOURCE_CHARS;
}

/**
 * Builds the payload sources and scope labels for quiz or mock exam generation.
 * Returns { error } when the selection is incomplete or too long.
 */
export function buildGenerationInput({
  state,
  learning,
  mode,
  note,
  subjectId,
  examId,
  selectedIds,
}) {
  const exams = getAllExams(state);
  if (mode === 'note') {
    if (!note) return { error: 'Bitte wähle einen Lernzettel aus.' };
    const text = flattenNoteText(note);
    if (!text.trim()) return { error: 'Dieser Lernzettel hat noch keinen Inhalt.' };
    const subject = learning.subjects.find((entry) => entry.id === note.subjectId) || null;
    const exam = note.examId ? exams.find((entry) => entry.id === note.examId || entry.refId === note.examId) : null;
    return {
      topic: note.title,
      subjectName: subject?.name || '',
      examTitle: exam ? examDisplayTitle(exam) : '',
      sources: [
        {
          id: note.id,
          title: note.title,
          kind: 'note',
          text: text.slice(0, MAX_SOURCE_CHARS),
        },
      ],
      truncated: text.length > MAX_SOURCE_CHARS,
    };
  }

  if (!subjectId) return { error: 'Bitte wähle ein Fach aus.' };
  const subject = learning.subjects.find((entry) => entry.id === subjectId) || null;
  const exam = examId ? exams.find((entry) => entry.id === examId) || null : null;
  const scopeMaterials = materialsForScope(learning, subjectId, examId).sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );
  const selected = scopeMaterials.filter(
    (material) => material.text.trim() && selectedIds?.has(material.id),
  );
  if (!selected.length) return { error: 'Bitte wähle mindestens ein Material mit Text aus.' };
  const totalChars = selected.reduce((sum, material) => sum + material.text.trim().length, 0);
  if (totalChars > MAX_SOURCE_CHARS) {
    return {
      error: `Der ausgewählte Text ist zu lang (${totalChars.toLocaleString('de-DE')} von 36.000 Zeichen). Wähle weniger Materialien aus.`,
    };
  }
  return {
    topic: exam ? examDisplayTitle(exam) : subject?.name || 'Materialien',
    subjectName: subject?.name || '',
    examTitle: exam ? examDisplayTitle(exam) : '',
    selectedCount: selected.length,
    totalChars,
    sources: selected.map((material) => ({
      id: material.id,
      title: material.title,
      kind: 'material',
      text: material.text.trim(),
    })),
    truncated: false,
  };
}
