import { useId, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Camera,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { GradeDelta, GradeRing } from '../../src/components/learn/GradeUi.jsx';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';
import {
  TOPIC_STATUS_LABELS,
  TOPIC_TITLE_MAX,
  addTopicsToSubject,
  cycleTopicStatusInLearning,
  deleteTopicFromLearning,
  getSubjectTopics,
  moveTopicInLearning,
  nextTopicStatus,
  renameTopicInLearning,
  topicProgressForSubject,
  topicProgressOverall,
} from './topicList.js';
import { buildTopicWeekPlan } from './topicWeek.js';
import { buildTopicTrend } from './topicHistory.js';
import TopicImportModal from './TopicImportModal.jsx';

const STATUS_CLASS = { safe: 'is-safe', unsure: 'is-unsure', cannot: 'is-cannot' };

function nowIso() {
  return new Date().toISOString();
}

function statusActionText(status) {
  const current = TOPIC_STATUS_LABELS[status] || TOPIC_STATUS_LABELS.unsure;
  const next = TOPIC_STATUS_LABELS[nextTopicStatus(status)] || TOPIC_STATUS_LABELS.unsure;
  return `Stand: ${current}. Tippen ändert auf ${next}.`;
}

function TopicTrendBadge({ trend }) {
  if (!trend) return null;
  if (!trend.ready) {
    return (
      <div
        className="topic-trend"
        role="status"
        data-topic-trend="insufficient"
        data-topic-trend-label={trend.label || 'Noch zu wenig Daten'}
      >
        <GradeDelta
          compact
          neutralLabel={trend.label || 'Noch zu wenig Daten'}
          neutralDetail={trend.detail || 'Zwei Wochen nötig.'}
        />
      </div>
    );
  }
  return (
    <div
      className="topic-trend"
      data-topic-trend={trend.direction}
      data-topic-delta={trend.delta}
    >
      <GradeDelta
        compact
        comparison={{
          direction: trend.direction,
          deltaPercent: trend.delta,
          label: trend.label,
          detail: trend.detail,
        }}
      />
    </div>
  );
}

/** Overall safe share with the existing grade ring style. */
export function TopicOverview({ learning, today }) {
  const subjects = Array.isArray(learning?.subjects) ? learning.subjects : [];
  if (!subjects.length) return null;
  const progress = topicProgressOverall(learning);
  const trend = buildTopicTrend(learning, today);
  const firstSubject = subjects[0];
  const focusFirstInput = () => {
    const input = document.getElementById(`topic-input-${firstSubject?.id || ''}`);
    if (input) {
      input.focus();
      if (typeof input.scrollIntoView === 'function') {
        input.scrollIntoView({ block: 'center' });
      }
    }
  };
  return (
    <details className="dc-fold dc-topic-overview glass" name="dc-learn-panel" data-topic-overview-details>
      <summary>
        <span className="dc-fold__title">
          <CalendarDays size={16} aria-hidden="true" />
          <strong>Stoffliste insgesamt</strong>
        </span>
        <span className="dc-fold__meta">
          {progress.hasTopics
            ? `${progress.safe} von ${progress.total} sicher · ${progress.percent} % (gerundet)`
            : 'Noch keine Themen · Stand eintragen'}
        </span>
        <ArrowDown className="dc-fold__chevron" size={16} aria-hidden="true" />
      </summary>
    <section className="glass topic-overview" aria-labelledby="topic-overview-title" data-topic-overview>
      <div className="topic-overview__ring" data-topic-overview-ring>
        <GradeRing
          percent={progress.percent}
          title={progress.hasTopics ? `${progress.safe}/${progress.total}` : 'Noch leer'}
          label="sicher"
          animate={false}
          ariaLabel={`Stoffliste insgesamt: ${progress.percent} Prozent (gerundet) sicher`}
        />
        <TopicTrendBadge trend={trend.overall} />
      </div>
      <div className="topic-overview__copy">
        <span className="pill">
          <CalendarDays size={13} aria-hidden="true" />
          Stoffliste
        </span>
        <h2 id="topic-overview-title">So sicher bist du insgesamt</h2>
        {progress.hasTopics ? (
          <p>
            {progress.safe} von {progress.total} {progress.total === 1 ? 'Thema' : 'Themen'} sicher
            {progress.unsure ? ` · ${progress.unsure} unsicher` : ''}
            {progress.cannot ? ` · ${progress.cannot} noch nicht gekonnt` : ''}.
          </p>
        ) : (
          <>
            <p>
              Noch keine Themen in deinen Stofflisten. Trage unter einem Fach deine Themen ein –
              dann siehst du hier deinen sicheren Anteil.
            </p>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={focusFirstInput}
              data-topic-overview-action="add"
            >
              <Plus size={15} aria-hidden="true" />
              Erstes Thema eintragen
            </button>
          </>
        )}
      </div>
    </section>
    </details>
  );
}

export default function SubjectTopics({
  subject,
  learning,
  mutate,
  today,
  requestConfirm,
  ai = null,
  onAiState,
  quota = null,
  onRunAiAction,
  onNavigate,
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [single, setSingle] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulk, setBulk] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editError, setEditError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const subjectId = subject?.id || '';
  const topics = getSubjectTopics(learning, subjectId);
  const progress = topicProgressForSubject(learning, subjectId);
  const trend = buildTopicTrend(learning, today);
  const subjectTrend = trend.bySubject[subjectId];
  const week = buildTopicWeekPlan(learning, subjectId, today);
  const singleId = `topic-input-${subjectId}`;
  const bulkId = `topic-bulk-${uid}`;
  const listTitleId = `topic-list-title-${uid}`;
  const weekTitleId = `topic-week-title-${uid}`;

  const announce = (kind, text) => setFeedback(text ? { kind, text } : null);

  const applyLearning = (nextLearning) => {
    if (typeof mutate === 'function') mutate(() => ({ learning: nextLearning }));
  };

  const focusAfterRender = (id) => {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return;
    window.requestAnimationFrame(() => {
      const node = document.getElementById(id);
      if (!node) return;
      node.focus();
      if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' });
    });
  };

  const submitSingle = (event) => {
    event.preventDefault();
    const cleanSingle = cleanAndNotify(single, {
      singleLine: true,
      maxLength: TOPIC_TITLE_MAX,
    }).trim();
    const result = addTopicsToSubject(learning, subjectId, cleanSingle, { now: nowIso() });
    if (result.error) {
      announce('error', result.error);
      return;
    }
    applyLearning(result.learning);
    setSingle('');
    announce(
      'status',
      `${result.added.length === 1 ? 'Thema' : 'Themen'} hinzugefügt${
        result.duplicates ? `, ${result.duplicates} schon vorhanden` : ''
      }.`,
    );
  };

  const submitBulk = (event) => {
    event.preventDefault();
    const cleanBulk = cleanAndNotify(bulk).trim();
    const result = addTopicsToSubject(learning, subjectId, cleanBulk, { now: nowIso() });
    if (result.error) {
      announce('error', result.error);
      return;
    }
    applyLearning(result.learning);
    setBulk('');
    setBulkOpen(false);
    announce(
      'status',
      `${result.added.length} ${result.added.length === 1 ? 'Thema' : 'Themen'} hinzugefügt${
        result.duplicates ? `, ${result.duplicates} schon vorhanden` : ''
      }.`,
    );
  };

  const toggleStatus = (topic) => {
    const result = cycleTopicStatusInLearning(learning, topic.id, { now: nowIso() });
    if (result.error) {
      announce('error', result.error);
      return;
    }
    applyLearning(result.learning);
    announce(
      'status',
      `„${topic.title}“: ${TOPIC_STATUS_LABELS[result.topic.status]}.`,
    );
  };

  const startEdit = (topic) => {
    setEditingId(topic.id);
    setEditTitle(topic.title);
    setEditError('');
    announce('', '');
  };

  const cancelEdit = (restoreFocus = true) => {
    const id = editingId;
    setEditingId('');
    setEditTitle('');
    setEditError('');
    if (restoreFocus && id) focusAfterRender(`topic-status-${id}`);
  };

  const saveEdit = (event) => {
    event.preventDefault();
    const id = editingId;
    const cleanEditTitle = cleanAndNotify(editTitle, { singleLine: true, maxLength: TOPIC_TITLE_MAX }).trim();
    const result = renameTopicInLearning(learning, id, cleanEditTitle, { now: nowIso() });
    if (result.error) {
      setEditError(result.error);
      return;
    }
    applyLearning(result.learning);
    setEditingId('');
    setEditTitle('');
    setEditError('');
    announce('status', 'Thema umbenannt.');
    focusAfterRender(`topic-status-${id}`);
  };

  const moveTopic = (topic, direction) => {
    const result = moveTopicInLearning(learning, topic.id, direction);
    if (result.error) {
      announce('error', result.error);
      return;
    }
    if (!result.moved) return;
    applyLearning(result.learning);
    announce('status', `„${topic.title}“ verschoben.`);
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        document.getElementById(`topic-row-${topic.id}`)?.focus();
      });
    }
  };

  const deleteNow = (topic) => {
    const result = deleteTopicFromLearning(learning, topic.id);
    if (result.error) {
      announce('error', result.error);
      return;
    }
    applyLearning(result.learning);
    if (editingId === topic.id) cancelEdit(false);
    announce('status', `„${topic.title}“ gelöscht.`);
    const index = topics.findIndex((entry) => entry.id === topic.id);
    const remaining = getSubjectTopics(result.learning, subjectId);
    const next = remaining[Math.min(index, remaining.length - 1)];
    focusAfterRender(next ? `topic-status-${next.id}` : singleId);
  };

  const requestDelete = (topic) => {
    if (typeof requestConfirm === 'function') {
      requestConfirm({
        title: 'Thema löschen?',
        message: `„${topic.title}“ wird aus der Stoffliste gelöscht.`,
        confirmLabel: 'Thema löschen',
        onConfirm: () => deleteNow(topic),
      });
      return;
    }
    deleteNow(topic);
  };

  const handleImported = (result) => {
    if (!result) return;
    if (result.error) {
      announce('error', result.error);
      return;
    }
    if (result.added?.length) {
      announce(
        'status',
        `${result.added.length} ${result.added.length === 1 ? 'Thema' : 'Themen'} aus dem Vorschlag hinzugefügt${
          result.duplicates ? `, ${result.duplicates} schon vorhanden` : ''
        }.`,
      );
    }
  };

  return (
    <details
      className="dc-fold dc-subject-topics"
      name="dc-learn-panel"
      data-subject-topics={subjectId}
    >
      <summary>
        <span className="dc-fold__title">
          <CalendarDays size={16} aria-hidden="true" />
          <strong>Themen</strong>
        </span>
        <span className="dc-fold__meta">
          {progress.hasTopics
            ? `${progress.safe}/${progress.total} sicher · ${topics.length} Themen`
            : 'Noch keine Themen'}
        </span>
        <ArrowDown className="dc-fold__chevron" size={16} aria-hidden="true" />
      </summary>
    <section className="topic-list" aria-labelledby={listTitleId} data-topic-list={subjectId}>
      <div className="topic-list__head">
        <div className="topic-list__copy">
          <h4 id={listTitleId}>Stoffliste</h4>
          <p className="topic-list__lead">
            {progress.hasTopics
              ? `${progress.safe} von ${progress.total} sicher (Prozent gerundet) · Tippe auf den Stand, um ihn zu ändern.`
              : `Noch keine Themen für ${subject?.name || 'dieses Fach'}.`}
          </p>
        </div>
        <div className="topic-list__ring">
          <GradeRing
            percent={progress.percent}
            title={progress.hasTopics ? `${progress.safe}/${progress.total}` : 'Noch leer'}
            label="sicher"
            animate={false}
            ariaLabel={`${subject?.name || 'Fach'}: ${progress.percent} Prozent (gerundet) sicher`}
          />
          <TopicTrendBadge trend={subjectTrend} />
        </div>
      </div>

      <button
        type="button"
        className="btn btn--soft btn--sm topic-import-open"
        onClick={() => setImportOpen(true)}
        data-topic-import-open
      >
        <Camera size={15} aria-hidden="true" />
        Themen aus Foto oder Text holen
      </button>

      <form className="topic-add" onSubmit={submitSingle} noValidate data-topic-form="single">
        <label className="topic-add__label" htmlFor={singleId}>
          Neues Thema
        </label>
        <div className="topic-add__row">
          <input
            id={singleId}
            type="text"
            value={single}
            maxLength={TOPIC_TITLE_MAX}
            onChange={(event) => {
              setSingle(event.target.value);
              if (feedback?.kind === 'error') announce('', '');
            }}
            placeholder="z. B. Lineare Funktionen"
            aria-label={`Neues Thema für ${subject?.name || 'das Fach'}`}
            autoComplete="off"
          />
          <button type="submit" className="btn btn--primary btn--sm">
            <Plus size={15} aria-hidden="true" />
            Hinzufügen
          </button>
        </div>
        <button
          type="button"
          className="text-link topic-add__toggle"
          aria-expanded={bulkOpen}
          aria-controls={bulkId}
          onClick={() => {
            setBulkOpen((open) => !open);
            if (feedback?.kind === 'error') announce('', '');
          }}
        >
          {bulkOpen ? 'Liste schließen' : 'Ganze Liste einfügen'}
        </button>
      </form>

      {bulkOpen ? (
        <form className="topic-bulk" id={bulkId} onSubmit={submitBulk} noValidate data-topic-form="bulk">
          <label className="topic-bulk__label" htmlFor={`${bulkId}-input`}>
            Liste einfügen – ein Thema pro Zeile
          </label>
          <textarea
            id={`${bulkId}-input`}
            value={bulk}
            rows={4}
            onChange={(event) => {
              setBulk(event.target.value);
              if (feedback?.kind === 'error') announce('', '');
            }}
            placeholder={'Lineare Funktionen\nQuadratische Funktionen\nSatz des Pythagoras'}
            autoFocus
          />
          <div className="topic-bulk__actions">
            <button type="submit" className="btn btn--primary btn--sm">
              <Plus size={15} aria-hidden="true" />
              Liste hinzufügen
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setBulkOpen(false);
                setBulk('');
                if (feedback?.kind === 'error') announce('', '');
              }}
            >
              Abbrechen
            </button>
          </div>
        </form>
      ) : null}

      {feedback ? (
        <p
          className={feedback.kind === 'error' ? 'form-error' : 'learn-feedback'}
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          data-topic-feedback
        >
          {feedback.text}
        </p>
      ) : null}

      {!topics.length ? (
        <div className="topic-list__empty" data-topic-empty>
          <p>Noch keine Themen in dieser Stoffliste. Ein Thema reicht für den Anfang.</p>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => {
              setBulkOpen(false);
              document.getElementById(singleId)?.focus();
            }}
          >
            <Plus size={15} aria-hidden="true" />
            Erstes Thema eintragen
          </button>
        </div>
      ) : (
        <ul className="topic-items" aria-label={`Themen für ${subject?.name || 'das Fach'}`}>
          {topics.map((topic, index) => {
            const editing = editingId === topic.id;
            return (
              <li
                key={topic.id}
                id={`topic-row-${topic.id}`}
                className="topic-item"
                tabIndex={-1}
                data-topic-item={topic.id}
                data-topic-status={topic.status}
              >
                {editing ? (
                  <form className="topic-item__edit" onSubmit={saveEdit} noValidate>
                    <label className="topic-item__edit-label" htmlFor={`topic-edit-${topic.id}`}>
                      Thema umbenennen
                    </label>
                    <input
                      id={`topic-edit-${topic.id}`}
                      type="text"
                      value={editTitle}
                      maxLength={TOPIC_TITLE_MAX}
                      onChange={(event) => {
                        setEditTitle(event.target.value);
                        if (editError) setEditError('');
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          cancelEdit();
                        }
                      }}
                      autoFocus
                    />
                    <div className="topic-item__edit-actions">
                      <button type="submit" className="btn btn--primary btn--sm">
                        Speichern
                      </button>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={cancelEdit}>
                        <X size={15} aria-hidden="true" />
                        Abbrechen
                      </button>
                    </div>
                    {editError ? (
                      <p className="form-error" role="alert">
                        {editError}
                      </p>
                    ) : null}
                  </form>
                ) : (
                  <>
                    <div className="topic-item__top">
                      <span className="topic-item__title" title={topic.title}>
                        {topic.title}
                      </span>
                      <button
                        type="button"
                        id={`topic-status-${topic.id}`}
                        className={`topic-item__status ${STATUS_CLASS[topic.status] || 'is-unsure'}`}
                        onClick={() => toggleStatus(topic)}
                        aria-label={`„${topic.title}“ – ${statusActionText(topic.status)}`}
                        title={statusActionText(topic.status)}
                        data-topic-status-button
                      >
                        <span className="topic-item__status-dot" aria-hidden="true" />
                        {TOPIC_STATUS_LABELS[topic.status] || TOPIC_STATUS_LABELS.unsure}
                      </button>
                    </div>
                    <div className="topic-item__actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn--soft"
                        onClick={() => startEdit(topic)}
                        aria-label={`Thema „${topic.title}“ umbenennen`}
                        title="Umbenennen"
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--soft"
                        disabled={index === 0}
                        onClick={() => moveTopic(topic, -1)}
                        aria-label={`Thema „${topic.title}“ nach oben`}
                        title="Nach oben"
                      >
                        <ArrowUp size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--soft"
                        disabled={index === topics.length - 1}
                        onClick={() => moveTopic(topic, 1)}
                        aria-label={`Thema „${topic.title}“ nach unten`}
                        title="Nach unten"
                      >
                        <ArrowDown size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet"
                        onClick={() => requestDelete(topic)}
                        aria-label={`Thema „${topic.title}“ löschen`}
                        title="Löschen"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {topics.length ? (
        <details className="dc-fold dc-topic-week" name="dc-learn-week" data-topic-week-details={subjectId}>
          <summary>
            <span className="dc-fold__title">
              <CalendarDays size={15} aria-hidden="true" />
              <strong>Wochenplan</strong>
            </span>
            <span className="dc-fold__meta">Die nächsten 7 Tage – schwache Themen zuerst</span>
            <ArrowDown className="dc-fold__chevron" size={15} aria-hidden="true" />
          </summary>
        <section className="topic-week" aria-labelledby={weekTitleId} data-topic-week={subjectId}>
          <div className="topic-week__head">
            <h5 id={weekTitleId}>
              <CalendarDays size={15} aria-hidden="true" />
              Wochenplan
            </h5>
            <p>Die nächsten 7 Tage – schwache Themen zuerst.</p>
          </div>
          <p className="topic-week__progress" data-topic-week-progress>
            {week.progress.text}
          </p>
          <ol className="topic-week__list">
            {week.days.map((day) => (
              <li
                key={day.date}
                className={`topic-week__day${day.isToday ? ' is-today' : ''}`}
                data-topic-week-day={day.date}
              >
                <span className="topic-week__date">
                  <strong>{day.relative || day.weekday}</strong>
                  {day.dateLabel}
                </span>
                <div className="topic-week__topics">
                  {day.topics.length ? (
                    day.topics.map((topic) => (
                      <span
                        key={topic.id}
                        className={`topic-week__topic ${STATUS_CLASS[topic.status] || 'is-unsure'}`}
                      >
                        <span>{topic.title}</span>
                        <small>{topic.statusLabel}</small>
                      </span>
                    ))
                  ) : (
                    <span className="topic-week__free">Wiederholung oder frei</span>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {week.backlog.length ? (
            <p className="topic-week__backlog">
              Danach: {week.backlog.slice(0, 5).map((topic) => topic.title).join(' · ')}
              {week.backlog.length > 5 ? ` · und ${week.backlog.length - 5} weitere` : ''}
            </p>
          ) : null}
        </section>
        </details>
      ) : null}

      {importOpen ? (
        <TopicImportModal
          subject={subject}
          learning={learning}
          mutate={mutate}
          today={today}
          ai={ai}
          quota={quota}
          onAiState={onAiState}
          onRunAiAction={onRunAiAction}
          onOpenSettings={onNavigate ? () => { setImportOpen(false); onNavigate('settings'); } : undefined}
          onOpenPlans={onNavigate ? () => { setImportOpen(false); onNavigate('plans'); } : undefined}
          onImported={handleImported}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
    </section>
    </details>
  );
}
