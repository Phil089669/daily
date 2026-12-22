import { useState } from 'react';
import { FolderOpen, NotebookPen } from 'lucide-react';
import { formatWeekdayDate } from '../../lib/dates.js';
import {
  MAX_SOURCE_CHARS,
  MAX_SOURCES,
  defaultMaterialSelection,
  eligibleMaterials,
  notesWithContent,
} from '../../lib/learnSources.js';
import { examDisplayTitle, getAllExams, materialKindLabel, noteStats, sortExamsByDate } from '../../lib/learning.js';

/** Local selection state for "from a study note" or "from materials". */
export function useSourceSelection(state, learning) {
  const notes = notesWithContent(learning);
  const startSubject =
    learning.subjects.find((subject) => eligibleMaterials(learning, subject.id, '').length > 0) ||
    learning.subjects[0] ||
    null;
  const [mode, setMode] = useState(notes.length > 0 ? 'note' : 'materials');
  const [noteId, setNoteId] = useState(notes[0]?.id || '');
  const [subjectId, setSubjectId] = useState(startSubject?.id || '');
  const [examId, setExamId] = useState('');
  const [selectedIds, setSelectedIds] = useState(() =>
    defaultMaterialSelection(eligibleMaterials(learning, startSubject?.id || '', '')),
  );

  const exams = getAllExams(state);
  const subjectExams = sortExamsByDate(exams.filter((exam) => exam.subjectId === subjectId));
  const scopeMaterials = eligibleMaterials(learning, subjectId, examId).sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );
  const selectedMaterials = scopeMaterials.filter((material) => selectedIds.has(material.id));
  const totalChars = selectedMaterials.reduce((sum, material) => sum + material.text.trim().length, 0);
  const tooLong = totalChars > MAX_SOURCE_CHARS;
  const selectedNote = notes.find((note) => note.id === noteId) || null;
  const notesAvailable = notes.length > 0;
  const materialsAvailable = learning.subjects.some((subject) => eligibleMaterials(learning, subject.id, '').length > 0);

  const changeSubject = (value) => {
    setSubjectId(value);
    setExamId('');
    setSelectedIds(defaultMaterialSelection(eligibleMaterials(learning, value, '')));
  };
  const changeExam = (value) => {
    setExamId(value);
    setSelectedIds(defaultMaterialSelection(eligibleMaterials(learning, subjectId, value)));
  };
  const toggleMaterial = (material) => {
    if (!material.text.trim()) return;
    setSelectedIds((previous) => {
      if (previous.has(material.id)) {
        const next = new Set(previous);
        next.delete(material.id);
        return next;
      }
      if (previous.size >= MAX_SOURCES) return previous;
      const next = new Set(previous);
      next.add(material.id);
      return next;
    });
  };

  return {
    mode,
    setMode,
    noteId,
    setNoteId,
    subjectId,
    setSubjectId,
    examId,
    setExamId,
    selectedIds,
    notes,
    selectedNote,
    notesAvailable,
    materialsAvailable,
    subjectExams,
    scopeMaterials,
    selectedMaterials,
    totalChars,
    tooLong,
    changeSubject,
    changeExam,
    toggleMaterial,
  };
}

/** UI fields for choosing a note or materials (used by quiz and mock exam). */
export default function SourcePickerFields({ learning, selection }) {
  const {
    mode,
    setMode,
    noteId,
    setNoteId,
    subjectId,
    examId,
    notes,
    selectedNote,
    notesAvailable,
    materialsAvailable,
    subjectExams,
    scopeMaterials,
    selectedIds,
    selectedMaterials,
    totalChars,
    tooLong,
    changeSubject,
    changeExam,
    toggleMaterial,
  } = selection;

  return (
    <>
      <div className="segmented" role="group" aria-label="Grundlage">
        <button
          type="button"
          className={`segmented__btn${mode === 'note' ? ' is-active' : ''}`}
          aria-pressed={mode === 'note'}
          disabled={!notesAvailable}
          onClick={() => setMode('note')}
        >
          <NotebookPen size={15} aria-hidden="true" />
          Aus Lernzettel
        </button>
        <button
          type="button"
          className={`segmented__btn${mode === 'materials' ? ' is-active' : ''}`}
          aria-pressed={mode === 'materials'}
          disabled={!materialsAvailable}
          onClick={() => setMode('materials')}
        >
          <FolderOpen size={15} aria-hidden="true" />
          Aus Materialien
        </button>
      </div>

      {mode === 'note' ? (
        <div className="form-stack">
          <div className="field">
            <label htmlFor="learn-source-note">Lernzettel</label>
            <select id="learn-source-note" value={noteId} onChange={(event) => setNoteId(event.target.value)}>
              {notes.map((note) => {
                const subject = learning.subjects.find((entry) => entry.id === note.subjectId);
                return (
                  <option key={note.id} value={note.id}>
                    {note.title}
                    {subject ? ` – ${subject.name}` : ''}
                  </option>
                );
              })}
            </select>
          </div>
          {selectedNote ? (
            <p className="learn-quiet">
              {noteStats(selectedNote).sections} Abschnitte · {noteStats(selectedNote).points} Kernpunkte ·{' '}
              {noteStats(selectedNote).definitions} Definitionen · {noteStats(selectedNote).questions} Fragen
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="form-row">
            <div className="field">
              <label htmlFor="learn-source-subject">Fach</label>
              <select
                id="learn-source-subject"
                value={subjectId}
                onChange={(event) => changeSubject(event.target.value)}
              >
                {learning.subjects.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="learn-source-exam">Bereich</label>
              <select
                id="learn-source-exam"
                value={examId}
                onChange={(event) => changeExam(event.target.value)}
              >
                <option value="">Ganzes Fach</option>
                {subjectExams.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {examDisplayTitle(entry)} · {formatWeekdayDate(entry.date)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="learn-picker">
            <legend>Materialien als Grundlage</legend>
            {scopeMaterials.length === 0 ? (
              <p className="learn-quiet">Für dieses Fach gibt es noch keine Materialien mit Text.</p>
            ) : (
              <ul className="learn-check-list">
                {scopeMaterials.map((material) => {
                  const checked = selectedIds.has(material.id);
                  const blocked = !checked && selectedIds.size >= MAX_SOURCES;
                  return (
                    <li key={material.id}>
                      <label className={`learn-check-item${blocked ? ' is-disabled' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={blocked}
                          onChange={() => toggleMaterial(material)}
                        />
                        <span className="learn-check-item__text">
                          <strong>{material.title}</strong>
                          <small>
                            {materialKindLabel(material.kind)} ·{' '}
                            {material.text.trim().length.toLocaleString('de-DE')} Zeichen
                          </small>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>

          <p className={`learn-count${tooLong ? ' is-over' : ''}`}>
            {selectedMaterials.length} von höchstens {MAX_SOURCES} Materialien ausgewählt ·{' '}
            {totalChars.toLocaleString('de-DE')} von 36.000 Zeichen
            {tooLong ? ' – zu lang, bitte weniger auswählen.' : ''}
          </p>
        </>
      )}
    </>
  );
}
