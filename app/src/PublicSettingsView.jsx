import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  BookOpen,
  CalendarClock,
  Check,
  FolderOpen,
  GraduationCap,
  Info,
  ListTodo,
  Moon,
  Palette,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import AiPanel from '../../src/components/AiPanel.jsx';
import BackupSection from '../../src/components/BackupSection.jsx';
import CardHead from '../../src/components/CardHead.jsx';
import InstallCard from '../../src/components/InstallCard.jsx';
import { DESIGNS, REMINDER_LEADS, normalizeReminders } from '../../src/data/settings.js';
import {
  notificationPermission,
  requestNotificationPermission,
} from '../../src/lib/reminders.js';
import { normalizeFirstName } from '../../src/lib/setup.js';
import {
  PUBLIC_GRADES,
  PUBLIC_GRADUATIONS,
  PUBLIC_SCHOOL_TYPES,
  PUBLIC_STATES,
} from './publicSetup.js';

/** Small pure-CSS mockup that shows the character of each design. */
function DesignPreview({ id }) {
  return (
    <span className={`design-preview design-preview--${id}`} aria-hidden="true">
      <span className="dp-glow dp-glow--a" />
      <span className="dp-glow dp-glow--b" />
      <span className="dp-glow dp-glow--c" />
      <span className="dp-window">
        <span className="dp-rail">
          <i className="dp-dot" />
          <i />
          <i className="is-active" />
          <i />
          <i />
        </span>
        <span className="dp-content">
          <span className="dp-topbar">
            <i />
            <i />
          </span>
          <span className="dp-hero" />
          <span className="dp-tiles">
            <i />
            <i />
            <i />
          </span>
        </span>
      </span>
    </span>
  );
}

function SettingsSwitch({ checked, onChange, labelledBy, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      className={`switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    >
      <span className="switch__thumb" aria-hidden="true" />
    </button>
  );
}

export default function PublicSettingsView({
  design,
  onChangeDesign,
  reminders,
  onChangeReminders,
  onNavigate,
  onChangeName,
  onChangeProfile,
  state,
  onImportTasks,
  onImportProject,
  canInstall = false,
  installed = false,
  onInstall,
  requestConfirm,
  backupStatus,
  onBackupStatusChange,
}) {
  const [permission, setPermission] = useState(() => notificationPermission());
  const [asking, setAsking] = useState(false);
  const [permissionNote, setPermissionNote] = useState('');
  const [nameDraft, setNameDraft] = useState(() => state?.meta?.ownerName || '');
  const [nameSaved, setNameSaved] = useState(false);
  const [profileDraft, setProfileDraft] = useState(() => ({
    grade: state?.meta?.grade || '',
    schoolState: state?.meta?.schoolState || '',
    schoolType: state?.meta?.schoolType || '',
    graduation: state?.meta?.graduation || '',
  }));
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setNameDraft(state?.meta?.ownerName || '');
  }, [state?.meta?.ownerName]);

  useEffect(() => {
    setProfileDraft({
      grade: state?.meta?.grade || '',
      schoolState: state?.meta?.schoolState || '',
      schoolType: state?.meta?.schoolType || '',
      graduation: state?.meta?.graduation || '',
    });
  }, [state?.meta?.grade, state?.meta?.schoolState, state?.meta?.schoolType, state?.meta?.graduation]);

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
    if (result === 'granted') {
      setPermissionNote(
        'Benachrichtigungen sind erlaubt. Tagesklar kann dich jetzt zusätzlich als System-Hinweis erinnern, solange die App geöffnet oder im Hintergrund offen ist.',
      );
    } else if (result === 'denied') {
      setPermissionNote(
        'Benachrichtigungen wurden nicht erlaubt. Du kannst das in den Browser-Einstellungen für diese Seite ändern; innerhalb von Tagesklar erscheinen Erinnerungen weiterhin.',
      );
    } else if (result === 'unsupported') {
      setPermissionNote(
        'Dieser Browser unterstützt keine System-Benachrichtigungen. Erinnerungen erscheinen innerhalb von Tagesklar.',
      );
    }
  };

  const updateReminder = (patch) => {
    // Normalise at the state boundary so the visible fields and the reminder
    // engine never disagree (for example after clearing a time input).
    onChangeReminders(normalizeReminders({ ...reminders, ...patch }));
  };
  const quietSameTime =
    reminders.quietEnabled && reminders.quietStart === reminders.quietEnd;
  const subjectsCount = Array.isArray(state?.learning?.subjects)
    ? state.learning.subjects.length
    : 0;
  const examsCount = Array.isArray(state?.learning?.exams) ? state.learning.exams.length : 0;
  const savedName = state?.meta?.ownerName || '';
  const nameDirty = normalizeFirstName(nameDraft) !== savedName;
  const profileDirty =
    profileDraft.grade !== (state?.meta?.grade || '') ||
    profileDraft.schoolState !== (state?.meta?.schoolState || '') ||
    profileDraft.schoolType !== (state?.meta?.schoolType || '') ||
    profileDraft.graduation !== (state?.meta?.graduation || '');

  const handleNameSubmit = (event) => {
    event.preventDefault();
    if (!onChangeName) return;
    onChangeName(nameDraft);
    setNameSaved(true);
  };

  const handleProfileSubmit = (event) => {
    event.preventDefault();
    if (!onChangeProfile) return;
    onChangeProfile(profileDraft);
    setProfileSaved(true);
  };

  const updateProfile = (patch) => {
    setProfileDraft((previous) => ({ ...previous, ...patch }));
    setProfileSaved(false);
  };

  return (
    <div className="view settings-view">
      <section className="settings-hero glass" aria-labelledby="settings-hero-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <Sparkles size={13} aria-hidden="true" />
            Einstellungen
          </span>
          <h2 id="settings-hero-title">Dein Profil. Deine Daten.</h2>
          <p>
            Passe Name, Klasse, Fächer und Prüfungen an, wähle das Design, richte deinen
            KI-Zugang ein, stelle Erinnerungen ein und installiere Tagesklar aufs Handy. Alles
            bleibt in diesem Browser auf diesem Gerät gespeichert; für ein anderes Gerät gibt es
            eine Sicherungsdatei.
          </p>
        </div>
        <span className="icon-tile tone-violet settings-hero__icon" aria-hidden="true">
          <Palette size={22} />
        </span>
      </section>

      <section className="card glass settings-section" aria-labelledby="profile-title">
        <CardHead
          icon={User}
          tone="blue"
          titleId="profile-title"
          title="Profil & Einrichtung"
          subtitle="Name, Klasse, Fächer und Prüfungen – jederzeit änderbar."
        />

        <form className="settings-profile-form" onSubmit={handleNameSubmit}>
          <div className="field">
            <label htmlFor="settings-owner-name">Vorname</label>
            <input
              id="settings-owner-name"
              type="text"
              value={nameDraft}
              onChange={(event) => {
                setNameDraft(event.target.value);
                setNameSaved(false);
              }}
              placeholder="Dein Vorname"
              maxLength={40}
              autoComplete="given-name"
            />
          </div>
          <button
            type="submit"
            className="btn btn--soft btn--sm"
            disabled={!nameDirty || !onChangeName}
          >
            <Check size={15} aria-hidden="true" />
            Name speichern
          </button>
        </form>
        {nameSaved ? (
          <p className="settings-permission-note" role="status">
            Name gespeichert.
          </p>
        ) : null}

        <form className="settings-profile-form" onSubmit={handleProfileSubmit}>
          <div className="public-settings-profile-grid">
            <div className="field">
              <label htmlFor="settings-grade">Klasse</label>
              <select
                id="settings-grade"
                value={profileDraft.grade}
                onChange={(event) => updateProfile({ grade: event.target.value })}
              >
                <option value="">Klasse wählen</option>
                {PUBLIC_GRADES.map((value) => (
                  <option key={value} value={value}>
                    Klasse {value}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settings-graduation">Abschlussart (freiwillig)</label>
              <select
                id="settings-graduation"
                value={profileDraft.graduation}
                onChange={(event) => updateProfile({ graduation: event.target.value })}
              >
                {PUBLIC_GRADUATIONS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settings-school-state">Bundesland (freiwillig)</label>
              <select
                id="settings-school-state"
                value={profileDraft.schoolState}
                onChange={(event) => updateProfile({ schoolState: event.target.value })}
              >
                <option value="">Keine Angabe</option>
                {PUBLIC_STATES.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settings-school-type">Schulart (freiwillig)</label>
              <select
                id="settings-school-type"
                value={profileDraft.schoolType}
                onChange={(event) => updateProfile({ schoolType: event.target.value })}
              >
                <option value="">Keine Angabe</option>
                {PUBLIC_SCHOOL_TYPES.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="btn btn--soft btn--sm"
            disabled={!profileDirty || !onChangeProfile}
          >
            <Check size={15} aria-hidden="true" />
            Klasse &amp; Abschluss speichern
          </button>
        </form>
        {profileSaved ? (
          <p className="settings-permission-note" role="status">
            Profil gespeichert.
          </p>
        ) : null}

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-violet" aria-hidden="true">
            <BookOpen size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Fächer &amp; Prüfungen</strong>
            <p>
              {subjectsCount} {subjectsCount === 1 ? 'Fach' : 'Fächer'} · {examsCount}{' '}
              {examsCount === 1 ? 'Prüfung' : 'Prüfungen'} eingetragen. Fächer und Prüfungen
              legst du unter Lernen an oder änderst sie dort.
            </p>
          </div>
          <div className="settings-profile-actions">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onNavigate('learn', 'subjects')}
            >
              Fächer
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onNavigate('learn', 'exams')}
            >
              Prüfungen
            </button>
          </div>
        </div>

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <FolderOpen size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Lernunterlagen</strong>
            <p>
              Materialien, Lernzettel und Karteikarten findest du unter Lernen. Die KI richtest du
              oben mit deinem Schlüssel ein. Fotos und Texte bleiben in diesem Browser.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--soft btn--sm settings-row__btn"
            onClick={() => onNavigate('learn', 'materials')}
          >
            Materialien
          </button>
        </div>

        <p className="settings-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Erinnerungen stellst du weiter unten ein. Name und Einrichtung bleiben in diesem Browser
          gespeichert.
        </p>
      </section>

      <section className="card glass settings-section" aria-labelledby="weekly-settings-title">
        <CardHead
          icon={CalendarClock}
          tone="teal"
          titleId="weekly-settings-title"
          title="Wochenübersicht"
          subtitle="Die letzten sieben Tage im Rückblick."
        />

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <CalendarClock size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Was in dieser Woche lief</strong>
            <p>
              Erledigte Aufgaben, Lernzeit und Tagesabschluss – ehrlich gezählt, ohne
              Schätzwerte. Tage ohne Eintrag bleiben leer.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--soft btn--sm settings-row__btn"
            onClick={() => onNavigate('weekly')}
          >
            Ansehen
          </button>
        </div>
      </section>

      <section className="card glass settings-section" aria-labelledby="design-title">
        <CardHead
          icon={Palette}
          tone="violet"
          titleId="design-title"
          title="Design"
          subtitle="Die Auswahl gilt sofort und bleibt in diesem Browser gespeichert."
        />

        <div className="design-grid" role="group" aria-labelledby="design-title">
          {DESIGNS.map((item) => {
            const active = design === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`design-card${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => onChangeDesign(item.id)}
              >
                <DesignPreview id={item.id} />
                <span className="design-card__body">
                  <span className="design-card__title-row">
                    <strong>{item.name}</strong>
                    {item.badge ? (
                      <span className={`pill${item.isDefault ? ' pill--accent' : ''}`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="design-card__text">{item.description}</span>
                  <span className="design-card__state">
                    <span className="design-radio" aria-hidden="true">
                      {active ? <Check size={14} strokeWidth={3.2} /> : null}
                    </span>
                    {active ? 'Ausgewählt' : 'Auswählen'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <AiPanel
        state={state}
        onImportTasks={onImportTasks}
        onImportProject={onImportProject}
        onNavigate={onNavigate}
      />

      <section className="card glass settings-section" aria-labelledby="reminders-title">
        <CardHead
          icon={BellRing}
          tone="amber"
          titleId="reminders-title"
          title="Erinnerungen"
          subtitle="Ruhige Hinweise auf Termine, Aufgaben und Lernen – nur auf diesem Gerät."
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

        <div className={`settings-row settings-row--reminder${reminders.enabled ? '' : ' is-disabled'}`}>
          <span className="icon-tile icon-tile--sm tone-indigo" aria-hidden="true">
            <Moon size={17} />
          </span>
          <div className="settings-row__text">
            <strong id="reminder-quiet-label">Ruhige Zeiten</strong>
            <p>
              In dieser Zeit kommt nichts. Aufgaben und Lernen warten bis zum Ende der Ruhezeit;
              Termine nur, solange sie noch nicht begonnen haben.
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

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Browser-Benachrichtigung</strong>
            <p>
              Zusätzlich als System-Hinweis. Ohne Erlaubnis erscheinen Erinnerungen nur innerhalb
              von Tagesklar. Auf dem Handy ist die installierte App am zuverlässigsten.
            </p>
          </div>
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
              onClick={askNotifications}
              disabled={!reminders.enabled || asking}
            >
              <Bell size={15} aria-hidden="true" />
              {asking ? 'Wird angefragt…' : 'Benachrichtigungen erlauben'}
            </button>
          )}
        </div>
        {permission === 'denied' ? (
          <p className="settings-note settings-note--inline">
            Benachrichtigungen sind für diese Seite im Browser blockiert. Du kannst das in den
            Browser-Einstellungen ändern; innerhalb von Tagesklar erscheinen Erinnerungen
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
          Erinnerungen laufen nur, solange Tagesklar geöffnet oder im Hintergrund offen ist – auch
          als installierte App. Ist die App ganz geschlossen, kommt nichts; dafür müssten
          Nachrichten über das Internet geschickt werden. Alles bleibt lokal auf diesem Gerät,
          ohne Konto.
        </p>
      </section>

      <InstallCard
        canInstall={canInstall}
        onInstall={onInstall}
        installed={installed}
      />

      <BackupSection
        requestConfirm={requestConfirm}
        backupStatus={backupStatus}
        onBackupStatusChange={onBackupStatusChange}
      />

      <section className="card glass settings-section" aria-labelledby="about-title">
        <CardHead
          icon={Info}
          tone="teal"
          titleId="about-title"
          title="Über Tagesklar"
          subtitle="Was die App kann und wo deine Daten bleiben."
        />

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Was Tagesklar kann</strong>
            <p>
              Aufgaben, Stundenplan, Termine, Projekte, Lernen mit Prüfungstrainer, Lernplan,
              Karteikarten und Quiz, Tagesabschluss, Serie und Wochenübersicht.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Wo deine Daten liegen</strong>
            <p>
              Deine Einträge bleiben in diesem Browser auf diesem Gerät. Es gibt kein Konto und
              keine Anmeldung. Für ein anderes Gerät lädst du in den Einstellungen eine
              Sicherungsdatei herunter und liest sie dort wieder ein. Fotos werden nicht in der
              Sicherung gespeichert.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>KI nur mit eigenem Schlüssel</strong>
            <p>
              Die KI ist freiwillig. Mit deinem eigenen Schlüssel gehen Anfragen direkt von diesem
              Browser an deinen KI-Anbieter; der Schlüssel bleibt in diesem Browser. Ohne
              Schlüssel funktionieren Aufgaben, Stundenplan, eigene Karteikarten und alle
              Bereiche ohne KI. Aufgaben erzeugen, Quiz- und Probeklausur-Auswertung sowie
              KI-Lernzettel brauchen einen Schlüssel.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Keine Werbung, kein Verkauf</strong>
            <p>
              Tagesklar ist kostenlos und braucht kein Konto. Es gibt keine Werbung und kein
              Tracking. Wir bekommen keine Daten von dir.
            </p>
          </div>
        </div>

        <p className="settings-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Keine Werbung, keine Abos, keine Daten an uns.
        </p>
      </section>
    </div>
  );
}
