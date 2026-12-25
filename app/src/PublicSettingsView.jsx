import './css/lazy.css';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  ChevronRight,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  ListTodo,
  Palette,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  CreditCard,
  User,
} from 'lucide-react';
import ViewLoading from '../../src/components/ViewLoading.jsx';
import { PlanStatusCard } from '../../src/components/AiPlanUi.jsx';
import CardHead from '../../src/components/CardHead.jsx';
import { AI_CALL_LIMITS_SENTENCE } from '../../src/lib/aiPlans.js';
import SampleTrialCard from './SampleTrialCard.jsx';
import {
  hasLearningModules,
  hasSchoolContent,
  normalizeModules,
  roleById,
} from './modules.js';
// Large settings parts load only when their tile opens, not with the overview.
const AreasSection = lazy(() => import('./settings/AreasSection.jsx'));
const ProfileSection = lazy(() => import('./settings/ProfileSection.jsx'));
const RemindersSection = lazy(() => import('./settings/RemindersSection.jsx'));
const BackupSettingsSection = lazy(() => import('./settings/BackupSettingsSection.jsx'));
const AppearanceSection = lazy(() => import('./settings/AppearanceSection.jsx'));
const InstallSection = lazy(() => import('./settings/InstallSection.jsx'));
const LegalSection = lazy(() => import('./settings/LegalSection.jsx'));
const WishesSection = lazy(() => import('./settings/WishesSection.jsx'));
const KeySelfTestCard = lazy(() => import('./KeySelfTestCard.jsx'));
const AiPanel = lazy(() => import('../../src/components/AiPanel.jsx'));
const DeviceSyncSection = lazy(() => import('../../src/components/DeviceSyncSection.jsx'));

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
  onMergeSync,
  quota = null,
  onRunAiAction,
}) {
  const [section, setSection] = useState('overview');
  const [aiTab, setAiTab] = useState('plan');
  const backBtnRef = useRef(null);
  const lastTileRef = useRef('');

  const settingsTiles = [
    { id: 'profile', title: 'Profil', description: 'Name, Klasse, Fächer und Prüfungen', icon: User, tone: 'blue' },
    { id: 'areas', title: 'Bereiche', description: 'Rolle und Modul-Vorschlag wählen', icon: LayoutGrid, tone: 'violet' },
    { id: 'modules', title: 'Module', description: 'Module für die untere Leiste an- und abschalten', icon: Layers, tone: 'violet' },
    { id: 'order', title: 'Reihenfolge', description: 'Reihenfolge in der unteren Leiste ändern', icon: ListTodo, tone: 'indigo' },
    { id: 'reminders', title: 'Erinnerungen', description: 'Termine, Aufgaben, Lernen und ruhige Zeiten', icon: BellRing, tone: 'amber' },
    { id: 'ai', title: 'KI', description: 'KI einrichten und Grenzen im Blick behalten', icon: Sparkles, tone: 'blue' },
    { id: 'wishes', title: 'Wunschkasten', description: 'Wünsche notieren und an Phil weitergeben', icon: Lightbulb, tone: 'amber' },
    { id: 'backup', title: 'Sicherung', description: 'Sicherungsdatei und automatische Sicherung', icon: ShieldCheck, tone: 'teal' },
    { id: 'sync', title: 'Geräte-Sync', description: 'Aufgaben und Lernstand per Code übertragen', icon: QrCode, tone: 'blue' },
    { id: 'appearance', title: 'Darstellung', description: 'Hell oder dunkel, Bewegung, Kontrast und Tastaturkürzel', icon: Palette, tone: 'violet' },
    { id: 'install', title: 'Installation', description: 'Dayclear als App installieren', icon: Smartphone, tone: 'teal' },
    { id: 'legal', title: 'Rechtliches', description: 'Über Dayclear, Sicherheit und Rechtstexte', icon: Info, tone: 'teal' },
    { id: 'plans', title: 'Pläne', description: 'Preise, Grenzen und Warteliste', icon: CreditCard, tone: 'blue' },
  ];
  const aiTabs = [
    { id: 'plan', label: 'Plan' },
    { id: 'key', label: 'Schlüssel' },
    { id: 'test', label: 'Selbsttest' },
    { id: 'usage', label: 'Kostenbremse' },
    { id: 'tools', label: 'Aufgaben aus Text' },
  ];
  const activeTile = settingsTiles.find((tile) => tile.id === section) || settingsTiles[0];
  useEffect(() => {
    if (section !== 'overview') backBtnRef.current?.focus();
  }, [section]);
  const openAiKeyTab = () => {
    setAiTab('key');
    window.setTimeout(() => {
      const input = document.getElementById('ai-key');
      input?.scrollIntoView({ block: 'center' });
      input?.focus({ preventScroll: true });
    }, 80);
  };
  const goSection = (id) => {
    if (id === 'plans') {
      if (onNavigate) onNavigate('plans');
      return;
    }
    lastTileRef.current = id;
    if (id === 'ai') setAiTab('plan');
    setSection(id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  const moveAiTab = (event) => {
    const current = aiTabs.findIndex((tab) => tab.id === aiTab);
    let next = -1;
    if (event.key === 'ArrowRight') next = (current + 1) % aiTabs.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + aiTabs.length) % aiTabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = aiTabs.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const tab = aiTabs[next];
    setAiTab(tab.id);
    window.requestAnimationFrame(() => {
      document.querySelector(`[data-ai-tab-button="${tab.id}"]`)?.focus();
    });
  };
  const goOverview = () => {
    setSection('overview');
    setAiTab('plan');
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.requestAnimationFrame(() => {
      document.querySelector(`[data-settings-tile="${lastTileRef.current}"]`)?.focus();
    });
  };

  const activeRole = roleById(role);
  const selectedModules = normalizeModules(modules);
  const learningSelected = hasLearningModules(selectedModules);
  const schoolSelected = hasSchoolContent(selectedModules);
  const weeklySelected = selectedModules.includes('weekly');
  const closureSelected = selectedModules.includes('closure');
  const subjectsCount = Array.isArray(state?.learning?.subjects)
    ? state.learning.subjects.length
    : 0;
  const examsCount = Array.isArray(state?.learning?.exams) ? state.learning.exams.length : 0;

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
              für ein anderes Gerät gibt es Sicherungsdatei und Geräte-Sync.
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
          <button ref={backBtnRef} type="button" className="btn btn--soft btn--sm" onClick={goOverview} data-settings-back>
            <ArrowLeft size={15} aria-hidden="true" />
            Einstellungen
          </button>
          <span className="dc-settings-bar__title">
            <strong>{activeTile.title}</strong>
            <span>{activeTile.description}</span>
          </span>
        </div>

      <Suspense fallback={<ViewLoading label="Bereich wird geladen" />}>
      {section === 'ai' ? (
        <>
          <div
            className="dc-settings-tabs"
            role="tablist"
            aria-label="KI-Einstellungen"
            onKeyDown={moveAiTab}
          >
            {aiTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={aiTab === tab.id}
                tabIndex={aiTab === tab.id ? 0 : -1}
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
                subtitle={`KI-Aktionen pro Monat – auf diesem Gerät gezählt. Bei Unlimited ohne Monatsgrenze. ${AI_CALL_LIMITS_SENTENCE}`}
              />
              {quota ? (
                <PlanStatusCard quota={quota} />
              ) : (
                <p className="settings-note">Der KI-Plan wird geladen.</p>
              )}
            </section>
          ) : null}
          {aiTab === 'plan' || aiTab === 'key' ? (
            <SampleTrialCard compact onOpenKey={openAiKeyTab} />
          ) : null}
          {aiTab === 'test' ? <KeySelfTestCard /> : null}
        </>
      ) : null}

      {section === 'areas' || section === 'modules' || section === 'order' ? (
        <AreasSection
          section={section}
          activeRole={activeRole}
          selectedModules={selectedModules}
          onChangeRole={onChangeRole}
          onApplyRolePreset={onApplyRolePreset}
          onToggleModule={onToggleModule}
          onMoveModule={onMoveModule}
        />
      ) : null}

      {section === 'profile' ? (
        <ProfileSection
          state={state}
          schoolSelected={schoolSelected}
          learningSelected={learningSelected}
          weeklySelected={weeklySelected}
          closureSelected={closureSelected}
          subjectsCount={subjectsCount}
          examsCount={examsCount}
          onNavigate={onNavigate}
          onChangeName={onChangeName}
          onChangeProfile={onChangeProfile}
        />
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
        <RemindersSection
          reminders={reminders}
          onChangeReminders={onChangeReminders}
          learningSelected={learningSelected}
        />
      ) : null}

      {section === 'install' ? (
        <InstallSection canInstall={canInstall} installed={installed} onInstall={onInstall} />
      ) : null}

      {section === 'sync' ? (
        <DeviceSyncSection state={state} onMergeSync={onMergeSync} />
      ) : null}

      {section === 'backup' ? (
        <BackupSettingsSection
          autoBackup={autoBackup}
          onAutoBackupChange={onAutoBackupChange}
          onBackupStatusChange={onBackupStatusChange}
          requestConfirm={requestConfirm}
          backupStatus={backupStatus}
        />
      ) : null}

      {section === 'appearance' ? <AppearanceSection /> : null}

      {section === 'wishes' ? <WishesSection /> : null}

      {section === 'legal' ? (
        <LegalSection
          selectedModules={selectedModules}
          learningSelected={learningSelected}
          schoolSelected={schoolSelected}
        />
      ) : null}
      </Suspense>
      </div>
    </div>
  );
}
