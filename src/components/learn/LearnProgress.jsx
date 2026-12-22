import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Layers,
  Lightbulb,
  ListChecks,
  Timer,
  TriangleAlert,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatShortDate, formatWeekdayDate } from '../../lib/dates.js';
import { examCountdown, examDisplayTitle, getAllExams } from '../../lib/learning.js';
import { buildProgressReport, formatStudyTime } from '../../lib/study.js';

function MasteryBar({ stats }) {
  return (
    <div className="learn-progress-bar-wrap">
      <div
        className="learn-progress-bar"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={stats.total ? stats.pct : 0}
        aria-label="Anteil gemeisterter Karten"
      >
        <span style={{ width: `${stats.total ? stats.pct : 0}%` }} />
      </div>
      <span className="learn-progress-bar__text">
        {stats.total
          ? `${stats.mastered} von ${stats.total} Karten gemeistert (${stats.pct} %)`
          : 'Noch keine Karten'}
      </span>
    </div>
  );
}

export default function LearnProgress({
  state,
  learning,
  today,
  onOpenTab,
  onNavigate,
  showWeeklyLink = true,
}) {
  const exams = getAllExams(state);
  const report = buildProgressReport({ learning, exams, today, days: 14 });
  const { totals, subjects, withoutSubject, history } = report;
  const hasActivity =
    totals.cards.total > 0 ||
    totals.quiz.count > 0 ||
    totals.mockCount > 0 ||
    totals.studySeconds > 0;
  const activeDays = history.filter(
    (day) => day.focusSeconds > 0 || day.quizzes > 0 || day.reviews > 0 || day.mocks > 0,
  );
  const maxFocus = Math.max(1, ...history.map((day) => day.focusSeconds));

  return (
    <div className="learn-panel">
      <div className="learn-section-head">
        <div>
          <h2 className="learn-section-title">Statistik</h2>
          <p className="learn-quiet">
            Welche Themen sitzen und wie viel du gelernt hast. Ehrlich gezählt.
          </p>
        </div>
        {onNavigate && showWeeklyLink ? (
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={() => onNavigate('weekly')}
          >
            Wochenübersicht
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="learn-progress-stats">
        <article className="glass learn-progress-stat">
          <span className="learn-progress-stat__icon tone-blue" aria-hidden="true">
            <Layers size={17} />
          </span>
          <div>
            <span className="learn-progress-stat__label">Karten gemeistert</span>
            <strong>
              {totals.cards.total
                ? `${totals.cards.mastered} von ${totals.cards.total}`
                : 'Noch keine'}
            </strong>
            <small>
              {totals.cards.total
                ? `${totals.cards.pct} % · Box 3 bis 5`
                : 'Karten in Box 3 oder höher zählen als gemeistert.'}
            </small>
          </div>
        </article>

        <article className="glass learn-progress-stat">
          <span className="learn-progress-stat__icon tone-teal" aria-hidden="true">
            <Timer size={17} />
          </span>
          <div>
            <span className="learn-progress-stat__label">Gelernte Zeit</span>
            <strong>{formatStudyTime(totals.studySeconds)}</strong>
            <small>Nur beendete Lern-Sitzungen mit Fokuszeit.</small>
          </div>
        </article>

        <article className="glass learn-progress-stat">
          <span className="learn-progress-stat__icon tone-violet" aria-hidden="true">
            <ListChecks size={17} />
          </span>
          <div>
            <span className="learn-progress-stat__label">Quiz-Ergebnisse</span>
            <strong>
              {totals.quiz.pct !== null ? `${totals.quiz.pct} %` : 'Noch kein Quiz'}
            </strong>
            <small>
              {totals.quiz.pct !== null
                ? `${totals.quiz.count} ${totals.quiz.count === 1 ? 'Quiz' : 'Quizze'} · ${totals.quiz.earned} von ${totals.quiz.total} Punkten`
                : 'Der Schnitt entsteht aus deinen erreichten Punkten.'}
            </small>
          </div>
        </article>

        <article className="glass learn-progress-stat">
          <span className="learn-progress-stat__icon tone-amber" aria-hidden="true">
            <BookOpenCheck size={17} />
          </span>
          <div>
            <span className="learn-progress-stat__label">Probeklausuren</span>
            <strong>
              {totals.mock.pct !== null ? `${totals.mock.pct} %` : 'Noch keine'}
            </strong>
            <small>
              {totals.mock.pct !== null
                ? `${totals.mockCount} ${totals.mockCount === 1 ? 'Versuch' : 'Versuche'} · ${totals.mock.earned} von ${totals.mock.total} Punkten`
                : 'Erst nach einer ausgewerteten Probeklausur gibt es Werte.'}
            </small>
          </div>
        </article>
      </div>

      <section className="glass panel-pad" aria-labelledby="learn-history-title">
        <div className="learn-section-head">
          <div>
            <h2 id="learn-history-title" className="learn-section-title">
              Verlauf der letzten 14 Tage
            </h2>
            <p className="learn-quiet">
              Ehrlich gezählt: {activeDays.length} von 14 Tagen mit Eintrag. Tage ohne Lernen,
              Karten, Quiz oder Probeklausur bleiben leer.
            </p>
          </div>
        </div>

        <div className="learn-history" role="img" aria-label="Lernzeit und Aktivität der letzten 14 Tage">
          {history.map((day) => {
            const isToday = day.date === today;
            const empty = day.focusSeconds === 0 && day.quizzes === 0 && day.reviews === 0 && day.mocks === 0;
            const height =
              day.focusSeconds > 0
                ? `${Math.max(7, Math.round((day.focusSeconds / maxFocus) * 100))}%`
                : '0%';
            const marker = [
              day.quizzes > 0 ? `${day.quizzes} Q` : '',
              day.mocks > 0 ? `${day.mocks} P` : '',
              day.reviews > 0 ? `${day.reviews} K` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const label = `${formatShortDate(day.date)}: ${day.focusSeconds ? formatStudyTime(day.focusSeconds) : '0 Min.'} Lernen, ${day.reviews} Kartenbewertungen, ${day.quizzes} Quiz, ${day.mocks} Probeklausuren`;
            return (
              <div
                key={day.date}
                className={`learn-history__day${isToday ? ' is-today' : ''}${empty ? ' is-empty' : ''}`}
                title={label}
              >
                <div className="learn-history__bar-wrap">
                  <span className="learn-history__bar" style={{ height }} />
                </div>
                <span className="learn-history__label">{formatShortDate(day.date)}</span>
                <span className="learn-history__meta">{marker || '–'}</span>
              </div>
            );
          })}
        </div>
        <p className="learn-quiet learn-history__legend">
          Balkenhöhe: erfasste Lernzeit. Q = Quiz, P = Probeklausur, K = Kartenbewertungen. Es werden
          keine Werte geschätzt oder aufgefüllt.
        </p>
      </section>

      {!hasActivity ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={BarChart3}
            tone="blue"
            title="Noch keine Fortschrittsdaten"
            text="Sobald du Karteikarten bewertest, Quizze schreibst, eine Probeklausur auswertest oder eine Lern-Sitzung beendest, erscheinen hier Werte pro Fach und Arbeit."
          >
            {onOpenTab ? (
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => onOpenTab('cards')}
              >
                Erste Karten anlegen
              </button>
            ) : null}
          </EmptyState>
        </div>
      ) : null}

      {subjects.length > 0 ? (
        <div className="learn-progress-subjects">
          {subjects.map((entry) => (
            <section
              key={entry.subject.id}
              className="glass panel-pad learn-progress-subject"
              aria-labelledby={`progress-${entry.subject.id}`}
            >
              <div className="learn-progress-subject__head">
                <div>
                  <SubjectBadge subject={entry.subject} />
                  <h3 id={`progress-${entry.subject.id}`}>{entry.subject.name}</h3>
                </div>
                <span className="learn-pill">
                  <Timer size={12} aria-hidden="true" />
                  {formatStudyTime(entry.studySeconds)}
                </span>
              </div>

              <div className="learn-progress-subject__summary">
                <div>
                  <span className="learn-progress-label">Karteikarten</span>
                  <MasteryBar stats={entry.cards} />
                </div>
                <div className="learn-progress-numbers">
                  <div>
                    <span className="learn-progress-label">Quiz</span>
                    <strong>{entry.quiz.pct !== null ? `${entry.quiz.pct} %` : '–'}</strong>
                    <small>
                      {entry.quiz.count
                        ? `${entry.quiz.count} ${entry.quiz.count === 1 ? 'Quiz' : 'Quizze'}`
                        : 'Noch kein Quiz'}
                    </small>
                  </div>
                  <div>
                    <span className="learn-progress-label">Probeklausur</span>
                    <strong>{entry.mock.pct !== null ? `${entry.mock.pct} %` : '–'}</strong>
                    <small>
                      {entry.mockCount
                        ? `${entry.mockCount} ${entry.mockCount === 1 ? 'Versuch' : 'Versuche'}`
                        : 'Noch keine'}
                    </small>
                  </div>
                </div>
              </div>

              {entry.exams.length ? (
                <div className="learn-progress-exams">
                  {entry.exams.map((examEntry) => {
                    const countdown = examCountdown(examEntry.exam.date, today);
                    const hasData =
                      examEntry.cards.total > 0 ||
                      examEntry.studySeconds > 0 ||
                      examEntry.quiz.count > 0 ||
                      examEntry.mockCount > 0;
                    return (
                      <article key={examEntry.exam.id} className="learn-progress-exam">
                        <div className="learn-progress-exam__head">
                          <div>
                            <strong>{examDisplayTitle(examEntry.exam)}</strong>
                            <span className="learn-quiet">
                              {formatWeekdayDate(examEntry.exam.date)} · {countdown.long}
                            </span>
                          </div>
                          <span className="learn-pill">
                            {examEntry.quiz.pct !== null
                              ? `Quiz ${examEntry.quiz.pct} %`
                              : examEntry.mock.pct !== null
                                ? `Klausur ${examEntry.mock.pct} %`
                                : 'Noch keine Ergebnisse'}
                          </span>
                        </div>

                        {hasData ? (
                          <>
                            <div className="learn-progress-exam__grid">
                              <div>
                                <span className="learn-progress-label">Karten</span>
                                <MasteryBar stats={examEntry.cards} />
                              </div>
                              <div>
                                <span className="learn-progress-label">Lernzeit</span>
                                <strong>{formatStudyTime(examEntry.studySeconds)}</strong>
                              </div>
                              <div>
                                <span className="learn-progress-label">Quiz</span>
                                <strong>
                                  {examEntry.quiz.pct !== null ? `${examEntry.quiz.pct} %` : '–'}
                                </strong>
                                <small>
                                  {examEntry.quiz.count} {examEntry.quiz.count === 1 ? 'Versuch' : 'Versuche'}
                                </small>
                              </div>
                              <div>
                                <span className="learn-progress-label">Probeklausuren</span>
                                <strong>
                                  {examEntry.mock.pct !== null ? `${examEntry.mock.pct} %` : '–'}
                                </strong>
                                <small>
                                  {examEntry.mockCount} {examEntry.mockCount === 1 ? 'Versuch' : 'Versuche'}
                                </small>
                              </div>
                            </div>

                            {examEntry.latestMock ? (
                              <div className="learn-progress-topics">
                                <span className="learn-progress-label">
                                  Themen aus der letzten Probeklausur
                                </span>
                                <div className="learn-chip-group">
                                  {examEntry.topicsStrong.map((topic) => (
                                    <span key={`strong-${topic.topic}`} className="learn-topic-chip is-strong">
                                      <CheckCircle2 size={12} aria-hidden="true" />
                                      {topic.topic}
                                    </span>
                                  ))}
                                  {examEntry.topicsWeak.map((topic) => (
                                    <span key={`weak-${topic.topic}`} className="learn-topic-chip is-weak">
                                      <TriangleAlert size={12} aria-hidden="true" />
                                      {topic.topic}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <p className="learn-quiet">
                            <Lightbulb size={13} aria-hidden="true" /> Noch keine Daten zu dieser
                            Arbeit. Sobald Karten, Quiz oder eine Sitzung dazugehören, erscheinen sie
                            hier.
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="learn-quiet">Für dieses Fach ist noch keine Arbeit eingetragen.</p>
              )}
            </section>
          ))}
        </div>
      ) : null}

      {withoutSubject.total > 0 ? (
        <section className="glass panel-pad" aria-labelledby="learn-progress-none-title">
          <h3 id="learn-progress-none-title" className="learn-section-title">
            Ohne Fach
          </h3>
          <MasteryBar stats={withoutSubject} />
        </section>
      ) : null}
    </div>
  );
}
