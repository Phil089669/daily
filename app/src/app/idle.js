/**
 * Runs one task when the browser is idle, so background work never competes
 * with the first render. Falls back to a short timeout where
 * requestIdleCallback is not available.
 */
export function whenIdle(task, { timeout = 3000, fallbackDelay = 400 } = {}) {
  if (typeof window === 'undefined') return () => {};
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => task(), { timeout });
    return () => window.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(() => task(), fallbackDelay);
  return () => window.clearTimeout(id);
}
