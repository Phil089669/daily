/**
 * Pure wall-clock helpers for the public focus timer.
 *
 * The shared StudyTimer keeps its public session shape; this module only
 * advances fixed rhythms (25/5, 50/10) over completed phases. It is pure so
 * Node tests and the browser build use the same logic.
 */
import { STUDY_RHYTHMS } from '../../src/lib/study.js';

const MINUTE_MS = 60000;
const MAX_CATCH_UP_PHASES = 10000;

export function rhythmById(rhythmId) {
  return STUDY_RHYTHMS.find((entry) => entry.id === rhythmId) || STUDY_RHYTHMS[0];
}

export function phaseLimitMs(phase, rhythm) {
  if (!rhythm || rhythm.id === 'off') return 0;
  return (phase === 'break' ? rhythm.breakMinutes : rhythm.focusMinutes) * MINUTE_MS;
}

/**
 * Advance a running session to nowMs. Returns the same session object when no
 * phase limit was crossed, so the 250 ms display tick never writes storage.
 * The elapsed wall-clock time is applied across as many phases as needed; a
 * short background tab therefore keeps running and never double counts.
 */
export function advanceFocusSession(session, nowMs) {
  const unchanged = {
    session,
    changed: false,
    focusBlocksCompleted: 0,
    breakBlocksCompleted: 0,
    focusBlockMs: 0,
  };
  if (!session || !session.running) return unchanged;
  const rhythm = rhythmById(session.rhythmId);
  if (!rhythm || rhythm.id === 'off') return unchanged;
  const phaseStartedAt = Number(session.phaseStartedAt);
  if (!Number.isFinite(phaseStartedAt)) return unchanged;

  let phase = session.phase === 'break' ? 'break' : 'focus';
  let focusMs = Math.max(0, Number(session.completedFocusMs) || 0);
  let breakMs = Math.max(0, Number(session.completedBreakMs) || 0);
  let elapsed = Math.max(0, Number(session.phaseBaseMs) || 0) + Math.max(0, nowMs - phaseStartedAt);
  let focusBlocksCompleted = 0;
  let breakBlocksCompleted = 0;

  for (let step = 0; step < MAX_CATCH_UP_PHASES; step += 1) {
    const limit = phaseLimitMs(phase, rhythm);
    if (!(limit > 0) || elapsed < limit) break;
    if (phase === 'focus') {
      focusMs += limit;
      focusBlocksCompleted += 1;
      phase = 'break';
    } else {
      breakMs += limit;
      breakBlocksCompleted += 1;
      phase = 'focus';
    }
    elapsed -= limit;
  }

  if (phase === session.phase && focusBlocksCompleted === 0 && breakBlocksCompleted === 0) {
    return unchanged;
  }

  return {
    session: {
      ...session,
      phase,
      phaseBaseMs: Math.max(0, elapsed),
      phaseStartedAt: nowMs,
      completedFocusMs: focusMs,
      completedBreakMs: breakMs,
    },
    changed: true,
    focusBlocksCompleted,
    breakBlocksCompleted,
    focusBlockMs: focusBlocksCompleted * rhythm.focusMinutes * MINUTE_MS,
  };
}

/** Focus/break totals at nowMs, including the running phase and catch-up. */
export function sessionTotals(session, nowMs) {
  if (!session) return { focusMs: 0, breakMs: 0, phaseElapsedMs: 0, phaseLimitMs: 0 };
  const advanced = advanceFocusSession(session, nowMs);
  const current = advanced.session;
  const phaseElapsedMs =
    Math.max(0, Number(current.phaseBaseMs) || 0) +
    (current.running ? Math.max(0, nowMs - Number(current.phaseStartedAt || nowMs)) : 0);
  const focusMs = current.completedFocusMs + (current.phase === 'focus' ? phaseElapsedMs : 0);
  const breakMs = current.completedBreakMs + (current.phase === 'break' ? phaseElapsedMs : 0);
  const limit = phaseLimitMs(current.phase, rhythmById(current.rhythmId));
  return {
    focusMs,
    breakMs,
    phaseElapsedMs,
    phaseLimitMs: limit,
    session: current,
    advanced,
  };
}

/**
 * One calm notification item for a completed focus block, or null. If a
 * background tab catches up over several blocks, the minutes and block count
 * come from the actual completed state, not from one nominal block.
 */
export function focusBlockMessage(advanced) {
  if (!advanced?.focusBlocksCompleted) return null;
  const rhythm = rhythmById(advanced.session?.rhythmId);
  const session = advanced.session;
  const inBreak = session?.phase === 'break';
  const blocks = advanced.focusBlocksCompleted;
  const completedMinutes = Math.round((Number(session?.completedFocusMs) || 0) / MINUTE_MS);
  const focusText =
    blocks > 1
      ? `${completedMinutes} Min. Fokus in ${blocks} Blöcken geschafft.`
      : `${completedMinutes} Min. Fokus geschafft.`;
  let meta;
  if (inBreak) {
    const breakLimitMs = rhythm.breakMinutes * MINUTE_MS;
    const remainingMs = Math.max(0, breakLimitMs - (Number(session?.phaseBaseMs) || 0));
    const remainingMinutes = Math.max(1, Math.ceil(remainingMs / MINUTE_MS));
    meta = `${focusText} ${remainingMinutes} Min. Pause läuft.`;
  } else {
    meta = `${focusText} Die Pause ist vorbei – weiter mit Fokus.`;
  }
  return {
    key: `focus-block-${session?.startedAtIso || 'session'}-${completedMinutes}`,
    kind: 'focus',
    title: 'Fokusblock beendet',
    meta,
    notificationTitle: 'Fokusblock beendet',
    notificationBody: meta,
  };
}
