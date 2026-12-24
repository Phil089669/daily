/** Lightweight exam-day normalisation for profile/setup without the full exam-day module. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STEP_IDS = ['review', 'bring', 'leave', 'calm'];

export function isValidExamDateKey(value) {
  if (!DATE_RE.test(String(value || ''))) return false;
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function cleanDateKey(value) {
  return isValidExamDateKey(value) ? String(value) : '';
}

export function normalizeExamChecklist(value) {
  const list = Array.isArray(value) ? value : [];
  return STEP_IDS.filter((id) => list.includes(id));
}

export function normalizeExamDayState(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawChecklists =
    source.checklists && typeof source.checklists === 'object' && !Array.isArray(source.checklists)
      ? source.checklists
      : {};
  const checklists = {};
  for (const date of Object.keys(rawChecklists).sort().slice(-90)) {
    if (!cleanDateKey(date)) continue;
    const checks = normalizeExamChecklist(rawChecklists[date]);
    if (checks.length) checklists[date] = checks;
  }
  const rawClosures = Array.isArray(source.closures) ? source.closures : [];
  const closures = [];
  for (const value of rawClosures) {
    const date = cleanDateKey(value);
    if (!date || closures.includes(date)) continue;
    closures.push(date);
    if (closures.length >= 120) break;
  }
  closures.sort();
  return { checklists, closures };
}
