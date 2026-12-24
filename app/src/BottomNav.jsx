import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { NAV_ITEMS } from './navigation.js';

/**
 * Floating glass dock. One 48 px touch target per selected module plus
 * Settings. The row scrolls horizontally when many modules are active, the
 * active item stays centered and a silver lens slides behind it. Only the
 * lens position changes on navigation, so switching stays smooth.
 */
export default function BottomNav({ view, onNavigate, items = NAV_ITEMS }) {
  const [compact, setCompact] = useState(false);
  const [lens, setLens] = useState({ left: 0, width: 44 });
  const [edges, setEdges] = useState({ left: false, right: false });
  const navRef = useRef(null);
  const buttonRefs = useRef([]);
  const lensSheetRef = useRef(null);
  const activeId = view;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );
  const activeItem = items[activeIndex] || items[0];
  const orderKey = items.map((item) => item.id).join('|');

  const syncEdges = () => {
    const nav = navRef.current;
    if (!nav) return;
    const max = Math.max(0, nav.scrollWidth - nav.clientWidth);
    const next = { left: nav.scrollLeft > 4, right: max - nav.scrollLeft > 8 };
    setEdges((previous) =>
      previous.left === next.left && previous.right === next.right ? previous : next,
    );
  };

  const scrollDock = (direction) => {
    const nav = navRef.current;
    if (!nav) return;
    nav.scrollBy({ left: direction * Math.max(144, Math.round(nav.clientWidth * 0.65)) });
    syncEdges();
  };

  useEffect(() => {
    let lastY = window.scrollY || 0;
    let scheduled = false;
    const update = () => {
      scheduled = false;
      const y = window.scrollY || 0;
      const delta = y - lastY;
      if (y <= 24) {
        setCompact(false);
      } else if (delta > 6) {
        setCompact(true);
      } else if (delta < -6) {
        setCompact(false);
      }
      lastY = y;
    };
    const onScroll = () => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (typeof CSSStyleSheet !== 'function' || !('adoptedStyleSheets' in document)) {
      return undefined;
    }
    let sheet = null;
    try {
      sheet = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      lensSheetRef.current = sheet;
    } catch {
      lensSheetRef.current = null;
    }
    return () => {
      lensSheetRef.current = null;
      if (!sheet) return;
      try {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter((entry) => entry !== sheet);
      } catch {
        // The page is unloading; the sheet disappears with the document.
      }
    };
  }, []);

  useEffect(() => {
    try {
      lensSheetRef.current?.replaceSync(
        `.dc-dock{--dc-lens-left:${Math.round(lens.left)}px;--dc-lens-width:${Math.round(lens.width)}px;}`,
      );
    } catch {
      // Without constructable stylesheets the lens keeps its CSS fallback.
    }
  }, [lens.left, lens.width]);

  useLayoutEffect(() => {
    buttonRefs.current.length = items.length;
  }, [items.length]);

  useLayoutEffect(() => {
    const button = buttonRefs.current[activeIndex];
    const nav = navRef.current;
    if (!button || !nav) return undefined;
    const measure = () => {
      const maxScroll = Math.max(0, nav.scrollWidth - nav.clientWidth);
      const target = Math.max(
        0,
        Math.min(maxScroll, button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2),
      );
      if (Math.abs(nav.scrollLeft - target) > 1) {
        nav.scrollLeft = target;
      }
      const navRect = nav.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      setLens({
        left: buttonRect.left - navRect.left + buttonRect.width / 2 + nav.scrollLeft,
        width: buttonRect.width,
      });
      syncEdges();
    };
    measure();
    let observer = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(measure);
      observer.observe(nav);
    } else {
      window.addEventListener('resize', measure);
    }
    nav.addEventListener('scroll', syncEdges, { passive: true });
    window.addEventListener('resize', syncEdges);
    syncEdges();
    const initialPass = window.setTimeout(syncEdges, 200);
    return () => {
      observer?.disconnect();
      window.clearTimeout(initialPass);
      nav.removeEventListener('scroll', syncEdges);
      window.removeEventListener('resize', syncEdges);
      if (!observer) window.removeEventListener('resize', measure);
    };
  }, [activeIndex, compact, orderKey]);

  return (
    <div
      className={`dc-dock-wrap${compact ? ' is-compact' : ''}`}
      data-compact={compact ? 'true' : 'false'}
    >
      <span key={activeItem?.id} className="dc-dock__label" aria-hidden="true">
        {activeItem?.label}
      </span>
      <nav
        ref={navRef}
        className={`dc-dock${items.length > 6 ? ' dc-dock--scroll' : ''}`}
        aria-label="Hauptnavigation"
      >
        <span className="dc-dock__lens" aria-hidden="true" />
        {items.map((item, index) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                buttonRefs.current[index] = node;
              }}
              type="button"
              data-module-id={item.id}
              className={`dc-dock__item${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              onClick={() => onNavigate(item.id)}
            >
              <span className="dc-dock__icon" aria-hidden="true">
                <Icon size={20} strokeWidth={1.8} />
              </span>
            </button>
          );
        })}
      </nav>
      {edges.left ? (
        <button
          type="button"
          className="dc-dock__edge dc-dock__edge--left"
          aria-label="Vorherige Bereiche anzeigen"
          title="Vorherige Bereiche"
          onClick={() => scrollDock(-1)}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
      ) : null}
      {edges.right ? (
        <button
          type="button"
          className="dc-dock__edge dc-dock__edge--right"
          aria-label="Weitere Bereiche anzeigen"
          title="Weitere Bereiche"
          onClick={() => scrollDock(1)}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
