/** Shared constants and pure helpers for the material dialog. */

export const MAX_TEXT = 30000;

export function pageIncluded(entry) {
  return entry?.included !== false;
}

/** All included pages of a recognized file as one text block. */
export function recognizedTextOf(result) {
  if (!result || result.status !== 'done') return '';
  return (result.pageTexts || [])
    .filter(pageIncluded)
    .map((entry) => String(entry.text || '').trim())
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

export function recognizedChars(result) {
  if (!result || result.status !== 'done') return 0;
  return (result.pageTexts || [])
    .filter(pageIncluded)
    .reduce((sum, entry) => sum + String(entry.text || '').trim().length, 0);
}

export function discardedPageCount(result) {
  if (!result || result.status !== 'done') return 0;
  return (result.pageTexts || []).filter((entry) => entry.included === false).length;
}
