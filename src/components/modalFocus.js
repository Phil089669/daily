/**
 * Pure focus-return decisions for the shared Modal. Kept free of React/DOM so
 * the safety rules can be tested directly.
 */
export function isInsideOpenDialog(element) {
  return Boolean(element && typeof element.closest === 'function' && element.closest('dialog[open]'));
}

export function chooseReturnFocus({ opener, fallback, activeNow, isUsable }) {
  if (isInsideOpenDialog(activeNow)) return null;
  const usable = typeof isUsable === 'function' ? isUsable : () => true;
  if (opener && usable(opener)) return opener;
  if (fallback && fallback !== opener && usable(fallback)) return fallback;
  return null;
}
