/**
 * Scrolls the first element for `selector` to just below the sticky top bar.
 * Used by public views that live below intro cards, where scrolling to the
 * page top would hide the content the action just opened.
 */
export function scrollIntoViewBelowTopbar(
  selector,
  { gap = 10, win = window, doc = document } = {},
) {
  const run = () => {
    if (!doc || typeof doc.querySelector !== 'function') return;
    const node = doc.querySelector(selector);
    if (!node) return;
    const bar = doc.querySelector('.topbar');
    const barRect =
      bar && typeof bar.getBoundingClientRect === 'function' ? bar.getBoundingClientRect() : null;
    const barBottom = barRect && Number.isFinite(barRect.bottom) ? Math.max(0, barRect.bottom) : 0;
    const rect = node.getBoundingClientRect();
    const top = Math.max(0, Math.round(win.scrollY + rect.top - barBottom - gap));
    win.scrollTo?.({ top, behavior: 'auto' });
  };
  if (win && typeof win.requestAnimationFrame === 'function') {
    win.requestAnimationFrame(run);
  } else {
    run();
  }
}

/**
 * Public learning views keep their tab bar in view. When a Probeprüfung phase
 * changes, align the tab bar under the top bar so the learner can still switch
 * tabs; without a tab bar, fall back to the probe panel itself.
 */
export function scrollProbeIntoView(
  fallbackSelector,
  { gap = 8, win = window, doc = document } = {},
) {
  const hasTabs =
    doc && typeof doc.querySelector === 'function' && Boolean(doc.querySelector('.learn-tabs'));
  scrollIntoViewBelowTopbar(hasTabs ? '.learn-tabs' : fallbackSelector, { gap, win, doc });
}
