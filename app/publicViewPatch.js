/**
 * Public-only source patches for shared views and helpers.
 *
 * Run only in the public Vite build (see app/vite.config.js); the private
 * sources stay the single truth. Each entry carries an anchor, an `applied`
 * check and a small replacement list. The build fails loudly when an anchor
 * stops matching.
 */
const patch = (edits) => (code) => {
  const input = String(code || '');
  return edits.every(([find]) => input.includes(find))
    ? edits.reduce((next, [find, replacement]) => next.replace(find, replacement), input)
    : input;
};
const has = (marker) => (code) => String(code).includes(marker);
const target = (file, name, patch, applied) => ({ file, name, patch, applied });

const plusButton = (action, size, label, onClick) =>
  `>\n                <button type="button" className="btn btn--soft btn--sm" data-empty-action="${action}" onClick={${onClick}}>\n                  <Plus size={${size}} aria-hidden="true" />\n                  ${label}\n                </button>\n              </EmptyState>`;

const patchPublicTodayView = patch([
  [
    '  showTrainerPlan = true,\n}) {',
    '  showTrainerPlan = true,\n  hideWeekAheadOverlaps = false,\n  weekAheadSlot = null,\n  afterWeekSlot = null,\n}) {',
  ],
  [
    '  const nextExam = showLearning ? learningToday.nextExam : null;',
    '  const nextExam = showLearning && !hideWeekAheadOverlaps ? learningToday.nextExam : null;',
  ],
  [
    '      {showLearning && !nextExam ? (',
    '      {showLearning && !hideWeekAheadOverlaps && !nextExam ? (',
  ],
  [
    '        {showLearning && nextExam ? (',
    '        {showLearning && !hideWeekAheadOverlaps && nextExam ? (',
  ],
  [
    '        <article className="today-tile glass tone-teal" aria-labelledby="today-tile-event-title">',
    '        {!hideWeekAheadOverlaps ? (\n        <article className="today-tile glass tone-teal" aria-labelledby="today-tile-event-title">',
  ],
  [
    '        </article>\n\n        {showLearning ? (\n        <article className="today-tile glass tone-violet" aria-labelledby="today-tile-learn-title">',
    '        </article>\n        ) : null}\n\n        {showLearning ? (\n        <article className="today-tile glass tone-violet" aria-labelledby="today-tile-learn-title">',
  ],
  [
    '              ) : null}\n            </>\n          ) : (\n            <>\n              <strong className="today-tile__title today-tile__title--soft">',
    '              ) : null}\n              {hideWeekAheadOverlaps && nextAgenda.editable ? (\n                <button\n                  type="button"\n                  className="text-link today-tile__delete"\n                  onClick={() => onDeleteEvent(nextAgenda.id)}\n                  aria-label={`Termin „${nextAgenda.title}“ löschen`}\n                >\n                  Termin löschen\n                </button>\n              ) : null}\n            </>\n          ) : (\n            <>\n              <strong className="today-tile__title today-tile__title--soft">',
  ],
  [
    '  const nextAgenda = agenda.item;',
    '  const nextAgenda = agenda.item;\n  const listedDayEvents =\n    hideWeekAheadOverlaps && nextAgenda\n      ? dayEvents.filter((item) => item.id !== nextAgenda.id)\n      : dayEvents;',
  ],
  [
    '            ) : (\n              <ol className="agenda">\n                {dayEvents.map((item) => (',
    '            ) : listedDayEvents.length === 0 ? (\n              <p className="agenda-note" data-agenda-note>\n                Der nächste Eintrag steht oben.\n              </p>\n            ) : (\n              <ol className="agenda">\n                {listedDayEvents.map((item) => (',
  ],
  [
    '        {showLearning ? (\n        <article className="today-tile glass tone-violet" aria-labelledby="today-tile-learn-title">',
    '        {showLearning && !hideWeekAheadOverlaps ? (\n        <article className="today-tile glass tone-violet" aria-labelledby="today-tile-learn-title">',
  ],
  [
    '        {showTasks ? (\n        <article className="today-tile glass tone-amber" aria-labelledby="today-tile-tasks-title">',
    '        {showTasks && !hideWeekAheadOverlaps ? (\n        <article className="today-tile glass tone-amber" aria-labelledby="today-tile-tasks-title">',
  ],
  [
    '          {showTasks ? (\n          <section className="card glass">\n            <CardHead\n              icon={ListTodo}',
    '          {showTasks && !hideWeekAheadOverlaps ? (\n          <details className="dc-fold dc-today-panel" name="dc-today-view" data-today-view-panel="tasks">\n            <summary>\n              <span className="dc-fold__title"><strong>Offene Aufgaben</strong></span>\n              <span className="dc-fold__meta">Fällig bis einschließlich diesem Tag</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="card glass">\n            <CardHead\n              icon={ListTodo}',
  ],
  [
    '      <section className="today-tiles" aria-label="Überblick für heute">',
    '      <details className="dc-fold dc-today-panel" name="dc-today-view" data-today-view-panel="tiles">\n        <summary>\n          <span className="dc-fold__title"><strong>Übersichtskarten</strong></span>\n          <span className="dc-fold__meta">Prüfung, Nächstes, Lernen, Aufgaben</span>\n          <span className="dc-fold__chevron" aria-hidden="true">›</span>\n        </summary>\n      <section className="today-tiles" aria-label="Überblick für heute">',
  ],
  [
    '      </section>\n\n      <div className="today-grid">',
    '      </section>\n      </details>\n\n      {weekAheadSlot}\n      {afterWeekSlot}\n\n      <div className="today-grid">',
  ],
  [
    '          <section className="card glass">\n            <CardHead\n              icon={Flag}',
    '          <details className="dc-fold dc-today-panel" name="dc-today-view" data-today-view-panel="top3">\n            <summary>\n              <span className="dc-fold__title"><strong>Top 3 für heute</strong></span>\n              <span className="dc-fold__meta">Deine drei wichtigsten Vorhaben</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="card glass">\n            <CardHead\n              icon={Flag}',
  ],
  [
    '            </div>\n          </section>\n\n          {showTasks',
    '            </div>\n          </section>\n          </details>\n\n          {showTasks',
  ],
  [
    '          </section>\n          ) : null}\n        </div>\n\n        <div className="today-col">\n          <section className="card glass" ref={eventsSectionRef}>',
    '          </section>\n          </details>\n          ) : null}\n        </div>\n\n        <div className="today-col">\n          <details className="dc-fold dc-today-panel" name="dc-today-view" data-today-view-panel="events">\n            <summary>\n              <span className="dc-fold__title"><strong>Nächste Termine &amp; Termin hinzufügen</strong></span>\n              <span className="dc-fold__meta">Agenda des Tages und neuer Termin</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="card glass" ref={eventsSectionRef}>',
  ],
  [
    '          </section>\n\n          {showProjects ? (\n          <section className="card glass">\n            <CardHead\n              icon={FolderKanban}',
    '          </section>\n          </details>\n\n          {showProjects ? (\n          <details className="dc-fold dc-today-panel" name="dc-today-view" data-today-view-panel="projects">\n            <summary>\n              <span className="dc-fold__title"><strong>Projekte im Blick</strong></span>\n              <span className="dc-fold__meta">Aktive Projekte und ihr Fortschritt</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="card glass">\n            <CardHead\n              icon={FolderKanban}',
  ],
  [
    '          </section>\n          ) : null}\n        </div>\n      </div>\n    </div>\n  );\n}',
    '          </section>\n          </details>\n          ) : null}\n        </div>\n      </div>\n    </div>\n  );\n}',
  ],
  ['<form className="event-form" onSubmit={handleEventSubmit}>', '<form className="event-form" onSubmit={handleEventSubmit} noValidate>'],
  [
    "    if (eventEnd && eventEnd <= eventStart) {\n      setEventError('Das Ende muss nach dem Beginn liegen.');",
    "    if (!eventStart) {\n      setEventError('Bitte wähle eine Startzeit.');\n      return;\n    }\n    if (eventEnd && eventEnd <= eventStart) {\n      setEventError('Das Ende muss nach dem Beginn liegen.');",
  ],
  [
    "      eventsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });",
    "      const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;\n      eventsSectionRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });",
  ],
  [
    '                  text="Trag in „Aufgaben“ deine erste Aufgabe ein."\n                />',
    `                  text="Trag in „Aufgaben“ deine erste Aufgabe ein."\n              ${plusButton('tasks', 16, 'Aufgabe eintragen', "() => onNavigate('tasks')")}`,
  ],
  [
    "                    : 'Für diesen Tag stehen keine Termine an.'\n                }\n              />",
    `                    : 'Für diesen Tag stehen keine Termine an.'\n                }\n              ${plusButton('events', 15, 'Termin eintragen', '() => { setEventFormOpen(true); setEventError(\'\'); }')}`,
  ],
  [
    '                text="Lege unter „Projekte“ dein erstes Vorhaben an."\n              />',
    `                text="Lege unter „Projekte“ dein erstes Vorhaben an."\n              ${plusButton('projects', 15, 'Projekt anlegen', "() => onNavigate('projects')")}`,
  ],
  [
    "      {showClosure ? (\n        <section className=\"card glass day-closure\" aria-labelledby=\"day-closure-title\">",
    "      {showClosure ? (\n        <details className=\"dc-fold dc-today-closure\" name=\"dc-today-overview-panels\" data-today-overview-panel=\"closure\">\n          <summary>\n            <span className=\"dc-fold__title\"><strong>Tagesabschluss</strong></span>\n            <span className=\"dc-fold__meta\">{todayClosure ? 'Für heute abgeschlossen.' : 'Freiwillig. Zwei Minuten für heute.'}</span>\n            <span className=\"dc-fold__chevron\" aria-hidden=\"true\">›</span>\n          </summary>\n        <section className=\"card glass day-closure\" aria-labelledby=\"day-closure-title\">",
  ],
  [
    "        </section>\n      ) : null}\n\n      <section\n        className=\"today-streak glass tone-amber\"\n        aria-label={`Serie: ${streakTitle}. ${streakNote}`}\n      >",
    "        </section>\n        </details>\n      ) : null}\n\n      <section\n        className=\"today-streak glass tone-amber\"\n        aria-label={`Serie: ${streakTitle}. ${streakNote}`}\n      >",
  ],
]);

const patchPublicTasksView = patch([
  ['  const titleRef = useRef(null);\n', "  const titleRef = useRef(null);\n  const [formError, setFormError] = useState('');\n"],
  [
    '<form className="task-form glass" onSubmit={handleSubmit} aria-label="Neue Aufgabe">',
    '<form className="task-form glass" onSubmit={handleSubmit} aria-label="Neue Aufgabe" noValidate data-task-form>',
  ],
  [
    '    if (!cleanTitle) return;\n\n    onAddTask({',
    "    if (!cleanTitle) {\n      setFormError('Bitte gib eine Aufgabe ein.');\n      return;\n    }\n    setFormError('');\n\n    onAddTask({",
  ],
  [
    '              onChange={(event) => setTitle(event.target.value)}',
    '              onChange={(event) => {\n                setTitle(event.target.value);\n                setFormError(\'\');\n              }}',
  ],
  [
    '        </div>\n      </form>\n\n      <div className="task-toolbar glass">',
    '        </div>\n        {formError ? (<p className="form-error" role="alert" data-task-form-error>{formError}</p>) : null}\n      </form>\n\n      <div className="task-toolbar glass">',
  ],
  [
    '            <p className="field__hint">\n              Beim Abhaken wird automatisch der nächste Termin angelegt.\n            </p>',
    "            <p className=\"field__hint\">\n              {repeat === 'none'\n                ? 'Einmalig: Beim Abhaken wird kein neuer Termin angelegt.'\n                : 'Beim Abhaken wird automatisch der nächste Termin angelegt.'}\n            </p>",
  ],
]);

const patchPublicProjectsView = patch([
  ['      <form className="form-stack" onSubmit={handleSubmit}>', '      <form className="form-stack" onSubmit={handleSubmit} noValidate data-project-form>'],
]);

// AiPlanUi.jsx (public): the shared plan card loses its two Pro buttons;
// Dayclear only shows Pro on the Today card when no learning content exists
// and on the explicit Plans page.
const patchPublicAiPlanUi = patch([
  [
    '          {onOpenPro ? (\n            <button type="button" className="btn btn--soft btn--sm" onClick={onOpenPro}>\n              Dayclear Pro ansehen\n              <ArrowRight size={15} aria-hidden="true" />\n            </button>\n          ) : null}',
    '          {null}',
  ],
  [
    '        {onOpenPro && !notice ? (\n          <button type="button" className="text-link plan-status__link" onClick={onOpenPro}>\n            Pläne ansehen\n            <ArrowRight size={14} aria-hidden="true" />\n          </button>\n        ) : null}',
    '        {null}',
  ],
]);

// aiPlans.js (public): no Pro upselling inside quota notices;
// the explicit Plans page itself stays untouched.
const patchPublicAiPlans = patch([
  [
    '  return `Alle KI-Aktionen für diesen Monat sind aufgebraucht.${reset} oder mit einem größeren Plan. Deine gespeicherten Materialien kannst du weiter ansehen, wiederholen und teilen.`;',
    '  return `Alle KI-Aktionen für diesen Monat sind aufgebraucht.${reset}. Deine gespeicherten Materialien kannst du weiter ansehen, wiederholen und teilen.`;',
  ],
  [
    '  return `Noch ${formatActionsCount(summary.remaining)} ${noun} in diesem Monat. Mehr Aktionen gibt es mit Dayclear Pro.`;',
    '  return `Noch ${formatActionsCount(summary.remaining)} ${noun} in diesem Monat.`;',
  ],
]);

// fileIntake.js (public): the quota-shortage sentence names the limit only,
// without the Pro upsell in photo/material import.
const patchPublicFileIntake = patch([
  [
    'übrig ${left > 1 ? \'sind\' : \'ist\'} ${leftText}. Wähle weniger Dateien oder hol dir mit Dayclear Pro mehr Aktionen.`;',
    'übrig ${left > 1 ? \'sind\' : \'ist\'} ${leftText}. Wähle weniger Dateien.`;',
  ],
]);

const patchPublicAiPanelBase = patch([
  ['              <div className="ai-prices__scroll">', '              <div className="ai-prices__scroll" tabIndex={0} role="region" aria-label="Preistabelle der KI-Anbieter">'],
  [
    "  extract: 'Text auslesen',\n  notes: 'Lernzettel',",
    "  extract: 'Text auslesen',\n  topics: 'Themenvorschlag',\n  notes: 'Lernzettel',",
  ],
  [
    '          <div className="ai-block">\n            <h3 className="ai-subtitle">\n              <KeyRound size={16} aria-hidden="true" />',
    '          <div className="ai-block" data-ai-block="key">\n            <h3 className="ai-subtitle">\n              <KeyRound size={16} aria-hidden="true" />',
  ],
  [
    '          <div className="ai-block">\n            <h3 className="ai-subtitle">\n              <Coins size={16} aria-hidden="true" />',
    '          <div className="ai-block" data-ai-block="usage">\n            <h3 className="ai-subtitle">\n              <Coins size={16} aria-hidden="true" />',
  ],
  [
    '          <div className="ai-block">\n            <h3 className="ai-subtitle">\n              <WandSparkles size={16} aria-hidden="true" />',
    '          <div className="ai-block" data-ai-block="tools">\n            <h3 className="ai-subtitle">\n              <WandSparkles size={16} aria-hidden="true" />',
  ],
]);
const patchPublicAiPanel = (code) => stripProPromos(patchPublicAiPanelBase(code));

// Short English system errors fall back to German text.
const TECHNICAL_OLD = `  const technical =
    /(?:[A-Za-z]:\\\\|\\/(?:Users|home|src|node_modules|var|etc|tmp)\\/|\\bat\\s+[^\\s]+\\s*\\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\\.js:\\d+|v\\d+\\.\\d+\\.\\d+)/i;`;
const TECHNICAL_NEW = `  const technical =
    /(?:[A-Za-z]:\\\\|\\/(?:Users|home|src|node_modules|var|etc|tmp)\\/|\\bat\\s+[^\\s]+\\s*\\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\\.js:\\d+|v\\d+\\.\\d+\\.\\d+|\\b(?:The requested|The file|Failed to|Unable to|Could not|NotAllowedError|NotFoundError|NetworkError|AbortError|SecurityError|QuotaExceededError|InvalidStateError|DOMException)\\b)/i;`;
const patchPublicInputErrors = patch([[TECHNICAL_OLD, TECHNICAL_NEW]]);

// WeeklyView: remove the duplicate compact bar chart, keep "Tag für Tag",
// and add the topic progress paragraph with the 14-day curve.
const WEEKLY_START = '      {IS_PUBLIC_APP ? (\n        <section className="glass weekly-bars"';
const WEEKLY_END = '      <section className="weekly-days glass" aria-labelledby="weekly-days-title">';
const patchPublicWeeklyTopic = patch([
  [
    "import { IS_PUBLIC_APP } from '../lib/appVariant.js';\n\nconst longWeekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });",
    "import { IS_PUBLIC_APP } from '../lib/appVariant.js';\nimport TopicWeeklySummary from '../../app/src/TopicWeeklySummary.jsx';\n\nconst longWeekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });",
  ],
  [
    '        </span>\n      </section>\n\n      {!hasAnyEntry ? (',
    '        </span>\n      </section>\n\n      <TopicWeeklySummary state={state} today={today} showLearning={showLearning} />\n\n      {!hasAnyEntry ? (',
  ],
]);
const patchPublicWeeklyView = (code) => {
  const input = String(code || '');
  let next = input;
  if (next.includes('data-weekly-bars')) {
    const start = next.indexOf(WEEKLY_START);
    const end = next.indexOf(WEEKLY_END, start);
    if (start >= 0 && end >= 0) next = next.slice(0, start) + next.slice(end);
  }
  return patchPublicWeeklyTopic(next);
};

// learning.js: keep the topic self-assessment and the daily topic history
// while normalising (backup/import keeps both).
const LEARNING_OLD = "        : 'manual',\n      createdAt: item.createdAt || '',";
const LEARNING_NEW = "        : 'manual',\n      status: ['safe', 'unsure', 'cannot'].includes(item.status) ? item.status : 'unsure',\n      createdAt: item.createdAt || '',";
const patchPublicLearning = patch([
  [
    "import { IS_PUBLIC_APP } from './appVariant.js';\nimport {\n  normalizeGradeHistory,",
    "import { IS_PUBLIC_APP } from './appVariant.js';\nimport { normalizeTopicHistory } from '../../app/src/topicHistory.js';\nimport {\n  normalizeGradeHistory,",
  ],
  [LEARNING_OLD, LEARNING_NEW],
  [
    '    trainerAttempts,\n    trainerReviews,\n  };',
    '    trainerAttempts,\n    trainerReviews,\n    topicHistory: normalizeTopicHistory(raw.topicHistory, subjects.map((subject) => subject.id)),\n  };',
  ],
  [
    "      source: 'local',\n      externalId: null,\n    });\n  }\n\n  const materials = [];",
    "      source: item.source === 'ics-import' ? 'ics-import' : 'local',\n      externalId: cleanLine(item.externalId, 160) || null,\n    });\n  }\n\n  const materials = [];",
  ],
  [
    "      completedAt: item.completedAt || item.createdAt || '',\n    };\n    trainerAttempts.push({",
    "      completedAt: item.completedAt || item.createdAt || '',\n      ...(['ai', 'stored', 'local'].includes(item.origin) ? { origin: item.origin } : {}),\n      ...(item.gradingMode === 'local' || item.gradingMode === 'ai' ? { gradingMode: item.gradingMode } : {}),\n    };\n    trainerAttempts.push({",
  ],
]);

// LearnSubjects.jsx: topic list, overall ring and weekly plan per subject.
const patchPublicLearnSubjects = patch([
  [
    "import Modal from '../Modal.jsx';\nimport { SubjectGlyph } from './SubjectGlyph.jsx';",
    "import Modal from '../Modal.jsx';\nimport SubjectTopics, { TopicOverview } from '../../../app/src/SubjectTopics.jsx';\nimport { SubjectGlyph } from './SubjectGlyph.jsx';",
  ],
  [
    'export default function LearnSubjects({ state, learning, mutate, today, requestConfirm }) {',
    'export default function LearnSubjects({ state, learning, mutate, today, requestConfirm, ai = null, onAiState, quota = null, onRunAiAction, onNavigate }) {',
  ],
  [
    '      </div>\n\n      {learning.subjects.length === 0 ? (',
    '      </div>\n\n      <TopicOverview learning={learning} today={today} />\n\n      {learning.subjects.length === 0 ? (',
  ],
  [
    '                  <p className="learn-subject__next is-quiet">Keine kommende Arbeit eingetragen.</p>\n                )}\n              </article>',
    '                  <p className="learn-subject__next is-quiet">Keine kommende Arbeit eingetragen.</p>\n                )}\n                <SubjectTopics subject={subject} learning={learning} mutate={mutate} today={today} requestConfirm={requestConfirm} ai={ai} onAiState={onAiState} quota={quota} onRunAiAction={onRunAiAction} onNavigate={onNavigate} />\n              </article>',
  ],
]);

// LearnView.jsx: pass AI state/actions and navigation to the subjects tab,
// and use the public topic-based mock exam in the mock tab.
const patchPublicLearnView = patch([
  [
    "const LearnMockExam = lazy(() => import('../components/learn/LearnMockExam.jsx'));",
    "import { scrollIntoViewBelowTopbar } from '../../app/src/viewportScroll.js';\nconst LearnMockExam = lazy(() => import('../../app/src/PublicMockExam.jsx'));",
  ],
  [
    "    if (onTabChange) onTabChange(nextTab);\n    window.scrollTo({ top: 0, behavior: 'auto' });\n  };",
    "    if (onTabChange) onTabChange(nextTab);\n    if (publicScope) {\n      scrollIntoViewBelowTopbar('.learn-tabs', { gap: 8 });\n    } else {\n      window.scrollTo({ top: 0, behavior: 'auto' });\n    }\n  };",
  ],
  [
    '          <LearnSubjects\n            state={state}\n            learning={learning}\n            mutate={mutate}\n            today={today}\n            requestConfirm={requestConfirm}\n          />',
    '          <LearnSubjects\n            state={state}\n            learning={learning}\n            mutate={mutate}\n            today={today}\n            requestConfirm={requestConfirm}\n            ai={ai}\n            onAiState={applyAiState}\n            quota={quota}\n            onRunAiAction={onRunAiAction}\n            onNavigate={onNavigate}\n          />',
  ],
  [
    '      {quota ? (\n        <PlanStatusCard',
    "      {quota && !publicScope ? (\n        <PlanStatusCard",
  ],
  [
    '  onRunAiAction,\n  canOpenTrainer = true,',
    '  onRunAiAction,\n  onOpenExam,\n  canOpenTrainer = true,',
  ],
  [
    '            trainerRequest={trainerRequest}\n            onTrainerRequestHandled={() => setTrainerRequest(null)}',
    '            trainerRequest={trainerRequest}\n            onTrainerRequestHandled={() => setTrainerRequest(null)}\n            onOpenExam={onOpenExam}',
  ],
  [
    "      'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte Materialien und das Wiederholen gehen weiter. Neue Aktionen gibt es im nächsten Monat oder mit Dayclear Pro.';",
    "      'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte Materialien und das Wiederholen gehen weiter. Neue Aktionen gibt es im nächsten Monat.';",
  ],
  [
    '      <section className="learn-overview glass" aria-labelledby="learn-overview-title">',
    '      <details className="dc-fold dc-learn-overview" data-learn-overview>\n        <summary>\n          <span className="dc-fold__title"><strong>Überblick: Nächste Arbeiten &amp; Stoff</strong></span>\n          <span className="dc-fold__meta">Nächste Arbeiten, offene Themen, Materialien und Lernplan</span>\n          <span className="dc-fold__chevron" aria-hidden="true">›</span>\n        </summary>\n      <section className="learn-overview glass" aria-labelledby="learn-overview-title">',
  ],
  [
    '        </div>\n      </section>\n\n      {showStart ? (',
    '        </div>\n      </section>\n      </details>\n\n      {showStart ? (',
  ],
]);

// No Pro upsell links inside public learning views. The only place that may
// mention plans is the Today learning suggestion when there is no learning
// content at all, plus the explicit Plans page itself.
function stripProPromos(code) {
  let next = String(code || '');
  next = next.replace(/<button\b(?:(?!<\/button>)[\s\S])*?Dayclear Pro ansehen[\s\S]*?<\/button>/g, '');
  next = next.replace(/\?\s*\(\s*\)\s*:/g, '? null :');
  next = next.replace(/\s*(?:;|,)?\s*(?:oder\s+)?[Öö]ffne „Dayclear Pro“ für die Pläne\./g, '.');
  next = next.replace(/\s+oder „Dayclear Pro“ öffnen\./g, '.');
  next = next.replace(/\s+oder Dayclear Pro ansehen\./g, '.');
  next = next.replace(/\s*Neue Aktionen gibt es im nächsten Monat oder mit Dayclear Pro\./g, ' Neue Aktionen gibt es im nächsten Monat.');
  return next;
}
const patchNoProPromos = (code) => stripProPromos(code);

// LearnTrainer.jsx: add the compact exam-mode entry to the toolbar and pass
// the profile grade into AI generation. Pro links are stripped afterwards.
const patchPublicLearnTrainer = patch([
  [
    "import EmptyState from '../EmptyState.jsx';",
    "import TaskOrigin from '../../../app/src/TaskOrigin.jsx';\nimport EmptyState from '../EmptyState.jsx';",
  ],
  [
    'function TrainerSession({ session, onComplete, onClose, requestConfirm, onAiState, quota = null, onRunAiAction, onNavigatePlans, learning = null }) {',
    "function TrainerSession({ session, onComplete, onClose, requestConfirm, onAiState, quota = null, onRunAiAction, onNavigatePlans, learning = null, grade = '' }) {",
  ],
  [
    '                <span className="learn-pill">\n                  {formatPoints(task.points)} {Number(task.points) === 1 ? \'Punkt\' : \'Punkte\'}\n                </span>\n              </li>\n            ))}\n          </ol>',
    '                <span className="learn-pill">\n                  {formatPoints(task.points)} {Number(task.points) === 1 ? \'Punkt\' : \'Punkte\'}\n                </span>\n                <TaskOrigin\n                  compact\n                  subject={session.subjectName}\n                  grade={grade}\n                  topic={task.topic}\n                  origin={task.origin || \'ai\'}\n                />\n              </li>\n            ))}\n          </ol>',
  ],
  [
    '              <span className="learn-pill">\n                {formatPoints(task.points)} {Number(task.points) === 1 ? \'Punkt\' : \'Punkte\'}\n              </span>\n            </div>\n            <p className="learn-mock-task__prompt">{task.prompt}</p>',
    '              <span className="learn-pill">\n                {formatPoints(task.points)} {Number(task.points) === 1 ? \'Punkt\' : \'Punkte\'}\n              </span>\n            </div>\n            <TaskOrigin\n              subject={session.subjectName}\n              grade={grade}\n              topic={task.topic}\n              origin={task.origin || \'ai\'}\n            />\n            <p className="learn-mock-task__prompt">{task.prompt}</p>',
  ],
  [
    '              <div key={task.id || index} className="grade-task-wrap">\n                <TaskGradeCard\n                  task={task}\n                  number={index + 1}\n                  previous={previousTaskFor(index)}\n                />',
    '              <div key={task.id || index} className="grade-task-wrap">\n                <TaskOrigin\n                  subject={result.subjectName || session.subjectName}\n                  grade={grade}\n                  topic={task.topic}\n                  origin={task.origin || \'ai\'}\n                />\n                <TaskGradeCard\n                  task={task}\n                  number={index + 1}\n                  previous={previousTaskFor(index)}\n                />',
  ],
  [
    '        <TrainerSession\n          session={session}\n          onComplete={handleCompleted}',
    '        <TrainerSession\n          session={session}\n          grade={publicGrade}\n          onComplete={handleCompleted}',
  ],
  [
    '  quota = null,\n  onRunAiAction,\n}) {\n  const [selectedId',
    '  quota = null,\n  onRunAiAction,\n  onOpenExam,\n}) {\n  const [selectedId',
  ],
  [
    "          examType: 'Abschlussprüfung',\n          allowGeneralKnowledge: true,",
    "          examType: 'Abschlussprüfung',\n          grade: publicGrade,\n          allowGeneralKnowledge: true,",
  ],
  [
    '                <span className="ai-action-stack ai-action-stack--toolbar">\n                  <button\n                    type="button"\n                    className="btn btn--soft"\n                    disabled={needsAiDisabled}',
    '                <span className="ai-action-stack ai-action-stack--toolbar">\n                  <button\n                    type="button"\n                    className="btn btn--ghost"\n                    data-open-exam\n                    onClick={() => onOpenExam && onOpenExam()}\n                  >\n                    <GraduationCap size={16} aria-hidden="true" />\n                    Prüfung schreiben\n                  </button>\n                </span>\n                <span className="ai-action-stack ai-action-stack--toolbar">\n                  <button\n                    type="button"\n                    className="btn btn--soft"\n                    disabled={needsAiDisabled}',
  ],
  [
    '          {todayEntries.length > 0 || subjectHasPlan ? (\n            <section className="glass panel-pad learn-today" aria-labelledby="trainer-today-title">',
    '          {todayEntries.length > 0 || subjectHasPlan ? (\n            <details className="dc-fold dc-trainer-panel" name="dc-trainer-panels" data-trainer-panel="today">\n              <summary>\n                <span className="dc-fold__title"><strong>Heute dran</strong></span>\n                <span className="dc-fold__meta">Lernplan-Einheiten für heute</span>\n                <span className="dc-fold__chevron" aria-hidden="true">›</span>\n              </summary>\n            <section className="glass panel-pad learn-today" aria-labelledby="trainer-today-title">',
  ],
  [
    '            </section>\n          ) : null}\n\n          <section className="glass panel-pad learn-package" aria-labelledby="trainer-package-title">',
    '            </section>\n            </details>\n          ) : null}\n\n          <details className="dc-fold dc-trainer-panel" name="dc-trainer-panels" data-trainer-panel="package">\n            <summary>\n              <span className="dc-fold__title"><strong>Themenpaket</strong></span>\n              <span className="dc-fold__meta">Fertige Themen für Klasse 10, direkt in der App</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="glass panel-pad learn-package" aria-labelledby="trainer-package-title">',
  ],
  [
    '          </section>\n\n          <div className="learn-trainer-grid">',
    '          </section>\n          </details>\n\n          <details className="dc-fold dc-trainer-panel" name="dc-trainer-panels" data-trainer-panel="progress">\n            <summary>\n              <span className="dc-fold__title"><strong>Fortschritt &amp; Wiederholung</strong></span>\n              <span className="dc-fold__meta">Zahlen, was sitzt und was du wiederholen solltest</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <div className="learn-trainer-grid">',
  ],
  [
    '          </div>\n\n          <section className="glass panel-pad" aria-labelledby="trainer-topics-title">',
    '          </div>\n          </details>\n\n          <details className="dc-fold dc-trainer-panel" name="dc-trainer-panels" data-trainer-panel="topics">\n            <summary>\n              <span className="dc-fold__title"><strong>Themen &amp; Üben</strong></span>\n              <span className="dc-fold__meta">Themen anlegen, aus Materialien übernehmen und üben</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="glass panel-pad" aria-labelledby="trainer-topics-title">',
  ],
  [
    '          </section>\n\n          <section className="glass panel-pad" aria-labelledby="trainer-cards-title">',
    '          </section>\n          </details>\n\n          <details className="dc-fold dc-trainer-panel" name="dc-trainer-panels" data-trainer-panel="solutions">\n            <summary>\n              <span className="dc-fold__title"><strong>Karten &amp; Musterlösungen</strong></span>\n              <span className="dc-fold__meta">Fällige Karten üben und gespeicherte Lösungen lesen</span>\n              <span className="dc-fold__chevron" aria-hidden="true">›</span>\n            </summary>\n          <section className="glass panel-pad" aria-labelledby="trainer-cards-title">',
  ],
  [
    '          </section>\n        </>\n      ) : null}',
    '          </section>\n          </details>\n        </>\n      ) : null}',
  ],
]);

// LearnExams.jsx: imported ICS exams carry their origin label; the public
// empty state points to the calendar import.
const patchPublicLearnExams = patch([
  [
    '          ) : null}\n          <span className="learn-pill">{examTypeLabel(exam.type)}</span>\n          {past ? <span className="learn-pill">Vorbei</span> : null}',
    '          ) : null}\n          <span className="learn-pill">{examTypeLabel(exam.type)}</span>\n          {exam.source === \'ics-import\' ? (\n            <span className="learn-pill tone-sky" data-exam-origin="ics">aus Kalender importiert</span>\n          ) : null}\n          {past ? <span className="learn-pill">Vorbei</span> : null}',
  ],
  [
    "                ? 'Trage Klassenarbeiten, Tests, mündliche Prüfungen und Präsentationen mit Datum ein. Du kannst beliebig viele Termine anlegen.'",
    "                ? 'Trage Klassenarbeiten, Tests, mündliche Prüfungen und Präsentationen mit Datum ein. Termine, Klausuren und Stundenplan kannst du auch im Kalender als ICS-Datei oder Link importieren.'",
  ],
]);

// Timetable.jsx: imported ICS lessons show their origin, and the timetable
// points to the calendar import without adding another long panel.
const patchPublicTimetable = patch([
  [
    '  photoImport = null,\n  onDeleteTimetableWeek,\n}) {',
    '  photoImport = null,\n  onDeleteTimetableWeek,\n  onNavigate = null,\n}) {',
  ],
  [
    '      </section>\n\n      <div className="day-tabs" role="group" aria-label="Wochentag wählen">',
    '      </section>\n\n      <div className="dc-calendar-hint glass" data-timetable-import-hint>\n        <CalendarDays size={16} aria-hidden="true" />\n        <p>\n          Termine, Klausuren und Stundenplan aus WebUntis oder jeder Kalender-App lädst du im\n          Kalender unter „Kalender importieren“ als ICS-Datei oder Link – mit Vorschau und Herkunft\n          „aus Kalender importiert“.{\' \'}\n          {onNavigate ? (\n            <button type="button" className="text-link" onClick={() => onNavigate(\'calendar\')}>\n              Zum Kalender\n            </button>\n          ) : null}\n        </p>\n      </div>\n\n      <div className="day-tabs" role="group" aria-label="Wochentag wählen">',
  ],
  [
    '                        <span className="lesson__subject">{lesson.subject}</span>\n                        {lesson.room ? (',
    '                        <span className="lesson__subject">{lesson.subject}</span>\n                        {lesson.source === \'ics-import\' ? (\n                          <em className="dc-import-tag" data-timetable-origin="ics">aus Kalender importiert</em>\n                        ) : null}\n                        {lesson.room ? (',
  ],
]);

const LEARNCARDS_QUOTA_HINT_OLD = "            ) : !ai.hasKey ? (\n              <p>\n                Karteikarten mit KI brauchen einen KI-Schl\u00fcssel. Eigene Karten kannst du immer\n                anlegen und \u00fcben.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte\n                Kartensets und das \u00dcben gehen weiter.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : (\n";
const LEARNCARDS_QUOTA_HINT_NEW = "            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte\n                Kartensets und das \u00dcben gehen weiter.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : !ai.hasKey ? (\n              <p>\n                Karteikarten mit KI brauchen einen KI-Schl\u00fcssel. Eigene Karten kannst du immer\n                anlegen und \u00fcben.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : (\n";
const LEARNQUIZ_QUOTA_HINT_OLD = "            ) : !ai.hasKey ? (\n              <p>\n                F\u00fcr Quiz und Bewertung fehlt ein KI-Schl\u00fcssel.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Gespeicherte Quizze und\n                falsche Fragen kannst du weiter ohne KI wiederholen.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : (\n";
const LEARNQUIZ_QUOTA_HINT_NEW = "            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Gespeicherte Quizze und\n                falsche Fragen kannst du weiter ohne KI wiederholen.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : !ai.hasKey ? (\n              <p>\n                F\u00fcr Quiz und Bewertung fehlt ein KI-Schl\u00fcssel.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : (\n";

// LearnLibrary.jsx: the toolbar total is the whole storage (artifacts + sources + history).
const LEARN_LIBRARY_LEAD_OLD = "          {total} gespeicherte {total === 1 ? 'Sache' : 'Sachen'} · {formatFileSize(storage.totalBytes)} belegt";
const LEARN_LIBRARY_LEAD_NEW = "          {total} gespeicherte {total === 1 ? 'Sache' : 'Sachen'} · {formatFileSize(storage.totalBytes)} gesamt belegt";
const patchPublicLearnLibraryLead = patch([[LEARN_LIBRARY_LEAD_OLD, LEARN_LIBRARY_LEAD_NEW]]);

// GradeUi.jsx: the existing ring and delta can describe topic safety instead
// of a grade, including an honest "Noch zu wenig Daten" neutral state.
const patchPublicGradeRing = patch([
  [
    "export function GradeRing({ percent = 0, grade = null, label = '', animate = true }) {",
    "export function GradeRing({ percent = 0, grade = null, label = '', animate = true, title = '', ariaLabel = '' }) {",
  ],
  [
    "  const aria = safeGrade\n    ? `Bewertung: ${formatPointNumber(percent)} Prozent, Note ${safeGrade}${gradeWord(safeGrade) ? ` (${gradeWord(safeGrade)})` : ''}`\n    : `Bewertung: ${formatPointNumber(percent)} Prozent, keine Note`;",
    "  const aria = ariaLabel || (safeGrade\n    ? `Bewertung: ${formatPointNumber(percent)} Prozent, Note ${safeGrade}${gradeWord(safeGrade) ? ` (${gradeWord(safeGrade)})` : ''}`\n    : `Bewertung: ${formatPointNumber(percent)} Prozent, keine Note`);",
  ],
  [
    "<strong className=\"grade-ring__grade\">{safeGrade ? `Note ${safeGrade}` : 'Keine Note'}</strong>",
    "<strong className=\"grade-ring__grade\">{title || (safeGrade ? `Note ${safeGrade}` : 'Keine Note')}</strong>",
  ],
  [
    'export function GradeDelta({ comparison = null, compact = false }) {',
    "export function GradeDelta({ comparison = null, compact = false, neutralLabel = '', neutralDetail = '' }) {",
  ],
  [
    '          <strong>Erstes Ergebnis</strong>\n          <span>Noch kein Vergleich.</span>',
    "          <strong>{neutralLabel || 'Erstes Ergebnis'}</strong>\n          <span>{neutralDetail || 'Noch kein Vergleich.'}</span>",
  ],
]);

// browserAi.js: propose topics from a photo or text via the existing provider
// stack (same key storage, limit check, cost estimate and public data marker).
const TOPIC_PROPOSAL_PROMPT = `Du hilfst beim Füllen einer Stoffliste. Lies das Foto oder den Text und schlage nur Themen vor, die dort vorkommen. Fasse lange Texte zu kurzen, klaren Schulthemen zusammen. Gib ausschließlich JSON zurück: {"topics":["Thema 1","Thema 2"]}. Erfinde nichts und gib höchstens 40 Themen zurück.`;
const PROPOSE_TOPICS_FN = `  async function proposeTopics(body) {
    const input = body && typeof body === 'object' ? body : {};
    const subjectName = cleanLine(input.subjectName, 80);
    const text = cleanBlock(input.text, MAX_INPUT_CHARS);
    const hasPhoto = Boolean(input.base64 || input.mime);
    if (!hasPhoto && !text) {
      throw new BrowserAiError(400, 'Bitte wähle ein Foto aus oder füge Text ein.', 'validation');
    }
    const system = '${TOPIC_PROPOSAL_PROMPT.replace(/'/g, "\\'")}';
    if (hasPhoto) {
      return readPhotoJson(input, {
        kind: 'topics',
        system,
        user: 'Lies die Themen aus diesem Foto (Arbeitsblatt, Heftseite oder Stundenplan) und gib ausschließlich JSON mit dem Feld topics zurück.',
        normalize: (parsed) => normalizeTopicProposal(parsed),
        marker: 'KEIN THEMA ERKANNT',
        emptyMessage: 'Die KI hat keine Themen erkannt. Bitte prüfe das Foto oder füge den Text von Hand ein.',
        maxTokens: 1500,
      });
    }
    const publicData = 'Fach: ' + (subjectName || 'ohne Fach') + '\\n\\nText:\\n' + text;
    const publicTask = 'Schlage aus diesem Text ausschließlich Themen für die Stoffliste vor und gib nur JSON mit dem Feld topics zurück.';
    const run = await runJsonTask({
      kind: 'topics',
      system,
      user: publicData + '\\n\\n' + publicTask,
      publicTask,
      publicData,
      maxTokens: 1500,
      normalize: normalizeTopicProposal,
    });
    return { result: run.result, fileName: '', estimate: run.estimate, state: run.state, provider: run.provider, model: run.model };
  }

`;
const BROWSER_AI_ANCHOR = `      marker: EXAM_UNREADABLE_MARK,
      emptyMessage: NO_EXAM_MESSAGE,
    });
  }

  async function createStudyNotes(body) {`;
const BROWSER_AI_REPLACEMENT = `      marker: EXAM_UNREADABLE_MARK,
      emptyMessage: NO_EXAM_MESSAGE,
    });
  }

${PROPOSE_TOPICS_FN}  async function createStudyNotes(body) {`;
const patchPublicBrowserAi = patch([
  [
    "import { IS_PUBLIC_APP, STORAGE_KEYS } from './appVariant.js';\nimport { inspectJson, parsePublicJson } from './publicInput.js';",
    "import { IS_PUBLIC_APP, STORAGE_KEYS } from './appVariant.js';\nimport { normalizeTopicProposal } from '../../app/src/topicImport.js';\nimport { inspectJson, parsePublicJson } from './publicInput.js';",
  ],
  // Selected topics from a material can be longer than a single subject name.
  [
    "  async function createFlashcards(body) {\n    const input = body && typeof body === 'object' ? body : {};\n    const sources = prepareSources(input.sources);\n    const topic = cleanLine(input.topic, 100);",
    "  async function createFlashcards(body) {\n    const input = body && typeof body === 'object' ? body : {};\n    const sources = prepareSources(input.sources);\n    const topic = cleanLine(input.topic, 300);",
  ],
  [
    "  async function createQuiz(body) {\n    const input = body && typeof body === 'object' ? body : {};\n    const sources = prepareSources(input.sources);\n    const topic = cleanLine(input.topic, 100);\n    const subjectName = cleanLine(input.subjectName, 80);",
    "  async function createQuiz(body) {\n    const input = body && typeof body === 'object' ? body : {};\n    const sources = prepareSources(input.sources);\n    const topic = cleanLine(input.topic, 300);\n    const subjectName = cleanLine(input.subjectName, 80);",
  ],
  [BROWSER_AI_ANCHOR, BROWSER_AI_REPLACEMENT],
  [
    "  const trainerLevel = trainerLevelInfo(IS_PUBLIC_APP ? '' : input.grade);",
    '  const trainerLevel = trainerLevelInfo(input.grade);',
  ],
  [
    "    const scope = [subjectName ? `Fach: ${subjectName}` : '', examTitle ? `Arbeit: ${examTitle}` : '']\n      .filter(Boolean)\n      .join(' · ');",
    "    const gradeLevel = cleanLine(input.grade, 20);\n    const scope = [subjectName ? `Fach: ${subjectName}` : '', gradeLevel ? `Klassenstufe: ${gradeLevel}` : '', examTitle ? `Arbeit: ${examTitle}` : '']\n      .filter(Boolean)\n      .join(' · ');",
  ],
  [
    '    listModels,\n    generate,\n    extractText,',
    '    listModels,\n    generate,\n    proposeTopics,\n    extractText,',
  ],
]);

// aiApi.js: expose proposeTopics on the hosted (browser AI) client.
const patchPublicAiApi = patch([
  [
    '  generate: (payload) => browserCall((service) => service.generate(payload)),\n  extractPhotoText: (payload) => browserCall((service) => service.extractText(payload)),',
    '  generate: (payload) => browserCall((service) => service.generate(payload)),\n  proposeTopics: (payload) => browserCall((service) => service.proposeTopics(payload)),\n  extractPhotoText: (payload) => browserCall((service) => service.extractText(payload)),',
  ],
]);

// LearnMaterials.jsx (public-only): pass mutate/status through to the material
// dialog and return the created material records, so the dialog can create
// flashcards + quiz for the confirmed topics right after saving.
const patchPublicLearnMaterials = patch([
  [
    "  const addMaterials = (inputs) => {\n    const list = Array.isArray(inputs) ? inputs.filter(Boolean) : [];\n    if (!list.length) return;\n    const now = nowIso();\n    mutate((previous) => {\n      const current = normalizeLearning(previous.learning);\n      const records = list.map((input) => ({\n        id: learnId('material'),\n        ...input,\n        createdAt: now,\n        updatedAt: now,\n        source: 'local',\n        externalId: null,\n      }));\n      return { learning: { ...current, materials: [...records, ...current.materials] } };\n    });\n    setAddOpen(false);\n    setFeedback(list.length === 1 ? 'Material hinzugefügt.' : `${list.length} Materialien hinzugefügt.`);\n  };",
    "  const addMaterials = (inputs) => {\n    const list = Array.isArray(inputs) ? inputs.filter(Boolean) : [];\n    if (!list.length) return [];\n    const now = nowIso();\n    const records = list.map((input) => ({\n      id: learnId('material'),\n      ...input,\n      createdAt: now,\n      updatedAt: now,\n      source: 'local',\n      externalId: null,\n    }));\n    mutate((previous) => {\n      const current = normalizeLearning(previous.learning);\n      return { learning: { ...current, materials: [...records, ...current.materials] } };\n    });\n    setAddOpen(false);\n    setFeedback(list.length === 1 ? 'Material hinzugefügt.' : `${list.length} Materialien hinzugefügt.`);\n    return records;\n  };",
  ],
  [
    "            onCreatedMany: addMaterials,\n            onOpenExisting: openExistingMaterial,",
    "            onCreatedMany: addMaterials,\n            mutate,\n            onPracticeStatus: setFeedback,\n            onOpenExisting: openExistingMaterial,",
  ],
]);

// LearnMethods.jsx (public-only): method cards become exclusive folds so the
// page stays below 2.000 px on a 390 px viewport without losing any content.
const patchPublicLearnMethods = patch([
  [
    "      <div className=\"learn-methods-grid\">\n        {LEARNING_METHODS.map((method) => {\n          const active = recommendation.methodId === method.id;\n          return (\n            <article\n              key={method.id}\n              className={`glass learn-method-card${active ? ' is-recommended' : ''}`}\n            >\n              <div className=\"learn-method-card__head\">\n                <div>\n                  <h3>{method.title}</h3>\n                  <p className=\"learn-quiet\">{method.lead}</p>\n                </div>\n                <span className=\"learn-pill\">{method.duration}</span>\n              </div>\n              {active ? (\n                <span className=\"learn-pill tone-teal learn-method-card__badge\">\n                  Für heute empfohlen\n                </span>\n              ) : null}\n              <ol className=\"learn-method-card__steps\">\n                {method.steps.map((step) => (\n                  <li key={step}>{step}</li>\n                ))}\n              </ol>\n              <p className=\"learn-method-card__tip\">\n                <Clock size={14} aria-hidden=\"true\" />\n                <span>{method.tip}</span>\n              </p>\n            </article>\n          );\n        })}\n      </div>",
    "      <div className=\"learn-methods-grid\">\n        {LEARNING_METHODS.map((method) => {\n          const active = recommendation.methodId === method.id;\n          return (\n            <details\n              key={method.id}\n              name=\"dc-method-cards\"\n              data-method-card={method.id}\n              className={`dc-fold learn-method-card${active ? ' is-recommended' : ''}`}\n            >\n              <summary>\n                <span className=\"dc-fold__title\">\n                  <h3>{method.title}</h3>\n                </span>\n                {active ? (\n                  <span className=\"learn-pill tone-teal learn-method-card__badge\">\n                    Für heute empfohlen\n                  </span>\n                ) : null}\n                <span className=\"learn-pill\">{method.duration}</span>\n                <span className=\"dc-fold__chevron\" aria-hidden=\"true\">›</span>\n                <span className=\"dc-fold__meta\">{method.lead}</span>\n              </summary>\n              <div className=\"dc-method-card__body\">\n                <ol className=\"learn-method-card__steps\">\n                  {method.steps.map((step) => (\n                    <li key={step}>{step}</li>\n                  ))}\n                </ol>\n                <p className=\"learn-method-card__tip\">\n                  <Clock size={14} aria-hidden=\"true\" />\n                  <span>{method.tip}</span>\n                </p>\n              </div>\n            </details>\n          );\n        })}\n      </div>",
  ],
]);

// LearnProgress.jsx (public-only): history, per-subject cards and their exams
// become exclusive folds so the progress page stays below 2.000 px.
const patchPublicLearnProgress = patch([
  [
    "      <section className=\"glass panel-pad\" aria-labelledby=\"learn-history-title\">\n        <div className=\"learn-section-head\">\n          <div>\n            <h2 id=\"learn-history-title\" className=\"learn-section-title\">\n              Verlauf der letzten 14 Tage\n            </h2>\n            <p className=\"learn-quiet\">\n              Ehrlich gezählt: {activeDays.length} von 14 Tagen mit Eintrag. Tage ohne Lernen,\n              Karten, Quiz oder Probeklausur bleiben leer.\n            </p>\n          </div>\n        </div>\n\n        <div className=\"learn-history\" role=\"img\" aria-label=\"Lernzeit und Aktivität der letzten 14 Tage\">",
    "      <details className=\"dc-fold dc-progress-history\" name=\"dc-progress-panels\" data-progress-panel=\"history\">\n        <summary>\n          <span className=\"dc-fold__title\">\n            <strong>Verlauf der letzten 14 Tage</strong>\n          </span>\n          <span className=\"dc-fold__meta\">\n            Ehrlich gezählt: {activeDays.length} von 14 Tagen mit Eintrag. Tage ohne Lernen,\n            Karten, Quiz oder Probeklausur bleiben leer.\n          </span>\n          <span className=\"dc-fold__chevron\" aria-hidden=\"true\">›</span>\n        </summary>\n        <section className=\"glass panel-pad dc-progress-history__inner\" aria-label=\"Verlauf der letzten 14 Tage\">\n        <div className=\"learn-history\" role=\"img\" aria-label=\"Lernzeit und Aktivität der letzten 14 Tage\">",
  ],
  [
    "        <p className=\"learn-quiet learn-history__legend\">\n          Balkenhöhe: erfasste Lernzeit. Q = Quiz, P = Probeklausur, K = Kartenbewertungen. Es werden\n          keine Werte geschätzt oder aufgefüllt.\n        </p>\n      </section>\n\n      {!hasActivity ? (",
    "        <p className=\"learn-quiet learn-history__legend\">\n          Balkenhöhe: erfasste Lernzeit. Q = Quiz, P = Probeklausur, K = Kartenbewertungen. Es werden\n          keine Werte geschätzt oder aufgefüllt.\n        </p>\n        </section>\n      </details>\n\n      {!hasActivity ? (",
  ],
  [
    "            <section\n              key={entry.subject.id}\n              className=\"glass panel-pad learn-progress-subject\"\n              aria-labelledby={`progress-${entry.subject.id}`}\n            >\n              <div className=\"learn-progress-subject__head\">\n                <div>\n                  <SubjectBadge subject={entry.subject} />\n                  <h3 id={`progress-${entry.subject.id}`}>{entry.subject.name}</h3>\n                </div>\n                <span className=\"learn-pill\">\n                  <Timer size={12} aria-hidden=\"true\" />\n                  {formatStudyTime(entry.studySeconds)}\n                </span>\n              </div>\n\n              <div className=\"learn-progress-subject__summary\">",
    "            <details\n              key={entry.subject.id}\n              name=\"dc-progress-panels\"\n              data-progress-panel={entry.subject.id}\n              className=\"dc-fold learn-progress-subject\"\n            >\n              <summary className=\"learn-progress-subject__head\">\n                <span className=\"dc-fold__title\">\n                  <SubjectBadge subject={entry.subject} />\n                  <h3 id={`progress-${entry.subject.id}`}>{entry.subject.name}</h3>\n                </span>\n                <span className=\"learn-pill\">\n                  <Timer size={12} aria-hidden=\"true\" />\n                  {formatStudyTime(entry.studySeconds)}\n                </span>\n                <span className=\"dc-fold__chevron\" aria-hidden=\"true\">›</span>\n                <span className=\"dc-fold__meta\">\n                  {entry.quiz.pct !== null ? `Quiz ${entry.quiz.pct} %` : 'Noch kein Quiz'} ·{' '}\n                  {entry.mock.pct !== null\n                    ? `Probeklausur ${entry.mock.pct} %`\n                    : 'Noch keine Probeklausur'}\n                </span>\n              </summary>\n              <div className=\"learn-progress-subject__body\">\n\n              <div className=\"learn-progress-subject__summary\">",
  ],
  [
    "              ) : (\n                <p className=\"learn-quiet\">Für dieses Fach ist noch keine Arbeit eingetragen.</p>\n              )}\n            </section>\n          ))}",
    "              ) : (\n                <p className=\"learn-quiet\">Für dieses Fach ist noch keine Arbeit eingetragen.</p>\n              )}\n              </div>\n            </details>\n          ))}",
  ],
]);

export const PUBLIC_VIEW_PATCHES = Object.freeze([
  target('src/views/TodayView.jsx', 'TodayView.jsx', patchPublicTodayView, has('data-empty-action="tasks"')),
  target('src/views/TasksView.jsx', 'TasksView.jsx', patchPublicTasksView, has('data-task-form-error')),
  target('src/views/ProjectsView.jsx', 'ProjectsView.jsx', patchPublicProjectsView, has('data-project-form')),
  target('src/views/WeeklyView.jsx', 'WeeklyView.jsx', patchPublicWeeklyView, (code) => !String(code).includes('data-weekly-bars') && String(code).includes('<TopicWeeklySummary')),
  target('src/components/AiPlanUi.jsx', 'AiPlanUi.jsx', patchPublicAiPlanUi, (code) => !String(code).includes('Dayclear Pro ansehen') && !String(code).includes('Pläne ansehen')),
  target('src/lib/aiPlans.js', 'aiPlans.js', patchPublicAiPlans, (code) => !String(code).includes('Dayclear Pro') && !String(code).includes('größeren Plan')),
  target('src/lib/fileIntake.js', 'fileIntake.js', patchPublicFileIntake, (code) => !String(code).includes('Dayclear Pro')),
  target('src/components/AiPanel.jsx', 'AiPanel.jsx', patchPublicAiPanel, (code) => has("topics: 'Themenvorschlag'")(code) && !String(code).includes('Dayclear Pro ansehen')),
  target('src/lib/publicInput.js', 'publicInput.js', patchPublicInputErrors, has('NotAllowedError|NotFoundError|NetworkError')),
  target('src/lib/learning.js', 'learning.js', patchPublicLearning, has('topicHistory: normalizeTopicHistory')),
  target('src/components/learn/LearnSubjects.jsx', 'LearnSubjects.jsx', patchPublicLearnSubjects, has('onRunAiAction={onRunAiAction}')),
  target('src/components/learn/LearnMaterials.jsx', 'LearnMaterials.jsx', (code) => stripProPromos(patchPublicLearnMaterials(code)), has('onPracticeStatus: setFeedback')),
  target('src/components/learn/LearnCards.jsx', 'LearnCards.jsx', (code) => stripProPromos(patch([[LEARNCARDS_QUOTA_HINT_OLD, LEARNCARDS_QUOTA_HINT_NEW]])(code)), (code) => /\) : quotaBlocked \? \(\s*<p>\s*Alle KI-Aktionen[\s\S]*?\) : !ai\.hasKey \? \(/.test(String(code))),
  target('src/components/learn/LearnQuiz.jsx', 'LearnQuiz.jsx', (code) => stripProPromos(patch([[LEARNQUIZ_QUOTA_HINT_OLD, LEARNQUIZ_QUOTA_HINT_NEW]])(code)), (code) => /\) : quotaBlocked \? \(\s*<p>\s*Alle KI-Aktionen[\s\S]*?\) : !ai\.hasKey \? \(/.test(String(code))),
  target('src/components/learn/LearnTrainer.jsx', 'LearnTrainer.jsx', (code) => stripProPromos(patchPublicLearnTrainer(code)), has('data-trainer-panel="progress"')),
  target('src/components/learn/LearnMethods.jsx', 'LearnMethods.jsx', patchPublicLearnMethods, has('data-method-card={method.id}')),
  target('src/components/learn/LearnProgress.jsx', 'LearnProgress.jsx', patchPublicLearnProgress, (code) => has('dc-progress-history')(code) && has('data-progress-panel={entry.subject.id}')(code)),
  target('src/components/learn/LearnNotes.jsx', 'LearnNotes.jsx', patchNoProPromos, (code) => !String(code).includes('Dayclear Pro ansehen')),
  target('src/components/learn/LearnMockExam.jsx', 'LearnMockExam.jsx', patchNoProPromos, (code) => !String(code).includes('Dayclear Pro ansehen')),
  target('src/components/learn/LearnLibrary.jsx', 'LearnLibrary.jsx', patchPublicLearnLibraryLead, has('gesamt belegt')),
  target('src/views/LearnView.jsx', 'LearnView.jsx', (code) => stripProPromos(patchPublicLearnView(code)), (code) => /<LearnSubjects\b(?:(?!\/>)[\s\S])*?onAiState=\{applyAiState\}/.test(String(code)) && has('data-learn-overview')(code)),
  target('src/components/learn/LearnExams.jsx', 'LearnExams.jsx', patchPublicLearnExams, has('data-exam-origin="ics"')),
  target('src/views/Timetable.jsx', 'Timetable.jsx', patchPublicTimetable, has('data-timetable-import-hint')),
  target('src/components/learn/GradeUi.jsx', 'GradeUi.jsx', patchPublicGradeRing, has("ariaLabel = ''")),
  target('src/lib/browserAi.js', 'browserAi.js', patchPublicBrowserAi, has('async function proposeTopics(body)')),
  target('src/lib/aiApi.js', 'aiApi.js', patchPublicAiApi, has('proposeTopics: (payload)')),
]);
