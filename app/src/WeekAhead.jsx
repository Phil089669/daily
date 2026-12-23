import { ArrowRight, BookOpenCheck, CalendarDays, CalendarRange, ListTodo } from 'lucide-react';
import { formatShortDate, formatWeekdayDate, relativeDayLabel } from '../../src/lib/dates.js';
import { buildWeekAhead } from './weekAhead.js';

const GROUP_LIMIT = 4;

function dueLabel(date, today) {
  const relative = relativeDayLabel(date, today);
  if (relative) return `${relative} · ${formatShortDate(date)}`;
  return formatWeekdayDate(date);
}

function Group({ kind, title, icon: Icon, items, emptyText, moreLabel, onOpen, children }) {
  return (
    <section className="dc-week-ahead__group" data-week-ahead-group={kind} aria-label={title}>
      <header className="dc-week-ahead__group-head">
        <h3>
          <Icon size={15} aria-hidden="true" />
          {title}
        </h3>
        <span className="learn-pill">{items.length}</span>
      </header>
      {items.length ? (
        <ul className="dc-week-ahead__list">
          {items.slice(0, GROUP_LIMIT).map((item) => (
            <li key={item.key} className="dc-week-ahead__item" data-week-ahead-item={kind}>
              {children(item)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dc-week-ahead__none">{emptyText}</p>
      )}
      {items.length > GROUP_LIMIT ? (
        <p className="dc-week-ahead__more">
          und {items.length - GROUP_LIMIT} {moreLabel}
        </p>
      ) : null}
      {onOpen ? (
        <button type="button" className="btn btn--ghost btn--sm dc-week-ahead__open" onClick={onOpen}>
          {kind === 'exams' ? 'Zu den Arbeiten' : kind === 'topics' ? 'Zu den Themen' : 'Zu den Aufgaben'}
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      ) : null}
    </section>
  );
}

/**
 * "Was steht diese Woche an": Prüfungen, offene Themen und Aufgaben in einer
 * ruhigen Karte. Die Daten kommen fertig entdoppelt aus buildWeekAhead().
 */
export default function WeekAhead({
  state,
  today,
  showLearning = true,
  showTasks = true,
  onOpenExams,
  onOpenTopics,
  onOpenTasks,
}) {
  if (!showLearning && !showTasks) return null;
  const week = buildWeekAhead(state, today, { showLearning, showTasks });

  return (
    <section className="glass dc-week-ahead" aria-labelledby="dc-week-ahead-title" data-week-ahead>
      <header className="dc-week-ahead__head">
        <span className="dc-week-ahead__icon" aria-hidden="true">
          <CalendarRange size={19} />
        </span>
        <div className="dc-week-ahead__copy">
          <span className="learn-pill">Diese Woche</span>
          <h2 id="dc-week-ahead-title">Was steht diese Woche an</h2>
          {!week.empty ? <p>{week.summary}</p> : null}
        </div>
      </header>

      {week.empty ? (
        <p className="dc-week-ahead__empty" data-week-ahead-empty>
          {week.summary}
        </p>
      ) : (
        <div className="dc-week-ahead__groups">
          {showLearning ? (
            <Group
              kind="exams"
              title="Prüfungen"
              icon={CalendarDays}
              items={week.exams}
              emptyText="Diese Woche keine Prüfung."
              moreLabel="weitere"
              onOpen={onOpenExams}
            >
              {(exam) => (
                <>
                  <div className="dc-week-ahead__item-main">
                    <strong>{exam.title}</strong>
                    <span>
                      {exam.subjectName} · {exam.typeLabel}
                    </span>
                  </div>
                  <span className="dc-week-ahead__when">{dueLabel(exam.date, today)}</span>
                </>
              )}
            </Group>
          ) : null}

          {showLearning ? (
            <Group
              kind="topics"
              title="Offene Themen"
              icon={BookOpenCheck}
              items={week.topics}
              emptyText="Keine offenen schwachen Themen."
              moreLabel="weitere"
              onOpen={onOpenTopics}
            >
              {(topic) => (
                <>
                  <div className="dc-week-ahead__item-main">
                    <strong>{topic.title}</strong>
                    <span>{topic.subjectName}</span>
                  </div>
                  <span className={`dc-week-ahead__status is-${topic.status}`}>
                    {topic.statusLabel}
                    {topic.hasExamThisWeek ? ' · Prüfung diese Woche' : ''}
                  </span>
                </>
              )}
            </Group>
          ) : null}

          {showTasks ? (
            <Group
              kind="tasks"
              title="Aufgaben"
              icon={ListTodo}
              items={week.tasks}
              emptyText="Keine offenen Aufgaben in den nächsten 7 Tagen."
              moreLabel="weitere"
              onOpen={onOpenTasks}
            >
              {(task) => (
                <>
                  <div className="dc-week-ahead__item-main">
                    <strong>{task.title}</strong>
                    <span>
                      {task.subjectName ? `${task.subjectName} · ` : ''}
                      {task.kindLabel}
                    </span>
                  </div>
                  <span className={`dc-week-ahead__when${task.overdue ? ' is-overdue' : ''}`}>
                    {dueLabel(task.dueDate, today)}
                  </span>
                </>
              )}
            </Group>
          ) : null}
        </div>
      )}
    </section>
  );
}
