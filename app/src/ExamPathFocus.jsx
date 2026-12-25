/**
 * Runde 28: Fokussierter Tagesblick ganz oben.
 * Zeigt die nächste Klausur mit Countdown und genau eine Sache für heute.
 * Lädt den Lernweg bei Bedarf nach, damit der Start schnell bleibt.
 */
import { useMemo } from 'react';
import { ArrowRight, CalendarDays, GraduationCap } from 'lucide-react';
import { dayDiff, formatShortDate, formatWeekdayDate } from '../../src/lib/dates.js';
import { loadMistakeBook } from './mistakeBook.js';
import { buildExamLearningPaths } from './examLearningPath.js';
import { examDisplayTitle, examTypeLabel } from './app/learningLite.js';

export const MISTAKE_START_FLAG = 'dayclear.mistakeStart.v1';

export function requestMistakeStart() {
  try {
    window.sessionStorage.setItem(MISTAKE_START_FLAG, '1');
  } catch {
    // Storage can be blocked; the mistake book still opens normally.
  }
}

export function countdownLabel(examDate, today) {
  const days = dayDiff(examDate, today);
  if (days === 0) return 'Heute';
  if (days === 1) return 'Morgen';
  return `Noch ${days} Tage`;
}

export default function ExamPathFocus({
  state,
  today,
  onPractice,
  onOpenMistakes,
  onOpenPlan,
  onOpenExam,
  onNavigate,
}) {
  const book = useMemo(() => loadMistakeBook(), [state?.learning, today]);
  const pathData = useMemo(
    () => buildExamLearningPaths(state, { today, mistakeBook: book }),
    [state, today, book],
  );
  const nextExam = pathData.upcomingExams[0] || null;
  const nextPath = pathData.paths[0] || null;
  const focus = pathData.todayFocus;
  if (!focus) return null;

  const subject = nextExam
    ? (state?.learning?.subjects || []).find((item) => item.id === nextExam.subjectId) || null
    : null;
  const title = nextExam
    ? examDisplayTitle(nextExam, subject?.name || nextPath?.subjectName || '')
    : '';
  const typeLabel = nextExam ? examTypeLabel(nextExam.type) : '';
  const countdown = nextExam ? countdownLabel(nextExam.date, today) : '';
  const sameDayCount = nextExam
    ? pathData.upcomingExams.filter((exam) => exam.date === nextExam.date).length
    : 0;

  const startFocus = () => {
    if (focus.kind === 'mistake') {
      requestMistakeStart();
      if (typeof onOpenMistakes === 'function') onOpenMistakes();
      else onNavigate?.('mistakes');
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
    if (focus.kind === 'pause') {
      if (typeof onOpenPlan === 'function') onOpenPlan();
      else onNavigate?.('learn', 'plan');
      return;
    }
    if (typeof onPractice === 'function') {
      onPractice({
        ...focus,
        kind: focus.entryKind || (focus.entryKind === 'final' ? 'final' : 'learn'),
        planId: 'exam-learning-path',
        entryId: focus.entryId,
        planEntryId: focus.entryId,
        sessionKey: `focus-${focus.entryId || Date.now()}`,
      });
    } else {
      onOpenPlan?.();
    }
  };

  return (
    <section
      className={`dc-path-focus glass tone-violet is-${focus.kind}`}
      aria-labelledby="dc-path-focus-title"
      data-today-focus
      data-today-focus-kind={focus.kind}
      data-today-focus-action={focus.action}
    >
      <div className="dc-path-focus__exam" data-today-focus-exam>
        <span className="pill pill--accent">
          <GraduationCap size={13} aria-hidden="true" />
          {nextExam ? 'Nächste Klausur' : 'Klausurplan'}
        </span>
        {nextExam ? (
          <>
            <strong className="dc-path-focus__examtitle" data-today-focus-exam-title>
              {title}
            </strong>
            <p className="dc-path-focus__meta">
              {[
                subject?.name || nextPath?.subjectName,
                typeLabel,
                nextExam.room ? `Raum ${nextExam.room}` : '',
                formatWeekdayDate(nextExam.date),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="dc-path-focus__countdown">
              <span data-today-focus-countdown>{countdown}</span>
              <span className="dc-path-focus__date">{formatShortDate(nextExam.date)}</span>
              {sameDayCount > 1 ? (
                <span className="dc-path-focus__same" data-today-focus-same-day>
                  {sameDayCount} Klausuren an diesem Tag
                </span>
              ) : null}
            </p>
          </>
        ) : (
          <>
            <strong className="dc-path-focus__examtitle" data-today-focus-exam-title>
              {pathData.pastExamCount > 0 ? 'Keine kommende Klausur' : 'Noch keine Klausur'}
            </strong>
            <p className="dc-path-focus__meta" data-today-focus-countdown>
              {pathData.pastExamCount > 0
                ? `${pathData.pastExamCount} gespeicherte Klausur${pathData.pastExamCount === 1 ? ' liegt' : 'en liegen'} in der Vergangenheit`
                : 'Datum und Fach eintragen, dann plant Dayclear rückwärts'}
            </p>
          </>
        )}
      </div>

      <div className="dc-path-focus__one" data-today-focus-one>
        <span className="dc-path-focus__label">
          <CalendarDays size={13} aria-hidden="true" />
          Heute dran · genau eine Sache
        </span>
        <h2 id="dc-path-focus-title" data-today-focus-title>
          {focus.title}
        </h2>
        <p className="dc-path-focus__detail" data-today-focus-detail>
          {focus.detail}
        </p>
        <p className="dc-path-focus__note" data-today-focus-note>
          {focus.note}
        </p>
        <div className="dc-path-focus__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={startFocus}
            data-today-focus-button
          >
            {focus.buttonLabel || 'Jetzt üben'}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          {focus.kind !== 'pause' ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={onOpenPlan}
              data-today-focus-path
            >
              Lernweg ansehen
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
