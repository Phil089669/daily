import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  Check,
  GraduationCap,
  ListTodo,
  Moon,
  ShieldCheck,
} from 'lucide-react';
import CardHead from '../../../src/components/CardHead.jsx';
import { REMINDER_LEADS, normalizeReminders } from '../../../src/data/settings.js';
import {
  notificationPermission,
  requestNotificationPermission,
} from '../../../src/lib/reminders.js';
import SettingsSwitch from './SettingsSwitch.jsx';
import { notificationNote } from './notificationMessages.js';

export default function RemindersSection({
  reminders,
  onChangeReminders,
  learningSelected,
}) {
  const [permission, setPermission] = useState(() => notificationPermission());
  const [asking, setAsking] = useState(false);
  const [permissionNote, setPermissionNote] = useState('');
  const quietSameTime =
    reminders.quietEnabled && reminders.quietStart === reminders.quietEnd;

  useEffect(() => {
    const refresh = () => setPermission(notificationPermission());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const askNotifications = async () => {
    setAsking(true);
    setPermissionNote('');
    const result = await requestNotificationPermission();
    setPermission(result);
    setAsking(false);
    setPermissionNote(notificationNote(result, 'request'));
  };

  const updateReminder = (patch) => {
    // Normalise at the state boundary so the visible fields and the reminder
    // engine never disagree (for example after clearing a time input).
    onChangeReminders(normalizeReminders({ ...reminders, ...patch }));
  };

  const toggleBrowserNotifications = async (value) => {
    updateReminder({ browserNotificationsEnabled: value });
    if (!value) {
      setPermissionNote(notificationNote(permission, 'off'));
      return;
    }
    if (permission === 'default') {
      await askNotifications();
      return;
    }
    setPermissionNote(notificationNote(permission, 'toggle'));
  };

  return (
      <section className="card glass settings-section" aria-labelledby="reminders-title">
        <CardHead
          icon={BellRing}
          tone="amber"
          titleId="reminders-title"
          title="Erinnerungen"
          subtitle={
            learningSelected
              ? 'Ruhige Hinweise auf Termine, Aufgaben und Lernen – nur auf diesem Gerät.'
              : 'Ruhige Hinweise auf Termine und Aufgaben – nur auf diesem Gerät.'
          }
          action={
            <span className={`pill${reminders.enabled ? ' pill--accent' : ''}`}>
              {reminders.enabled ? 'An' : 'Aus'}
            </span>
          }
        />

        <div className="settings-row settings-row--toggle">
          <div className="settings-row__text">
            <strong id="reminder-switch-label">Erinnerungen</strong>
            <p>Alle Erinnerungen zusammen ein- oder ausschalten.</p>
          </div>
          <SettingsSwitch
            checked={reminders.enabled}
            onChange={(value) => updateReminder({ enabled: value })}
            labelledBy="reminder-switch-label"
          />
        </div>

        <div className={`settings-row settings-row--reminder${reminders.enabled ? '' : ' is-disabled'}`}>
          <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
            <CalendarClock size={17} />
          </span>
          <div className="settings-row__text">
            <strong id="reminder-events-label">Termine</strong>
            <p>Erinnert vor Beginn eines Termins. Standard: 15 Minuten vorher.</p>
          </div>
          <div className="reminder-type-controls">
            <div className="reminder-type-time">
              <span className="reminder-control-label" id="reminder-event-lead-label">
                Vorlauf
              </span>
              <div
                className="segmented reminder-leads"
                role="group"
                aria-labelledby="reminder-event-lead-label"
              >
                {REMINDER_LEADS.map((lead) => (
                  <button
                    key={lead}
                    type="button"
                    className={`segmented__btn${
                      reminders.eventLeadMinutes === lead ? ' is-active' : ''
                    }`}
                    aria-pressed={reminders.eventLeadMinutes === lead}
                    disabled={!reminders.enabled || !reminders.eventsEnabled}
                    onClick={() => updateReminder({ eventLeadMinutes: lead })}
                  >
                    {lead} Min.
                  </button>
                ))}
              </div>
            </div>
            <SettingsSwitch
              checked={reminders.eventsEnabled}
              onChange={(value) => updateReminder({ eventsEnabled: value })}
              labelledBy="reminder-events-label"
              disabled={!reminders.enabled}
            />
          </div>
        </div>

        <div className={`settings-row settings-row--reminder${reminders.enabled ? '' : ' is-disabled'}`}>
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <ListTodo size={17} />
          </span>
          <div className="settings-row__text">
            <strong id="reminder-tasks-label">Aufgaben</strong>
            <p>Erinnert am Fälligkeitstag an offene Aufgaben.</p>
          </div>
          <div className="reminder-type-controls">
            <label className="reminder-time-field" htmlFor="reminder-task-time">
              <span>Am Tag um</span>
              <input
                id="reminder-task-time"
                type="time"
                className="settings-time-input"
                value={reminders.taskTime}
                disabled={!reminders.enabled || !reminders.tasksEnabled}
                onChange={(event) => updateReminder({ taskTime: event.target.value })}
              />
            </label>
            <SettingsSwitch
              checked={reminders.tasksEnabled}
              onChange={(value) => updateReminder({ tasksEnabled: value })}
              labelledBy="reminder-tasks-label"
              disabled={!reminders.enabled}
            />
          </div>
        </div>

        {learningSelected ? (
        <div className={`settings-row settings-row--reminder${reminders.enabled ? '' : ' is-disabled'}`}>
          <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
            <GraduationCap size={17} />
          </span>
          <div className="settings-row__text">
            <strong id="reminder-learn-label">Lernen</strong>
            <p>Täglicher Lern-Blick zur gewählten Uhrzeit, sobald Lerninhalte vorhanden sind.</p>
          </div>
          <div className="reminder-type-controls">
            <label className="reminder-time-field" htmlFor="reminder-learn-time">
              <span>Uhrzeit</span>
              <input
                id="reminder-learn-time"
                type="time"
                className="settings-time-input"
                value={reminders.learnTime}
                disabled={!reminders.enabled || !reminders.learnEnabled}
                onChange={(event) => updateReminder({ learnTime: event.target.value })}
              />
            </label>
            <SettingsSwitch
              checked={reminders.learnEnabled}
              onChange={(value) => updateReminder({ learnEnabled: value })}
              labelledBy="reminder-learn-label"
              disabled={!reminders.enabled}
            />
          </div>
        </div>
        ) : null}

        <div className={`settings-row settings-row--reminder${reminders.enabled ? '' : ' is-disabled'}`}>
          <span className="icon-tile icon-tile--sm tone-indigo" aria-hidden="true">
            <Moon size={17} />
          </span>
          <div className="settings-row__text">
            <strong id="reminder-quiet-label">Ruhige Zeiten</strong>
            <p>
              {learningSelected
                ? 'In dieser Zeit kommt nichts. Aufgaben und Lernen warten bis zum Ende der Ruhezeit; Termine nur, solange sie noch nicht begonnen haben.'
                : 'In dieser Zeit kommt nichts. Aufgaben warten bis zum Ende der Ruhezeit; Termine nur, solange sie noch nicht begonnen haben.'}
            </p>
          </div>
          <div className="reminder-type-controls reminder-type-controls--quiet">
            <div className="quiet-controls">
              <label className="reminder-time-field" htmlFor="reminder-quiet-start">
                <span>Von</span>
                <input
                  id="reminder-quiet-start"
                  type="time"
                  className="settings-time-input"
                  value={reminders.quietStart}
                  disabled={!reminders.enabled || !reminders.quietEnabled}
                  onChange={(event) => updateReminder({ quietStart: event.target.value })}
                />
              </label>
              <label className="reminder-time-field" htmlFor="reminder-quiet-end">
                <span>bis</span>
                <input
                  id="reminder-quiet-end"
                  type="time"
                  className="settings-time-input"
                  value={reminders.quietEnd}
                  disabled={!reminders.enabled || !reminders.quietEnabled}
                  onChange={(event) => updateReminder({ quietEnd: event.target.value })}
                />
              </label>
            </div>
            <SettingsSwitch
              checked={reminders.quietEnabled}
              onChange={(value) => updateReminder({ quietEnabled: value })}
              labelledBy="reminder-quiet-label"
              disabled={!reminders.enabled}
            />
          </div>
        </div>
        {quietSameTime ? (
          <p className="settings-note settings-note--inline" role="status">
            Von und bis sind gleich – die ruhigen Zeiten sind damit ausgeschaltet.
          </p>
        ) : null}

        <div className="settings-row settings-row--reminder">
          <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
            <Bell size={17} />
          </span>
          <div className="settings-row__text">
            <strong id="reminder-browser-label">Browser-Benachrichtigungen</strong>
            <p>
              Ruhige System-Hinweise am Blockende im Fokus-Timer und bei fälligen Aufgaben. Ohne
              Erlaubnis erscheinen Hinweise nur innerhalb von Dayclear. Auf dem Handy ist die
              installierte App am zuverlässigsten.
            </p>
          </div>
          <div className="reminder-type-controls">
            <SettingsSwitch
              checked={reminders.browserNotificationsEnabled !== false}
              onChange={toggleBrowserNotifications}
              labelledBy="reminder-browser-label"
            />
            {permission === 'granted' ? (
              <span className="settings-done">
                <Check size={15} aria-hidden="true" />
                Erlaubt
              </span>
            ) : permission === 'denied' ? (
              <span className="pill">Im Browser blockiert</span>
            ) : permission === 'unsupported' ? (
              <span className="pill">Nicht unterstützt</span>
            ) : (
              <button
                type="button"
                className="btn btn--soft btn--sm settings-row__btn"
                data-notification-request
                onClick={askNotifications}
                disabled={asking}
              >
                <Bell size={15} aria-hidden="true" />
                {asking ? 'Wird angefragt…' : 'Benachrichtigungen erlauben'}
              </button>
            )}
          </div>
        </div>
        {permission === 'denied' ? (
          <p className="settings-note settings-note--inline">
            Benachrichtigungen sind für diese Seite im Browser blockiert. Du kannst das in den
            Browser-Einstellungen ändern; innerhalb von Dayclear erscheinen Erinnerungen
            weiterhin.
          </p>
        ) : null}
        {permissionNote ? (
          <p className="settings-permission-note" role="status">
            {permissionNote}
          </p>
        ) : null}

        <p className="settings-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Erinnerungen laufen nur, solange Dayclear geöffnet oder im Hintergrund offen ist – auch
          als installierte App. Ist die App ganz geschlossen, kommt nichts; dafür müssten
          Nachrichten über das Internet geschickt werden. Alles bleibt lokal auf diesem Gerät,
          ohne Konto.
        </p>
      </section>
  );
}
