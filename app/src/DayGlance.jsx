import { useEffect, useMemo, useState } from 'react';
import { MoonStar, Sun, X } from 'lucide-react';
import { buildDayGlance, dismissGlance, glanceDismissKey, isGlanceDismissed } from './dayGlance.js';

/**
 * Quiet inline morning/evening strip. It only appears in the morning and in
 * the evening, never sends a notification and can be dismissed for the
 * current period without coming back until the next one.
 */
export default function DayGlance({
  state,
  today,
  showLearning = true,
  showTasks = true,
  showTimetable = true,
}) {
  const [now, setNow] = useState(() => new Date());
  const [dismissedKey, setDismissedKey] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const minuteKey = Math.floor(now.getTime() / 60000);
  const glance = useMemo(
    () =>
      buildDayGlance(state, today, new Date(minuteKey * 60000), {
        showLearning,
        showTasks,
        showTimetable,
      }),
    [state, today, minuteKey, showLearning, showTasks, showTimetable],
  );
  if (!glance) return null;

  let storage = null;
  try {
    storage = typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    storage = null;
  }
  const currentKey = glanceDismissKey(today, glance.period);
  if (dismissedKey === currentKey || isGlanceDismissed(storage, today, glance.period)) return null;

  const Icon = glance.period === 'morning' ? Sun : MoonStar;
  const hide = () => {
    dismissGlance(storage, today, glance.period);
    setDismissedKey(currentKey);
  };

  return (
    <section
      className="glass dc-glance"
      aria-label={glance.title}
      data-day-glance
      data-day-glance-period={glance.period}
    >
      <span className="dc-glance__icon" aria-hidden="true">
        <Icon size={17} />
      </span>
      <div className="dc-glance__copy">
        <strong>{glance.title}</strong>
        <p className="dc-glance__text">{glance.text}</p>
        <p className="dc-glance__tip">{glance.tip}</p>
      </div>
      <button
        type="button"
        className="icon-btn icon-btn--quiet dc-glance__dismiss"
        onClick={hide}
        aria-label={`${glance.title} ausblenden`}
        title="Ausblenden"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </section>
  );
}
