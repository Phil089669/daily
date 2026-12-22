import { useState } from 'react';
import {
  FolderOpen,
  Info,
  Layers,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { AiCost } from '../AiPlanUi.jsx';
import PracticeSession from './PracticeSession.jsx';
import ReuseOffer from './ReuseOffer.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatShortDate, formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import { learnApi } from '../../lib/learnApi.js';
import { pickText } from '../../lib/runtime.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import { cleanAndNotify } from '../../lib/cleanInput.js';
import {
  buildGenerationContext,
  createCardsArtifact,
  findExistingArtifact,
  sourceHashFor,
} from '../../lib/library.js';
import {
  cardDueLabel,
  cardSourceLabels,
  clampBox,
  costLine,
  examDisplayTitle,
  flattenNoteText,
  getAllExams,
  isCardDue,
  learnId,
  materialKindLabel,
  materialsForScope,
  normalizeLearning,
  noteHasContent,
  noteStats,
  noteStatsText,
  nowIso,
  sortExamsByDate,
  textPreview,
} from '../../lib/learning.js';

const MAX_TOTAL_CHARS = 36000;
const MAX_SOURCES = 6;

function eligibleMaterials(learning, subjectId, examId) {
  return materialsForScope(learning, subjectId, examId).filter((material) => material.text.trim());
}

function defaultSelection(materials) {
  const ids = [];
  let total = 0;
  for (const material of materials) {
    if (ids.length >= MAX_SOURCES) break;
    const length = material.text.trim().length;
    if (ids.length > 0 && total + length > MAX_TOTAL_CHARS) break;
    ids.push(material.id);
    total += length;
  }
  return new Set(ids);
}

// ---------------------------------------------------------------------------
// Eigene Karte
// ---------------------------------------------------------------------------

function CardModal({ card, learning, defaultSubjectId, onSave, onClose }) {
  const [front, setFront] = useState(card?.front || '');
  const [back, setBack] = useState(card?.back || '');
  const [subjectId, setSubjectId] = useState(
    card ? card.subjectId || '' : defaultSubjectId || '',
  );
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanFront = IS_PUBLIC_APP ? cleanAndNotify(front).trim() : front.trim();
    const cleanBack = IS_PUBLIC_APP ? cleanAndNotify(back).trim() : back.trim();
    if (!cleanFront) {
      setError('Bitte gib die Vorderseite der Karte ein.');
      return;
    }
    if (!cleanBack) {
      setError('Bitte gib die Rückseite der Karte ein.');
      return;
    }
    onSave({
      id: card?.id || null,
      front: cleanFront,
      back: cleanBack,
      subjectId,
    });
  };

  return (
    <Modal
      title={card ? 'Karte bearbeiten' : 'Eigene Karte'}
      subtitle="Vorderseite als Frage oder Begriff, Rückseite als Antwort."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="learn-card-front">Vorderseite</label>
          <textarea
            id="learn-card-front"
            rows={3}
            value={front}
            onChange={(event) => {
              setFront(event.target.value);
              setError('');
            }}
            placeholder="z. B. Wie lautet die Kettenregel?"
            maxLength={300}
            required
            data-autofocus
          />
        </div>

        <div className="field">
          <label htmlFor="learn-card-back">Rückseite</label>
          <textarea
            id="learn-card-back"
            rows={3}
            value={back}
            onChange={(event) => {
              setBack(event.target.value);
              setError('');
            }}
            placeholder="z. B. (f(g(x)))' = f'(g(x)) · g'(x)"
            maxLength={800}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="learn-card-subject">Fach (optional)</label>
          <select
            id="learn-card-subject"
            value={subjectId}
            onChange={(event) => setSubjectId(event.target.value)}
          >
            <option value="">Ohne Fach</option>
            {learning.subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>

        <p className="learn-quiet">
          {card
            ? 'Die Wiederholungsplanung (Box und nächstes Datum) bleibt beim Bearbeiten erhalten.'
            : 'Neue Karten starten in Box 1 und sind ab heute fällig.'}
        </p>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            {card ? 'Speichern' : 'Karte hinzufügen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Karten mit KI erstellen
// ---------------------------------------------------------------------------

function CardGenerateModal({ state, learning, today, ai, onAiState, onCreated, onReuse, onClose, onOpenTab, onNavigate, quota = null, onRunAiAction }) {
  const notes = [...learning.notes]
    .filter(noteHasContent)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const materialsWithText = learning.materials.filter((material) => material.text.trim());
  const notesAvailable = notes.length > 0;
  const materialsAvailable = materialsWithText.length > 0 && learning.subjects.length > 0;
  const startSubject =
    learning.subjects.find((subject) => eligibleMaterials(learning, subject.id, '').length > 0) ||
    learning.subjects[0] ||
    null;

  const [mode, setMode] = useState(notesAvailable ? 'note' : 'materials');
  const [noteId, setNoteId] = useState(notes[0]?.id || '');
  const [subjectId, setSubjectId] = useState(startSubject?.id || '');
  const [examId, setExamId] = useState('');
  const [selectedIds, setSelectedIds] = useState(() =>
    defaultSelection(eligibleMaterials(learning, startSubject?.id || '', '')),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);

  const exams = getAllExams(state);
  const subject = learning.subjects.find((entry) => entry.id === subjectId) || null;
  const subjectExams = sortExamsByDate(exams.filter((exam) => exam.subjectId === subjectId));
  const exam = subjectExams.find((entry) => entry.id === examId) || null;
  const scopeMaterials = materialsForScope(learning, subjectId, examId).sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );
  const withText = scopeMaterials.filter((material) => material.text.trim());
  const selectedMaterials = withText.filter((material) => selectedIds.has(material.id));
  const totalChars = selectedMaterials.reduce((sum, material) => sum + material.text.trim().length, 0);
  const tooLong = totalChars > MAX_TOTAL_CHARS;
  const selectedNote = notes.find((note) => note.id === noteId) || null;
  const noteText = selectedNote ? flattenNoteText(selectedNote) : '';
  const noteTruncated = noteText.length > MAX_TOTAL_CHARS;
  const nothingAvailable = !notesAvailable && !materialsAvailable;
  const previewTopic =
    mode === 'note'
      ? selectedNote?.title || ''
      : exam
        ? examDisplayTitle(exam)
        : subject?.name || 'Materialien';
  const previewSources =
    mode === 'note'
      ? selectedNote && noteText.trim()
        ? [
            {
              id: selectedNote.id,
              title: selectedNote.title,
              kind: 'note',
              text: noteText.slice(0, MAX_TOTAL_CHARS),
            },
          ]
        : []
      : selectedMaterials.map((material) => ({
          id: material.id,
          title: material.title,
          kind: 'material',
          text: material.text.trim(),
        }));
  const previewSubjectId =
    mode === 'note' ? selectedNote?.subjectId || '' : subjectId || '';
  const previewExamId = mode === 'note' ? selectedNote?.examId || null : examId || null;
  const existing =
    previewTopic && previewSources.length && !tooLong
      ? findExistingArtifact(
          learning,
          buildGenerationContext({
            kind: 'cards',
            subjectId: previewSubjectId,
            examId: previewExamId,
            topic: previewTopic,
            sources: previewSources,
          }),
        )
      : null;

  const resetPreview = () => {
    setPreview(null);
    setError('');
  };

  const changeMode = (next) => {
    if (busy || next === mode) return;
    setMode(next);
    resetPreview();
  };

  const changeSubject = (value) => {
    setSubjectId(value);
    setExamId('');
    setSelectedIds(defaultSelection(eligibleMaterials(learning, value, '')));
    setError('');
  };

  const changeExam = (value) => {
    setExamId(value);
    setSelectedIds(defaultSelection(eligibleMaterials(learning, subjectId, value)));
    setError('');
  };

  const toggleMaterial = (material) => {
    if (!material.text.trim()) return;
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(material.id)) next.delete(material.id);
      else {
        if (next.size >= MAX_SOURCES) return previous;
        next.add(material.id);
      }
      return next;
    });
    setError('');
  };

  const handleGenerate = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (quotaBlocked) {
      setError('Alle KI-Aktionen für diesen Monat sind aufgebraucht. Öffne „Dayclear Pro“ für die Pläne.');
      return;
    }
    setError('');
    let topic = '';
    let sources = [];
    let fromNoteId = null;
    if (mode === 'note') {
      if (!selectedNote) {
        setError('Bitte wähle einen Lernzettel aus.');
        return;
      }
      if (!noteText.trim()) {
        setError('Dieser Lernzettel hat noch keinen Inhalt.');
        return;
      }
      topic = selectedNote.title;
      sources = [
        {
          id: selectedNote.id,
          title: selectedNote.title,
          kind: 'note',
          text: noteText.slice(0, MAX_TOTAL_CHARS),
        },
      ];
      fromNoteId = selectedNote.id;
    } else {
      if (!subjectId) {
        setError('Bitte wähle ein Fach aus.');
        return;
      }
      if (!selectedMaterials.length) {
        setError('Bitte wähle mindestens ein Material mit Text aus.');
        return;
      }
      if (tooLong) {
        setError(
          `Der ausgewählte Text ist zu lang (${totalChars.toLocaleString('de-DE')} von 36.000 Zeichen). Wähle weniger Materialien aus.`,
        );
        return;
      }
      topic = exam ? examDisplayTitle(exam) : subject?.name || 'Materialien';
      sources = selectedMaterials.map((material) => ({
        id: material.id,
        title: material.title,
        kind: 'material',
        text: material.text.trim(),
      }));
    }

    setBusy(true);
    try {
      const generate = () => learnApi.generateCards({ topic, sources });
      const data = await (onRunAiAction ? onRunAiAction('cards', generate) : generate());
      if (data.state) onAiState(data.state);
      const cards = (data.result.cards || []).map((card, index) => ({
        key: `draft-${Date.now()}-${index}`,
        front: card.front || '',
        back: card.back || '',
        sourceIds: card.sourceIds || [],
      }));
      const sourceSubjectId =
        mode === 'note' ? selectedNote?.subjectId || '' : subjectId || '';
      const sourceExamId = mode === 'note' ? selectedNote?.examId || null : examId || null;
      const sourceSubject = learning.subjects.find((entry) => entry.id === sourceSubjectId) || null;
      setPreview({
        cards,
        estimate: data.estimate || null,
        truncated: Boolean(fromNoteId && noteTruncated),
        topic,
        subjectId: sourceSubjectId,
        subjectName: sourceSubject?.name || '',
        examId: sourceExamId,
        sources: sources.map((source) => ({
          id: source.id,
          title: source.title,
          kind: source.kind,
        })),
        sourceHash: sourceHashFor(sources),
      });
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setError(err?.message || 'Die Karteikarten konnten nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
  };

  const updatePreviewCard = (index, changes) =>
    setPreview((previous) => ({
      ...previous,
      cards: previous.cards.map((card, cardIndex) =>
        cardIndex === index ? { ...card, ...changes } : card,
      ),
    }));

  const removePreviewCard = (index) =>
    setPreview((previous) => ({
      ...previous,
      cards: previous.cards.filter((_, cardIndex) => cardIndex !== index),
    }));

  const addPreviewCard = () =>
    setPreview((previous) => ({
      ...previous,
      cards: [
        ...previous.cards,
        { key: `manual-${Date.now()}`, front: '', back: '', sourceIds: [] },
      ],
    }));

  const previewSourceLabels = (card) => {
    if (mode === 'note') {
      return selectedNote ? [`Lernzettel: ${selectedNote.title}`] : [];
    }
    return (card.sourceIds || [])
      .map((id) => learning.materials.find((material) => material.id === id)?.title)
      .filter(Boolean);
  };

  const applyPreview = () => {
    const valid = (preview?.cards || []).filter((card) => card.front.trim() && card.back.trim());
    if (!valid.length) {
      setError('Bitte fülle mindestens eine Karte mit Vorder- und Rückseite aus.');
      return;
    }
    const now = nowIso();
    const sourceNote = mode === 'note' ? selectedNote : null;
    const cards = valid.map((card) => ({
      id: learnId('card'),
      front: card.front.trim(),
      back: card.back.trim(),
      subjectId: sourceNote ? sourceNote.subjectId || '' : subjectId || '',
      examId: sourceNote ? sourceNote.examId || null : examId || null,
      noteId: sourceNote ? sourceNote.id : null,
      materialIds: sourceNote
        ? []
        : (card.sourceIds || []).filter((id) => learning.materials.some((material) => material.id === id)),
      libraryId: null,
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
    onCreated(cards, {
      title: `Kartenset: ${preview?.topic || 'Lernkarten'}`,
      subjectId: preview?.subjectId || '',
      subjectName: preview?.subjectName || '',
      examId: preview?.examId || null,
      topic: preview?.topic || '',
      sources: preview?.sources || [],
      sourceHash: preview?.sourceHash || '',
    });
  };

  return (
    <Modal
      title="Karteikarten mit KI erstellen"
      subtitle={
        preview
          ? 'Vorschlag prüfen und übernehmen.'
          : 'Aus einem Lernzettel oder aus Materialien mit Text.'
      }
      onClose={onClose}
      size="lg"
    >
      {preview ? (
        <div className="form-stack">
          <div className="learn-preview-head">
            <h3 className="learn-editor-block__title">Vorschlag</h3>
            <span className="learn-quiet">
              {preview.cards.length} {preview.cards.length === 1 ? 'Karte' : 'Karten'}
            </span>
          </div>

          {preview.truncated ? (
            <p className="learn-quiet">
              Der Lernzettel ist sehr lang. Für die Kartenerstellung wurden die ersten 36.000
              Zeichen genutzt.
            </p>
          ) : null}
          {preview.estimate ? <p className="learn-quiet">{costLine(preview.estimate)}.</p> : null}

          <p className="learn-disclaimer-inline">
            <TriangleAlert size={14} aria-hidden="true" />
            Die KI kann Fehler machen. Prüfe jede Karte, bevor du sie übernimmst.
          </p>

          <div className="learn-preview-list">
            {preview.cards.map((card, index) => {
              const labels = previewSourceLabels(card);
              return (
                <div key={card.key} className="learn-preview-row">
                  <div className="learn-preview-row__head">
                    <span>Karte {index + 1}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      onClick={() => removePreviewCard(index)}
                      aria-label={`Karte ${index + 1} entfernen`}
                      title="Karte entfernen"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="field">
                    <label htmlFor={`learn-preview-front-${index}`}>Vorderseite</label>
                    <textarea
                      id={`learn-preview-front-${index}`}
                      rows={2}
                      value={card.front}
                      onChange={(event) => updatePreviewCard(index, { front: event.target.value })}
                      placeholder="Frage oder Begriff"
                      maxLength={300}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`learn-preview-back-${index}`}>Rückseite</label>
                    <textarea
                      id={`learn-preview-back-${index}`}
                      rows={2}
                      value={card.back}
                      onChange={(event) => updatePreviewCard(index, { back: event.target.value })}
                      placeholder="Antwort"
                      maxLength={800}
                    />
                  </div>
                  {labels.length ? (
                    <p className="learn-preview-row__source">Quelle: {labels.join(' · ')}</p>
                  ) : null}
                </div>
              );
            })}
          </div>

          <button type="button" className="btn btn--ghost btn--sm learn-add-section" onClick={addPreviewCard}>
            <Plus size={15} aria-hidden="true" />
            Karte hinzufügen
          </button>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={resetPreview}>
              Zurück
            </button>
            <button type="button" className="btn btn--primary" onClick={applyPreview}>
              {preview.cards.filter((card) => card.front.trim() && card.back.trim()).length}{' '}
              {preview.cards.filter((card) => card.front.trim() && card.back.trim()).length === 1
                ? 'Karte übernehmen'
                : 'Karten übernehmen'}
            </button>
          </div>
        </div>
      ) : nothingAvailable ? (
        <div className="form-stack">
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Es gibt noch keine Lernzettel oder Materialien mit Text. Erstelle zuerst einen
                Lernzettel oder füge bei einem Material Text ein.
              </p>
            </div>
          </div>
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Schließen
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                onClose();
                onOpenTab('materials');
              }}
            >
              Zu den Materialien
            </button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleGenerate}>
          <div className="segmented" role="group" aria-label="Grundlage für die Karten">
            <button
              type="button"
              className={`segmented__btn${mode === 'note' ? ' is-active' : ''}`}
              aria-pressed={mode === 'note'}
              disabled={!notesAvailable}
              onClick={() => changeMode('note')}
            >
              <NotebookPen size={15} aria-hidden="true" />
              Aus Lernzettel
            </button>
            <button
              type="button"
              className={`segmented__btn${mode === 'materials' ? ' is-active' : ''}`}
              aria-pressed={mode === 'materials'}
              disabled={!materialsAvailable}
              onClick={() => changeMode('materials')}
            >
              <FolderOpen size={15} aria-hidden="true" />
              Aus Materialien
            </button>
          </div>

          {mode === 'note' ? (
            <div className="form-stack">
              <div className="field">
                <label htmlFor="learn-card-note">Lernzettel</label>
                <select
                  id="learn-card-note"
                  value={noteId}
                  onChange={(event) => setNoteId(event.target.value)}
                >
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
                <p className="learn-quiet">{noteStatsText(selectedNote)}</p>
              ) : null}
              {noteTruncated ? (
                <p className="learn-quiet">
                  Der Lernzettel ist sehr lang. Für die Kartenerstellung werden die ersten 36.000
                  Zeichen genutzt.
                </p>
              ) : null}
            </div>
          ) : (
            <>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="learn-card-subject-select">Fach</label>
                  <select
                    id="learn-card-subject-select"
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
                  <label htmlFor="learn-card-exam-select">Bereich</label>
                  <select
                    id="learn-card-exam-select"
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
                  <p className="learn-quiet">Für dieses Fach gibt es noch keine Materialien.</p>
                ) : (
                  <ul className="learn-check-list">
                    {scopeMaterials.map((material) => {
                      const hasText = Boolean(material.text.trim());
                      const checked = selectedIds.has(material.id) && hasText;
                      const blocked = !checked && selectedIds.size >= MAX_SOURCES;
                      return (
                        <li key={material.id}>
                          <label className={`learn-check-item${!hasText || blocked ? ' is-disabled' : ''}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!hasText || blocked}
                              onChange={() => toggleMaterial(material)}
                            />
                            <span className="learn-check-item__text">
                              <strong>{material.title}</strong>
                              <small>
                                {materialKindLabel(material.kind)}
                                {hasText
                                  ? ` · ${material.text.trim().length.toLocaleString('de-DE')} Zeichen`
                                  : ' · noch kein Text'}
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

          {IS_PUBLIC_APP ? <ReuseOffer artifact={existing} onUse={onReuse} busy={busy} /> : null}

          <div className="learn-disclaimer" role="note">
            <TriangleAlert size={17} aria-hidden="true" />
            <p>
              <strong>Die KI kann Fehler machen.</strong> Die Grundlage wird an{' '}
              {IS_PUBLIC_APP ? 'deinen KI-Anbieter' : ai.providerName || 'den KI-Anbieter'} gesendet. Du
              siehst zuerst einen bearbeitbaren
              Vorschlag und übernimmst nur, was passt.
            </p>
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          {quotaBlocked ? (
            <div className="learn-hint" role="note">
              <Info size={17} aria-hidden="true" />
              <div>
                <p>
                  Keine KI-Aktionen mehr übrig. Eigene Karten und gespeicherte Kartensets bleiben
                  nutzbar.{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      onClose();
                      onNavigate?.('plans');
                    }}
                  >
                    Dayclear Pro ansehen
                  </button>
                </p>
              </div>
            </div>
          ) : null}

          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
              Abbrechen
            </button>
            <span className="ai-action-stack">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={
                  busy ||
                  quotaBlocked ||
                  (mode === 'note' ? !selectedNote : !selectedMaterials.length || tooLong)
                }
              >
                <Sparkles size={16} aria-hidden="true" />
                {busy
                  ? 'Karten werden erstellt …'
                  : IS_PUBLIC_APP && existing
                    ? 'Neu erstellen'
                    : 'Karten erstellen'}
              </button>
              <AiCost quota={quota} />
            </span>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Karteikarten-Liste
// ---------------------------------------------------------------------------

export default function LearnCards({
  state,
  learning,
  mutate,
  today,
  requestConfirm,
  ai,
  onAiState,
  onNavigate,
  onOpenTab,
  onStartMaterials,
  quota = null,
  onRunAiAction,
}) {
  const [filterSubject, setFilterSubject] = useState('all');
  const [cardModal, setCardModal] = useState(null);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [practice, setPractice] = useState(null);
  const [feedback, setFeedback] = useState('');

  const subjectLookup = new Map(learning.subjects.map((subject) => [subject.id, subject]));
  const allCards = learning.cards;
  const orphanCards = allCards.filter((card) => !subjectLookup.has(card.subjectId));
  const filtered = allCards.filter((card) => {
    if (filterSubject === 'all') return true;
    if (filterSubject === 'none') return !subjectLookup.has(card.subjectId);
    return card.subjectId === filterSubject;
  });
  const due = filtered.filter((card) => isCardDue(card, today));
  const sorted = [...filtered].sort((a, b) => {
    const aDue = isCardDue(a, today);
    const bDue = isCardDue(b, today);
    if (aDue !== bDue) return aDue ? -1 : 1;
    return (
      String(a.dueDate || '').localeCompare(String(b.dueDate || '')) ||
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
  });
  const learned = filtered.filter((card) => clampBox(card.box) >= 3).length;
  const futureDates = filtered
    .filter((card) => !isCardDue(card, today) && card.dueDate)
    .map((card) => card.dueDate)
    .sort();
  const nextFuture = futureDates[0] || '';

  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const aiReady = ai.hasKey && !ai.limitReached && !ai.offline && !quotaBlocked;
  const defaultSubject =
    filterSubject !== 'all' && filterSubject !== 'none'
      ? filterSubject
      : filterSubject === 'none'
        ? ''
        : learning.subjects[0]?.id || '';

  const saveCard = (input) => {
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      if (input.id) {
        return {
          learning: {
            ...current,
            cards: current.cards.map((card) =>
              card.id === input.id
                ? {
                    ...card,
                    front: input.front,
                    back: input.back,
                    subjectId: input.subjectId || '',
                    updatedAt: now,
                  }
                : card,
            ),
          },
        };
      }
      const record = {
        id: learnId('card'),
        front: input.front,
        back: input.back,
        subjectId: input.subjectId || '',
        examId: null,
        noteId: null,
        materialIds: [],
        box: 1,
        dueDate: today,
        reps: 0,
        lapses: 0,
        lastReviewedAt: null,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      };
      return { learning: { ...current, cards: [record, ...current.cards] } };
    });
    setCardModal(null);
    setFeedback(input.id ? 'Karte gespeichert.' : 'Karte hinzugefügt.');
  };

  const deleteCard = (cardId) => {
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return { learning: { ...current, cards: current.cards.filter((card) => card.id !== cardId) } };
    });
    setFeedback('Karte gelöscht.');
  };

  const requestDelete = (card) => {
    requestConfirm({
      title: 'Karte löschen?',
      message: `„${textPreview(card.front, 90)}“ wird gelöscht.`,
      confirmLabel: 'Karte löschen',
      onConfirm: () => deleteCard(card.id),
    });
  };

  const rateCard = (updatedCard, rating) => {
    const at = nowIso();
    const review = rating
      ? {
          id: learnId('review'),
          cardId: updatedCard.id,
          subjectId: updatedCard.subjectId || '',
          examId: updatedCard.examId || null,
          rating,
          at,
          day: toDateKey(new Date()),
        }
      : null;
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          cards: current.cards.map((card) => (card.id === updatedCard.id ? updatedCard : card)),
          reviews: review ? [...(current.reviews || []), review].slice(-2000) : current.reviews,
        },
      };
    });
  };

  const addGeneratedCards = (cards, meta = {}) => {
    const now = nowIso();
    let nextCards = cards;
    let artifact = null;
    if (IS_PUBLIC_APP) {
      artifact = createCardsArtifact({
        title: meta.title || 'Kartenset',
        subjectId: meta.subjectId || '',
        subjectName: meta.subjectName || '',
        examId: meta.examId || null,
        topic: meta.topic || '',
        sources: meta.sources || [],
        sourceHash: meta.sourceHash || '',
        cards,
        createdAt: now,
      });
      nextCards = cards.map((card) => ({ ...card, libraryId: artifact.id }));
    }
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          cards: [...nextCards, ...current.cards],
          library: artifact ? [artifact, ...current.library].slice(0, 200) : current.library,
        },
      };
    });
    setGenerateOpen(false);
    setFeedback(
      IS_PUBLIC_APP
        ? `${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'} gespeichert und in „Meine Materialien“ abgelegt.`
        : `${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'} hinzugefügt.`,
    );
  };

  const handleReuse = (artifact) => {
    setGenerateOpen(false);
    setPractice(artifact.cards.map((card) => ({ ...card })));
    setFeedback('Gespeichertes Kartenset geöffnet – ohne neuen KI-Aufruf.');
  };

  const lead = allCards.length
    ? `${filtered.length} ${filtered.length === 1 ? 'Karte' : 'Karten'}${filtered.length !== allCards.length ? ' in dieser Auswahl' : ''} · ${due.length} fällig`
    : 'Noch keine Karteikarten.';
  const hasCardSources =
    learning.notes.length > 0 || learning.materials.some((material) => material.text.trim());

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        {allCards.length > 0 ? (
          <div className="learn-toolbar-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setPractice(due)}
              disabled={due.length === 0}
              title={due.length === 0 ? 'Heute ist keine Karte fällig.' : undefined}
            >
              <Play size={16} aria-hidden="true" />
              Üben{due.length ? ` (${due.length})` : ''}
            </button>
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => setGenerateOpen(true)}
                disabled={!aiReady}
                title={
                  !aiReady
                    ? quotaBlocked
                      ? 'Alle KI-Aktionen für diesen Monat sind aufgebraucht.'
                      : ai.hasKey
                        ? pickText(
                            'Die KI ist gerade nicht verfügbar (Limit erreicht oder Einstellungen nicht geladen).',
                            'Die KI ist gerade nicht verfügbar. Prüfe deine Einstellungen.',
                          )
                        : 'Dafür brauchst du einen KI-Schlüssel in den Einstellungen.'
                    : undefined
                }
              >
                <Sparkles size={16} aria-hidden="true" />
                Karten mit KI
              </button>
              <AiCost quota={quota} />
            </span>
            <button type="button" className="btn btn--soft" onClick={() => setCardModal({ card: null })}>
              <Plus size={16} aria-hidden="true" />
              Eigene Karte
            </button>
          </div>
        ) : null}
      </div>

      {!ai.loading && !aiReady ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {ai.offline ? (
              <p>
                {pickText(
                  'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Karten mit KI sind gerade nicht erreichbar; eigene Karten kannst du trotzdem anlegen und üben. Lade die Seite neu und versuche es noch einmal.',
                  'Die KI-Einstellungen konnten nicht geladen werden. Karten mit KI gehen gerade nicht; eigene Karten kannst du trotzdem anlegen und üben.',
                )}
              </p>
            ) : !ai.hasKey ? (
              <p>
                Karteikarten mit KI brauchen einen KI-Schlüssel. Eigene Karten kannst du immer
                anlegen und üben.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  KI in den Einstellungen einrichten
                </button>
              </p>
            ) : quotaBlocked ? (
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte
                Kartensets und das Üben gehen weiter.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('plans')}>
                  Dayclear Pro ansehen
                </button>
              </p>
            ) : (
              <p>
                Das Monatslimit für KI ist erreicht. Eigene Karten und das Üben gehen weiter; für
                neue KI-Karten erhöhe das Limit in den Einstellungen.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  Zu den KI-Einstellungen
                </button>
              </p>
            )}
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {allCards.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={Layers}
            tone="blue"
            title="Noch keine Karteikarten"
            text={
              aiReady
                ? 'Erstelle Karten mit KI aus deinen Materialien oder einem Lernzettel – oder lege eigene Karten an. Fällige Karten werden dir hier und in der Übersicht angezeigt.'
                : quotaBlocked
                  ? 'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Lege eigene Karten von Hand an; Üben und gespeicherte Kartensets bleiben frei.'
                  : ai.limitReached
                    ? 'Das Monatslimit für KI ist erreicht. Lege eigene Karten von Hand an oder erhöhe das Limit in den Einstellungen.'
                    : pickText(
                      'Lege eigene Karten von Hand an. Für Karten mit KI trägst du in den Einstellungen deinen KI-Schlüssel ein – dann erstellt die KI sie direkt in diesem Browser aus deinen Unterlagen.',
                      'Lege eigene Karten von Hand an. Für Karten mit KI trägst du in den Einstellungen deinen KI-Schlüssel ein – dann erstellt die KI sie aus deinen Unterlagen.',
                    )
            }
          >
            <div className="learn-empty-actions">
              {!hasCardSources &&
              onStartMaterials &&
              (learning.subjects.length > 0 || getAllExams(state).length > 0) ? (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={onStartMaterials}
                >
                  <FolderOpen size={16} aria-hidden="true" />
                  Erste Lernkarten aus meinen Unterlagen
                </button>
              ) : null}
              {learning.subjects.length === 0 && getAllExams(state).length === 0 ? (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => onOpenTab('subjects')}
                >
                  <Plus size={16} aria-hidden="true" />
                  Erstes Fach anlegen
                </button>
              ) : null}
              {hasCardSources ? (
                <span className="ai-action-stack ai-action-stack--toolbar">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => setGenerateOpen(true)}
                    disabled={!aiReady}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    Karten mit KI erstellen
                  </button>
                  <AiCost quota={quota} />
                </span>
              ) : null}
              <button
                type="button"
                className={`btn btn--sm ${hasCardSources && aiReady ? 'btn--ghost' : 'btn--soft'}`}
                onClick={() => setCardModal({ card: null })}
              >
                <Plus size={16} aria-hidden="true" />
                Eigene Karte anlegen
              </button>
            </div>
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="learn-deck-stats">
            <div className="learn-deck-stat glass">
              <span>Fällig heute</span>
              <strong>{due.length}</strong>
              <small>{due.length ? 'Jetzt üben' : 'Nichts fällig'}</small>
            </div>
            <div className="learn-deck-stat glass">
              <span>Karten</span>
              <strong>{filtered.length}</strong>
              <small>{learned} in Box 3–5</small>
            </div>
            <div className="learn-deck-stat glass">
              <span>Nächste Wiederholung</span>
              <strong>{nextFuture ? formatShortDate(nextFuture) : '–'}</strong>
              <small>
                {nextFuture
                  ? 'geplante Karte'
                  : filtered.length
                    ? 'alle Karten sind fällig'
                    : 'keine Karten'}
              </small>
            </div>
          </div>

          <div className="learn-filter-row">
            <div className="learn-filter">
              <label htmlFor="learn-card-filter">Fach</label>
              <select
                id="learn-card-filter"
                value={filterSubject}
                onChange={(event) => setFilterSubject(event.target.value)}
              >
                <option value="all">Alle Fächer</option>
                {learning.subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
                {orphanCards.length > 0 ? <option value="none">Ohne Fach</option> : null}
              </select>
            </div>
          </div>

          {sorted.length === 0 ? (
            <div className="glass panel-pad">
              <EmptyState
                icon={Layers}
                tone="blue"
                title="Keine Karten in dieser Auswahl"
                text="Wähle ein anderes Fach oder zeige wieder alle Karten an."
              >
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => setFilterSubject('all')}
                >
                  Alle anzeigen
                </button>
              </EmptyState>
            </div>
          ) : (
            <div className="learn-cards-list">
              {sorted.map((card) => {
                const dueInfo = cardDueLabel(card, today);
                const labels = cardSourceLabels(card, learning);
                const subject = subjectLookup.get(card.subjectId) || null;
                return (
                  <article key={card.id} className="learn-card-row glass">
                    <div className="learn-card-row__text">
                      <p className="learn-card-row__front">{card.front}</p>
                      <p className="learn-card-row__back">{card.back}</p>
                      <div className="learn-card-row__meta">
                        <SubjectBadge subject={subject} />
                        <span className="learn-pill">Box {clampBox(card.box)}</span>
                        <span className={`learn-pill${dueInfo.due ? ' tone-amber' : ''}`}>
                          {dueInfo.text}
                        </span>
                        {labels.map((label) => (
                          <span key={label} className="learn-card-row__source">
                            Quelle: {label}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="learn-card-row__actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn--soft"
                        onClick={() => setCardModal({ card })}
                        aria-label={`Karte „${textPreview(card.front, 40)}“ bearbeiten`}
                        title="Karte bearbeiten"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet"
                        onClick={() => requestDelete(card)}
                        aria-label={`Karte „${textPreview(card.front, 40)}“ löschen`}
                        title="Karte löschen"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {cardModal ? (
        <CardModal
          key={cardModal.card?.id || 'new'}
          card={cardModal.card}
          learning={learning}
          defaultSubjectId={defaultSubject}
          onSave={saveCard}
          onClose={() => setCardModal(null)}
        />
      ) : null}

      {generateOpen ? (
        <CardGenerateModal
          state={state}
          learning={learning}
          today={today}
          ai={ai}
          onAiState={onAiState}
          onOpenTab={onOpenTab}
          onNavigate={onNavigate}
          quota={quota}
          onRunAiAction={onRunAiAction}
          onReuse={handleReuse}
          onClose={() => setGenerateOpen(false)}
          onCreated={addGeneratedCards}
        />
      ) : null}

      {practice ? (
        <PracticeSession
          cards={practice}
          today={today}
          onRate={rateCard}
          onClose={() => setPractice(null)}
        />
      ) : null}
    </div>
  );
}
