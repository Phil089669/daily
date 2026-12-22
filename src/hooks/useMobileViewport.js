import { useEffect } from 'react';

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"]';

export function isEditableElement(element) {
  return Boolean(
    element &&
      typeof element.matches === 'function' &&
      element.matches(EDITABLE_SELECTOR),
  );
}

/**
 * Keeps the app inside the visible viewport on phones. The visual viewport
 * shrinks when the keyboard opens; CSS uses --app-height and --vv-top to keep
 * inputs, dialogs and actions reachable.
 */
export default function useMobileViewport() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let baseline = Math.max(window.innerHeight || 0, viewport?.height || 0);
    let baselineWidth = window.innerWidth;
    let revealTimer = 0;
    let focusOutTimer = 0;

    const visualMetrics = () => {
      const height = Math.round(viewport?.height || window.innerHeight || 0);
      const offsetTop = Math.max(0, Math.round(viewport?.offsetTop || 0));
      const inset = Math.max(0, Math.round(baseline - height - offsetTop));
      return { height, offsetTop, inset };
    };

    const apply = () => {
      if (window.innerWidth !== baselineWidth) {
        baselineWidth = window.innerWidth;
        baseline = Math.max(window.innerHeight || 0, viewport?.height || 0);
      }
      const editable = isEditableElement(document.activeElement);
      if (!editable) baseline = Math.max(baseline, window.innerHeight || 0, viewport?.height || 0);
      const { height, offsetTop, inset } = visualMetrics();
      root.style.setProperty('--app-height', `${height}px`);
      root.style.setProperty('--vv-top', `${offsetTop}px`);
      const keyboardOpen = editable && inset > 120;
      root.classList.toggle('keyboard-open', keyboardOpen);
    };

    const revealActive = () => {
      const active = document.activeElement;
      if (!isEditableElement(active)) return;
      const { height, offsetTop, inset } = visualMetrics();
      if (inset <= 120) return;
      try {
        active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      } catch {
        active.scrollIntoView?.();
      }
      const rect = active.getBoundingClientRect();
      const visibleTop = offsetTop + 8;
      const visibleBottom = offsetTop + height - 8;
      if (rect.bottom > visibleBottom) {
        window.scrollBy(0, rect.bottom - visibleBottom + 12);
      } else if (rect.top < visibleTop) {
        window.scrollBy(0, rect.top - visibleTop - 12);
      }
    };

    const scheduleReveal = () => {
      window.clearTimeout(revealTimer);
      revealTimer = window.setTimeout(revealActive, 320);
    };

    const handleViewportChange = () => {
      apply();
      if (isEditableElement(document.activeElement)) scheduleReveal();
    };

    const handleFocusIn = (event) => {
      if (!isEditableElement(event.target)) return;
      window.clearTimeout(focusOutTimer);
      apply();
      scheduleReveal();
    };

    const handleFocusOut = () => {
      window.clearTimeout(focusOutTimer);
      focusOutTimer = window.setTimeout(() => {
        if (!isEditableElement(document.activeElement)) {
          root.classList.remove('keyboard-open');
          window.clearTimeout(revealTimer);
        }
        apply();
      }, 120);
    };

    const handleOrientation = () => {
      baselineWidth = -1;
      apply();
    };

    apply();
    viewport?.addEventListener('resize', handleViewportChange);
    viewport?.addEventListener('scroll', handleViewportChange);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleOrientation);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(focusOutTimer);
      viewport?.removeEventListener('resize', handleViewportChange);
      viewport?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleOrientation);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);
}
