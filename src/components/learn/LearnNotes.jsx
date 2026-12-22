import { useEffect, useState } from 'react';
import {
  Info,
  NotebookPen,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { AiCost } from '../AiPlanUi.jsx';
import ReuseOffer from './ReuseOffer.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatShortDate, formatWeekdayDate, toDateKey } from '../../lib/dates.js';
import { learnApi } from '../../lib/learnApi.js';
import { pickText } from '../../lib/runtime.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import {
  buildGenerationContext,
  createNoteArtifact,
  findExistingArtifact,
  libraryArtifactForNote,
  removeLibraryArtifact,
  sourceHashFor,
} from '../../lib/library.js';
import {
  costLine,
  examDisplayTitle,
  getAllExams,
  learnId,
  materialKindLabel,
  materialsForScope,
  normalizeLearning,
  normalizeNoteDraft,
  noteHasContent,
  noteStats,
  nowIso,
  sortExamsByDate,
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

function dateFromIso(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return formatShortDate(toDateKey(date));
}

// ---------------------------------------------------------------------------
// Lernzettel mit KI erstellen
// ---------------------------------------------------------------------------

function NoteGenerateModal({ state, learning, ai, onAiState, onCreated, onReuse, onClose, onOpenTab, onNavigate, quota = null, onRunAiAction }) {
  const subjects = learning.subjects;
  const initialSubject =
    subjects.find((subject) => eligibleMaterials(learning, subject.id, '').length > 0) || subjects[0] || null;
  const [subjectId, setSubjectId] = useState(initialSubject?.id || '');
  const [examId, setExamId] = useState('');
  const [selectedIds, setSelectedIds] = useState(
    () => defaultSelection(eligibleMaterials(learning, initialSubject?.id || '', '')),
  );
  const [customTitle, setCustomTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);

  const exams = getAllExams(state);
  const subject = subjects.find((entry) => entry.id === subjectId) || null;
  const subjectExams = sortExamsByDate(exams.filter((exam) => exam.subjectId === subjectId));
  const exam = subjectExams.find((entry) => entry.id === examId) || null;
  const scopeMaterials = materialsForScope(learning, subjectId, examId).sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );
  const withText = scopeMaterials.filter((material) => material.text.trim());
  const selectedMaterials = withText.filter((material) => selectedIds.has(material.id));
  const totalChars = selectedMaterials.reduce((sum, material) => sum + material.text.trim().length, 0);
  const tooLong = totalChars > MAX_TOTAL_CHARS;
  const anyTextAtAll = learning.materials.some((material) => material.text.trim());
  const nothingToUse = subjects.length === 0 || !anyTextAtAll;
  const previewTopic = exam ? examDisplayTitle(exam) : subject?.name || 'Materialien';
  const previewSources = selectedMaterials.map((material) => ({
    id: material.id,
    title: material.title,
    kind: 'material',
    text: material.text.trim(),
  }));
  const existing =
    !nothingToUse && subjectId && previewSources.length && !tooLong
      ? findExistingArtifact(
          learning,
          buildGenerationContext({
            kind: 'note',
            subjectId,
            examId: examId || null,
            topic: previewTopic,
            sources: previewSources,
          }),
        )
      : null;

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

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (quotaBlocked) {
      setError('Alle KI-Aktionen für diesen Monat sind aufgebraucht. Öffne „Dayclear Pro“ für die Pläne.');
      return;
    }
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
    setBusy(true);
    setError('');
    try {
      const subjectName = subject?.name || '';
      const examTitle = exam ? examDisplayTitle(exam) : '';
      const sources = selectedMaterials.map((material) => ({
        id: material.id,
        title: material.title,
        kind: 'material',
        text: material.text.trim(),
      }));
      const generate = () =>
        learnApi.generateNotes({
          subjectName,
          examTitle,
          sources,
        });
      const data = await (onRunAiAction ? onRunAiAction('notes', generate) : generate());
      if (data.state) onAiState(data.state);
      const now = nowIso();
      onCreated(
        {
          id: learnId('note'),
          title: customTitle.trim() || data.result.title || examTitle || subjectName || 'Lernzettel',
          subjectId,
          examId: examId || null,
          sourceMaterials:
            data.sourceMaterials?.length
              ? data.sourceMaterials
              : sources.map((source, index) => ({
                  id: source.id,
                  title: source.title,
                  kind: source.kind === 'note' ? 'note' : 'material',
                  code: `M${index + 1}`,
                })),
          sections: data.result.sections || [],
          definitions: data.result.definitions || [],
          questions: data.result.questions || [],
          origin: 'ai',
          estimate: data.estimate || null,
          createdAt: now,
          updatedAt: now,
        },
        {
          subjectName,
          topic: previewTopic,
          sourceHash: sourceHashFor(sources),
        },
      );
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setError(err?.message || 'Der Lernzettel konnte nicht erstellt werden.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Lernzettel mit KI erstellen"
      subtitle="Die KI fasst deine Materialien zusammen und nennt zu jeder Aussage die Quelle."
      onClose={onClose}
      size="lg"
    >
      {nothingToUse ? (
        <div className="form-stack">
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                {subjects.length === 0
                  ? 'Lege zuerst ein Fach und mindestens ein Material mit Text an.'
                  : 'Es gibt noch keine Materialien mit Text. Lege Materialien an und hole den Text mit KI oder füge ihn von Hand ein.'}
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
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="learn-note-subject">Fach</label>
              <select
                id="learn-note-subject"
                value={subjectId}
                onChange={(event) => changeSubject(event.target.value)}
                data-autofocus
              >
                {subjects.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="learn-note-exam">Bereich</label>
              <select
                id="learn-note-exam"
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
                      <label
                        className={`learn-check-item${!hasText || blocked ? ' is-disabled' : ''}`}
                      >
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

          <div className="field">
            <label htmlFor="learn-note-title">Titel (optional)</label>
            <input
              id="learn-note-title"
              type="text"
              value={customTitle}
              onChange={(event) => setCustomTitle(event.target.value)}
              placeholder={`Leer lassen: Die KI wählt einen Titel, z. B. „${
                exam ? examDisplayTitle(exam) : subject?.name || 'Lernzettel'
              } – Überblick“`}
              maxLength={90}
              autoComplete="off"
            />
          </div>

          {IS_PUBLIC_APP ? <ReuseOffer artifact={existing} onUse={onReuse} busy={busy} /> : null}

          <div className="learn-disclaimer" role="note">
            <TriangleAlert size={17} aria-hidden="true" />
            <p>
              <strong>Die KI kann Fehler machen.</strong> Der Materialtext wird an{' '}
              {IS_PUBLIC_APP ? 'deinen KI-Anbieter' : ai.providerName || 'den KI-Anbieter'} gesendet.
              Prüfe den Entwurf danach am Material.
              Angaben ohne Quelle markiert die KI als „Ergänzung“ oder lässt sie weg.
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
                  Keine KI-Aktionen mehr übrig. Deine gespeicherten Lernzettel bleiben nutzbar.{' '}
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
                disabled={busy || quotaBlocked || !selectedMaterials.length || tooLong}
              >
                <Sparkles size={16} aria-hidden="true" />
                {busy
                  ? 'Lernzettel wird erstellt …'
                  : IS_PUBLIC_APP && existing
                    ? 'Neu erstellen'
                    : 'Lernzettel erstellen'}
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
// Lernzettel bearbeiten
// ---------------------------------------------------------------------------

function SourceChips({ item, sourceMaterials, onToggleSource, onSupplement }) {
  return (
    <div className="learn-chip-group" role="group" aria-label="Quelle und Kennzeichnung">
      {sourceMaterials.map((source) => {
        const active = (item.sourceIds || []).includes(source.id);
        return (
          <button
            key={source.id}
            type="button"
            className={`learn-chip tone-teal${active ? ' is-active' : ''}`}
            aria-pressed={active}
            title={`${source.code} · ${source.title} (${materialKindLabel(source.kind)})`}
            onClick={() => onToggleSource(source.id)}
          >
            {source.code}
          </button>
        );
      })}
      <button
        type="button"
        className={`learn-chip tone-amber learn-chip--supplement${item.supplement ? ' is-active' : ''}`}
        aria-pressed={item.supplement}
        title="Steht nicht in den Materialien und wurde ergänzt."
        onClick={onSupplement}
      >
        Ergänzung
      </button>
    </div>
  );
}

function NoteEditorModal({ initialNote, isNew, learning, exams, onSave, onClose, requestConfirm }) {
  const [draft, setDraft] = useState(() => ({
    ...initialNote,
    sourceMaterials: (initialNote.sourceMaterials || []).map((source) => ({ ...source })),
    sections: (initialNote.sections || []).map((section) => ({
      ...section,
      points: (section.points || []).map((point) => ({
        ...point,
        sourceIds: [...(point.sourceIds || [])],
      })),
    })),
    definitions: (initialNote.definitions || []).map((entry) => ({
      ...entry,
      sourceIds: [...(entry.sourceIds || [])],
    })),
    questions: (initialNote.questions || []).map((entry) => ({
      ...entry,
      sourceIds: [...(entry.sourceIds || [])],
    })),
  }));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');

  const hasSources = draft.sourceMaterials.length > 0;
  const subject = learning.subjects.find((entry) => entry.id === draft.subjectId) || null;
  const exam = draft.examId
    ? exams.find((entry) => entry.id === draft.examId || entry.refId === draft.examId) || null
    : null;

  const patch = (updater) => {
    setDraft((previous) => updater(previous));
    setDirty(true);
    setError('');
  };

  const blankItem = () => ({ sourceIds: [], supplement: hasSources });

  const updateSection = (sectionIndex, updater) =>
    patch((previous) => ({
      ...previous,
      sections: previous.sections.map((section, index) =>
        index === sectionIndex ? updater(section) : section,
      ),
    }));

  const updatePoint = (sectionIndex, pointIndex, updater) =>
    updateSection(sectionIndex, (section) => ({
      ...section,
      points: section.points.map((point, index) => (index === pointIndex ? updater(point) : point)),
    }));

  const updateDefinition = (index, updater) =>
    patch((previous) => ({
      ...previous,
      definitions: previous.definitions.map((entry, entryIndex) =>
        entryIndex === index ? updater(entry) : entry,
      ),
    }));

  const updateQuestion = (index, updater) =>
    patch((previous) => ({
      ...previous,
      questions: previous.questions.map((entry, entryIndex) =>
        entryIndex === index ? updater(entry) : entry,
      ),
    }));

  const toggleSource = (item, materialId) => {
    const current = item.sourceIds || [];
    if (current.includes(materialId)) {
      const sourceIds = current.filter((id) => id !== materialId);
      if (sourceIds.length === 0 && hasSources) return { ...item, sourceIds: [], supplement: true };
      return { ...item, sourceIds, supplement: false };
    }
    return { ...item, sourceIds: [...current, materialId], supplement: false };
  };

  const markSupplement = (item) =>
    item.supplement ? item : { ...item, supplement: true, sourceIds: [] };

  const addSection = () =>
    patch((previous) => ({
      ...previous,
      sections: [
        ...previous.sections,
        { heading: '', points: [{ text: '', ...blankItem() }] },
      ],
    }));

  const removeSection = (sectionIndex) =>
    patch((previous) => ({
      ...previous,
      sections: previous.sections.filter((_, index) => index !== sectionIndex),
    }));

  const addPoint = (sectionIndex) =>
    updateSection(sectionIndex, (section) => ({
      ...section,
      points: [...section.points, { text: '', ...blankItem() }],
    }));

  const removePoint = (sectionIndex, pointIndex) =>
    updateSection(sectionIndex, (section) => ({
      ...section,
      points: section.points.filter((_, index) => index !== pointIndex),
    }));

  const addDefinition = () =>
    patch((previous) => ({
      ...previous,
      definitions: [...previous.definitions, { term: '', definition: '', ...blankItem() }],
    }));

  const removeDefinition = (index) =>
    patch((previous) => ({
      ...previous,
      definitions: previous.definitions.filter((_, entryIndex) => entryIndex !== index),
    }));

  const addQuestion = () =>
    patch((previous) => ({
      ...previous,
      questions: [...previous.questions, { question: '', answer: '', ...blankItem() }],
    }));

  const removeQuestion = (index) =>
    patch((previous) => ({
      ...previous,
      questions: previous.questions.filter((_, entryIndex) => entryIndex !== index),
    }));

  const requestClose = () => {
    if (!dirty) {
      onClose();
      return;
    }
    requestConfirm({
      title: 'Änderungen verwerfen?',
      message: 'Der Lernzettel wurde noch nicht gespeichert. Beim Schließen gehen die Änderungen verloren.',
      confirmLabel: 'Verwerfen',
      onConfirm: onClose,
    });
  };

  const handleSave = (event) => {
    event.preventDefault();
    const now = nowIso();
    const cleaned = normalizeNoteDraft({
      ...draft,
      title: draft.title.trim() || 'Lernzettel',
      createdAt: draft.createdAt || now,
      updatedAt: now,
    });
    if (!noteHasContent(cleaned)) {
      setError('Bitte schreibe mindestens einen Kernpunkt, eine Definition oder eine Prüfungsfrage.');
      return;
    }
    onSave(cleaned);
  };

  return (
    <Modal
      title={isNew ? 'Lernzettel prüfen' : 'Lernzettel bearbeiten'}
      subtitle={
        isNew
          ? 'Entwurf prüfen, ergänzen und speichern.'
          : 'Änderungen werden erst mit „Lernzettel speichern“ übernommen.'
      }
      onClose={requestClose}
      size="xl"
    >
      <form className="form-stack learn-editor" onSubmit={handleSave}>
        <div className="learn-editor-meta">
          <SubjectBadge subject={subject} />
          {exam ? (
            <span className="learn-pill">
              {examDisplayTitle(exam)} · {formatWeekdayDate(exam.date)}
            </span>
          ) : null}
          <span className="learn-pill">{draft.origin === 'manual' ? 'Eigener Zettel' : 'Mit KI erstellt'}</span>
        </div>

        <div className="field">
          <label htmlFor="learn-editor-title">Titel</label>
          <input
            id="learn-editor-title"
            className="learn-editor-title"
            type="text"
            value={draft.title}
            onChange={(event) => patch((previous) => ({ ...previous, title: event.target.value }))}
            placeholder="Titel des Lernzettels"
            maxLength={90}
            autoComplete="off"
            data-autofocus
          />
        </div>

        {hasSources ? (
          <>
            <div className="learn-disclaimer" role="note">
              <TriangleAlert size={17} aria-hidden="true" />
              <p>
                <strong>Die KI kann Fehler machen.</strong> Prüfe jede Aussage am Material. Grün
                markierte Kürzel nennen die Quelle. „Ergänzung“ bedeutet: Die Angabe steht nicht in
                den Materialien.
              </p>
            </div>
            <ul className="learn-source-legend" aria-label="Quellen dieses Lernzettels">
              {draft.sourceMaterials.map((source) => (
                <li key={source.id}>
                  <strong>{source.code}</strong>
                  <span>{source.title}</span>
                  <small>({materialKindLabel(source.kind)})</small>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>
                Eigener Lernzettel ohne Materialquellen. Deine Notizen sind deine eigenen Aussagen.
                Für belegte Zusammenfassungen nutze „Mit KI erstellen“.
              </p>
            </div>
          </div>
        )}

        {draft.estimate ? <p className="learn-quiet">{costLine(draft.estimate)}.</p> : null}

        <div className="learn-editor-block">
          <h3 className="learn-editor-block__title">Kernpunkte</h3>
          {draft.sections.length === 0 ? (
            <p className="learn-quiet">Noch keine Abschnitte. Füge den ersten hinzu.</p>
          ) : null}
          {draft.sections.map((section, sectionIndex) => (
            <section
              key={sectionIndex}
              className="learn-editor-section"
              aria-label={`Abschnitt ${sectionIndex + 1}`}
            >
              <div className="learn-editor-section__head">
                <input
                  type="text"
                  className="learn-editor-heading"
                  value={section.heading}
                  onChange={(event) =>
                    updateSection(sectionIndex, (current) => ({
                      ...current,
                      heading: event.target.value,
                    }))
                  }
                  placeholder={`Überschrift Abschnitt ${sectionIndex + 1}`}
                  aria-label={`Überschrift Abschnitt ${sectionIndex + 1}`}
                  maxLength={120}
                />
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet"
                  onClick={() => removeSection(sectionIndex)}
                  aria-label={`Abschnitt ${sectionIndex + 1} entfernen`}
                  title="Abschnitt entfernen"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {section.points.map((point, pointIndex) => (
                <div key={pointIndex} className="learn-editor-item">
                  <textarea
                    rows={2}
                    value={point.text}
                    onChange={(event) =>
                      updatePoint(sectionIndex, pointIndex, (current) => ({
                        ...current,
                        text: event.target.value,
                      }))
                    }
                    placeholder="Kernpunkt"
                    aria-label={`Kernpunkt ${pointIndex + 1} in Abschnitt ${sectionIndex + 1}`}
                    maxLength={800}
                  />
                  <div className="learn-editor-item__meta">
                    {hasSources ? (
                      <SourceChips
                        item={point}
                        sourceMaterials={draft.sourceMaterials}
                        onToggleSource={(materialId) =>
                          updatePoint(sectionIndex, pointIndex, (current) =>
                            toggleSource(current, materialId),
                          )
                        }
                        onSupplement={() =>
                          updatePoint(sectionIndex, pointIndex, (current) => markSupplement(current))
                        }
                      />
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      onClick={() => removePoint(sectionIndex, pointIndex)}
                      aria-label={`Kernpunkt ${pointIndex + 1} entfernen`}
                      title="Kernpunkt entfernen"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                className="text-link learn-add-inline"
                onClick={() => addPoint(sectionIndex)}
              >
                <Plus size={14} aria-hidden="true" />
                Punkt hinzufügen
              </button>
            </section>
          ))}
          <button type="button" className="btn btn--ghost btn--sm learn-add-section" onClick={addSection}>
            <Plus size={15} aria-hidden="true" />
            Abschnitt hinzufügen
          </button>
        </div>

        <div className="learn-editor-block">
          <h3 className="learn-editor-block__title">Definitionen</h3>
          {draft.definitions.length === 0 ? (
            <p className="learn-quiet">Noch keine Definitionen.</p>
          ) : null}
          {draft.definitions.map((entry, index) => (
            <div key={index} className="learn-editor-item">
              <input
                type="text"
                value={entry.term}
                onChange={(event) =>
                  updateDefinition(index, (current) => ({ ...current, term: event.target.value }))
                }
                placeholder="Begriff"
                aria-label={`Begriff ${index + 1}`}
                maxLength={80}
              />
              <textarea
                rows={2}
                value={entry.definition}
                onChange={(event) =>
                  updateDefinition(index, (current) => ({
                    ...current,
                    definition: event.target.value,
                  }))
                }
                placeholder="Definition"
                aria-label={`Definition ${index + 1}`}
                maxLength={800}
              />
              <div className="learn-editor-item__meta">
                {hasSources ? (
                  <SourceChips
                    item={entry}
                    sourceMaterials={draft.sourceMaterials}
                    onToggleSource={(materialId) =>
                      updateDefinition(index, (current) => toggleSource(current, materialId))
                    }
                    onSupplement={() => updateDefinition(index, (current) => markSupplement(current))}
                  />
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet"
                  onClick={() => removeDefinition(index)}
                  aria-label={`Definition ${index + 1} entfernen`}
                  title="Definition entfernen"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn--ghost btn--sm learn-add-section" onClick={addDefinition}>
            <Plus size={15} aria-hidden="true" />
            Definition hinzufügen
          </button>
        </div>

        <div className="learn-editor-block">
          <h3 className="learn-editor-block__title">Typische Prüfungsfragen</h3>
          {draft.questions.length === 0 ? (
            <p className="learn-quiet">Noch keine Prüfungsfragen.</p>
          ) : null}
          {draft.questions.map((entry, index) => (
            <div key={index} className="learn-editor-item">
              <textarea
                rows={2}
                value={entry.question}
                onChange={(event) =>
                  updateQuestion(index, (current) => ({ ...current, question: event.target.value }))
                }
                placeholder="Prüfungsfrage"
                aria-label={`Prüfungsfrage ${index + 1}`}
                maxLength={500}
              />
              <textarea
                rows={2}
                value={entry.answer}
                onChange={(event) =>
                  updateQuestion(index, (current) => ({ ...current, answer: event.target.value }))
                }
                placeholder="Musterantwort (optional)"
                aria-label={`Musterantwort ${index + 1}`}
                maxLength={1200}
              />
              <div className="learn-editor-item__meta">
                {hasSources ? (
                  <SourceChips
                    item={entry}
                    sourceMaterials={draft.sourceMaterials}
                    onToggleSource={(materialId) =>
                      updateQuestion(index, (current) => toggleSource(current, materialId))
                    }
                    onSupplement={() => updateQuestion(index, (current) => markSupplement(current))}
                  />
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet"
                  onClick={() => removeQuestion(index)}
                  aria-label={`Prüfungsfrage ${index + 1} entfernen`}
                  title="Prüfungsfrage entfernen"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn--ghost btn--sm learn-add-section" onClick={addQuestion}>
            <Plus size={15} aria-hidden="true" />
            Frage hinzufügen
          </button>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={requestClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            Lernzettel speichern
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Lernzettel-Liste
// ---------------------------------------------------------------------------

export default function LearnNotes({
  state,
  learning,
  mutate,
  requestConfirm,
  ai,
  onAiState,
  onNavigate,
  onOpenTab,
  openNoteRequest = '',
  onOpenNoteRequestHandled,
  quota = null,
  onRunAiAction,
}) {
  const [generateOpen, setGenerateOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!openNoteRequest) return;
    const note = learning.notes.find((entry) => entry.id === openNoteRequest);
    if (note) setEditor({ note, isNew: false });
    else setFeedback('Dieser Lernzettel wurde nicht gefunden.');
    if (onOpenNoteRequestHandled) onOpenNoteRequestHandled();
    // Only react to a new open request from "Meine Materialien".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNoteRequest]);

  const exams = getAllExams(state);
  const notes = [...learning.notes].sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
  );
  const materialsWithText = learning.materials.filter((material) => material.text.trim());
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const aiReady = ai.hasKey && !ai.limitReached && !ai.offline && !quotaBlocked;
  const canGenerate = aiReady && materialsWithText.length > 0 && learning.subjects.length > 0;

  const examFor = (note) =>
    note.examId ? exams.find((exam) => exam.id === note.examId || exam.refId === note.examId) || null : null;
  const subjectFor = (note) => learning.subjects.find((subject) => subject.id === note.subjectId) || null;

  const saveNote = (note) => {
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const exists = current.notes.some((entry) => entry.id === note.id);
      const artifact = libraryArtifactForNote(current, note.id);
      return {
        learning: {
          ...current,
          notes: exists
            ? current.notes.map((entry) => (entry.id === note.id ? note : entry))
            : [note, ...current.notes],
          library: artifact
            ? current.library.map((entry) =>
                entry.id === artifact.id
                  ? {
                      ...entry,
                      title: note.title,
                      subjectId: note.subjectId || '',
                      examId: note.examId || null,
                      updatedAt: note.updatedAt || nowIso(),
                    }
                  : entry,
              )
            : current.library,
        },
      };
    });
    setEditor(null);
    setFeedback('Lernzettel gespeichert.');
  };

  const addGeneratedNote = (note, meta = {}) => {
    const now = nowIso();
    const artifact = createNoteArtifact({
      noteId: note.id,
      title: note.title,
      subjectId: note.subjectId || '',
      subjectName: meta.subjectName || '',
      examId: note.examId || null,
      topic: meta.topic || '',
      sources: (note.sourceMaterials || []).map((source) => ({
        id: source.id,
        title: source.title,
        kind: source.kind === 'note' ? 'note' : 'material',
        code: source.code,
      })),
      sourceHash: meta.sourceHash || '',
      createdAt: note.createdAt || now,
    });
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          notes: [note, ...current.notes],
          library: [artifact, ...current.library].slice(0, 200),
        },
      };
    });
    setGenerateOpen(false);
    setEditor({ note, isNew: false });
    setFeedback('Lernzettel gespeichert und in „Meine Materialien“ abgelegt.');
  };

  const handleReuse = (artifact) => {
    setGenerateOpen(false);
    const note = learning.notes.find((entry) => entry.id === artifact.noteId);
    if (note) {
      setEditor({ note, isNew: false });
      setFeedback('Gespeicherten Lernzettel geöffnet – ohne neuen KI-Aufruf.');
    } else {
      setFeedback('Dieser Lernzettel wurde nicht gefunden.');
    }
  };

  const deleteNote = (noteId) => {
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const artifact = libraryArtifactForNote(current, noteId);
      if (artifact) return { learning: removeLibraryArtifact(current, artifact.id) };
      return {
        learning: {
          ...current,
          notes: current.notes.filter((entry) => entry.id !== noteId),
          cards: current.cards.map((card) =>
            card.noteId === noteId ? { ...card, noteId: null, updatedAt: now } : card,
          ),
        },
      };
    });
    setFeedback('Lernzettel gelöscht.');
  };

  const requestDelete = (note) => {
    requestConfirm({
      title: 'Lernzettel löschen?',
      message: `„${note.title}“ wird gelöscht. Materialien und Karteikarten bleiben erhalten; Karten verlieren nur den Verweis auf diesen Lernzettel.`,
      confirmLabel: 'Lernzettel löschen',
      onConfirm: () => deleteNote(note.id),
    });
  };

  const createBlankNote = () => {
    const now = nowIso();
    setEditor({
      isNew: true,
      note: {
        id: learnId('note'),
        title: 'Neuer Lernzettel',
        subjectId: learning.subjects[0]?.id || '',
        examId: null,
        sourceMaterials: [],
        sections: [{ heading: 'Kernpunkte', points: [{ text: '', sourceIds: [], supplement: false }] }],
        definitions: [],
        questions: [],
        origin: 'manual',
        createdAt: now,
        updatedAt: now,
      },
    });
  };

  const lead = notes.length
    ? `${notes.length} ${notes.length === 1 ? 'Lernzettel' : 'Lernzettel'}`
    : 'Noch keine Lernzettel.';

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <div className="learn-toolbar-actions">
          <span className="ai-action-stack ai-action-stack--toolbar">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setGenerateOpen(true)}
              disabled={!canGenerate}
              title={
                aiReady && materialsWithText.length === 0
                  ? 'Lege zuerst Materialien mit Text an.'
                  : undefined
              }
            >
              <Sparkles size={17} aria-hidden="true" />
              Mit KI erstellen
            </button>
            <AiCost quota={quota} />
          </span>
          <button type="button" className="btn btn--soft" onClick={createBlankNote}>
            <Plus size={17} aria-hidden="true" />
            Eigener Zettel
          </button>
        </div>
      </div>

      {!ai.loading && !aiReady ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {ai.offline ? (
              <p>
                {pickText(
                  'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Lernzettel mit KI sind gerade nicht erreichbar; eigene Zettel kannst du trotzdem schreiben. Lade die Seite neu und versuche es noch einmal.',
                  'Die KI-Einstellungen konnten nicht geladen werden. Lernzettel mit KI gehen gerade nicht; eigene Zettel kannst du trotzdem schreiben.',
                )}
              </p>
            ) : !ai.hasKey ? (
              <p>
                Für Lernzettel mit KI fehlt ein KI-Schlüssel. Du kannst Lernzettel auch von Hand
                anlegen.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  KI in den Einstellungen einrichten
                </button>
              </p>
            ) : quotaBlocked ? (
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Eigene Lernzettel und deine
                gespeicherten Materialien bleiben nutzbar.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('plans')}>
                  Dayclear Pro ansehen
                </button>
              </p>
            ) : (
              <p>
                Das Monatslimit für KI ist erreicht. Eigene Lernzettel gehen weiter; für neue
                KI-Lernzettel erhöhe das Limit in den Einstellungen.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  Zu den KI-Einstellungen
                </button>
              </p>
            )}
          </div>
        </div>
      ) : null}

      {aiReady && !canGenerate ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            <p>
              {learning.subjects.length === 0 ? (
                <>
                  Noch kein Fach. Lege eins an, dann kann die KI Lernzettel und Karten daraus
                  bauen.{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => onOpenTab('subjects')}
                  >
                    Erstes Fach anlegen
                  </button>
                </>
              ) : (
                <>
                  Für einen Lernzettel mit KI brauchst du mindestens ein Material mit Text.{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => onOpenTab('materials')}
                  >
                    Zu den Materialien
                  </button>
                </>
              )}
            </p>
          </div>
        </div>
      ) : null}

      {aiReady ? (
        <p className="learn-disclaimer-inline">
          <TriangleAlert size={14} aria-hidden="true" />
          KI-Lernzettel können Fehler enthalten. Prüfe jede Aussage am Material; unbelegte Angaben
          sind als „Ergänzung“ markiert.
        </p>
      ) : null}

      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {notes.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={NotebookPen}
            tone="teal"
            title="Noch keine Lernzettel"
            text="Die KI fasst deine Materialien zu einem Lernzettel mit Kernpunkten, Definitionen und typischen Prüfungsfragen zusammen. Jede Aussage bekommt eine Quelle oder wird als Ergänzung markiert."
          >
            <div className="learn-empty-actions">
              {canGenerate ? (
                <span className="ai-action-stack ai-action-stack--toolbar">
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={() => setGenerateOpen(true)}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    Lernzettel mit KI erstellen
                  </button>
                  <AiCost quota={quota} />
                </span>
              ) : null}
              <button type="button" className="btn btn--ghost btn--sm" onClick={createBlankNote}>
                <Plus size={16} aria-hidden="true" />
                Eigenen Lernzettel anlegen
              </button>
            </div>
          </EmptyState>
        </div>
      ) : (
        <div className="learn-notes-grid">
          {notes.map((note) => {
            const stats = noteStats(note);
            const subject = subjectFor(note);
            const exam = examFor(note);
            const updated = dateFromIso(note.updatedAt);
            return (
              <article key={note.id} className="learn-note glass">
                <div className="learn-note__head">
                  <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
                    <NotebookPen size={17} />
                  </span>
                  <div className="learn-note__tags">
                    <SubjectBadge subject={subject} />
                    <span className={`learn-pill${note.origin === 'ai' ? ' tone-sky' : ''}`}>
                      {note.origin === 'ai' ? 'Mit KI erstellt' : 'Eigener Zettel'}
                    </span>
                  </div>
                </div>

                <h3 className="learn-note__title">
                  <button
                    type="button"
                    onClick={() => setEditor({ note, isNew: false })}
                    title="Lernzettel öffnen"
                  >
                    {note.title}
                  </button>
                </h3>

                {exam ? (
                  <p className="learn-note__exam">
                    {examDisplayTitle(exam)} · {formatWeekdayDate(exam.date)}
                  </p>
                ) : null}

                <p className="learn-note__stats">
                  {stats.sections} {stats.sections === 1 ? 'Abschnitt' : 'Abschnitte'} · {stats.points}{' '}
                  {stats.points === 1 ? 'Kernpunkt' : 'Kernpunkte'} · {stats.definitions}{' '}
                  {stats.definitions === 1 ? 'Definition' : 'Definitionen'} · {stats.questions}{' '}
                  {stats.questions === 1 ? 'Frage' : 'Fragen'}
                </p>

                {note.sourceMaterials.length > 0 ? (
                  <p className="learn-note__sources">
                    Quellen: {note.sourceMaterials.map((source) => `${source.code} ${source.title}`).join(' · ')}
                  </p>
                ) : null}

                <div className="learn-note__foot">
                  <span className="learn-note__date">
                    {updated ? `Bearbeitet am ${updated}` : 'Noch nicht gespeichert'}
                  </span>
                  <div className="learn-note__actions">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => setEditor({ note, isNew: false })}
                    >
                      <Pencil size={15} aria-hidden="true" />
                      Öffnen
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      onClick={() => requestDelete(note)}
                      aria-label={`Lernzettel „${note.title}“ löschen`}
                      title="Lernzettel löschen"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {generateOpen ? (
        <NoteGenerateModal
          state={state}
          learning={learning}
          ai={ai}
          onAiState={onAiState}
          onOpenTab={onOpenTab}
          onNavigate={onNavigate}
          quota={quota}
          onRunAiAction={onRunAiAction}
          onReuse={handleReuse}
          onClose={() => setGenerateOpen(false)}
          onCreated={
            IS_PUBLIC_APP
              ? addGeneratedNote
              : (note) => {
                  setGenerateOpen(false);
                  setEditor({ note, isNew: true });
                }
          }
        />
      ) : null}

      {editor ? (
        <NoteEditorModal
          key={`${editor.note.id}-${editor.isNew ? 'new' : 'edit'}`}
          initialNote={editor.note}
          isNew={editor.isNew}
          learning={learning}
          exams={exams}
          onSave={saveNote}
          onClose={() => setEditor(null)}
          requestConfirm={requestConfirm}
        />
      ) : null}
    </div>
  );
}
