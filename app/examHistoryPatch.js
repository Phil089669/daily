/**
 * Public-only labels and comparison guards for real exam results.
 *
 * The private app must stay byte-for-byte unchanged, so shared components and
 * grade helpers are not edited. The public Vite build applies these small text
 * transforms; private builds use the root config without them. The plugin
 * fails the public build when a transform no longer matches its source.
 */
const KIND_OLD = `                    {entry.kind === 'quiz'`;
const KIND_NEW = `                    {String(entry.libraryId || '').startsWith('exam-result') ? 'Prüfung' : entry.kind === 'quiz'`;

const DETAIL_OLD = `                    <span>
                      {dateLabel(entry.completedAt)} · {formatPointNumber(entry.earnedPoints)} von{' '}
                      {formatPointNumber(entry.totalPoints)} P. · {entry.percent} %
                    </span>`;
const DETAIL_NEW = `                    <span>
                      {String(entry.libraryId || '').startsWith('exam-result') ? (
                        <>
                          {dateLabel(entry.completedAt)}
                          {String(entry.libraryId || '').split('|')[1]
                            ? ' · Gefühl: ' + String(entry.libraryId || '').split('|')[1]
                            : ''}
                        </>
                      ) : (
                        <>
                          {dateLabel(entry.completedAt)} · {formatPointNumber(entry.earnedPoints)} von{' '}
                          {formatPointNumber(entry.totalPoints)} P. · {entry.percent} %
                        </>
                      )}
                    </span>`;

const CHART_OLD = `          <GradeHistoryChart history={learning.gradeHistory || []} limit={8} />`;
const CHART_NEW = `          {gradeHistory.entries.some(
            (entry) => !String(entry.libraryId || '').startsWith('exam-result'),
          ) || gradeHistory.entries.length === 0 ? (
            <GradeHistoryChart history={learning.gradeHistory || []} limit={8} />
          ) : (
            <p className="grade-history-empty">
              Noch keine Übungsbewertung gespeichert – dein Prüfungsergebnis steht unten im
              Notenverlauf.
            </p>
          )}`;

export function patchPublicLearnLibrary(code) {
  const input = String(code || '');
  if (
    !input.includes(KIND_OLD) ||
    !input.includes(DETAIL_OLD) ||
    !input.includes(CHART_OLD)
  ) {
    return input;
  }
  return input
    .replace(KIND_OLD, KIND_NEW)
    .replace(DETAIL_OLD, DETAIL_NEW)
    .replace(CHART_OLD, CHART_NEW);
}

const PREVIOUS_OLD = `export function findPreviousAttemptResult(
  history,
  { excludeAttemptId = '', kind = '', libraryId = '', subjectId = '' } = {},
) {
  const entries = sortedHistory(history).filter((entry) => entry.attemptId !== excludeAttemptId);
  if (!entries.length) return null;
  if (libraryId) {`;
const PREVIOUS_NEW = `export function findPreviousAttemptResult(
  history,
  { excludeAttemptId = '', kind = '', libraryId = '', subjectId = '' } = {},
) {
  const entries = sortedHistory(history).filter(
    (entry) =>
      entry.attemptId !== excludeAttemptId &&
      !String(entry.libraryId || '').startsWith('exam-result'),
  );
  if (!entries.length) return null;
  if (libraryId) {`;

export function patchPublicGrades(code) {
  const input = String(code || '');
  if (!input.includes(PREVIOUS_OLD)) return input;
  return input.replace(PREVIOUS_OLD, PREVIOUS_NEW);
}

export const PUBLIC_EXAM_HISTORY_PATCH = Object.freeze({
  kindOld: KIND_OLD,
  kindNew: KIND_NEW,
  detailOld: DETAIL_OLD,
  detailNew: DETAIL_NEW,
  chartOld: CHART_OLD,
  chartNew: CHART_NEW,
  previousOld: PREVIOUS_OLD,
  previousNew: PREVIOUS_NEW,
  marker: "startsWith('exam-result')",
});
