/**
 * Runs one task when the browser is idle, so background work never competes
 * with the first render. Falls back to a short timeout where
 * requestIdleCallback is not available. An optional delay keeps heavy
 * background chunks away from the first seconds after startup (Runde 26).
 */
export function whenIdle(task, { timeout = 3000, fallbackDelay = 400, delay = 0 } = {}) {
  if (typeof window === 'undefined') return () => {};
  let cancelled = false;
  let cancelIdle = () => {};
  let timer = 0;
  const schedule = () => {
    if (cancelled) return;
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => task(), { timeout });
      cancelIdle = () => window.cancelIdleCallback?.(id);
      return;
    }
    const id = window.setTimeout(() => task(), fallbackDelay);
    cancelIdle = () => window.clearTimeout(id);
  };
  if (delay > 0) timer = window.setTimeout(schedule, delay);
  else schedule();
  return () => {
    cancelled = true;
    if (timer) window.clearTimeout(timer);
    cancelIdle();
  };
}
