import { useState } from 'react';
import {
  CalendarDays,
  CloudCog,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatWeekdayDate } from '../../lib/dates.js';
import {
  DEFAULT_SUBJECT_ICON,
  EXAM_TYPES,
  examCountdown,
  examDisplayTitle,
  examTypeLabel,
  getAllExams,
  learnId,
  normalizeLearning,
  nowIso,
  sortExamsByDate,
} from '../../lib/learning.js';
import { defaultExamTitle } from '../../lib/photoImport.js';
import { normalizeSubjectName } from '../../lib/setup.js';
import { rebuildPlanData } from '../../lib/study.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import { cleanAndNotify } from '../../lib/cleanInput.js';

const PHOTO_SUBJECT_COLORS = ['blue', 'violet', 'sky', 'teal', 'amber', 'indigo'];

function ExamModal({ exam, subjects, today, onSave, onClose, renderPhotoExam }) {
  const [title, setTitle] = useState(exam?.title || '');
  const [subjectId, setSubjectId] = useState(exam?.subjectId || subjects[0]?.id || '');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [date, setDate] = useState(exam?.date || '');
  const [type, setType] = useState(exam?.type || 'klassenarbeit');
  const [note, setNote] = useState(exam?.note || '');
  const [error, setError] = useState('');
  const [photoNote, setPhotoNote] = useState('');

  const handlePhotoApply = (items) => {
    const item = Array.isArray(items) ? items[0] : items;
    if (!item) return;
    const cleanSubject = normalizeSubjectName(item.subject);
    const match = subjects.find(
      (subject) => subject.name.trim().toLowerCase() === cleanSubject.toLowerCase(),
    );
    setTitle(defaultExamTitle({ ...item, subject: cleanSubject }));
    setSubjectId(match ? match.id : cleanSubject ? '__new__' : '');
    setNewSubjectName(match || !cleanSubject ? '' : cleanSubject);
    setDate(item.date || '');
    setType(EXAM_TYPES.some((entry) => entry.id === item.type) ? item.type : 'klassenarbeit');
    setNote(item.note || '');
    setError('');
    setPhotoNote(
      `Aus Foto übernommen${cleanSubject ? `: ${cleanSubject}` : ''}. Bitte prüfe die Angaben und speichere die Arbeit.`,
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanTitle = IS_PUBLIC_APP
      ? cleanAndNotify(title, { singleLine: true, maxLength: 100 })
      : title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für die Arbeit ein.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Bitte wähle ein Datum für die Arbeit.');
      return;
    }
    onSave({
      id: exam?.id || null,
      title: cleanTitle,
      subjectId,
      newSubjectName:
        subjectId === '__new__'
          ? IS_PUBLIC_APP
            ? cleanAndNotify(newSubjectName, { singleLine: true, maxLength: 40 })
            : newSubjectName
          : '',
      date,
      type,
      note: IS_PUBLIC_APP ? cleanAndNotify(note).trim() : note.trim(),
    });
  };

  return (
    <Modal
      title={exam ? 'Arbeit bearbeiten' : 'Neue Arbeit'}
      subtitle="Klassenarbeit, Test, mündliche Prüfung oder Präsentation mit Datum und Fach."
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        {IS_PUBLIC_APP && renderPhotoExam ? (
          <div className="photo-import-block">
            {renderPhotoExam({
              onApply: handlePhotoApply,
              pickOne: true,
              subjects,
              today,
              applyHint:
                'Der gewählte Termin wird in das Formular übernommen. Gespeichert wird erst mit „Arbeit anlegen“ oder „Speichern“.',
            })}
            {photoNote ? (
              <p className="learn-extract-note" role="status">
                {photoNote}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="learn-exam-title">Titel</label>
          <input
            id="learn-exam-title"
            type="text"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setError('');
            }}
            placeholder="z. B. Klassenarbeit: Ableitungen"
            maxLength={100}
            required
            autoComplete="off"
            data-autofocus
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="learn-exam-subject">Fach</label>
            <select
              id="learn-exam-subject"
              value={subjectId}
              onChange={(event) => {
                const value = event.target.value;
                setSubjectId(value);
                if (value !== '__new__') setNewSubjectName('');
                setError('');
              }}
            >
              <option value="">Ohne Fach</option>
              {newSubjectName ? (
                <option value="__new__">Neu anlegen: {newSubjectName}</option>
              ) : null}
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
            {subjectId === '__new__' && newSubjectName ? (
              <p className="field__hint">
                „{newSubjectName}“ wird beim Speichern als neues Fach angelegt.
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="learn-exam-date">Datum</label>
            <input
              id="learn-exam-date"
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setError('');
              }}
              required
            />
          </div>
        </div>

        <fieldset className="learn-picker">
          <legend>Art</legend>
          <div className="learn-type-options">
            {EXAM_TYPES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`learn-choice${type === entry.id ? ' is-active' : ''}`}
                aria-pressed={type === entry.id}
                onClick={() => setType(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="learn-exam-note">Notiz (optional)</label>
          <textarea
            id="learn-exam-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Themen, Kapitel, Raum oder offene Fragen"
            maxLength={600}
          />
        </div>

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
            {exam ? 'Speichern' : 'Arbeit anlegen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ExamCard({ exam, subject, learning, today, onAssign, onEdit, onDelete, past }) {
  const countdown = examCountdown(exam.date, today);
  const color = subject?.color || 'blue';
  return (
    <article
      className={`learn-exam glass tone-${color}${past ? ' is-past' : ''}${exam.imported ? ' is-imported' : ''}`}
    >
      <div className="learn-exam__head">
        <div className="learn-exam__tags">
          <SubjectBadge subject={subject} />
          {exam.imported ? (
            <span className="learn-pill tone-sky">
              <CloudCog size={12} aria-hidden="true" />
              WebUntis
            </span>
          ) : null}
          <span className="learn-pill">{examTypeLabel(exam.type)}</span>
          {past ? <span className="learn-pill">Vorbei</span> : null}
        </div>
        {!exam.imported ? (
          <div className="learn-exam__actions">
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => onEdit(exam)}
              aria-label={`Arbeit „${examDisplayTitle(exam)}“ bearbeiten`}
              title="Arbeit bearbeiten"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--quiet"
              onClick={() => onDelete(exam)}
              aria-label={`Arbeit „${examDisplayTitle(exam)}“ löschen`}
              title="Arbeit löschen"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ) : null}
      </div>

      <h3 className="learn-exam__title">{examDisplayTitle(exam)}</h3>

      <p className="learn-exam__date">
        <CalendarDays size={15} aria-hidden="true" />
        <span>{formatWeekdayDate(exam.date)}</span>
        <span
          className={`learn-countdown-badge${countdown.urgent ? ' is-urgent' : ''}${
            countdown.near && !countdown.urgent ? ' is-near' : ''
          }`}
        >
          {countdown.long}
        </span>
      </p>

      {exam.note ? <p className="learn-exam__note">{exam.note}</p> : null}

      <div className="learn-exam__foot">
        <label className="learn-inline-field" htmlFor={`learn-exam-subject-${exam.id}`}>
          <span>{exam.imported ? 'Fach zuordnen' : 'Fach'}</span>
          <select
            id={`learn-exam-subject-${exam.id}`}
            value={exam.subjectId || ''}
            onChange={(event) => onAssign(exam, event.target.value)}
          >
            <option value="">Ohne Fach</option>
            {learning.subjects.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
        {exam.imported ? (
          <span className="learn-exam__assign-note">
            {exam.subjectAuto
              ? 'automatisch erkannt'
              : exam.subjectId
                ? 'manuell zugeordnet'
                : 'noch nicht zugeordnet'}
          </span>
        ) : null}
      </div>
    </article>
  );
}

export default function LearnExams({
  state,
  learning,
  mutate,
  today,
  requestConfirm,
  onNavigate,
  renderPhotoExam,
}) {
  const [modal, setModal] = useState(null);

  const exams = getAllExams(state);
  const upcoming = sortExamsByDate(exams.filter((exam) => exam.date >= today));
  const past = sortExamsByDate(exams.filter((exam) => exam.date < today)).reverse();
  const subjectFor = (exam) => learning.subjects.find((subject) => subject.id === exam.subjectId) || null;

  const saveExam = (input) => {
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      let subjects = current.subjects;
      let resolvedSubjectId = input.subjectId || '';
      // A subject read from a photo can be created in one step (public shortcut).
      if (input.newSubjectName) {
        const name = normalizeSubjectName(input.newSubjectName);
        if (name) {
          const existing = subjects.find(
            (subject) => subject.name.trim().toLowerCase() === name.toLowerCase(),
          );
          if (existing) {
            resolvedSubjectId = existing.id;
          } else {
            const record = {
              id: learnId('subject'),
              name,
              color: PHOTO_SUBJECT_COLORS[subjects.length % PHOTO_SUBJECT_COLORS.length],
              icon: DEFAULT_SUBJECT_ICON,
              createdAt: now,
              updatedAt: now,
            };
            subjects = [...subjects, record];
            resolvedSubjectId = record.id;
          }
        } else {
          resolvedSubjectId = '';
        }
      } else if (resolvedSubjectId === '__new__') {
        resolvedSubjectId = '';
      }
      if (input.id) {
        const previousExam = current.exams.find((exam) => exam.id === input.id) || null;
        const nextLearning = {
          ...current,
          subjects,
          exams: current.exams.map((exam) =>
            exam.id === input.id
              ? {
                  ...exam,
                  title: input.title,
                  subjectId: resolvedSubjectId,
                  date: input.date,
                  type: input.type,
                  note: input.note || '',
                  updatedAt: now,
                }
              : exam,
          ),
        };
        const plan = current.plans.find((entry) => entry.examId === input.id);
        if (plan && previousExam && previousExam.date !== input.date) {
          const rebuilt = rebuildPlanData({
            learning: nextLearning,
            tasks: previous.tasks,
            plan: { ...plan, examDate: input.date },
            today,
          });
          return { learning: rebuilt.learning, tasks: rebuilt.tasks };
        }
        return { learning: nextLearning };
      }
      const record = {
        id: learnId('exam'),
        title: input.title,
        subjectId: resolvedSubjectId,
        date: input.date,
        type: input.type,
        note: input.note || '',
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      };
      return { learning: { ...current, subjects, exams: [...current.exams, record] } };
    });
    setModal(null);
  };

  const assignSubject = (exam, subjectId) => {
    const value = subjectId || '';
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      if (exam.imported) {
        return {
          learning: {
            ...current,
            examSubjects: { ...current.examSubjects, [exam.refId]: value },
          },
        };
      }
      return {
        learning: {
          ...current,
          exams: current.exams.map((entry) =>
            entry.id === exam.id ? { ...entry, subjectId: value, updatedAt: now } : entry,
          ),
        },
      };
    });
  };

  const deleteExam = (examId) => {
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const planIds = new Set(
        current.plans.filter((plan) => plan.examId === examId).map((plan) => plan.id),
      );
      return {
        learning: {
          ...current,
          exams: current.exams.filter((exam) => exam.id !== examId),
          plans: current.plans.filter((plan) => plan.examId !== examId),
          materials: current.materials.map((material) =>
            material.examId === examId ? { ...material, examId: null, updatedAt: now } : material,
          ),
          notes: current.notes.map((note) =>
            note.examId === examId ? { ...note, examId: null, updatedAt: now } : note,
          ),
          cards: current.cards.map((card) =>
            card.examId === examId ? { ...card, examId: null, updatedAt: now } : card,
          ),
          missedQuestions: current.missedQuestions.map((item) =>
            item.examId === examId ? { ...item, examId: null, updatedAt: now } : item,
          ),
        },
        tasks:
          planIds.size > 0
            ? (previous.tasks || []).filter((task) => !(task.planId && planIds.has(task.planId)))
            : previous.tasks,
      };
    });
  };

  const requestDelete = (exam) => {
    requestConfirm({
      title: 'Arbeit löschen?',
      message: `„${examDisplayTitle(exam)}“ wird gelöscht. Materialien, Lernzettel und Karteikarten zu dieser Arbeit bleiben erhalten und hängen weiter am Fach. Ein zugehöriger Lernplan und seine Aufgaben werden entfernt.`,
      confirmLabel: 'Arbeit löschen',
      onConfirm: () => deleteExam(exam.id),
    });
  };

  const lead = exams.length
    ? `${upcoming.length} ${upcoming.length === 1 ? 'kommende Arbeit' : 'kommende Arbeiten'}${
        upcoming[0] ? ` · nächste: ${examDisplayTitle(upcoming[0])} (${examCountdown(upcoming[0].date, today).long})` : ''
      }`
    : 'Noch keine Arbeiten eingetragen.';

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <button type="button" className="btn btn--primary" onClick={() => setModal({ exam: null })}>
          <Plus size={18} aria-hidden="true" />
          Neue Arbeit
        </button>
      </div>

      {exams.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={CalendarDays}
            tone="blue"
            title="Noch keine Arbeiten"
            text={
              IS_PUBLIC_APP
                ? 'Trage Klassenarbeiten, Tests, mündliche Prüfungen und Präsentationen mit Datum ein. Du kannst beliebig viele Termine anlegen.'
                : 'Trage Klassenarbeiten, Tests, mündliche Prüfungen und Präsentationen mit Datum ein. Prüfungen aus WebUntis erscheinen automatisch, sobald du WebUntis verbunden hast.'
            }
          >
            <div className="learn-empty-actions">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => setModal({ exam: null })}
              >
                <Plus size={16} aria-hidden="true" />
                Erste Arbeit anlegen
              </button>
              {onNavigate && !IS_PUBLIC_APP ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => onNavigate('sources')}
                >
                  <CloudCog size={16} aria-hidden="true" />
                  WebUntis verbinden
                </button>
              ) : null}
            </div>
          </EmptyState>
        </div>
      ) : (
        <>
          {upcoming.length > 0 ? (
            <div className="learn-exams-grid">
              {upcoming.map((exam) => (
                <ExamCard
                  key={exam.id}
                  exam={exam}
                  subject={subjectFor(exam)}
                  learning={learning}
                  today={today}
                  onAssign={assignSubject}
                  onEdit={(item) => setModal({ exam: item })}
                  onDelete={requestDelete}
                />
              ))}
            </div>
          ) : (
            <div className="glass panel-pad">
              <p className="learn-quiet">
                Keine kommende Arbeit eingetragen. Vergangene Arbeiten stehen unten.
              </p>
            </div>
          )}

          {past.length > 0 ? (
            <section className="learn-exams-past" aria-label="Vergangene Arbeiten">
              <h3 className="learn-section-title">Vorbei</h3>
              <div className="learn-exams-grid">
                {past.map((exam) => (
                  <ExamCard
                    key={exam.id}
                    exam={exam}
                    subject={subjectFor(exam)}
                    learning={learning}
                    today={today}
                    onAssign={assignSubject}
                    onEdit={(item) => setModal({ exam: item })}
                    onDelete={requestDelete}
                    past
                  />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      {modal ? (
        <ExamModal
          key={modal.exam?.id || 'new'}
          exam={modal.exam}
          subjects={learning.subjects}
          today={today}
          onSave={saveExam}
          onClose={() => setModal(null)}
          renderPhotoExam={renderPhotoExam}
        />
      ) : null}
    </div>
  );
}
