import { BellRing, GraduationCap, ListTodo, X } from 'lucide-react';

const KIND_ICONS = {
  event: BellRing,
  task: ListTodo,
  learn: GraduationCap,
};

/** Floating reminder cards shown while the app is open. */
export default function ReminderToast({ reminders, onDismiss }) {
  if (!reminders.length) return null;

  return (
    <div className="reminder-stack" role="status" aria-live="polite">
      {reminders.map((item) => {
        const Icon = KIND_ICONS[item.kind] || BellRing;
        return (
          <section
            key={item.key}
            className="reminder-toast glass"
            data-lg-mobile
            aria-label={`Erinnerung: ${item.title}`}
          >
            <span className="reminder-toast__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <div className="reminder-toast__body">
              <p className="reminder-toast__kicker">{item.kicker}</p>
              <strong className="reminder-toast__title">{item.title}</strong>
              {item.meta ? <p className="reminder-toast__meta">{item.meta}</p> : null}
            </div>
            <button
              type="button"
              className="icon-btn icon-btn--quiet reminder-toast__close"
              onClick={() => onDismiss(item.key)}
              aria-label="Erinnerung schließen"
              title="Schließen"
            >
              <X size={16} />
            </button>
          </section>
        );
      })}
    </div>
  );
}
