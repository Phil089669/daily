import { useState } from 'react';
import {
  Archive,
  BookOpenCheck,
  Camera,
  CheckCircle2,
  Copy,
  Info,
  Layers,
  Link2,
  ListChecks,
  NotebookPen,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Share2,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import PracticeSession from './PracticeSession.jsx';
import { QuizSession } from './LearnQuiz.jsx';
import { MockSession } from './LearnMockExam.jsx';
import ShareImportModal from './ShareImportModal.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { GradeHistoryChart, GradeLegend, TaskGradeCard } from './GradeUi.jsx';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import { toDateKey } from '../../lib/dates.js';
import {
  evaluateAttemptSummary,
  evaluateQuizSummary,
  formatPointNumber,
  gradeHistorySummary,
} from '../../lib/grades.js';
import {
  applyQuizAttempt,
  artifactAttemptPercent,
  artifactByteSize,
  artifactContentPreview,
  artifactMockAttempts,
  artifactQuizAttempts,
  bestAttempt,
  buildShareLink,
  cleanupPreview,
  encodeShareCode,
  groupLibraryArtifacts,
  libraryStorageSummary,
  quizSessionFromArtifact,
  removeLibraryArtifact,
  removeLibraryArtifacts,
  renameLibraryArtifact,
  shareSupported,
  wrongQuestionsForArtifact,
} from '../../lib/library.js';
import {
  formatFileSize,
  learnId,
  normalizeLearning,
  nowIso,
  scheduleCard,
  textPreview,
} from '../../lib/learning.js';

function dateLabel(value) {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function kindIcon(kind) {
  if (kind === 'note') return NotebookPen;
  if (kind === 'cards') return Layers;
  if (kind === 'quiz') return ListChecks;
  return BookOpenCheck;
}

/** "Meine Materialien": alle gespeicherten KI-Ergebnisse, Wiederholen, Teilen, Aufräumen. */
export default function LearnLibrary({
  learning,
  mutate,
  today,
  requestConfirm,
  onOpenNote,
  onOpenTab,
  canOpenTrainer = true,
  onAddMaterial,
}) {
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const [detailId, setDetailId] = useState('');
  const [renameId, setRenameId] = useState('');
  const [renameTitle, setRenameTitle] = useState('');
  const [renameError, setRenameError] = useState('');
  const [shareState, setShareState] = useState(null);
  const [copied, setCopied] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupDays, setCleanupDays] = useState(30);
  const [practiceCards, setPracticeCards] = useState(null);
  const [quizSession, setQuizSession] = useState(null);
  const [mockSession, setMockSession] = useState(null);

  const { groups, total, visible } = groupLibraryArtifacts(learning, query);
  const storage = libraryStorageSummary(learning);
  const gradeHistory = gradeHistorySummary(learning.gradeHistory || []);
  const detailArtifact = detailId
    ? learning.library.find((artifact) => artifact.id === detailId) || null
    : null;
  const renameArtifact = renameId
    ? learning.library.find((artifact) => artifact.id === renameId) || null
    : null;
  const cleanup = cleanupPreview(learning, { olderThanDays: cleanupDays, now: new Date() });

  const detailNote =
    detailArtifact?.kind === 'note'
      ? learning.notes.find((note) => note.id === detailArtifact.noteId) || null
      : null;
  const detailQuizAttempts = detailArtifact?.kind === 'quiz'
    ? artifactQuizAttempts(learning, detailArtifact.id)
    : [];
  const detailMockAttempts = detailArtifact?.kind === 'mock'
    ? artifactMockAttempts(learning, detailArtifact.id)
    : [];
  const detailBest =
    detailArtifact?.kind === 'quiz' ? bestAttempt(detailQuizAttempts) : null;
  const detailWrong =
    detailArtifact?.kind === 'quiz'
      ? wrongQuestionsForArtifact(detailArtifact, detailQuizAttempts)
      : [];

  const startQuiz = (artifact, mode) => {
    const attempts = artifactQuizAttempts(learning, artifact.id);
    const next = quizSessionFromArtifact(artifact, mode, attempts);
    if (!next) {
      setFeedback(
        mode === 'wrong'
          ? 'Keine falschen Fragen zum Wiederholen vorhanden.'
          : 'Dieses Quiz hat keine Fragen.',
      );
      return;
    }
    setDetailId('');
    setQuizSession(next);
    setFeedback(
      mode === 'shuffle'
        ? 'Quiz gemischt geöffnet – ohne neuen KI-Aufruf.'
        : mode === 'wrong'
          ? 'Falsche Fragen geöffnet – ohne neuen KI-Aufruf.'
          : 'Gespeichertes Quiz geöffnet – ohne neuen KI-Aufruf.',
    );
  };

  const startCards = (artifact) => {
    if (!artifact.cards?.length) {
      setFeedback('Dieses Kartenset hat keine Karten.');
      return;
    }
    setDetailId('');
    setPracticeCards(artifact.cards.map((card) => ({ ...card })));
    setFeedback('Gespeichertes Kartenset geöffnet – ohne neuen KI-Aufruf.');
  };

  const startMock = (artifact) => {
    if (!artifact.tasks?.length) {
      setFeedback('Diese Probeklausur hat keine Aufgaben.');
      return;
    }
    const latest = artifactMockAttempts(learning, artifact.id)[0] || null;
    setDetailId('');
    setMockSession({
      replay: true,
      previousAttempt: latest,
      libraryId: artifact.id,
      title: artifact.title,
      subjectName: artifact.subjectName || '',
      examTitle: '',
      subjectId: artifact.subjectId || '',
      examId: artifact.examId || null,
      durationMinutes: artifact.durationMinutes || 45,
      instructions: artifact.instructions || '',
      tasks: artifact.tasks,
      sources: artifact.sources || [],
      createdAt: artifact.createdAt,
      startedAt: nowIso(),
    });
    setFeedback('Gespeicherte Probeklausur geöffnet – ohne neuen KI-Aufruf.');
  };

  const completeQuiz = (attempt) => {
    mutate((previous) => ({
      learning: applyQuizAttempt(previous.learning, attempt, today),
    }));
    setFeedback('Quiz-Ergebnis gespeichert · Verlauf und Bestwert aktualisiert.');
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
      const exists = current.cards.some((card) => card.id === updatedCard.id);
      const planning = {
        box: updatedCard.box,
        dueDate: updatedCard.dueDate,
        reps: updatedCard.reps,
        lapses: updatedCard.lapses,
        lastReviewedAt: updatedCard.lastReviewedAt,
        updatedAt: updatedCard.updatedAt,
      };
      const libraryId = updatedCard.libraryId || null;
      return {
        learning: {
          ...current,
          cards: exists
            ? current.cards.map((card) =>
                card.id === updatedCard.id ? { ...card, ...planning } : card,
              )
            : [...current.cards, { ...updatedCard }],
          library: libraryId
            ? current.library.map((artifact) =>
                artifact.id === libraryId && artifact.kind === 'cards'
                  ? {
                      ...artifact,
                      cards: (artifact.cards || []).map((card) =>
                        card.id === updatedCard.id ? { ...card, ...planning } : card,
                      ),
                    }
                  : artifact,
              )
            : current.library,
          reviews: review ? [...(current.reviews || []), review].slice(-2000) : current.reviews,
        },
      };
    });
  };

  const openRename = (artifact) => {
    setRenameId(artifact.id);
    setRenameTitle(artifact.title);
    setRenameError('');
  };

  const submitRename = (event) => {
    event.preventDefault();
    const title = renameTitle.trim();
    if (!title) {
      setRenameError('Bitte gib einen Titel ein.');
      return;
    }
    mutate((previous) => ({
      learning: renameLibraryArtifact(normalizeLearning(previous.learning), renameId, title),
    }));
    setRenameId('');
    setFeedback('Umbenannt.');
  };

  const deleteArtifact = (artifact) => {
    const extra =
      artifact.kind === 'note'
        ? ' Der Lernzettel wird ebenfalls gelöscht; Karteikarten bleiben ohne Verweis erhalten.'
        : artifact.kind === 'cards'
          ? ' Die Karten aus diesem Set werden ebenfalls gelöscht.'
          : ' Der gespeicherte Verlauf und die Auswertungen dazu werden ebenfalls gelöscht.';
    requestConfirm({
      title: 'Material löschen?',
      message: `„${artifact.title}“ wird gelöscht.${extra}`,
      confirmLabel: 'Material löschen',
      onConfirm: () => {
        mutate((previous) => ({
          learning: removeLibraryArtifact(normalizeLearning(previous.learning), artifact.id),
        }));
        setDetailId('');
        setFeedback('Material gelöscht.');
      },
    });
  };

  const openShare = (artifact) => {
    const encoded = encodeShareCode(artifact);
    if (!encoded.ok) {
      setFeedback(encoded.error);
      return;
    }
    const base =
      typeof window !== 'undefined' && window.location
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://phil089669.github.io/daily/app/';
    setCopied('');
    setShareState({
      artifact,
      code: encoded.code,
      link: buildShareLink(base, encoded.code),
      chars: encoded.chars,
    });
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setFeedback('Kopieren ging nicht automatisch. Markiere den Text und kopiere ihn von Hand.');
    }
  };

  const runCleanup = () => {
    if (!cleanup.count) return;
    const ids = cleanup.items.map((artifact) => artifact.id);
    mutate((previous) => ({
      learning: removeLibraryArtifacts(normalizeLearning(previous.learning), ids),
    }));
    setCleanupOpen(false);
    setDetailId('');
    setFeedback(`${ids.length} alte ${ids.length === 1 ? 'Sache' : 'Sachen'} entfernt.`);
  };

  const openDetail = (artifact) => {
    setDetailId(artifact.id);
    setFeedback('');
  };

  return (
    <div className="learn-panel learn-library">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">
          {total} gespeicherte {total === 1 ? 'Sache' : 'Sachen'} · {formatFileSize(storage.totalBytes)} belegt
        </p>
        <div className="learn-toolbar-actions">
          {IS_PUBLIC_APP && onAddMaterial ? (
            <button type="button" className="btn btn--primary" onClick={onAddMaterial}>
              <Camera size={16} aria-hidden="true" />
              Foto als Material hinzufügen
            </button>
          ) : null}
          <button type="button" className="btn btn--soft" onClick={() => setImportOpen(true)}>
            <Upload size={16} aria-hidden="true" />
            Code oder Link einfügen
          </button>
          <button type="button" className="btn btn--soft" onClick={() => setCleanupOpen(true)}>
            <Trash2 size={16} aria-hidden="true" />
            Aufräumen
          </button>
        </div>
      </div>

      <div className="learn-library-storage" role="note">
        <Info size={17} aria-hidden="true" />
        <p>
          <strong>Speicher:</strong> {formatFileSize(storage.libraryBytes)} gespeicherte Sachen ·{' '}
          {formatFileSize(storage.sourceBytes)} Quellmaterialien ·{' '}
          {formatFileSize(storage.historyBytes)} Verlauf. Alles bleibt auf diesem Gerät, ohne Konto.
        </p>
      </div>

      <div className="field learn-library-search">
        <label htmlFor="learn-library-search">Meine Materialien durchsuchen</label>
        <div className="learn-library-search__input">
          <Search size={16} aria-hidden="true" />
          <input
            id="learn-library-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Titel, Fach, Thema, Quelle oder Inhalt suchen"
            autoComplete="off"
          />
        </div>
      </div>

      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {IS_PUBLIC_APP ? (
        <section
          className="glass panel-pad grade-history-panel"
          aria-labelledby="learn-grade-history-title"
          data-grade-history
        >
          <div className="learn-section-head">
            <div>
              <h3 id="learn-grade-history-title" className="learn-section-title">
                Notenverlauf
              </h3>
              <p className="learn-quiet">
                Alle Bewertungen bleiben hier gespeichert – auch nach dem Monatswechsel und nach
                dem Import einer Sicherung. Ansehen und wiederholen kostet keine KI-Aktion.
              </p>
            </div>
            <span className="learn-pill">
              {gradeHistory.count} {gradeHistory.count === 1 ? 'Ergebnis' : 'Ergebnisse'}
            </span>
          </div>
          <GradeHistoryChart history={learning.gradeHistory || []} limit={8} />
          <GradeLegend />
          {gradeHistory.entries.length === 0 && onOpenTab && canOpenTrainer ? (
            <div className="grade-history-empty-action">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => onOpenTab('trainer')}
              >
                <ListChecks size={16} aria-hidden="true" />
                Erste Aufgabe üben
              </button>
            </div>
          ) : null}
          {gradeHistory.entries.length ? (
            <ul className="grade-history-list" aria-label="Letzte Bewertungen">
              {gradeHistory.entries.slice(0, 8).map((entry) => (
                <li key={entry.id}>
                  <span className="grade-history-list__kind">
                    {entry.kind === 'quiz'
                      ? 'Quiz'
                      : entry.kind === 'trainer'
                        ? 'Trainer'
                        : 'Probeklausur'}
                  </span>
                  <div className="grade-history-list__main">
                    <strong>{entry.title}</strong>
                    <span>
                      {dateLabel(entry.completedAt)} · {formatPointNumber(entry.earnedPoints)} von{' '}
                      {formatPointNumber(entry.totalPoints)} P. · {entry.percent} %
                    </span>
                  </div>
                  <span
                    className={`grade-history-list__grade${entry.grade ? '' : ' is-empty'}`}
                  >
                    {entry.grade ? `Note ${entry.grade}` : 'Keine Note'}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {total === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={Archive}
            tone="blue"
            title="Noch nichts gespeichert"
            text="Lernzettel, Karteikarten, Quizze und Probeklausuren mit KI werden hier dauerhaft abgelegt – mit Datum, Fach, Thema und Quelle. Du kannst sie beliebig oft wiederholen, ohne neu zu generieren."
          >
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => (onOpenTab ? onOpenTab('quiz') : null)}
            >
              <ListChecks size={16} aria-hidden="true" />
              Zum Quiz
            </button>
          </EmptyState>
        </div>
      ) : groups.length === 0 ? (
        <div className="glass panel-pad learn-library-empty">
          <p className="learn-quiet">Keine Treffer für „{query}“.</p>
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setQuery('')}>
            Suche löschen
          </button>
        </div>
      ) : (
        <div className="learn-material-groups">
          {groups.map((group) => {
            const subject = learning.subjects.find((entry) => entry.id === group.subjectId) || null;
            return (
              <section
                key={group.key}
                className="learn-material-group"
                aria-label={group.subjectName || 'Ohne Fach'}
              >
                <h3 className="learn-group-title">
                  {subject ? (
                    <SubjectBadge subject={subject} />
                  ) : group.subjectName ? (
                    <span className="learn-pill">{group.subjectName}</span>
                  ) : (
                    <span className="learn-pill">Ohne Fach</span>
                  )}
                  <span className="learn-group-title__count">
                    {group.items.length} {group.items.length === 1 ? 'Sache' : 'Sachen'}
                  </span>
                </h3>
                <div className="learn-library-list">
                  {group.items.map((artifact) => {
                    const Icon = kindIcon(artifact.kind);
                    const attempts =
                      artifact.kind === 'quiz'
                        ? artifactQuizAttempts(learning, artifact.id)
                        : [];
                    const best = artifact.kind === 'quiz' ? bestAttempt(attempts) : null;
                    const wrongCount =
                      artifact.kind === 'quiz'
                        ? wrongQuestionsForArtifact(artifact, attempts).length
                        : 0;
                    const date = dateLabel(artifact.createdAt || artifact.updatedAt);
                    return (
                      <article key={artifact.id} className="learn-library-item glass">
                        <div className="learn-library-item__head">
                          <span className="learn-library-item__icon" aria-hidden="true">
                            <Icon size={18} />
                          </span>
                          <div className="learn-library-item__heading">
                            <div className="learn-library-item__tags">
                              <span className="learn-pill">{kindLabel(artifact.kind)}</span>
                              {artifact.origin === 'shared' ? (
                                <span className="learn-pill tone-sky">Geteilt</span>
                              ) : null}
                              <span className="learn-quiet">{date}</span>
                            </div>
                            <h4 className="learn-library-item__title">{artifact.title}</h4>
                          </div>
                        </div>
                        <p className="learn-library-item__preview">
                          {artifactContentPreview(artifact, learning)}
                        </p>
                        {artifact.sources.length ? (
                          <p className="learn-library-item__source">
                            Quelle: {artifact.sources.map((source) => source.title).join(' · ')}
                          </p>
                        ) : null}
                        <div className="learn-library-item__actions">
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => openDetail(artifact)}
                          >
                            <Play size={15} aria-hidden="true" />
                            Öffnen
                          </button>
                          {artifact.kind === 'quiz' ? (
                            <>
                              <button
                                type="button"
                                className="btn btn--soft btn--sm"
                                onClick={() => startQuiz(artifact, 'same')}
                              >
                                <RotateCcw size={15} aria-hidden="true" />
                                Wiederholen
                              </button>
                              <button
                                type="button"
                                className="btn btn--soft btn--sm"
                                onClick={() => startQuiz(artifact, 'shuffle')}
                              >
                                <Shuffle size={15} aria-hidden="true" />
                                Gemischt
                              </button>
                              {wrongCount > 0 ? (
                                <button
                                  type="button"
                                  className="btn btn--soft btn--sm"
                                  onClick={() => startQuiz(artifact, 'wrong')}
                                >
                                  Nur falsche ({wrongCount})
                                </button>
                              ) : null}
                            </>
                          ) : null}
                          {artifact.kind === 'cards' ? (
                            <button
                              type="button"
                              className="btn btn--soft btn--sm"
                              onClick={() => startCards(artifact)}
                            >
                              <Layers size={15} aria-hidden="true" />
                              Karten durchgehen
                            </button>
                          ) : null}
                          {artifact.kind === 'mock' ? (
                            <button
                              type="button"
                              className="btn btn--soft btn--sm"
                              onClick={() => startMock(artifact)}
                            >
                              <BookOpenCheck size={15} aria-hidden="true" />
                              Erneut durchgehen
                            </button>
                          ) : null}
                          {shareSupported(artifact.kind) ? (
                            <button
                              type="button"
                              className="btn btn--soft btn--sm"
                              onClick={() => openShare(artifact)}
                            >
                              <Share2 size={15} aria-hidden="true" />
                              Teilen
                            </button>
                          ) : null}
                          <span className="learn-library-item__spacer" />
                          {best ? (
                            <span className="learn-pill tone-teal">Bestwert {artifactAttemptPercent(best)} %</span>
                          ) : null}
                          <button
                            type="button"
                            className="icon-btn icon-btn--quiet"
                            onClick={() => openRename(artifact)}
                            aria-label={`„${artifact.title}“ umbenennen`}
                            title="Umbenennen"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--quiet"
                            onClick={() => deleteArtifact(artifact)}
                            aria-label={`„${artifact.title}“ löschen`}
                            title="Löschen"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {detailArtifact ? (
        <Modal
          title={detailArtifact.title}
          subtitle={`${kindLabel(detailArtifact.kind)}${
            detailArtifact.subjectName
              ? ` · ${detailArtifact.subjectName}`
              : detailArtifact.subjectId
                ? ` · ${learning.subjects.find((entry) => entry.id === detailArtifact.subjectId)?.name || ''}`
                : ''
          } · ${dateLabel(detailArtifact.createdAt || detailArtifact.updatedAt)}`}
          onClose={() => setDetailId('')}
          size="lg"
        >
          <div className="form-stack learn-library-detail">
            {detailArtifact.origin === 'shared' ? (
              <div className="learn-hint" role="note">
                <Info size={17} aria-hidden="true" />
                <div>
                  <p>Geteiltes Material – der Inhalt wurde mit dem Code übertragen, nichts wurde neu erzeugt.</p>
                </div>
              </div>
            ) : null}

            {detailArtifact.topic ? (
              <p className="learn-quiet">
                <strong>Thema:</strong> {detailArtifact.topic}
              </p>
            ) : null}
            {detailArtifact.sources.length ? (
              <p className="learn-quiet">
                <strong>Quelle:</strong>{' '}
                {detailArtifact.sources.map((source) => `${source.code ? `${source.code} ` : ''}${source.title}`).join(' · ')}
              </p>
            ) : null}

            {detailArtifact.kind === 'note' ? (
              <>
                {detailNote ? (
                  <>
                    <p className="learn-library-detail__text">
                      {textPreview(detailNote.sections?.[0]?.points?.[0]?.text || '', 400) ||
                        artifactContentPreview(detailArtifact, learning)}
                    </p>
                    <div className="modal__actions">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          setDetailId('');
                          if (onOpenNote) onOpenNote(detailArtifact.noteId);
                          else if (onOpenTab) onOpenTab('notes');
                        }}
                      >
                        <NotebookPen size={16} aria-hidden="true" />
                        Im Lernzettel öffnen
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="form-error" role="alert">
                    Der zugehörige Lernzettel wurde nicht gefunden.
                  </p>
                )}
              </>
            ) : null}

            {detailArtifact.kind === 'cards' ? (
              <>
                <p className="learn-quiet">
                  {detailArtifact.cards.length}{' '}
                  {detailArtifact.cards.length === 1 ? 'Karte' : 'Karten'} · gespeichert, ohne neu zu
                  generieren.
                </p>
                <ul className="learn-library-card-list">
                  {detailArtifact.cards.slice(0, 6).map((card) => (
                    <li key={card.id}>
                      <strong>{textPreview(card.front, 100)}</strong>
                      <span>{textPreview(card.back, 120)}</span>
                    </li>
                  ))}
                </ul>
                {detailArtifact.cards.length > 6 ? (
                  <p className="learn-quiet">… und {detailArtifact.cards.length - 6} weitere Karten.</p>
                ) : null}
                <div className="modal__actions">
                  <button type="button" className="btn btn--primary" onClick={() => startCards(detailArtifact)}>
                    <Layers size={16} aria-hidden="true" />
                    Karten durchgehen ({detailArtifact.cards.length})
                  </button>
                </div>
              </>
            ) : null}

            {detailArtifact.kind === 'quiz' ? (
              <>
                <p className="learn-quiet">
                  {detailArtifact.questions.length}{' '}
                  {detailArtifact.questions.length === 1 ? 'Frage' : 'Fragen'} ·{' '}
                  {detailQuizAttempts.length}{' '}
                  {detailQuizAttempts.length === 1 ? 'Versuch' : 'Versuche'}
                  {detailBest ? ` · Bestwert ${artifactAttemptPercent(detailBest)} %` : ''}
                </p>
                <div className="learn-library-detail__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => startQuiz(detailArtifact, 'same')}
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    Nochmal üben
                  </button>
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={() => startQuiz(detailArtifact, 'shuffle')}
                  >
                    <Shuffle size={16} aria-hidden="true" />
                    Gemischt üben
                  </button>
                  <button
                    type="button"
                    className="btn btn--soft"
                    disabled={!detailWrong.length}
                    onClick={() => startQuiz(detailArtifact, 'wrong')}
                  >
                    Nur falsche ({detailWrong.length})
                  </button>
                  {shareSupported(detailArtifact.kind) ? (
                    <button type="button" className="btn btn--soft" onClick={() => openShare(detailArtifact)}>
                      <Share2 size={16} aria-hidden="true" />
                      Teilen
                    </button>
                  ) : null}
                </div>
                <p className="learn-quiet">
                  Wiederholungen laufen ohne KI-Aufruf. Freie Antworten vergleichst du selbst mit der
                  Musterantwort.
                </p>
                <section aria-label="Ergebnisverlauf">
                  <h4 className="learn-mini-title">Ergebnisverlauf</h4>
                  {detailQuizAttempts.length ? (
                    <ul className="learn-result-list">
                      {detailQuizAttempts.slice(0, 8).map((attempt) => {
                        const summary = IS_PUBLIC_APP ? evaluateQuizSummary(attempt) : null;
                        return (
                          <li key={attempt.id}>
                            <div className="learn-result-list__main">
                              <strong>{dateLabel(attempt.completedAt)}</strong>
                              <span className="learn-quiet">
                                {attempt.questions.length} Fragen
                                {attempt.libraryId === detailBest?.id ? ' · Bestwert' : ''}
                              </span>
                            </div>
                            <span className="learn-result-list__score">
                              {artifactAttemptPercent(attempt)} %
                              {summary
                                ? ` · ${summary.grade ? `Note ${summary.grade}` : 'keine Note'} · ${summary.hitRate} % Trefferquote`
                                : ''}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="learn-quiet">Noch nicht gespielt.</p>
                  )}
                </section>
              </>
            ) : null}

            {detailArtifact.kind === 'mock' ? (
              <>
                <p className="learn-quiet">
                  {detailArtifact.tasks.length}{' '}
                  {detailArtifact.tasks.length === 1 ? 'Aufgabe' : 'Aufgaben'} ·{' '}
                  {detailMockAttempts.length}{' '}
                  {detailMockAttempts.length === 1 ? 'Auswertung' : 'Auswertungen'}
                </p>
                <ol className="learn-mock-overview">
                  {detailArtifact.tasks.map((task, index) => (
                    <li key={task.id || index}>
                      <span className="learn-pill">{task.topic}</span>
                      <span className="learn-mock-overview__text">
                        {textPreview(task.prompt, 160)}
                      </span>
                      <span className="learn-pill">{task.points} Pkt.</span>
                    </li>
                  ))}
                </ol>
                <div className="learn-library-detail__actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => startMock(detailArtifact)}
                  >
                    <BookOpenCheck size={16} aria-hidden="true" />
                    Erneut durchgehen (ohne KI)
                  </button>
                </div>
                <section aria-label="Auswertungen">
                  <h4 className="learn-mini-title">Auswertungen</h4>
                  {detailMockAttempts.length ? (
                    <ul className="learn-result-list learn-result-list--stack">
                      {detailMockAttempts.slice(0, 8).map((attempt) => {
                        if (!IS_PUBLIC_APP) {
                          return (
                            <li key={attempt.id}>
                              <div className="learn-result-list__main">
                                <strong>{dateLabel(attempt.completedAt)}</strong>
                                <span className="learn-quiet">
                                  {attempt.tasks.length} Aufgaben
                                </span>
                              </div>
                              <span className="learn-result-list__score">
                                {artifactAttemptPercent(attempt)} %
                              </span>
                            </li>
                          );
                        }
                        const summary = evaluateAttemptSummary(attempt, 'mock');
                        return (
                          <li key={attempt.id} className="grade-attempt-item">
                            <details className="grade-attempt-details">
                              <summary>
                                <div className="learn-result-list__main">
                                  <strong>{dateLabel(attempt.completedAt)}</strong>
                                  <span className="learn-quiet">
                                    {attempt.tasks.length} Aufgaben ·{' '}
                                    {formatPointNumber(summary.earnedPoints)} von{' '}
                                    {formatPointNumber(summary.totalPoints)} P. · {summary.percent} %
                                  </span>
                                </div>
                                <span
                                  className={`grade-history-list__grade${summary.grade ? '' : ' is-empty'}`}
                                >
                                  {summary.grade ? `Note ${summary.grade}` : 'Keine Note'}
                                </span>
                              </summary>
                              <div className="grade-attempt-details__body">
                                {attempt.tasks.map((task, index) => (
                                  <TaskGradeCard
                                    key={task.id || index}
                                    task={task}
                                    number={index + 1}
                                    replay
                                  />
                                ))}
                              </div>
                            </details>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="learn-quiet">Noch nicht ausgewertet.</p>
                  )}
                </section>
              </>
            ) : null}

            <div className="modal__actions learn-library-detail__foot">
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => openRename(detailArtifact)}
              >
                <Pencil size={16} aria-hidden="true" />
                Umbenennen
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => deleteArtifact(detailArtifact)}
              >
                <Trash2 size={16} aria-hidden="true" />
                Löschen
              </button>
              <button type="button" className="btn btn--primary" onClick={() => setDetailId('')}>
                Schließen
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {renameArtifact ? (
        <Modal
          title="Umbenennen"
          subtitle={kindLabel(renameArtifact.kind)}
          onClose={() => setRenameId('')}
          size="sm"
        >
          <form className="form-stack" onSubmit={submitRename}>
            <div className="field">
              <label htmlFor="learn-library-rename">Neuer Titel</label>
              <input
                id="learn-library-rename"
                type="text"
                value={renameTitle}
                onChange={(event) => {
                  setRenameTitle(event.target.value);
                  setRenameError('');
                }}
                maxLength={100}
                autoComplete="off"
                data-autofocus
              />
            </div>
            {renameError ? (
              <p className="form-error" role="alert">
                {renameError}
              </p>
            ) : null}
            <div className="modal__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setRenameId('')}>
                Abbrechen
              </button>
              <button type="submit" className="btn btn--primary">
                Speichern
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {shareState ? (
        <Modal
          title="Teilen"
          subtitle={shareState.artifact.title}
          onClose={() => setShareState(null)}
          size="lg"
        >
          <div className="form-stack learn-share-dialog">
            <p className="learn-quiet">
              Code oder Link weitergeben. Der Inhalt reist mit, es wird nichts neu erzeugt und kein
              KI-Aufruf ausgelöst.
            </p>
            <div className="field">
              <label htmlFor="learn-share-code">Code</label>
              <textarea
                id="learn-share-code"
                rows={3}
                readOnly
                value={shareState.code}
                onFocus={(event) => event.target.select()}
                spellCheck={false}
              />
            </div>
            <div className="field">
              <label htmlFor="learn-share-link">Link</label>
              <input
                id="learn-share-link"
                type="text"
                readOnly
                value={shareState.link}
                onFocus={(event) => event.target.select()}
              />
            </div>
            <p className="learn-quiet">
              {shareState.chars.toLocaleString('de-DE')} Zeichen · Geteilt werden nur Quizze und
              Kartensets; Fotos und PDFs bleiben auf dem Gerät.
            </p>
            <div className="modal__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setShareState(null)}>
                Schließen
              </button>
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => copyText(shareState.code, 'code')}
              >
                {copied === 'code' ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                {copied === 'code' ? 'Code kopiert' : 'Code kopieren'}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => copyText(shareState.link, 'link')}
              >
                {copied === 'link' ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <Link2 size={16} aria-hidden="true" />
                )}
                {copied === 'link' ? 'Link kopiert' : 'Link kopieren'}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {importOpen ? (
        <ShareImportModal
          learning={learning}
          mutate={mutate}
          onImported={(artifact) => {
            setImportOpen(false);
            setDetailId(artifact.id);
            setFeedback('Geteiltes Material übernommen.');
          }}
          onClose={() => setImportOpen(false)}
        />
      ) : null}

      {cleanupOpen ? (
        <Modal
          title="Aufräumen"
          subtitle="Alte gespeicherte Sachen mit Vorschau entfernen"
          onClose={() => setCleanupOpen(false)}
          size="lg"
        >
          <div className="form-stack">
            <div className="field">
              <label htmlFor="learn-cleanup-days">Alter</label>
              <select
                id="learn-cleanup-days"
                value={cleanupDays}
                onChange={(event) => setCleanupDays(Number(event.target.value))}
              >
                <option value={7}>älter als 7 Tage</option>
                <option value={30}>älter als 30 Tage</option>
                <option value={60}>älter als 60 Tage</option>
                <option value={90}>älter als 90 Tage</option>
                <option value={180}>älter als 180 Tage</option>
              </select>
            </div>
            <p className="learn-quiet">
              Entfernt werden nur die unten aufgeführten gespeicherten Sachen samt ihrem Verlauf.
              Quellmaterialien und Fächer bleiben unverändert.
            </p>
            {cleanup.count ? (
              <>
                <ul className="learn-result-list learn-result-list--stack">
                  {cleanup.items.slice(0, 20).map((artifact) => (
                    <li key={artifact.id}>
                      <div className="learn-result-list__main">
                        <strong>{artifact.title}</strong>
                        <span className="learn-quiet">
                          {kindLabel(artifact.kind)} · {dateLabel(artifact.createdAt)}
                        </span>
                      </div>
                      <span className="learn-result-list__score">
                        {formatFileSize(artifactByteSize(artifact))}
                      </span>
                    </li>
                  ))}
                </ul>
                {cleanup.count > 20 ? (
                  <p className="learn-quiet">… und {cleanup.count - 20} weitere alte Sachen.</p>
                ) : null}
                <p className="learn-library-cleanup-sum">
                  <strong>
                    {cleanup.count} {cleanup.count === 1 ? 'Sache' : 'Sachen'} ·{' '}
                    {formatFileSize(cleanup.bytes)} werden frei.
                  </strong>
                </p>
              </>
            ) : (
              <div className="learn-hint" role="note">
                <Info size={17} aria-hidden="true" />
                <div>
                  <p>Keine gespeicherten Sachen älter als {cleanup.days} Tage gefunden.</p>
                </div>
              </div>
            )}
            <div className="modal__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setCleanupOpen(false)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn btn--primary"
                disabled={!cleanup.count}
                onClick={runCleanup}
              >
                <Trash2 size={16} aria-hidden="true" />
                Alte Sachen entfernen ({cleanup.count})
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {practiceCards ? (
        <PracticeSession
          cards={practiceCards}
          today={today}
          onRate={rateCard}
          onClose={() => setPracticeCards(null)}
        />
      ) : null}

      {quizSession ? (
        <QuizSession
          key={`${quizSession.libraryId}-${quizSession.mode}-${quizSession.startedAt}`}
          session={quizSession}
          onComplete={completeQuiz}
          gradeHistory={learning.gradeHistory || []}
          onClose={() => setQuizSession(null)}
        />
      ) : null}

      {mockSession ? (
        <MockSession
          key={`${mockSession.libraryId}-${mockSession.startedAt}`}
          session={mockSession}
          replay
          previousAttempt={mockSession.previousAttempt}
          requestConfirm={requestConfirm}
          learning={learning}
          onComplete={() => {}}
          onClose={() => setMockSession(null)}
        />
      ) : null}
    </div>
  );
}

function kindLabel(kind) {
  if (kind === 'note') return 'Lernzettel';
  if (kind === 'cards') return 'Kartenset';
  if (kind === 'quiz') return 'Quiz';
  if (kind === 'mock') return 'Probeklausur';
  return 'Material';
}

