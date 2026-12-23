import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  BellRing,
  BookOpen,
  CalendarClock,
  Camera,
  Check,
  ChevronRight,
  FolderOpen,
  GraduationCap,
  Info,
  Layers,
  LayoutGrid,
  ListTodo,
  Lock,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
} from 'lucide-react';
import AiPanel from '../../src/components/AiPanel.jsx';
import AutoBackupSection from './AutoBackupSection.jsx';
import BackupSection from '../../src/components/BackupSection.jsx';
import { PlanStatusCard } from '../../src/components/AiPlanUi.jsx';
import CardHead from '../../src/components/CardHead.jsx';
import InstallCard from '../../src/components/InstallCard.jsx';
import { REMINDER_LEADS, normalizeReminders } from '../../src/data/settings.js';
import {
  notificationPermission,
  requestNotificationPermission,
} from '../../src/lib/reminders.js';
import { normalizeFirstName } from '../../src/lib/setup.js';
import { legalHref } from './legal.js';
import { applyAppearance, loadAppearance, saveAppearance } from './publicAppearance.js';
import {
  PUBLIC_GRADES,
  PUBLIC_GRADUATIONS,
  PUBLIC_SCHOOL_TYPES,
  PUBLIC_STATES,
} from './publicSetup.js';
import {
  MODULE_CATALOG,
  MODULE_GROUPS,
  ROLES,
  formatModuleList,
  hasLearningModules,
  hasSchoolContent,
  moduleById,
  moduleLabels,
  normalizeModules,
  roleById,
  rolePreset,
} from './modules.js';
import { ModulePreview, RoleGlyph } from './moduleUi.jsx';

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
  reminders,
  onChangeReminders,
  onNavigate,
  onChangeName,
  onChangeProfile,
  state,
  role = 'schueler',
  modules = ['today'],
  onChangeRole,
  onChangeModules,
  onToggleModule,
  onMoveModule,
  onApplyRolePreset,
  onImportTasks,
  onImportProject,
  canInstall = false,
  installed = false,
  onInstall,
  requestConfirm,
  backupStatus,
  onBackupStatusChange,
  autoBackup = null,
  onAutoBackupChange,
  quota = null,
  onRunAiAction,
}) {
  const [areasNote, setAreasNote] = useState('');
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
  const [section, setSection] = useState('overview');
  const [aiTab, setAiTab] = useState('plan');
  const [appearance, setAppearance] = useState(() => loadAppearance());

  useEffect(() => {
    applyAppearance(appearance);
  }, [appearance]);

  const settingsTiles = [
    { id: 'profile', title: 'Profil', description: 'Name, Klasse, Fächer und Prüfungen', icon: User, tone: 'blue' },
    { id: 'areas', title: 'Bereiche', description: 'Rolle wählen und Modul-Vorschlag übernehmen', icon: LayoutGrid, tone: 'violet' },
    { id: 'modules', title: 'Module', description: 'Module für deine untere Leiste an- und abschalten', icon: Layers, tone: 'violet' },
    { id: 'order', title: 'Reihenfolge', description: 'Reihenfolge der Bereiche in der unteren Leiste', icon: ListTodo, tone: 'indigo' },
    { id: 'reminders', title: 'Erinnerungen', description: 'Termine, Aufgaben, Lernen und ruhige Zeiten', icon: BellRing, tone: 'amber' },
    { id: 'ai', title: 'KI', description: 'Plan, Schlüssel, Kostenbremse und Aufgaben aus Text', icon: Sparkles, tone: 'blue' },
    { id: 'backup', title: 'Sicherung', description: 'Sicherungsdatei und automatische Sicherung', icon: ShieldCheck, tone: 'teal' },
    { id: 'appearance', title: 'Darstellung', description: 'Bewegung, Kontrast und ruhige Optik', icon: Palette, tone: 'violet' },
    { id: 'install', title: 'Installation', description: 'Dayclear aufs Handy', icon: Smartphone, tone: 'teal' },
    { id: 'legal', title: 'Rechtliches', description: 'Über Dayclear, Sicherheit und Rechtstexte', icon: Info, tone: 'teal' },
  ];
  const aiTabs = [
    { id: 'plan', label: 'Plan' },
    { id: 'key', label: 'Schlüssel' },
    { id: 'usage', label: 'Kostenbremse' },
    { id: 'tools', label: 'Aufgaben aus Text' },
  ];
  const activeTile = settingsTiles.find((tile) => tile.id === section) || settingsTiles[0];
  const goSection = (id) => {
    if (id === 'ai') setAiTab('plan');
    setSection(id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  const goOverview = () => {
    setSection('overview');
    setAiTab('plan');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  const updateAppearance = (patch) => {
    const next = { ...appearance, ...patch };
    setAppearance(next);
    saveAppearance(next);
    applyAppearance(next);
  };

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
        'Benachrichtigungen sind erlaubt. Dayclear meldet sich jetzt ruhig am Blockende und bei fälligen Aufgaben – solange die App geöffnet oder im Hintergrund offen ist.',
      );
    } else if (result === 'denied') {
      setPermissionNote(
        'Benachrichtigungen wurden nicht erlaubt. Du kannst das in den Browser-Einstellungen für diese Seite ändern; innerhalb von Dayclear erscheinen Erinnerungen weiterhin.',
      );
    } else if (result === 'unsupported') {
      setPermissionNote(
        'Dieser Browser unterstützt keine System-Benachrichtigungen. Erinnerungen und Blockende erscheinen weiterhin innerhalb von Dayclear.',
      );
    }
  };

  const updateReminder = (patch) => {
    // Normalise at the state boundary so the visible fields and the reminder
    // engine never disagree (for example after clearing a time input).
    onChangeReminders(normalizeReminders({ ...reminders, ...patch }));
  };

  const toggleBrowserNotifications = async (value) => {
    updateReminder({ browserNotificationsEnabled: value });
    if (!value) {
      setPermissionNote(
        'Browser-Benachrichtigungen sind ausgeschaltet. Hinweise erscheinen weiterhin innerhalb von Dayclear.',
      );
      return;
    }
    if (permission === 'default') {
      await askNotifications();
    } else if (permission === 'denied') {
      setPermissionNote(
        'Benachrichtigungen sind für diese Seite im Browser blockiert. Du kannst das in den Browser-Einstellungen ändern; innerhalb von Dayclear erscheinen Erinnerungen weiterhin.',
      );
    } else if (permission === 'unsupported') {
      setPermissionNote(
        'Dieser Browser unterstützt keine System-Benachrichtigungen. Hinweise erscheinen weiterhin innerhalb von Dayclear.',
      );
    } else {
      setPermissionNote(
        'Browser-Benachrichtigungen sind an. Dayclear meldet sich ruhig am Blockende und bei fälligen Aufgaben.',
      );
    }
  };
  const quietSameTime =
    reminders.quietEnabled && reminders.quietStart === reminders.quietEnd;
  const subjectsCount = Array.isArray(state?.learning?.subjects)
    ? state.learning.subjects.length
    : 0;
  const examsCount = Array.isArray(state?.learning?.exams) ? state.learning.exams.length : 0;
  const activeRole = roleById(role);
  const selectedModules = normalizeModules(modules);
  const learningSelected = hasLearningModules(selectedModules);
  const schoolSelected = hasSchoolContent(selectedModules);
  const weeklySelected = selectedModules.includes('weekly');
  const closureSelected = selectedModules.includes('closure');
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

  if (section === 'overview') {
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
              Wähle einen Bereich. Alles bleibt in diesem Browser auf diesem Gerät gespeichert;
              für ein anderes Gerät gibt es eine Sicherungsdatei.
            </p>
          </div>
          <span className="icon-tile tone-violet settings-hero__icon" aria-hidden="true">
            <ShieldCheck size={22} />
          </span>
        </section>

        <div className="dc-settings-grid" data-settings-overview>
          {settingsTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                className="dc-settings-tile"
                data-settings-tile={tile.id}
                onClick={() => goSection(tile.id)}
              >
                <span className={`icon-tile icon-tile--sm tone-${tile.tone}`} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <span className="dc-settings-tile__copy">
                  <strong>{tile.title}</strong>
                  <small>{tile.description}</small>
                </span>
                <ChevronRight className="dc-settings-tile__arrow" size={18} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="view settings-view">
      <div className="dc-settings-subview" data-settings-section={section} data-ai-tab={section === 'ai' ? aiTab : undefined}>
        <div className="dc-settings-bar">
          <button type="button" className="btn btn--soft btn--sm" onClick={goOverview} data-settings-back>
            <ArrowLeft size={15} aria-hidden="true" />
            Einstellungen
          </button>
          <span className="dc-settings-bar__title">
            <strong>{activeTile.title}</strong>
            <span>{activeTile.description}</span>
          </span>
        </div>

      {section === 'ai' ? (
        <>
          <div className="dc-settings-tabs" role="tablist" aria-label="KI-Einstellungen">
            {aiTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={aiTab === tab.id}
                data-ai-tab-button={tab.id}
                className={`dc-settings-tab${aiTab === tab.id ? ' is-active' : ''}`}
                onClick={() => {
                  setAiTab(tab.id);
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {aiTab === 'plan' ? (
            <section className="card glass settings-section dc-settings-ai-plan" aria-labelledby="plan-settings-title">
              <CardHead
                icon={Sparkles}
                tone="blue"
                titleId="plan-settings-title"
                title="Dein Plan"
                subtitle="KI-Aktionen pro Monat – auf diesem Gerät gezählt."
              />
              {quota ? (
                <PlanStatusCard quota={quota} />
              ) : (
                <p className="settings-note">Der KI-Plan wird geladen.</p>
              )}
            </section>
          ) : null}
        </>
      ) : null}

      {section === 'areas' || section === 'modules' || section === 'order' ? (
      <section className="card glass settings-section settings-areas" aria-labelledby="areas-title">
        <CardHead
          icon={section === 'modules' ? Layers : LayoutGrid}
          tone="blue"
          titleId="areas-title"
          title={section === 'order' ? 'Reihenfolge' : section === 'modules' ? 'Module' : 'Meine Bereiche'}
          subtitle={
            section === 'order'
              ? 'So erscheinen deine Module in der unteren Leiste. „Heute“ bleibt immer an erster Stelle.'
              : section === 'modules'
                ? 'Tippe Module an oder ab. „Heute“ bleibt immer da; das letzte Modul lässt sich nicht abschalten.'
                : 'Rolle wählen und passenden Modul-Vorschlag übernehmen.'
          }
        />

        {section === 'areas' ? (
        <div className="settings-areas__block">
          <div className="settings-areas__head">
            <div>
              <strong>Rolle</strong>
              <p>
                Die Rolle setzt nur einen Vorschlag. Sie schränkt keine Module dauerhaft ein.
              </p>
            </div>
            <span className="pill">{activeRole.label}</span>
          </div>
          <div className="settings-role-grid" role="radiogroup" aria-label="Rolle wählen">
            {ROLES.map((entry) => {
              const selected = activeRole.id === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-settings-role={entry.id}
                  className={`settings-role-card${selected ? ' is-selected' : ''}`}
                  onClick={() => {
                    onChangeRole?.(entry.id);
                    setAreasNote(
                      `Rolle ${entry.label} gewählt. Mit „Rollen-Vorschlag neu laden“ übernimmst du die passenden Module.`,
                    );
                  }}
                >
                  <span className="settings-role-card__icon" aria-hidden="true">
                    <RoleGlyph id={entry.id} size={18} />
                  </span>
                  <span className="settings-role-card__copy">
                    <strong>{entry.label}</strong>
                    <small>{entry.sentence}</small>
                  </span>
                  <span className="settings-role-card__check" aria-hidden="true">
                    {selected ? <Check size={14} strokeWidth={3} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="settings-areas__preset">
            <p>
              <strong>Vorschlag für {activeRole.label}:</strong>{' '}
              {formatModuleList(moduleLabels(rolePreset(activeRole.id)))}
            </p>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => {
                onApplyRolePreset?.();
                setAreasNote(`Rollen-Vorschlag für ${activeRole.label} neu geladen.`);
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Rollen-Vorschlag neu laden
            </button>
          </div>
        </div>
        ) : null}

        {section === 'modules' ? (
        <div className="settings-areas__block">
          <div className="settings-areas__head">
            <div>
              <strong>Module</strong>
              <p>
                Tippe Module an oder ab. „Heute“ bleibt immer da; das letzte Modul lässt sich
                nicht abschalten.
              </p>
            </div>
          </div>
          {['general', 'school'].map((group) => (
            <div key={group} className="settings-module-group">
              <h4>{MODULE_GROUPS[group]}</h4>
              <div className="settings-module-list">
                {MODULE_CATALOG.filter((entry) => entry.group === group).map((entry) => {
                  const selected = selectedModules.includes(entry.id);
                  const locked = Boolean(entry.locked);
                  return (
                    <div
                      key={entry.id}
                      className={`settings-module-row${selected ? ' is-selected' : ''}${
                        locked ? ' is-locked' : ''
                      }`}
                    >
                      <ModulePreview id={entry.id} size="sm" />
                      <div className="settings-module-row__text">
                        <strong id={`settings-module-${entry.id}-label`}>
                          {entry.label}
                          {locked ? <span className="settings-module-lock">Immer dabei</span> : null}
                        </strong>
                        <p>{entry.sentence}</p>
                      </div>
                      <SettingsSwitch
                        checked={selected || locked}
                        onChange={() => onToggleModule?.(entry.id)}
                        labelledBy={`settings-module-${entry.id}-label`}
                        disabled={locked || !onToggleModule}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        ) : null}

        {section === 'order' ? (
        <div className="settings-areas__block">
          <div className="settings-areas__head">
            <div>
              <strong>Reihenfolge</strong>
              <p>
                So erscheinen deine Module in der unteren Leiste. „Heute“ bleibt immer an erster
                Stelle. Mit einer Wischgeste wechselst du zwischen deinen Bereichen.
              </p>
            </div>
          </div>
          <ol className="settings-order-list">
            {selectedModules.map((id, index) => {
              const entry = moduleById(id);
              if (!entry) return null;
              const locked = Boolean(entry.locked);
              const canUp = index > 1;
              const canDown = !locked && index < selectedModules.length - 1;
              return (
                <li key={id} className={`settings-order-item${locked ? ' is-locked' : ''}`}>
                  <span className="settings-order-index" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="settings-order-name">
                    {entry.label}
                    {locked ? <Lock size={12} aria-hidden="true" /> : null}
                  </span>
                  <span className="settings-order-actions">
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      aria-label={`${entry.label} nach oben`}
                      title="Nach oben"
                      disabled={!canUp || !onMoveModule}
                      onClick={() => onMoveModule?.(id, -1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--quiet"
                      aria-label={`${entry.label} nach unten`}
                      title="Nach unten"
                      disabled={!canDown || !onMoveModule}
                      onClick={() => onMoveModule?.(id, 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        ) : null}

        {areasNote ? (
          <p className="settings-permission-note" role="status">
            {areasNote}
          </p>
        ) : null}
      </section>
      ) : null}

      {section === 'profile' ? (
      <>
      <section className="card glass settings-section" aria-labelledby="profile-title">
        <CardHead
          icon={User}
          tone="blue"
          titleId="profile-title"
          title="Profil & Einrichtung"
          subtitle={
            schoolSelected
              ? 'Name, Klasse, Fächer und Prüfungen – jederzeit änderbar.'
              : 'Name und Rolle – jederzeit änderbar.'
          }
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

        {schoolSelected ? (
          <>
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
            Profil speichern
          </button>
        </form>
        {profileSaved ? (
          <p className="settings-permission-note" role="status">
            Profil gespeichert.
          </p>
        ) : null}
          </>
        ) : null}

        {learningSelected ? (
          <>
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
              oben mit deinem Schlüssel ein. Fotos, PDFs und Texte bleiben in diesem Browser.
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
          </>
        ) : null}

        <p className="settings-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Erinnerungen stellst du unter „Erinnerungen“ ein. Name und Einrichtung bleiben in diesem
          Browser gespeichert.
        </p>
      </section>

      {section === 'profile' && weeklySelected ? (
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
              {learningSelected
                ? 'Erledigte Aufgaben, Lernzeit und Tagesabschluss – ehrlich gezählt, ohne Schätzwerte. Tage ohne Eintrag bleiben leer.'
                : `Erledigte Aufgaben${closureSelected ? ', Fokuszeit und Tagesabschluss' : ' und Fokuszeit'} – ehrlich gezählt, ohne Schätzwerte. Tage ohne Eintrag bleiben leer.`}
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
      ) : null}
      </>
      ) : null}

      {section === 'ai' ? (
      <AiPanel
        state={state}
        onImportTasks={onImportTasks}
        onImportProject={onImportProject}
        onNavigate={onNavigate}
        showLearning={learningSelected}
        quota={quota}
        onRunAiAction={onRunAiAction}
      />
      ) : null}

      {section === 'reminders' ? (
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
      ) : null}

      {section === 'install' ? (
      <InstallCard
        canInstall={canInstall}
        onInstall={onInstall}
        installed={installed}
      />
      ) : null}

      {section === 'backup' ? (
      <>
      <AutoBackupSection
        autoBackup={autoBackup}
        onAutoBackupChange={onAutoBackupChange}
        requestConfirm={requestConfirm}
        onBackupStatusChange={onBackupStatusChange}
      />

      <BackupSection
        requestConfirm={requestConfirm}
        backupStatus={backupStatus}
        onBackupStatusChange={onBackupStatusChange}
        showLearning={learningSelected}
        showGrades={selectedModules.includes('grades')}
      />
      </>
      ) : null}

      {section === 'appearance' ? (
        <section className="card glass settings-section" aria-labelledby="appearance-title" data-settings-appearance="true">
          <CardHead
            icon={Palette}
            tone="violet"
            titleId="appearance-title"
            title="Darstellung"
            subtitle="Ruhige dunkle Silber-Optik – mit zwei Komfortschaltern."
          />
          <div className="settings-row settings-row--toggle">
            <div className="settings-row__text">
              <strong id="appearance-motion-label">Bewegung reduzieren</strong>
              <p>Blendet Animationen und weiche Übergänge aus.</p>
            </div>
            <SettingsSwitch
              checked={appearance.reduceMotion}
              onChange={(value) => updateAppearance({ reduceMotion: value })}
              labelledBy="appearance-motion-label"
            />
          </div>
          <div className="settings-row settings-row--toggle">
            <div className="settings-row__text">
              <strong id="appearance-contrast-label">Hoher Kontrast</strong>
              <p>Hellt Hilfstexte und Linien auf, damit alles leichter lesbar bleibt.</p>
            </div>
            <SettingsSwitch
              checked={appearance.highContrast}
              onChange={(value) => updateAppearance({ highContrast: value })}
              labelledBy="appearance-contrast-label"
            />
          </div>
          <p className="settings-note">
            <ShieldCheck size={14} aria-hidden="true" />
            Die Einstellungen gelten nur auf diesem Gerät und werden lokal gespeichert.
          </p>
        </section>
      ) : null}

      {section === 'legal' ? (
      <>
      <section className="card glass settings-section" aria-labelledby="about-title">
        <CardHead
          icon={Info}
          tone="teal"
          titleId="about-title"
          title="Über Dayclear"
          subtitle="Was die App kann und wo deine Daten bleiben."
        />

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Was Dayclear kann</strong>
            <p>
              Deine gewählten Bereiche: {formatModuleList(moduleLabels(selectedModules))}. Dazu
              Profil, Erinnerungen, Sicherung und optionale KI. Du kannst Rolle und Module unter
              „Bereiche“ jederzeit ändern. Termine, Klausuren und Stundenplan kannst du in Dayclear
              unter Kalender als ICS-Datei oder ICS-Link importieren (Vorschau vor dem Übernehmen,
              alles auf dem Gerät). Eine direkte WebUntis-Anmeldung mit Zugangsdaten gibt es nur in
              der PC-App, nicht in Dayclear.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-teal" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Sicherheit in einfachen Worten</strong>
            <p>
              Deine Daten sind bei uns sicher. Sie bleiben nur auf diesem Gerät in diesem
              Browser. Dayclear hat keinen eigenen Server und kein Konto. An die KI geht nur der
              Text oder das Foto, das du in ein KI-Feld eingibst oder auswählst – direkt an deinen
              KI-Anbieter. Zusätzliche Einträge wie{' '}
              {schoolSelected ? 'Klasse oder Projekte' : 'Projekte oder Aufgaben'} werden nicht
              mitgeschickt. Dein Schlüssel bleibt in diesem Browser. Dayclear hat keine Werbung,
              kein Tracking und verkauft keine Daten.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <span className="icon-tile icon-tile--sm tone-amber" aria-hidden="true">
            <Camera size={17} />
          </span>
          <div className="settings-row__text">
            <strong>Fotos und PDFs nur zur Auswertung</strong>
            <p>
              Deine Daten sind bei uns sicher. Fotos und PDFs bleiben in deinem Browser und werden
              nur für die Auswertung verwendet. Materialien bleiben in diesem Browser, damit du sie
              später wieder ansehen kannst. In die Sicherungsdatei kommen Fotos und PDFs nicht hinein.
              Prüfungsinhalte aus dem Prüfungsmodus (Aufgaben und Antworten) stehen nicht in der
              Sicherungsdatei; darin stehen nur die Ergebnisse. Dein Lernplan mit Prüfungsdaten,
              Themen, Tageseinteilung und erledigten Einheiten bleibt in diesem Browser und ist in
              der Sicherungsdatei enthalten.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Wo deine Daten liegen</strong>
            <p>
              Deine Einträge bleiben in diesem Browser auf diesem Gerät. Es gibt kein Konto und
              keine Anmeldung. Für ein anderes Gerät lädst du in den Einstellungen eine
              Sicherungsdatei herunter und liest sie dort wieder ein. Fotos und PDFs werden nicht
              in der Sicherung gespeichert. Prüfungsinhalte aus dem Prüfungsmodus werden auch
              nicht gesichert; in der Sicherung stehen nur die Ergebnisse. Dein Lernplan
              (Prüfungsdaten, Themen, Tageseinteilung und erledigte Einheiten) ist in der Sicherung
              enthalten.
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>KI nur mit eigenem Schlüssel</strong>
            <p>
              {learningSelected
                ? 'Die KI ist freiwillig. Mit deinem eigenen Schlüssel gehen Anfragen direkt von diesem Browser an deinen KI-Anbieter; der Schlüssel bleibt in diesem Browser. Ohne Schlüssel funktionieren Aufgaben, Stundenplan (auch von Hand), eigene Karteikarten und alle Bereiche ohne KI. Foto-Erkennung, Aufgaben erzeugen, Quiz- und Probeklausur-Auswertung sowie KI-Lernzettel brauchen einen Schlüssel.'
                : 'Die KI ist freiwillig. Mit deinem eigenen Schlüssel gehen Anfragen direkt von diesem Browser an deinen KI-Anbieter; der Schlüssel bleibt in diesem Browser. Ohne Schlüssel funktionieren Aufgaben, Projekte, Termine und alle Bereiche ohne KI. Foto-Erkennung, Aufgaben und Projektvorschläge erzeugen braucht einen Schlüssel.'}
            </p>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row__text">
            <strong>Keine Werbung, kein Verkauf</strong>
            <p>
              Dayclear ist kostenlos und braucht kein Konto. Es gibt keine Werbung und kein
              Tracking. Wir bekommen keine Daten von dir.
            </p>
          </div>
        </div>

      </section>

      <section className="card glass settings-section" aria-labelledby="legal-links-title">
        <CardHead
          icon={Info}
          tone="teal"
          titleId="legal-links-title"
          title="Rechtstexte"
          subtitle="Impressum, Datenschutz, AGB und Widerruf."
        />
        <div className="dc-settings-legal-links">
          <a href={legalHref('impressum')}>Impressum</a>
          <a href={legalHref('datenschutz')}>Datenschutz</a>
          <a href={legalHref('agb')}>AGB</a>
          <a href={legalHref('widerruf')}>Widerruf</a>
        </div>
      </section>
      </>
      ) : null}
      </div>
    </div>
  );
}
