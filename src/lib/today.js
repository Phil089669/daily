/**
 * Pure helpers for the start page "Heute": today's learning summary, the next
 * appointment and a compact trading glance. No React, no DOM, so the Node
 * tests can use the same functions.
 */
import { toMinutes } from './dates.js';
import {
  dueCards,
  examCountdown,
  examDisplayTitle,
  getAllExams,
  normalizeLearning,
  sortExamsByDate,
} from './learning.js';
import {
  daySummary,
  marketBreakdown,
  normalizeTrading,
  summarizeTrades,
  tradePnl,
} from './trading.js';

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function summarizeLearningToday(state, today) {
  const learning = normalizeLearning(state?.learning);
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const exams = getAllExams(state || {});
  const upcoming = sortExamsByDate(exams.filter((exam) => exam?.date >= today));
  const nextExam = upcoming[0] || null;
  const countdown = nextExam ? examCountdown(nextExam.date, today) : null;

  const cardsDue = dueCards(learning.cards, today).length;
  const missedDue = learning.missedQuestions.filter(
    (item) => !item.dueDate || item.dueDate <= today,
  ).length;
  const planTasks = tasks.filter(
    (task) =>
      task &&
      !task.done &&
      (task.planId || task.planEntryId) &&
      DATE_KEY_PATTERN.test(task.dueDate || '') &&
      task.dueDate <= today,
  );

  const hasContent = Boolean(
    learning.subjects.length ||
      learning.exams.length ||
      learning.materials.length ||
      learning.notes.length ||
      learning.cards.length ||
      learning.missedQuestions.length ||
      learning.plans.length ||
      learning.sessions.length ||
      learning.reviews.length ||
      exams.length,
  );
  const hasWork = cardsDue > 0 || missedDue > 0 || planTasks.length > 0;

  const details = [];
  if (cardsDue > 0) {
    details.push(`${cardsDue} ${cardsDue === 1 ? 'Karte' : 'Karten'} fällig`);
  }
  if (missedDue > 0) {
    details.push(`${missedDue} ${missedDue === 1 ? 'Quizfrage' : 'Quizfragen'} wiederholen`);
  }
  if (planTasks.length > 0) {
    details.push(
      `${planTasks.length} ${planTasks.length === 1 ? 'Lernplan-Aufgabe' : 'Lernplan-Aufgaben'} offen`,
    );
  }

  let examLabel = '';
  if (nextExam && countdown) {
    const when =
      countdown.days === 0 ? 'heute' : countdown.days === 1 ? 'morgen' : `in ${countdown.days} Tagen`;
    examLabel = `${examDisplayTitle(nextExam)} · ${when}`;
  }

  let headline;
  if (details.length) headline = details[0];
  else if (nextExam && countdown) {
    const when =
      countdown.days === 0 ? 'heute' : countdown.days === 1 ? 'morgen' : `in ${countdown.days} Tagen`;
    headline = `Nächste Arbeit ${when}`;
  } else if (hasContent) headline = 'Nichts Dringendes offen';
  else headline = 'Noch kein Lernen geplant';

  return {
    hasContent,
    hasWork,
    dueCards: cardsDue,
    dueMissed: missedDue,
    planOpen: planTasks.length,
    planTasks,
    nextExam,
    nextExamTitle: nextExam ? examDisplayTitle(nextExam) : '',
    countdown,
    examLabel,
    headline,
    details,
  };
}

/**
 * Next appointment from the selected day onward. Past events on today are
 * skipped; all-day events count on every day of their range.
 */
export function nextAppointment(state, selectedDate, { today = selectedDate, nowMinutes = 0 } = {}) {
  const events = Array.isArray(state?.events) ? state.events : [];
  const candidates = events.filter((event) => {
    if (!event || !DATE_KEY_PATTERN.test(event.date || '')) return false;
    const allDay = Boolean(event.allDay);
    const spansSelected =
      allDay && event.endDate && event.date <= selectedDate && selectedDate <= event.endDate;
    if (spansSelected) return true;
    if (event.date < selectedDate) return false;
    if (
      event.date === selectedDate &&
      selectedDate === today &&
      !allDay &&
      event.start &&
      toMinutes(event.start) < nowMinutes
    ) {
      return false;
    }
    return true;
  });

  candidates.sort((a, b) => {
    const aSpans = Boolean(a.allDay && a.endDate && a.date <= selectedDate && selectedDate <= a.endDate);
    const bSpans = Boolean(b.allDay && b.endDate && b.date <= selectedDate && selectedDate <= b.endDate);
    const aDate = aSpans ? selectedDate : a.date;
    const bDate = bSpans ? selectedDate : b.date;
    const aStart = a.allDay ? 0 : toMinutes(a.start || '00:00');
    const bStart = b.allDay ? 0 : toMinutes(b.start || '00:00');
    return (
      String(aDate).localeCompare(String(bDate)) ||
      Number(Boolean(a.allDay)) - Number(Boolean(b.allDay)) ||
      aStart - bStart ||
      String(a.title || '').localeCompare(String(b.title || ''), 'de')
    );
  });
  return candidates[0] || null;
}

/**
 * Picks what is shown in the "Was jetzt ansteht" tile: a running timed entry,
 * else the next timed entry (never an all-day banner ahead of a timed entry),
 * else an active all-day entry. Pure so the selection is covered by tests.
 */
export function selectNowAgenda(dayEvents, { selectedDate, today = selectedDate, nowMinutes = 0 } = {}) {
  const list = (Array.isArray(dayEvents) ? dayEvents : []).filter(
    (item) => item && !item.cancelled,
  );
  const timed = list.filter((item) => !item.allDay);
  const live = selectedDate === today ? timed.find((item) => item.status === 'live') : null;
  if (live) return { item: live, mode: 'live', minutesUntil: null };

  const next = timed.find((item) => item.status !== 'past') || null;
  if (next) {
    return {
      item: next,
      mode: selectedDate === today ? 'next' : 'upcoming',
      minutesUntil:
        selectedDate === today && next.start
          ? Math.max(0, toMinutes(next.start) - nowMinutes)
          : null,
    };
  }

  const allDay = list.find((item) => item.allDay && item.status !== 'past') || null;
  if (allDay) return { item: allDay, mode: 'allDay', minutesUntil: null };
  return { item: null, mode: 'none', minutesUntil: null };
}

export function appointmentSourceLabel(event) {
  if (event?.source === 'webuntis') return 'WebUntis';
  if (event?.source === 'calendar') {
    return event.calendarName ? `Kalender · ${event.calendarName}` : 'Kalender';
  }
  return 'Eigener Termin';
}

export function appointmentDisplayDate(event, selectedDate) {
  if (!event) return '';
  const allDay = Boolean(event.allDay);
  if (allDay && event.endDate && event.date <= selectedDate && selectedDate <= event.endDate) {
    return selectedDate;
  }
  return event.date;
}

/** Short trading summary for the start page; null when there are no trades. */
export function tradingGlance(state, today) {
  const trading = normalizeTrading(state?.trading);
  if (!trading.trades.length) return null;
  const summary = summarizeTrades(trading.trades, 'all');
  const markets = marketBreakdown(trading.trades);
  const day = daySummary(trading.trades, today, 'all');
  const closedToday = day.trades.filter((trade) => tradePnl(trade) !== null);
  return {
    totalCount: summary.count,
    closedCount: summary.closedCount,
    openCount: summary.openCount,
    pnl: summary.pnl,
    winRate: summary.winRate,
    markets,
    todayClosedCount: closedToday.length,
    todayPnl: day.closedCount ? day.pnl : null,
  };
}
