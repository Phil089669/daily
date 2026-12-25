/**
 * Runde 26: Motion engine for the public Dayclear app.
 *
 * - Works with CSS classes/data attributes only (CSP style-src 'self').
 * - Smooths numbers, newly inserted task rows and the visible check-off.
 * - Respects the stored switch "Bewegung reduzieren" and the system setting
 *   prefers-reduced-motion; low-power devices get a reduced effect set.
 * - Caps simultaneous count-ups and inserts so nothing stutters.
 */

export const COUNT_UP_MS = 240;
export const INSERT_MS = 220;
export const CHECK_DELAY_MS = 180;
export const COUNT_MAX = 4;
export const INSERT_MAX = 3;

const NUMBER_SELECTOR = [
  '.weekly-stat > strong',
  '.ring__center > strong',
  '.today-tile__value',
  '[data-dc-count]',
].join(', ');

const COUNT_PATTERN = /^(\s*)(\d+)([\s\S]*)$/;

/** Pure mode resolver so the same rules run in the app and in tests. */
export function resolveMotionMode({
  reduced = false,
  cores = 8,
  memory = 8,
  saveData = false,
  effectiveType = '',
} = {}) {
  if (reduced) return 'reduce';
  const connectionSlow = saveData === true || effectiveType === 'slow-2g' || effectiveType === '2g';
  if (Number(cores) <= 2 || Number(memory) <= 2 || connectionSlow) return 'low';
  return 'full';
}

/** Parses the leading number of a metric while keeping prefix and suffix. */
export function parseCountTarget(text) {
  const raw = String(text ?? '');
  const match = COUNT_PATTERN.exec(raw);
  if (!match) return null;
  const target = Number.parseInt(match[2], 10);
  if (!Number.isFinite(target)) return null;
  return {
    prefix: match[1],
    target,
    suffix: match[3],
    finalText: raw,
  };
}

/** Formats one count-up frame without changing the final text afterwards. */
export function formatCountFrame(parsed, value) {
  if (!parsed) return '';
  const clamped = Math.max(0, Math.min(parsed.target, Math.round(value)));
  let suffix = parsed.suffix;
  // Keep German plurals correct while counting ("1 Tag", not "1 Tage").
  if (clamped === 1 && /^\s*Tage\b/.test(suffix)) suffix = suffix.replace(/Tage/, 'Tag');
  return `${parsed.prefix}${clamped}${suffix}`;
}

let started = false;

function createStats() {
  if (typeof window === 'undefined') return null;
  if (!window.__dcMotionStats || typeof window.__dcMotionStats !== 'object') {
    window.__dcMotionStats = {
      mode: 'full',
      countUps: 0,
      inserts: 0,
      checkDelays: 0,
      skipped: 0,
    };
  }
  return window.__dcMotionStats;
}

function readMotionState() {
  const root = document.documentElement;
  let systemReduce = false;
  try {
    systemReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    systemReduce = false;
  }
  const storedReduce =
    root.dataset.dcMotion === 'reduce' || root.dataset.dcAppearanceMotion === 'reduce';
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const connection = nav.connection || {};
  return {
    reduced: storedReduce || systemReduce,
    cores: Number(nav.hardwareConcurrency) || 8,
    memory: Number(nav.deviceMemory) || 8,
    saveData: connection.saveData === true,
    effectiveType: String(connection.effectiveType || ''),
  };
}

/**
 * Starts the public motion engine once. Returns the live state reader for
 * callers that only need to know whether motion is allowed right now.
 */
export function initPublicMotion() {
  if (started || typeof window === 'undefined' || typeof document === 'undefined') {
    return { allowed: () => false, mode: () => 'full' };
  }
  started = true;

  const root = document.documentElement;
  const stats = createStats();
  const modeRef = { current: 'full' };
  const counted = new WeakSet();
  const activeCounts = new Map();
  const knownLists = new WeakSet();
  const pendingCounts = new WeakSet();
  const countObserver =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              countObserver.unobserve(entry.target);
              startCountUp(entry.target);
            }
          },
          { threshold: 0.15 },
        )
      : null;
  let activeInserts = 0;
  const activeInsertions = new Set();
  let pendingCheck = null;

  const updateMode = () => {
    const previous = modeRef.current;
    const mode = resolveMotionMode(readMotionState());
    modeRef.current = mode;
    if (mode === 'full') delete root.dataset.dcMotionMode;
    else root.dataset.dcMotionMode = mode;
    if (mode === 'low') root.dataset.dcPerf = 'low';
    else delete root.dataset.dcPerf;
    if (mode === 'reduce') root.dataset.dcReducedMotion = 'true';
    else delete root.dataset.dcReducedMotion;
    if (stats) {
      stats.mode = mode;
    }
    if (previous === 'full' && mode !== 'full') calmActiveEffects();
  };
  const allowed = () => modeRef.current === 'full';

  const finishCountUp = (el, record, cancelled = false) => {
    if (!activeCounts.has(el)) return;
    activeCounts.delete(el);
    if (record.raf) cancelAnimationFrame(record.raf);
    delete el.dataset.dcCounting;
    el.dataset.dcCounted = '1';
    counted.add(el);
    if (!cancelled && el.isConnected && el.textContent === record.lastWritten) {
      el.textContent = record.parsed.finalText;
    }
  };

  function runCountUp(el, parsed) {
    const record = {
      parsed,
      raf: 0,
      lastWritten: parsed.finalText,
      startedAt: performance.now(),
    };
    activeCounts.set(el, record);
    el.dataset.dcCounting = '1';
    if (stats) stats.countUps += 1;

    const tick = (now) => {
      if (!activeCounts.has(el) || !el.isConnected) {
        finishCountUp(el, record, true);
        return;
      }
      const progress = Math.min(1, Math.max(0, (now - record.startedAt) / COUNT_UP_MS));
      const eased = 1 - Math.pow(1 - progress, 3);
      if (progress >= 1) {
        record.lastWritten = parsed.finalText;
        finishCountUp(el, record);
        return;
      }
      const frame = formatCountFrame(parsed, parsed.target * eased);
      record.lastWritten = frame;
      if (el.textContent !== frame) el.textContent = frame;
      record.raf = requestAnimationFrame(tick);
    };
    record.raf = requestAnimationFrame(tick);
  }

  function startCountUp(el) {
    if (!el || !el.isConnected || counted.has(el) || activeCounts.has(el)) return;
    counted.add(el);
    pendingCounts.delete(el);
    if (!allowed()) {
      if (stats) stats.skipped += 1;
      return;
    }
    const parsed = parseCountTarget(el.textContent);
    if (!parsed || parsed.target < 2) return;
    if (activeCounts.size >= COUNT_MAX) {
      if (stats) stats.skipped += 1;
      return;
    }
    // Only count when the metric is actually on screen.
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    const visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < viewportHeight;
    if (!visible && countObserver && !pendingCounts.has(el)) {
      // Observe before marking so it can still count when scrolled into view.
      counted.delete(el);
      pendingCounts.add(el);
      countObserver.observe(el);
      return;
    }
    if (!visible) return;
    counted.delete(el);
    runCountUp(el, parsed);
  }

  function collectNumbers(container) {
    if (!container || container.nodeType !== 1) return;
    if (container.matches?.(NUMBER_SELECTOR)) startCountUp(container);
    container.querySelectorAll?.(NUMBER_SELECTOR).forEach((el) => startCountUp(el));
  }

  function animateInsert(row) {
    if (!row || !row.isConnected || row.dataset.dcInserting === '1') return;
    if (!allowed()) {
      if (stats) stats.skipped += 1;
      return;
    }
    if (activeInserts >= INSERT_MAX) {
      if (stats) stats.skipped += 1;
      return;
    }
    const height = row.getBoundingClientRect().height;
    if (!(height > 0)) return;
    row.dataset.dcInserting = '1';
    row.classList.add('dc-r26-insert');
    if (stats) stats.inserts += 1;
    activeInserts += 1;
    const record = { row, animation: null, timer: 0, done: false, cleanup: null };
    record.cleanup = () => {
      if (record.done) return;
      record.done = true;
      row.classList.remove('dc-r26-insert');
      delete row.dataset.dcInserting;
      activeInsertions.delete(record);
      activeInserts = Math.max(0, activeInserts - 1);
    };
    activeInsertions.add(record);
    let animation = null;
    if (typeof row.animate === 'function') {
      try {
        animation = row.animate(
          [{ height: '0px' }, { height: `${height}px` }],
          { duration: INSERT_MS, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' },
        );
      } catch {
        animation = null;
      }
    }
    record.animation = animation;
    if (animation?.finished?.then) {
      animation.finished.then(record.cleanup, record.cleanup);
    } else {
      record.timer = window.setTimeout(record.cleanup, INSERT_MS);
    }
  }

  function maybeAnimateListInsert(node) {
    if (!allowed()) return;
    if (!node.matches?.('.task-row')) return;
    const list = node.parentElement;
    if (!list || !list.classList.contains('task-list')) return;
    if (!knownLists.has(list)) return;
    animateInsert(node);
  }

  function onMutations(mutations) {
    const addedRows = [];
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        const el = mutation.target.parentElement;
        const record = el ? activeCounts.get(el) : null;
        if (record && el.textContent !== record.lastWritten) finishCountUp(el, record, true);
        continue;
      }
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches?.('.task-list')) knownLists.add(node);
        node.querySelectorAll?.('.task-list').forEach((list) => knownLists.add(list));
        if (node.matches?.('.task-row')) addedRows.push(node);
        collectNumbers(node);
      }
    }
    if (addedRows.length && addedRows.length <= INSERT_MAX) {
      for (const row of addedRows) maybeAnimateListInsert(row);
    }
  }

  function finishCheck(pending) {
    if (!pending || pending.done) return;
    pending.done = true;
    window.clearTimeout(pending.timer);
    if (pendingCheck === pending) pendingCheck = null;
    const { row, button } = pending;
    row.classList.remove('is-checking');
    delete row.dataset.dcChecking;
    if (!button.isConnected) return;
    button.dataset.dcCheckPass = '1';
    try {
      button.click();
    } finally {
      delete button.dataset.dcCheckPass;
    }
    if (!allowed()) return;
    window.requestAnimationFrame(() => {
      if (!row.isConnected || !row.classList.contains('is-done')) return;
      row.classList.add('dc-r26-just-done');
      window.setTimeout(() => row.classList.remove('dc-r26-just-done'), 260);
    });
  }

  /** Runde 26: Beim Wechsel auf reduzierte Bewegung oder Low-Power laufende
   *  Effekte sofort auf ihren Endzustand bringen (kein Weiterzählen, kein
   *  Hängenbleiben eines Häkchens, kein halb eingeschobener Eintrag). */
  function calmActiveEffects() {
    for (const [el, record] of [...activeCounts.entries()]) {
      activeCounts.delete(el);
      if (record.raf) cancelAnimationFrame(record.raf);
      delete el.dataset.dcCounting;
      el.dataset.dcCounted = '1';
      counted.add(el);
      if (el.isConnected) el.textContent = record.parsed.finalText;
    }
    for (const record of [...activeInsertions]) {
      if (record.animation?.cancel) {
        try {
          record.animation.cancel();
        } catch {
          // Schon beendet.
        }
      }
      if (record.timer) window.clearTimeout(record.timer);
      record.cleanup?.();
    }
    if (pendingCheck) finishCheck(pendingCheck);
    document.querySelectorAll('.task-row.is-checking').forEach((row) => {
      row.classList.remove('is-checking');
      delete row.dataset.dcChecking;
    });
  }

  function onDocumentClick(event) {
    if (event.defaultPrevented || event.button > 0) return;
    const target = event.target;
    const button = target?.closest?.('.task-row .check');
    if (!button) return;
    if (button.dataset.dcCheckPass === '1') {
      delete button.dataset.dcCheckPass;
      return;
    }
    if (button.getAttribute('aria-checked') !== 'false') return;
    const row = button.closest('.task-row');
    if (!row) return;
    if (row.dataset.dcChecking === '1') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!allowed()) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    row.dataset.dcChecking = '1';
    row.classList.add('is-checking');
    if (stats) stats.checkDelays += 1;
    const pending = { row, button, timer: 0, done: false };
    pending.timer = window.setTimeout(() => finishCheck(pending), CHECK_DELAY_MS);
    pendingCheck = pending;
  }

  updateMode();
  const attrObserver = new MutationObserver(updateMode);
  attrObserver.observe(root, {
    attributes: true,
    attributeFilter: ['data-dc-motion', 'data-dc-appearance-motion'],
  });
  try {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.addEventListener) mq.addEventListener('change', updateMode);
    else if (mq?.addListener) mq.addListener(updateMode);
  } catch {
    // Media query listeners are optional.
  }

  const domObserver = new MutationObserver(onMutations);
  domObserver.observe(document.body || root, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  document.addEventListener('click', onDocumentClick, true);

  // Keep the first paint animation-free; motion starts after two frames.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.querySelectorAll('.task-list').forEach((list) => knownLists.add(list));
      root.dataset.dcMotionReady = '1';
      try {
        performance.mark?.('dayclear:motion-ready');
      } catch {
        // Optional mark.
      }
      collectNumbers(document.body);
    });
  });

  return { allowed, mode: () => modeRef.current };
}
