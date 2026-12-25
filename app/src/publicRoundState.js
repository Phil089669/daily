/**
 * Pure state decisions for the public round dialogs (Lernplan, Simulation).
 * Kept free of React/DOM so Escape/close and focus-reset behaviour is testable.
 */

// Closing (X or Escape) and discarding share this state machine:
// - "Runde schließen?" open -> cancel the question, keep the round and answers
// - finished round -> close
// - answered round -> ask before closing
// - untouched round -> close
export function nextDailyPlanRoundOnClose(round) {
  if (!round) return null;
  if (round.closeAsk) return { ...round, closeAsk: false };
  if (round.result) return null;
  const answers = round.answers && typeof round.answers === 'object' ? round.answers : {};
  if (Object.keys(answers).length > 0) return { ...round, closeAsk: true };
  return null;
}

// The simulation should move focus to the question only when the visible view
// changes (open/resume or another question) or to the result. Answering or
// flagging a question must keep focus on that control.
export function examFocusKey(session, result) {
  if (!session) return 'none';
  if (result) return `result:${session.id || 'session'}`;
  return `question:${session.id || 'session'}:${session.index || 0}`;
}
