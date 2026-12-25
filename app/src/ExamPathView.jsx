import './css/lazy.css';
import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  Repeat2,
  TriangleAlert,
} from 'lucide-react';
import { formatShortDate } from '../../src/lib/dates.js';
import { loadMistakeBook } from './mistakeBook.js';
import { buildExamLearningPaths, formatPathDay, pathEntryLabel } from './examLearningPath.js';
import { requestMistakeStart } from './ExamPathFocus.jsx';
import { examDisplayTitle } from './app/learningLite.js';

function dayBadges(row) {
  const badges = [];
  if (row.reviewDay) badges.push({ id: 'review', label: 'Wiederholungstag' });
  else if (row.pause) badges.push({ id: 'pause', label: 'Pause' });
  else if (row.entry) badges.push({ id: row.entry.kind, label: pathEntryLabel(row.entry) });
  if (row.occupied) badges.push({ id: 'occupied', label: `${row.otherSubject || 'Anderes Fach'} dran` });
  if (row.ferien) badges.push({ id: 'ferien', label: 'Ferien' });
  if (row.weekend) badges.push({ id: 'weekend', label: 'Wochenende' });
  if (row.date === row.today) badges.push({ id: 'today', label: 'Heute' });
  return badges;
}

export default function ExamPathView({
  state,
  today,
  onNavigate,
  onPractice,
  onOpenExam,
  onBack,
}) {
  const [selectedExamId, setSelectedExamId] = useState('');
  const book = useMemo(() => loadMistakeBook(), [state?.learning, today]);
  const pathData = useMemo(
    () => buildExamLearningPaths(state, { today, mistakeBook: book, examId: selectedExamId }),
    [state, today, book, selectedExamId],
  );
  const activePath = pathData.activePath;
  const focus = pathData.todayFocus;
  const mistakes = pathData.mistakes;
  const subjects = state?.learning?.subjects || [];

  const startFocus = () => {
    if (!focus) return;
    if (focus.kind === 'mistake') {
      requestMistakeStart();
      onNavigate?.('mistakes');
      return;
    }
    if (focus.kind === 'setup') {
      onNavigate?.('learn', 'exams');
      return;
    }
    if (focus.kind === 'exam-day') {
      if (typeof onOpenExam === 'function') onOpenExam(focus);
      else onNavigate?.('learn', 'exams');
      return;
    }
    if (focus.kind === 'pause') return;
    if (typeof onPractice === 'function') {
      onPractice({
        ...focus,
        kind: focus.entryKind || 'learn',
        planId: 'exam-learning-path',
        entryId: focus.entryId,
        planEntryId: focus.entryId,
        sessionKey: `path-${focus.entryId || Date.now()}`,
      });
    }
  };

  const examDateFor = (path) => {
    // Only the exam's own id counts: two exams on the same day must keep
    // their own titles instead of borrowing the first exam's title.
    const exam = pathData.upcomingExams.find((item) => (item.id || item.refId) === path.examId);
    const subject = subjects.find((item) => item.id === path.subjectId) || null;
    return exam ? examDisplayTitle(exam, subject?.name || path.subjectName) : path.title;
  };

  return (
    <div className="view dc-exam-path-view" data-exam-path>
      <div className="dc-plan__top">
        <div>
          <span className="pill">
            <CalendarDays size={13} aria-hidden="true" />
            Lernweg je Klausur
          </span>
          <h1 className="dc-plan__title">Lernweg bis zur Klausur</h1>
          <p className="learn-quiet">
            Rückwärts vom Klausurtermin geplant: höchstens eine Einheit am Tag, kein Fach doppelt
            am selben Tag, mit Pausen und einem Wiederholungstag am Ende. Wochenende und Ferien sind
            sanfter dosiert und klar markiert. Fehlerheft-Aufgaben kommen nach 1, 3, 7 und 14 Tagen
            automatisch wieder.
          </p>
        </div>
        <div className="dc-plan__top-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={onBack} data-exam-path-back>
            <ArrowLeft size={15} aria-hidden="true" />
            Zurück zum Lernplan
          </button>
        </div>
      </div>

      {!pathData.hasUpcoming ? (
        <section className="glass panel-pad dc-path-empty" data-exam-path-empty>
          <span className="icon-tile tone-violet" aria-hidden="true">
            <GraduationCap size={20} />
          </span>
          <h2>
            {pathData.pastExamCount > 0 ? 'Keine kommende Klausur' : 'Noch keine Klausur geplant'}
          </h2>
          <p>
            {pathData.pastExamCount > 0
              ? `${pathData.pastExamCount === 1 ? 'Die gespeicherte Klausur liegt' : `Alle ${pathData.pastExamCount} gespeicherten Klausuren liegen`} in der Vergangenheit. Für den Lernweg braucht die App ein Datum in der Zukunft.`
              : 'Der Lernweg braucht eine Klausur mit Datum und Fach. Sobald sie gespeichert ist, plant Dayclear rückwärts.'}
          </p>
          <ol className="dc-path-steps">
            <li>Öffne den Lernbereich und die Klausuren.</li>
            <li>Trage Titel, Datum und Fach der nächsten Klausur ein.</li>
            <li>Komm hierher zurück: Der Lernweg steht sofort, mit Pausen und Wiederholungstag.</li>
          </ol>
          <div className="dc-path-empty__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => onNavigate?.('learn', 'exams')}
              data-exam-path-create-exam
            >
              Klausur anlegen
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          {mistakes.total === 0 ? (
            <p className="dc-path-muted" data-exam-path-mistakes>
              Das Fehlerheft ist leer. Falsche Antworten aus Prüfungstrainer, Probeklausur und
              Prüfungsmodus landen automatisch hier.
            </p>
          ) : (
            <p className="dc-path-muted" data-exam-path-mistakes>
              Im Fehlerheft: {mistakes.open} offen, {mistakes.settled} gesessen, {mistakes.dueToday}{' '}
              heute fällig. Wiederholungen kommen nach 1, 3, 7 und 14 Tagen zurück.
            </p>
          )}
        </section>
      ) : (
        <>
          <section className="dc-path-tabs" aria-label="Klausuren" data-exam-path-tabs>
            {pathData.paths.map((path) => (
              <button
                key={path.examKey}
                type="button"
                className={`dc-path-tab glass${path.examId === activePath?.examId ? ' is-active' : ''}`}
                onClick={() => setSelectedExamId(path.examId)}
                aria-pressed={path.examId === activePath?.examId}
                data-exam-path-tab={path.examId}
              >
                <span className="dc-path-tab__when">
                  {path.examToday
                    ? 'Heute'
                    : path.daysLeft === 1
                      ? 'Morgen'
                      : `Noch ${path.daysLeft} Tage`}
                </span>
                <strong>{examDateFor(path)}</strong>
                <small>
                  {path.subjectName} · {formatPathDay(path.examDate)} · {path.units}{' '}
                  {path.units === 1 ? 'Einheit' : 'Einheiten'}
                </small>
              </button>
            ))}
          </section>

          {focus ? (
            <section
              className={`dc-path-today glass is-${focus.kind}`}
              aria-labelledby="dc-path-today-title"
              data-exam-path-today
              data-path-today-kind={focus.kind}
            >
              <div>
                <span className="dc-path-focus__label">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  Heute dran · genau eine Sache
                </span>
                <h2 id="dc-path-today-title">{focus.title}</h2>
                <p>{focus.detail}</p>
                {focus.note ? <p className="dc-path-muted">{focus.note}</p> : null}
              </div>
              {focus.action !== 'path' && focus.kind !== 'pause' ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={startFocus}
                  data-exam-path-today-button
                >
                  {focus.buttonLabel || 'Jetzt üben'}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : null}
            </section>
          ) : null}

          {activePath ? (
            <section
              className="glass panel-pad dc-path-panel"
              aria-labelledby="dc-path-panel-title"
              data-exam-path-panel
              data-exam-path-exam={activePath.examId}
            >
              <header className="dc-path-panel__head">
                <div>
                  <h2 id="dc-path-panel-title">{examDateFor(activePath)}</h2>
                  <p className="learn-quiet">
                    {activePath.subjectName} · Klausur am {formatPathDay(activePath.examDate)} ·{' '}
                    {activePath.examToday
                      ? 'heute ist Prüfungstag'
                      : activePath.daysLeft === 1
                        ? 'morgen ist Prüfungstag'
                        : `noch ${activePath.daysLeft} Tage`}
                  </p>
                </div>
                <dl className="dc-path-stats">
                  <div>
                    <dt>Einheiten</dt>
                    <dd data-exam-path-unit-count>{activePath.units}</dd>
                  </div>
                  <div>
                    <dt>Themen</dt>
                    <dd>{activePath.topicCount}</dd>
                  </div>
                  <div>
                    <dt>Fehlerheft offen</dt>
                    <dd data-exam-path-open-mistakes>{mistakes.open}</dd>
                  </div>
                  <div>
                    <dt>Heute fällig</dt>
                    <dd data-exam-path-due-mistakes>{mistakes.dueToday}</dd>
                  </div>
                </dl>
              </header>

              {activePath.examToday ? (
                <p className="dc-path-note" data-exam-path-exam-today>
                  Heute ist die Klausur. Der Lernweg endete gestern mit dem Wiederholungstag – heute
                  ist keine neue Einheit geplant.
                </p>
              ) : null}

              {activePath.note ? (
                <p className="dc-path-note dc-path-note--warn" data-exam-path-note>
                  <TriangleAlert size={15} aria-hidden="true" />
                  {activePath.note}
                </p>
              ) : null}

              {activePath.unscheduledTopics.length ? (
                <p className="dc-path-note dc-path-note--warn" data-exam-path-shortfall>
                  <TriangleAlert size={15} aria-hidden="true" />
                  {activePath.unscheduledTopics.length}{' '}
                  {activePath.unscheduledTopics.length === 1 ? 'Thema passt' : 'Themen passen'} nicht
                  mehr in die verbleibende Zeit: {activePath.unscheduledTopics.join(', ')}. Kürze die
                  Auswahl oder plane früher.
                </p>
              ) : null}

              <div className="dc-path-mistakebox" data-exam-path-mistakes>
                <Repeat2 size={16} aria-hidden="true" />
                <div>
                  {mistakes.total === 0 ? (
                    <>
                      <strong>Fehlerheft ist leer</strong>
                      <p>
                        Falsche Antworten aus Trainer, Probeklausur und Prüfungsmodus landen
                        automatisch hier und kommen nach 1, 3, 7 und 14 Tagen wieder.
                      </p>
                    </>
                  ) : (
                    <>
                      <strong>
                        Fehlerheft: {mistakes.open} von {mistakes.total} offen · {mistakes.dueToday}{' '}
                        heute fällig
                      </strong>
                      <p>
                        Abstände 1, 3, 7 und 14 Tage. Was sicher sitzt, kommt nur noch als seltene
                        Auffrischung und danach gar nicht mehr.
                        {mistakes.nextReviewOn
                          ? ` Nächste Wiederholung am ${formatShortDate(mistakes.nextReviewOn)}.`
                          : ''}
                      </p>
                    </>
                  )}
                  {pathData.dueMistakes.length ? (
                    <ul className="dc-path-due" data-exam-path-due-list>
                      {pathData.dueMistakes.slice(0, 3).map((entry) => (
                        <li key={entry.id} data-exam-path-due={entry.id}>
                          <span>{entry.subjectName}</span> · {entry.topic}
                          {entry.settled ? ' · Auffrischung' : ''}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>

              <div className="dc-path-legend" aria-label="Zeichen im Lernweg" data-exam-path-legend>
                {pathData.legend.map((item) => (
                  <span key={item.id} className={`dc-path-legend__item is-${item.id}`}>
                    {item.label}
                  </span>
                ))}
              </div>

              <p className="dc-path-muted" data-exam-path-holidays>
                {pathData.hasHolidays
                  ? `Ferien aus dem Kalender erkannt: ${pathData.holidays.length} Tage (z. B. ${formatShortDate(pathData.holidays[0])}).`
                  : 'Keine Ferien im Kalender gefunden. Trage Ferien als Kalendereintrag mit „Ferien“ ein, dann werden sie sanft markiert.'}
              </p>

              {activePath.examToday ? null : (
                <ol className="dc-path-days" data-exam-path-days>
                  {activePath.days.map((row) => {
                    const entry = row.entry;
                    const badges = dayBadges({ ...row, today });
                    return (
                      <li
                        key={row.date}
                        className={`dc-path-day is-${row.dayType}${
                          row.reviewDay ? ' is-reviewday' : ''
                        }${row.pause ? ' is-pause' : ''}${row.occupied ? ' is-occupied' : ''}${
                          entry ? ' has-entry' : ''
                        }${row.date === today ? ' is-today' : ''}`}
                        data-exam-path-day
                        data-path-date={row.date}
                        data-day-type={row.dayType}
                        data-path-kind={
                          row.reviewDay
                            ? 'review'
                            : row.pause
                              ? 'pause'
                              : row.occupied
                                ? 'occupied'
                                : entry
                                  ? entry.kind
                                  : 'free'
                        }
                      >
                        <div className="dc-path-day__date">
                          <strong>{formatPathDay(row.date)}</strong>
                          <span>{row.weekend ? 'Wochenende' : row.ferien ? 'Ferien' : 'Lerntag'}</span>
                        </div>
                        <div className="dc-path-day__body">
                          {entry ? (
                            <>
                              <strong data-exam-path-entry={entry.kind}>{entry.title}</strong>
                              <p>
                                {row.reviewDay
                                  ? `${pathEntryLabel(entry)} · ${entry.subjectName} · ${entry.minutes} Min`
                                  : `${pathEntryLabel(entry)} · ${entry.minutes} Min`}
                                {entry.prompt ? ` · „${entry.prompt}“` : ''}
                              </p>
                            </>
                          ) : row.occupied ? (
                            <>
                              <strong>{row.otherSubject || 'Anderes Fach'} ist an diesem Tag dran</strong>
                              <p>Kein Fach doppelt am selben Tag – hier ist kein Platz für diese Klausur.</p>
                            </>
                          ) : row.pause ? (
                            <>
                              <strong>Pause</strong>
                              <p>Kein neuer Stoff. Erholung ist eingeplant.</p>
                            </>
                          ) : (
                            <>
                              <strong>Frei</strong>
                              <p>Kein Stoff eingeplant.</p>
                            </>
                          )}
                        </div>
                        <div className="dc-path-day__badges">
                          {row.minutes ? (
                            <span className="dc-path-badge is-minutes">
                              <Clock size={12} aria-hidden="true" />
                              {row.minutes} Min
                            </span>
                          ) : null}
                          {badges.map((badge) => (
                            <span key={badge.id} className={`dc-path-badge is-${badge.id}`}>
                              {badge.label}
                            </span>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}

              <p className="dc-path-muted dc-path-foot" data-exam-path-hint>
                <BookOpen size={14} aria-hidden="true" />
                Geplant aus Klausurdatum, Fach, vorhandenen Themen, Stundenplan-freien Tagen und
                deinem Fehlerheft. Nichts wird geschätzt oder dazuerfunden.
              </p>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
