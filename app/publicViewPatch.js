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
    "import { formatMoney, formatPercent, pnlTone } from '../lib/trading.js';",
    "const formatMoney = () => '';\nconst formatPercent = () => '';\nconst pnlTone = () => '';",
  ],
  [
    "  const glance = showTrading && !IS_PUBLIC_APP ? tradingGlance(state, today) : null;",
    "  const glance = null;",
  ],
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
    "import { examDisplayTitle, normalizeLearning } from '../lib/learning.js';",
    "import { examDisplayTitle } from '../../app/src/app/learningLite.js';",
  ],
  [
    '  const learningSubjects = normalizeLearning(state.learning).subjects;',
    '  const learningSubjects = Array.isArray(state?.learning?.subjects) ? state.learning.subjects : [];',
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
  [
    "import { CircleCheckBig, Filter, ListChecks, Plus } from 'lucide-react';",
    "import { CircleCheckBig, Filter, ListChecks, Plus, X } from 'lucide-react';\nimport '../../app/src/css/lazy.css';",
  ],
  [
    '  const titleRef = useRef(null);\n',
    "  const titleRef = useRef(null);\n  const [formError, setFormError] = useState('');\n  const [formOpen, setFormOpen] = useState(false);\n\n  useEffect(() => {\n    if (formOpen) titleRef.current?.focus();\n  }, [formOpen]);\n",
  ],
  [
    '      <form className="task-form glass" onSubmit={handleSubmit} aria-label="Neue Aufgabe">',
    "      <div className=\"dc-task-add-bar\">\n        <button\n          type=\"button\"\n          className=\"btn btn--primary btn--sm dc-task-add-toggle\"\n          data-task-add-toggle\n          aria-expanded={formOpen}\n          aria-controls=\"task-form\"\n          onClick={() => {\n            setFormOpen((open) => !open);\n            setFormError('');\n          }}\n        >\n          {formOpen ? <X size={16} aria-hidden=\"true\" /> : <Plus size={16} aria-hidden=\"true\" />}\n          {formOpen ? 'Schließen' : 'Aufgabe'}\n        </button>\n      </div>\n\n      {formOpen ? (\n      <form id=\"task-form\" className=\"task-form glass\" onSubmit={handleSubmit} aria-label=\"Neue Aufgabe\" noValidate data-task-form>",
  ],
  [
    '    if (!cleanTitle) return;\n\n    onAddTask({',
    "    if (!cleanTitle) {\n      setFormError('Bitte gib eine Aufgabe ein.');\n      return;\n    }\n    setFormError('');\n\n    onAddTask({",
  ],
  [
    '              onChange={(event) => setTitle(event.target.value)}',
    "              onChange={(event) => {\n                setTitle(event.target.value);\n                setFormError('');\n              }}",
  ],
  [
    '    setDueDate(selectedDate);\n    window.requestAnimationFrame(() => titleRef.current?.focus());',
    "    setDueDate(selectedDate);\n    setFormOpen(false);\n    window.requestAnimationFrame(() =>\n      document.querySelector('[data-task-add-toggle]')?.focus(),\n    );",
  ],
  [
    '          <button type="submit" className="btn btn--primary task-form__submit">\n            <Plus size={18} aria-hidden="true" />\n            Hinzufügen\n          </button>',
    "          <div className=\"dc-task-form-actions\">\n            <button\n              type=\"button\"\n              className=\"btn btn--ghost\"\n              data-task-form-cancel\n              onClick={() => {\n                setFormOpen(false);\n                setFormError('');\n                window.requestAnimationFrame(() =>\n                  document.querySelector('[data-task-add-toggle]')?.focus(),\n                );\n              }}\n            >\n              Abbrechen\n            </button>\n            <button type=\"submit\" className=\"btn btn--primary task-form__submit\">\n              <Plus size={18} aria-hidden=\"true\" />\n              Hinzufügen\n            </button>\n          </div>",
  ],
  [
    '        </div>\n      </form>\n\n      <div className="task-toolbar glass">',
    '        </div>\n        {formError ? (<p className="form-error" role="alert" data-task-form-error>{formError}</p>) : null}\n      </form>\n      ) : null}\n\n      <div className="task-toolbar glass">',
  ],
  [
    '            <p className="field__hint">\n              Beim Abhaken wird automatisch der nächste Termin angelegt.\n            </p>',
    "            <p className=\"field__hint\">\n              {repeat === 'none'\n                ? 'Einmalig: Beim Abhaken wird kein neuer Termin angelegt.'\n                : 'Beim Abhaken wird automatisch der nächste Termin angelegt.'}\n            </p>",
  ],
  [
    '                onClick={() => {\n                  const input = titleRef.current;\n                  if (!input) return;\n                  input.focus();\n                  input.scrollIntoView({ block: \'center\' });\n                }}',
    '                data-task-empty-add\n                onClick={() => setFormOpen(true)}',
  ],
]);

const patchPublicTaskRow = patch([
  [
    '        <p className="task-row__title">{task.title}</p>',
    '        <p className="task-row__title" title={task.title}>{task.title}</p>',
  ],
  [
    '            <span className={`tag tone-${tone}`}>',
    '            <span className={`tag tone-${tone}`} title={contextLabel}>',
  ],
  [
    '              )}\n              {contextLabel}\n            </span>',
    '              )}\n              <span className="tag__text">{contextLabel}</span>\n            </span>',
  ],
]);

const patchPublicProjectsView = patch([
  [
    "import EmptyState from '../components/EmptyState.jsx';",
    "import EmptyState from '../components/EmptyState.jsx';\nimport '../../app/src/css/lazy.css';",
  ],
  [
    '    const cleanTitle = quickTitle.trim();',
    "    const cleanTitle = cleanAndNotify(quickTitle, { singleLine: true, maxLength: 120 });",
  ],
  ['      <form className="form-stack" onSubmit={handleSubmit}>', '      <form className="form-stack" onSubmit={handleSubmit} noValidate data-project-form>'],
  [
    '                  <span className="mini-task__title">{task.title}</span>',
    '                  <span className="mini-task__title" title={task.title}>{task.title}</span>',
  ],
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
  [
    "import { IS_PUBLIC_APP } from '../lib/appVariant.js';",
    "import { IS_PUBLIC_APP } from '../lib/appVariant.js';\nimport { cleanAndNotify, cleanUserText } from '../lib/cleanInput.js';",
  ],
  [
    '  const saveConfig = async (event) => {',
    "  const cleanAiLine = (value, maxLength = 200) =>\n    cleanUserText(value, { singleLine: true, maxLength }).text.trim();\n  const saveConfig = async (event) => {",
  ],
  [
    '      const data = await aiApi.saveSettings({\n        provider: form.provider,\n        model: form.model.trim(),\n        baseUrl: form.baseUrl.trim(),\n        key: form.key,\n      });',
    "      const data = await aiApi.saveSettings({\n        provider: form.provider,\n        model: cleanAiLine(form.model),\n        baseUrl: cleanAiLine(form.baseUrl, 500),\n        key: cleanAndNotify(form.key, { singleLine: true, maxLength: 4000 }),\n      });",
  ],
  [
    '      const data = await aiApi.testConnection({\n        provider: form.provider,\n        model: form.model.trim(),\n        baseUrl: form.baseUrl.trim(),\n        key: form.key,\n      });',
    "      const data = await aiApi.testConnection({\n        provider: form.provider,\n        model: cleanAiLine(form.model),\n        baseUrl: cleanAiLine(form.baseUrl, 500),\n        key: cleanAndNotify(form.key, { singleLine: true, maxLength: 4000 }),\n      });",
  ],
  [
    '      const data = await aiApi.listModels({\n        provider: form.provider,\n        model: form.model.trim(),\n        baseUrl: form.baseUrl.trim(),\n        key: form.key,\n      });',
    "      const data = await aiApi.listModels({\n        provider: form.provider,\n        model: cleanAiLine(form.model),\n        baseUrl: cleanAiLine(form.baseUrl, 500),\n        key: cleanAndNotify(form.key, { singleLine: true, maxLength: 4000 }),\n      });",
  ],
  [
    "    const trimmed = text.trim();\n    if (!trimmed) {\n      setFeedbackFor('tool', { type: 'error', text: 'Bitte füge zuerst eine Liste oder einen Text ein.' });",
    "    const trimmed = cleanAndNotify(text, { maxLength: 8000 }).trim();\n    if (!trimmed) {\n      setFeedbackFor('tool', { type: 'error', text: 'Bitte füge zuerst eine Liste oder einen Text ein.' });",
  ],
  [
    '      const title = preview.project.title.trim();',
    "      const title = cleanUserText(preview.project.title, { singleLine: true, maxLength: 70 }).text.trim();",
  ],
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

// LearnNotes.jsx: note drafts lose hidden characters before content checks and saving.
const patchPublicLearnNotesClean = patch([
  [
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';",
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';\nimport { cleanAndNotify, cleanDeepStrings } from '../../lib/cleanInput.js';",
  ],
  [
    "          title: customTitle.trim() || data.result.title || examTitle || subjectName || 'Lernzettel',",
    "          title: cleanAndNotify(customTitle, { singleLine: true, maxLength: 120 }).trim() || data.result.title || examTitle || subjectName || 'Lernzettel',",
  ],
  [
    '    const cleaned = normalizeNoteDraft({\n      ...draft,\n      title: draft.title.trim() || \'Lernzettel\',',
    "    const safeDraft = cleanDeepStrings({\n      ...draft,\n      title: cleanAndNotify(draft.title, { singleLine: true, maxLength: 120 }),\n    }).value;\n    const cleaned = normalizeNoteDraft({\n      ...safeDraft,\n      title: safeDraft.title || 'Lernzettel',",
  ],
]);

// ShareImportModal.jsx: pasted share codes lose invisible characters before decoding.
const patchPublicShareImportClean = patch([
  [
    "import Modal from '../Modal.jsx';",
    "import Modal from '../Modal.jsx';\nimport { cleanUserText } from '../../lib/cleanInput.js';\nimport '../../../app/src/css/lazy.css';",
  ],
  [
    '    const result = decodeShareCode(value);',
    '    const result = decodeShareCode(cleanUserText(value).text);',
  ],
]);

// LearnQuiz.jsx: quiz answers lose hidden characters before grading and saving.
const patchPublicLearnQuizClean = patch([
  [
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';",
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';\nimport { cleanAndNotify, cleanUserText } from '../../lib/cleanInput.js';",
  ],
  [
    '    const text = answerText.trim();',
    "    const text = cleanAndNotify(answerText, { maxLength: 4000 }).trim();",
  ],
  [
    "    applyResult({ correct: false, feedback: 'Ohne Bewertung übersprungen.' }, answerText.trim());",
    "    applyResult({ correct: false, feedback: 'Ohne Bewertung übersprungen.' }, cleanUserText(answerText, { maxLength: 4000 }).text.trim());",
  ],
  [
    "    applyResult({ correct, feedback: 'Selbst eingeschätzt nach der Musterantwort.' }, answerText.trim());",
    "    applyResult({ correct, feedback: 'Selbst eingeschätzt nach der Musterantwort.' }, cleanUserText(answerText, { maxLength: 4000 }).text.trim());",
  ],
]);

// deviceSync.js: pasted codes lose invisible characters before decoding.
const patchPublicDeviceSyncClean = patch([
  [
    "import { IS_PUBLIC_APP } from './appVariant.js';",
    "import { IS_PUBLIC_APP } from './appVariant.js';\nimport { cleanUserText } from './cleanInput.js';",
  ],
  [
    "  const rawInput = String(input ?? '');",
    "  const rawInput = IS_PUBLIC_APP\n    ? cleanUserText(input ?? '', { maxLength: SYNC_MAX_CHARS * 2 + 100 }).text\n    : String(input ?? '');",
  ],
]);

// topicPackages.js (public): reviewed wording and factual precision for class 10.
const patchPublicTopicPackages = patch([
  [
    "          'Wortarten, Satzglieder und Nebensätze bestimmen sowie Aktiv und Passiv, Konjunktiv und Satzreihen sicher bilden.',",
    "          'Wortarten, Satzglieder und Nebensätze bestimmen sowie Aktiv und Passiv, Konjunktiv, Satzreihen und Satzgefüge sicher bilden.',",
  ],
  [
    "          'Indirekte Rede mit Backshift der Zeiten und den nötigen Änderungen bei Pronomen und Orts- und Zeitangaben.',",
    "          'Indirekte Rede mit Backshift der Zeiten und den nötigen Änderungen bei Pronomen sowie Orts- und Zeitangaben.',",
  ],
  [
    "          'Weg, Zeit und Geschwindigkeit berechnen sowie Weg-Zeit- und Geschwindigkeits-Zeit-Diagramme lesen.',",
    "          'Weg, Zeit, Geschwindigkeit und Beschleunigung berechnen sowie Weg-Zeit- und Geschwindigkeits-Zeit-Diagramme lesen.',",
  ],
  [
    "          'Kräfte als gerichtete Größen darstellen, Kräfte addieren und das newtonsche Gesetz F = m · a anwenden.',",
    "          'Kräfte als gerichtete Größen darstellen, Kräfte addieren, das newtonsche Gesetz F = m · a anwenden und das Wechselwirkungsgesetz erklären.',",
  ],
  [
    "          'Arbeit W = F · s, Lage- und Bewegungsenergie sowie Leistung P = W / t berechnen und die Energieerhaltung erklären.',",
    "          'Arbeit W = F · s (Kraft in Wegrichtung), Lage- und Bewegungsenergie sowie Leistung P = W / t berechnen und die Energieerhaltung erklären.',",
  ],
  [
    "          'Atomaufbau, Isotope und radioaktiven Zerfall erklären, die Halbwertszeit berechnen und Strahlenschutz bewerten.',",
    "          'Atomaufbau und Isotope erklären, den radioaktiven Zerfall sowie die Halbwertszeit berechnen und Strahlenschutz bewerten.',",
  ],
  [
    "          'Fossilien, Selektion, Anpassung und Artbildung als Belege und Mechanismen der Evolution erklären.',",
    "          'Fossilien und weitere Belege für die Evolution erklären sowie Selektion, Anpassung und Artbildung als Mechanismen beschreiben.',",
  ],
  [
    "          'Angeborene und erworbene Abwehr, Impfung, Antibiotika und Allergien verstehen.',",
    "          'Angeborene und erworbene Immunabwehr, Impfungen, Antibiotika und Allergien erklären.',",
  ],
  [
    "          'Ursachen, Verlauf und Folgen des Ersten Weltkriegs sowie Ziele und Kritik am Versailler Vertrag.',",
    "          'Ursachen, Verlauf und Folgen des Ersten Weltkriegs erklären sowie Ziele und Kritik am Versailler Vertrag bewerten.',",
  ],
  [
    "          'NS-Ideologie, Propaganda und Führerkult sowie die Auflösung der Demokratie 1933.',",
    "          'NS-Ideologie, Propaganda und Führerkult erklären sowie die Auflösung der Demokratie 1933 beschreiben.',",
  ],
  [
    "          'Verfolgung und Völkermord an Juden, Sinti und Roma und anderen Gruppen, Widerstand und Erinnerungskultur.',",
    "          'Verfolgung und Völkermord an Juden, Sinti und Roma sowie weiteren Gruppen, Widerstand und Erinnerungskultur.',",
  ],
  [
    "          'Potsdamer Konferenz, Entnazifizierung, Berliner Blockade und die Gründung von BRD und DDR.',",
    "          'Potsdamer Konferenz, Entnazifizierung und Berliner Blockade erklären sowie die Gründung von BRD und DDR beschreiben.',",
  ],
  [
    "          'Ost-West-Konflikt, Kuba-Krise, Wettrüsten und der Bau der Berliner Mauer 1961.',",
    "          'Den Ost-West-Konflikt, die Kuba-Krise und das Wettrüsten beschreiben sowie den Bau der Berliner Mauer 1961 erklären.',",
  ],
  [
    "          'Staat und Wirtschaft der DDR, Alltag, Jugend, Opposition und die Arbeit der Stasi.',",
    "          'Staat und Wirtschaft der DDR, Alltag, Jugend und Opposition beschreiben sowie die Arbeit der Stasi bewerten.',",
  ],
  [
    "          'Proteste, Mauerfall 1989 und die deutsche Einheit 1990.',",
    "          'Proteste und Mauerfall 1989 erklären sowie die deutsche Einheit 1990 bewerten.',",
  ],
  [
    "          'Europäische Einigung, NATO und UNO sowie Globalisierung und ihre Folgen.',",
    "          'Europäische Einigung, NATO und UNO beschreiben sowie Globalisierung und ihre Folgen bewerten.',",
  ],
  [
    "          'Artikel 1 und 20 des Grundgesetzes, Volkssouveränität und Gewaltenteilung.',",
    "          'Artikel 1 und 20 des Grundgesetzes erklären: Menschenwürde, Grundrechte, Volkssouveränität und Gewaltenteilung.',",
  ],
  [
    "          'Aufgaben der Parteien, Wahlsystem, Wahlkampf und die Bildung von Mehrheiten und Koalitionen.',",
    "          'Aufgaben der Parteien, Wahlsystem und Wahlkampf erklären sowie die Bildung von Mehrheiten und Koalitionen beschreiben.',",
  ],
  [
    "description: 'Aufgaben von Bund und Ländern, Länderhoheit und Finanzausgleich.'",
    "description: 'Aufgaben von Bund und Ländern verteilen sowie Länderhoheit und Finanzausgleich erklären.'",
  ],
  [
    "          'Rechtsordnung, Aufbau und Aufgaben der Gerichte sowie wichtige Regeln des Jugendrechts.',",
    "          'Rechtsordnung sowie Aufbau und Aufgaben der Gerichte erklären und wichtige Regeln des Jugendrechts anwenden.',",
  ],
  [
    "          'Sozialversicherungen, Solidarprinzip und die Herausforderungen des demografischen Wandels.',",
    "          'Sozialversicherungen und Solidarprinzip erklären sowie die Herausforderungen des demografischen Wandels diskutieren.',",
  ],
  [
    "          'Angebot und Nachfrage, Gleichgewichtspreis und die Rolle des Wettbewerbs.',",
    "          'Angebot und Nachfrage sowie den Gleichgewichtspreis erklären und die Rolle des Wettbewerbs untersuchen.',",
  ],
  [
    "          'Wirtschaftsordnung, Aufgaben des Staates und Konjunktur am Beispiel Deutschlands.',",
    "          'Wirtschaftsordnung und Aufgaben des Staates erklären sowie Konjunktur am Beispiel Deutschlands untersuchen.',",
  ],
  [
    "          'Aufgaben der Europäischen Zentralbank, Geldwert und die Folgen von Inflation.',",
    "          'Aufgaben der Europäischen Zentralbank und den Geldwert erklären sowie die Folgen von Inflation bewerten.',",
  ],
  [
    "          'Pressefreiheit, Medienvielfalt, Meinungsbildung und der Umgang mit Falschnachrichten.',",
    "          'Pressefreiheit, Medienvielfalt und Meinungsbildung erklären und den Umgang mit Falschnachrichten bewerten.',",
  ],
  [
    "          'UNO, EU, Welthandel und globale Herausforderungen wie Klimaschutz und Migration.',",
    "          'UNO, EU und Welthandel erklären sowie globale Herausforderungen wie Klimaschutz und Migration diskutieren.',",
  ],
  [
    "          'Fossile und erneuerbare Energieträger, Rohstoffe und die Folgen ihrer Nutzung.',",
    "          'Fossile und erneuerbare Energieträger und Rohstoffe vergleichen und die Folgen ihrer Nutzung bewerten.',",
  ],
  [
    "          'Kunstwerke genau beschreiben, formal aufbauen und mit Fachbegriffen deuten.',",
    "          'Kunstwerke genau beschreiben, formal analysieren und mit Fachbegriffen deuten.',",
  ],
  [
    "          'Zentral- und Vogelperspektive, Fluchtpunkte und Schatten einsetzen, um Räumlichkeit darzustellen.',",
    "          'Zentralperspektive mit Fluchtpunkten sowie Überschneidung, Größenunterschiede und Schatten einsetzen, um Räumlichkeit darzustellen.',",
  ],
  [
    "          'Intervalle bestimmen und Dur- und Mollakkorde sowie Dreiklänge bilden.',",
    "          'Intervalle bestimmen sowie Dur-, Moll- und verminderte Dreiklänge bilden.',",
  ],
]);

// sampleData.js (public): precise sample quiz and card answers.
const patchPublicSampleData = patch([
  [
    "    card('card-math-1', 'Was gibt die Ableitung an der Stelle x an?', 'Die Steigung der Tangente an dieser Stelle.', {",
    "    card('card-math-1', 'Was gibt die Ableitung an der Stelle x an?', 'Die Steigung der Tangente an der Stelle x.', {",
  ],
]);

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
    "import { IS_PUBLIC_APP } from '../lib/appVariant.js';\nimport TopicWeeklySummary from '../../app/src/TopicWeeklySummary.jsx';\nimport '../../app/src/css/lazy.css';\n\nconst longWeekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });",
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

// today.js: the public start page never shows trading, so the trading glance
// stays out of the first bundle.
const TODAY_TRADING_IMPORT = `import {
  daySummary,
  marketBreakdown,
  normalizeTrading,
  summarizeTrades,
  tradePnl,
} from './trading.js';
`;
const TODAY_LEARNING_IMPORT = `import {
  dueCards,
  examCountdown,
  examDisplayTitle,
  getAllExams,
  normalizeLearning,
  sortExamsByDate,
} from './learning.js';
`;
const TODAY_LEARNING_LITE = `import {
  dueCards,
  examCountdown,
  examDisplayTitle,
  getAllExams,
  sortExamsByDate,
} from '../../app/src/app/learningLite.js';
`;
const TODAY_LEARNING_CALL = '  const learning = normalizeLearning(state?.learning);';
const TODAY_LEARNING_CALL_LITE = `  const rawLearning = state?.learning && typeof state.learning === 'object' ? state.learning : {};
  const learning = {
    subjects: Array.isArray(rawLearning.subjects) ? rawLearning.subjects : [],
    exams: Array.isArray(rawLearning.exams) ? rawLearning.exams : [],
    materials: Array.isArray(rawLearning.materials) ? rawLearning.materials : [],
    notes: Array.isArray(rawLearning.notes) ? rawLearning.notes : [],
    cards: Array.isArray(rawLearning.cards) ? rawLearning.cards : [],
    missedQuestions: Array.isArray(rawLearning.missedQuestions) ? rawLearning.missedQuestions : [],
    plans: Array.isArray(rawLearning.plans) ? rawLearning.plans : [],
    sessions: Array.isArray(rawLearning.sessions) ? rawLearning.sessions : [],
    reviews: Array.isArray(rawLearning.reviews) ? rawLearning.reviews : [],
  };`;
const patchPublicToday = patch([
  [TODAY_TRADING_IMPORT, ''],
  [TODAY_LEARNING_IMPORT, TODAY_LEARNING_LITE],
  [TODAY_LEARNING_CALL, TODAY_LEARNING_CALL_LITE],
  [
    '/** Short trading summary for the start page; null when there are no trades. */\nexport function tradingGlance(state, today) {\n  const trading = normalizeTrading(state?.trading);\n  if (!trading.trades.length) return null;\n  const summary = summarizeTrades(trading.trades, \'all\');\n  const markets = marketBreakdown(trading.trades);\n  const day = daySummary(trading.trades, today, \'all\');\n  const closedToday = day.trades.filter((trade) => tradePnl(trade) !== null);\n  return {\n    totalCount: summary.count,\n    closedCount: summary.closedCount,\n    openCount: summary.openCount,\n    pnl: summary.pnl,\n    winRate: summary.winRate,\n    markets,\n    todayClosedCount: closedToday.length,\n    todayPnl: day.closedCount ? day.pnl : null,\n  };\n}',
    '/** Trading is hidden in the public app. */\nexport function tradingGlance() {\n  return null;\n}',
  ],
]);

// learning.js: keep the topic self-assessment and the daily topic history
// while normalising (backup/import keeps both).
const LEARNING_OLD = "        : 'manual',\n      createdAt: item.createdAt || '',";
const LEARNING_NEW = "        : 'manual',\n      status: ['safe', 'unsure', 'cannot'].includes(item.status) ? item.status : 'unsure',\n      createdAt: item.createdAt || '',";
const patchPublicLearning = patch([
  [
    "import { IS_PUBLIC_APP } from './appVariant.js';\nimport {\n  normalizeGradeHistory,",
    "import { IS_PUBLIC_APP } from './appVariant.js';\nimport { normalizeTopicHistory } from '../../app/src/app/topicHistoryLite.js';\nimport {\n  normalizeGradeHistory,",
  ],
  [
    "  normalizeStoredGradeFields,\n} from './grades.js';",
    "  normalizeStoredGradeFields,\n} from '../../app/src/app/gradeLite.js';",
  ],
  [LEARNING_OLD, LEARNING_NEW],
  [
    '    trainerAttempts,\n    trainerReviews,\n  };',
    '    trainerAttempts,\n    trainerReviews,\n    topicHistory: normalizeTopicHistory(raw.topicHistory, subjects.map((subject) => subject.id)),\n  };',
  ],
  [
    "      source: 'local',\n      externalId: null,\n    });\n  }\n\n  const materials = [];",
    "      room: cleanLine(item.room, 40) || '',\n      source: item.source === 'ics-import' ? 'ics-import' : 'local',\n      externalId: cleanLine(item.externalId, 160) || null,\n    });\n  }\n\n  const materials = [];",
  ],
  [
    "      completedAt: item.completedAt || item.createdAt || '',\n    };\n    trainerAttempts.push({",
    "      completedAt: item.completedAt || item.createdAt || '',\n      ...(['ai', 'stored', 'local'].includes(item.origin) ? { origin: item.origin } : {}),\n      ...(item.gradingMode === 'local' || item.gradingMode === 'ai' ? { gradingMode: item.gradingMode } : {}),\n      ...(item.type === 'mc' && Array.isArray(item.options)\n        ? {\n            type: 'mc',\n            options: item.options.slice(0, 4).map((option) => cleanLine(option, 220)).filter(Boolean),\n            correctIndex: Number.isInteger(Number(item.correctIndex)) ? Number(item.correctIndex) : -1,\n          }\n        : {}),\n    };\n    trainerAttempts.push({",
  ],
  [
    "  const subjectIds = new Set(subjects.map((subject) => subject.id));\n  const subjectId = (value) => (subjectIds.has(value) ? value : '');",
    "  const subjectIds = new Set(subjects.map((subject) => subject.id));\n  const bankSubjectIds = new Set(['bank-mathematik', 'bank-deutsch', 'bank-englisch']);\n  const subjectId = (value) => (subjectIds.has(value) || bankSubjectIds.has(value) ? value : '');",
  ],
  [
    "  if (rating === 'again') return { box: 1, days: 0 };",
    "  if (rating === 'again') return { box: 1, days: 1 };",
  ],
  [
    "  if (rating === 'again') return 'heute erneut';",
    "  if (rating === 'again') return 'heute erneut, dann morgen';",
  ],
]);

// PracticeSession.jsx: count cards, not ratings, and explain that "Nochmal"
// repeats the card in this round and schedules it for tomorrow.
const patchPublicPracticeSession = patch([
  [
    '          <p>\n            Du hast {rated} {rated === 1 ? \'Karte\' : \'Karten\'} bewertet. Die nächsten Wiederholungen\n            richten sich nach deiner Bewertung.\n          </p>',
    '          <p>\n            Du hast {cards.length} {cards.length === 1 ? \'Karte\' : \'Karten\'}{\' \'}\n            {rated > cards.length\n              ? `fertig wiederholt – ${rated} Bewertungen insgesamt.`\n              : \'bewertet.\'} Die nächsten Wiederholungen richten sich nach deiner Bewertung.\n          </p>',
  ],
  [
    '          <p className="learn-practice-note">\n            „Nochmal“ legt die Karte zurück in diese Runde. „Schwer“ wiederholt sie im gleichen\n            Abstand, „Gut“ und „Leicht“ verschieben sie weiter nach hinten.\n          </p>',
    '          <p className="learn-practice-note">\n            „Nochmal“ legt die Karte zurück in diese Runde; danach ist sie morgen wieder fällig.\n            „Schwer“ behält den Abstand, „Gut“ und „Leicht“ verschieben sie weiter nach hinten.\n          </p>',
  ],
]);

// LearnSubjects.jsx: topic list, overall ring and weekly plan per subject.
const patchPublicLearnSubjects = patch([
  [
    '                  <h3>{subject.name}</h3>',
    '                  <h3 title={subject.name}>{subject.name}</h3>',
  ],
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
    "import { scrollIntoViewBelowTopbar } from '../../app/src/viewportScroll.js';\nimport '../../app/src/css/lazy.css';\nconst LearnMockExam = lazy(() => import('../../app/src/PublicMockExam.jsx'));",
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

// Saved Probeklausur artifacts are marked so the exam simulation never treats
// them as Prüfungstrainer tasks. Public mock exams do not create library
// artifacts, but the marker keeps both artifact sources unambiguous.
const patchPublicLearnMockExam = patch([
  [
    "      const artifact = createMockArtifact({\n        title: nextSession.title,",
    "      const artifact = createMockArtifact({\n        origin: 'mock-exam',\n        title: nextSession.title,",
  ],
]);

// LearnTrainer.jsx: add the compact exam-mode entry to the toolbar and pass
// the profile grade into AI generation. Pro links are stripped afterwards.
const patchPublicLearnTrainer = patch([
  [
    'Ehrliche Werte aus deinen bewerteten Aufgaben. Nichts wird beschönigt.',
    'Ehrliche Werte aus deinen bewerteten Aufgaben. Nichts wird beschönigt. Prozentwerte sind gerundet.',
  ],
  [
    "import ReuseOffer from './ReuseOffer.jsx';",
    "import ReuseOffer from './ReuseOffer.jsx';\nimport { recordTrainerInStorage } from '../../../app/src/mistakeBook.js';\nimport PublicDailyPlan from '../../../app/src/PublicDailyPlan.jsx';\nimport PublicExamSim from '../../../app/src/PublicExamSim.jsx';\nimport PublicExerciseBank from '../../../app/src/PublicExerciseBank.jsx';",
  ],
  [
    `  if (subjects.length === 0) {
    return (
      <div className="learn-panel learn-trainer">
        <div className="glass panel-pad">
          <EmptyState
            icon={GraduationCap}
            tone="blue"
            title="Noch kein Fach"
            text="Der Prüfungstrainer arbeitet je Fach. Lege zuerst deine Fächer an, dann kannst du Themen, Aufgaben und deinen Fortschritt pro Fach führen."
          >
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => onOpenTab && onOpenTab('subjects')}
            >
              Zu den Fächern
            </button>
          </EmptyState>
        </div>
      </div>
    );
  }`,
    `  if (subjects.length === 0) {
    return (
      <div className="learn-panel learn-trainer">
        <div className="glass panel-pad">
          <EmptyState
            icon={GraduationCap}
            tone="blue"
            title="Noch kein eigenes Fach"
            text="Eigene Fächer legst du jederzeit an. Der Übungsbestand unten läuft sofort: Mathe, Deutsch und Englisch, ohne Konto und ohne KI."
          >
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => onOpenTab && onOpenTab('subjects')}
            >
              Zu den Fächern
            </button>
          </EmptyState>
        </div>
        <PublicDailyPlan
          state={state}
          learning={learning}
          mutate={mutate}
          today={today}
          onNavigate={onNavigate}
        />
        <PublicExamSim
          learning={learning}
          mutate={mutate}
          today={today}
          onNavigate={onNavigate}
          requestConfirm={requestConfirm}
        />
        <PublicExerciseBank
          learning={learning}
          mutate={mutate}
          today={today}
          onNavigate={onNavigate}
          requestConfirm={requestConfirm}
        />
      </div>
    );
  }`,
  ],
  [
    `      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {report && subject ? (`,
    `      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      <PublicDailyPlan
        state={state}
        learning={learning}
        mutate={mutate}
        today={today}
        onNavigate={onNavigate}
      />

      <PublicExamSim
        learning={learning}
        mutate={mutate}
        today={today}
        onNavigate={onNavigate}
        requestConfirm={requestConfirm}
      />

      <PublicExerciseBank
        learning={learning}
        mutate={mutate}
        today={today}
        onNavigate={onNavigate}
        requestConfirm={requestConfirm}
      />

      {report && subject ? (`,
  ],
  [
    "  const handleCompleted = (attempt) => {\n    if (!attempt) return;",
    "  const handleCompleted = (attempt) => {\n    if (!attempt) return;\n    recordTrainerInStorage(attempt, { subjects: learning?.subjects || [] });",
  ],
  [
    "      const artifact = createMockArtifact({\n        title: nextSession.title,",
    "      const artifact = createMockArtifact({\n        origin: 'trainer',\n        title: nextSession.title,",
  ],
  [
    '                <input\n                  id="trainer-topic-input"\n                  type="text"',
    '                <input\n                  id="trainer-topic-input"\n                  aria-label="Thema hinzufügen"\n                  type="text"',
  ],
  [
    "import EmptyState from '../EmptyState.jsx';",
    "import TaskOrigin from '../../../app/src/TaskOrigin.jsx';\nimport EmptyState from '../EmptyState.jsx';",
  ],
  [
    "import EmptyState from '../EmptyState.jsx';",
    "import { cleanAndNotify } from '../../lib/cleanInput.js';\nimport EmptyState from '../EmptyState.jsx';",
  ],
  [
    "    const title = topicDraft.replace(/\\s+/g, ' ').trim().slice(0, 90);",
    "    const title = cleanAndNotify(topicDraft, { singleLine: true, maxLength: 90 });",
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
  [
    '      {exam.note ? <p className="learn-exam__note">{exam.note}</p> : null}',
    '      {exam.room ? <p className="learn-exam__room" data-exam-room>Raum {exam.room}</p> : null}\n      {exam.note ? <p className="learn-exam__note">{exam.note}</p> : null}',
  ],
]);

// Timetable.jsx: imported ICS lessons show their origin, and the timetable
// has a short WebUntis/IServ guide with the existing ICS import panel. No
// external login, no credentials: the student exports the plan on their own.
const TIMETABLE_GUIDE = `      </section>

      <details className="dc-timetable-guide glass" data-timetable-import-hint data-timetable-guide open>
        <summary>
          <span className="dc-timetable-guide__title">
            <CalendarDays size={16} aria-hidden="true" />
            <strong>So bekommst du deinen Plan aus WebUntis</strong>
          </span>
          <span className="dc-timetable-guide__meta">
            ICS-Datei oder Link importieren – ohne Login in fremde Konten
          </span>
          <span className="dc-fold__chevron" aria-hidden="true">›</span>
        </summary>
        <div className="dc-timetable-guide__body">
          <ol className="dc-timetable-guide__steps">
            <li>
              <strong>Selbst bei WebUntis oder IServ anmelden.</strong> Öffne dort deinen
              Stundenplan. Dayclear fragt nie nach Zugangsdaten und meldet sich nicht in fremden
              Konten an.
            </li>
            <li>
              <strong>Stundenplan als ICS exportieren.</strong> Suche in WebUntis nach „Kalender“
              oder „Export“ und wähle die ICS-Datei bzw. kopiere den ICS-/Kalender-Link. In IServ
              findest du den Export oft im Stundenplan-Menü; wenn deine Schule keinen Export
              anbietet, hilft ein Screenshot über „Stundenplan abfotografieren“ oben.
            </li>
            <li>
              <strong>Hier importieren.</strong> Wähle unten „ICS-Datei auswählen“ oder füge den
              Link ein. Du siehst vorher eine Vorschau und übernimmst nur Stunden, Termine und
              Klausuren. Doppelte Einträge werden erkannt.
            </li>
          </ol>
          <p className="dc-timetable-guide__note">
            Der Import läuft auf diesem Gerät. Dein Stundenplan erscheint danach mit dem Hinweis
            „aus Kalender importiert“; du kannst die Datei jederzeit erneut laden.
          </p>
          {onImportIcs ? (
            <IcsImportPanel state={state} today={today} onImport={onImportIcs} />
          ) : null}
        </div>
      </details>

      <div className="day-tabs" role="group" aria-label="Wochentag wählen">`;
const patchPublicTimetable = patch([
  [
    "import { toneFor } from '../lib/format.js';",
    "import { toneFor } from '../lib/format.js';\nimport '../../app/src/css/lazy.css';\nimport IcsImportPanel from '../../app/src/IcsImportPanel.jsx';",
  ],
  [
    "import { toneFor } from '../lib/format.js';",
    "import { toneFor } from '../lib/format.js';\nimport { cleanAndNotify } from '../lib/cleanInput.js';",
  ],
  [
    '    const cleanSubject = subject.trim();',
    "    const cleanSubject = cleanAndNotify(subject, { singleLine: true, maxLength: 40 });",
  ],
  [
    '      room: room.trim(),',
    "      room: cleanAndNotify(room, { singleLine: true, maxLength: 20 }),",
  ],
  [
    '  photoImport = null,\n  onDeleteTimetableWeek,\n}) {',
    '  photoImport = null,\n  onDeleteTimetableWeek,\n  today = \'\',\n  onImportIcs = null,\n  printAction = null,\n}) {',
  ],
  [
    '        <div className="week-summary__actions">\n          {photoImport}',
    '        <div className="week-summary__actions">\n          {printAction}\n          {photoImport}',
  ],
  [
    '      </section>\n\n      <div className="day-tabs" role="group" aria-label="Wochentag wählen">',
    TIMETABLE_GUIDE,
  ],
  [
    '                        <span className="lesson__subject">{lesson.subject}</span>\n                        {lesson.room ? (',
    '                        <span className="lesson__subject">{lesson.subject}</span>\n                        {lesson.source === \'ics-import\' ? (\n                          <em className="dc-import-tag" data-timetable-origin="ics">aus Kalender importiert</em>\n                        ) : null}\n                        {lesson.source === \'webuntis-pdf\' ? (\n                          <em className="dc-import-tag" data-timetable-origin="pdf">aus WebUntis-PDF importiert</em>\n                        ) : null}\n                        {lesson.room ? (',
  ],
]);

// LearnCards.jsx: short undo after deleting a card (same position, 6.5 s).
const LEARNCARDS_UNDO_DELETE_OLD = `  const deleteCard = (cardId) => {
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return { learning: { ...current, cards: current.cards.filter((card) => card.id !== cardId) } };
    });
    setFeedback('Karte gelöscht.');
  };`;
const LEARNCARDS_UNDO_DELETE_NEW = `  const deleteCard = (cardId) => {
    const result = removeCardForUndo(learning.cards, cardId);
    if (!result.removed) return;
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          cards: current.cards.filter((card) => card.id !== cardId),
        },
      };
    });
    setFeedback('Karte gelöscht.');
    setUndoCard({
      item: result.removed,
      index: result.index,
      message: \`Karte „\${textPreview(result.removed.front, 50)}“ gelöscht.\`,
    });
  };

  const undoCardDelete = () => {
    if (!undoCard?.item) return;
    const { item, index } = undoCard;
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return { learning: { ...current, cards: restoreCardFromUndo(current.cards, item, index) } };
    });
    setUndoCard(null);
    setFeedback('Karte wiederhergestellt.');
  };`;
const LEARNCARDS_UNDO_TOAST = `      {undoCard ? (
        <div className="dc-undo-toast glass" role="status" aria-live="polite" data-undo-toast="card">
          <span className="dc-undo-toast__icon" aria-hidden="true">
            <Trash2 size={15} />
          </span>
          <p className="dc-undo-toast__text">{undoCard.message}</p>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={undoCardDelete}
            data-undo-action
          >
            Rückgängig
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--quiet"
            onClick={() => setUndoCard(null)}
            aria-label="Hinweis schließen"
            title="Schließen"
          >
            ×
          </button>
        </div>
      ) : null}

      {practice ? (
        <PracticeSession
          cards={practice}
          today={today}
          onRate={rateCard}
          onClose={() => setPractice(null)}
        />
      ) : null}
    </div>
  );
}`;
const LEARNCARDS_UNDO_PRACTICE_OLD = `      {practice ? (
        <PracticeSession
          cards={practice}
          today={today}
          onRate={rateCard}
          onClose={() => setPractice(null)}
        />
      ) : null}
    </div>
  );
}`;
const patchPublicLearnCardsUndo = patch([
  ["import { useState } from 'react';", "import { useEffect, useState } from 'react';"],
  [
    "import PracticeSession from './PracticeSession.jsx';",
    "import PracticeSession from './PracticeSession.jsx';\nimport { removeCardForUndo, restoreCardFromUndo } from '../../../app/src/undo.js';",
  ],
  [
    `  const [practice, setPractice] = useState(null);
  const [feedback, setFeedback] = useState('');`,
    `  const [practice, setPractice] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [undoCard, setUndoCard] = useState(null);

  useEffect(() => {
    if (!undoCard) return undefined;
    const timer = window.setTimeout(() => setUndoCard(null), 6500);
    return () => window.clearTimeout(timer);
  }, [undoCard]);`,
  ],
  [LEARNCARDS_UNDO_DELETE_OLD, LEARNCARDS_UNDO_DELETE_NEW],
  [LEARNCARDS_UNDO_PRACTICE_OLD, LEARNCARDS_UNDO_TOAST],
]);

const LEARNCARDS_QUOTA_HINT_OLD = "            ) : !ai.hasKey ? (\n              <p>\n                Karteikarten mit KI brauchen einen KI-Schl\u00fcssel. Eigene Karten kannst du immer\n                anlegen und \u00fcben.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte\n                Kartensets und das \u00dcben gehen weiter.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : (\n";
const LEARNCARDS_QUOTA_HINT_NEW = "            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Eigene Karten, gespeicherte\n                Kartensets und das \u00dcben gehen weiter.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : !ai.hasKey ? (\n              <p>\n                Karteikarten mit KI brauchen einen KI-Schl\u00fcssel. Eigene Karten kannst du immer\n                anlegen und \u00fcben.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : (\n";
const LEARNQUIZ_QUOTA_HINT_OLD = "            ) : !ai.hasKey ? (\n              <p>\n                F\u00fcr Quiz und Bewertung fehlt ein KI-Schl\u00fcssel.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Gespeicherte Quizze und\n                falsche Fragen kannst du weiter ohne KI wiederholen.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : (\n";
const LEARNQUIZ_QUOTA_HINT_NEW = "            ) : quotaBlocked ? (\n              <p>\n                Alle KI-Aktionen f\u00fcr diesen Monat sind aufgebraucht. Gespeicherte Quizze und\n                falsche Fragen kannst du weiter ohne KI wiederholen.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('plans')}>\n                  Dayclear Pro ansehen\n                </button>\n              </p>\n            ) : !ai.hasKey ? (\n              <p>\n                F\u00fcr Quiz und Bewertung fehlt ein KI-Schl\u00fcssel.{' '}\n                <button type=\"button\" className=\"text-link\" onClick={() => onNavigate('settings')}>\n                  KI in den Einstellungen einrichten\n                </button>\n              </p>\n            ) : (\n";

// LearnLibrary.jsx: the toolbar total is the whole storage (artifacts + sources + history).
const LEARN_LIBRARY_LEAD_OLD = "          {total} gespeicherte {total === 1 ? 'Sache' : 'Sachen'} · {formatFileSize(storage.totalBytes)} belegt";
const LEARN_LIBRARY_LEAD_NEW = "          {total} gespeicherte {total === 1 ? 'Sache' : 'Sachen'} · {formatFileSize(storage.totalBytes)} gesamt belegt";
const patchPublicLearnLibraryLead = patch([[LEARN_LIBRARY_LEAD_OLD, LEARN_LIBRARY_LEAD_NEW]]);
const patchPublicLearnLibraryClean = patch([
  [
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';",
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';\nimport { cleanAndNotify } from '../../lib/cleanInput.js';",
  ],
  [
    '    const title = renameTitle.trim();',
    "    const title = cleanAndNotify(renameTitle, { singleLine: true, maxLength: 120 }).trim();",
  ],
]);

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

// LearnMaterials.jsx: the shared material dialog removes invisible characters
// from title and text before duplicate checks and before saving.
const patchPublicLearnMaterialsClean = patch([
  [
    '        <button type="button" className="btn btn--primary" onClick={() => setAddOpen(true)}>\n          <Plus size={18} aria-hidden="true" />\n          Material hinzufügen\n        </button>',
    '        <button type="button" data-modal-return-focus className="btn btn--primary" onClick={() => setAddOpen(true)}>\n          <Plus size={18} aria-hidden="true" />\n          Material hinzufügen\n        </button>',
  ],
  [
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';",
    "import { IS_PUBLIC_APP } from '../../lib/appVariant.js';\nimport { cleanAndNotify } from '../../lib/cleanInput.js';",
  ],
  [
    "    const cleanTitle =\n      title.trim() ||\n      (file ? baseFromName(file.name) : '') ||\n      (mode === 'text' ? 'Notiz' : mode === 'pdf' ? 'PDF' : 'Foto');",
    "    const cleanTitle =\n      cleanAndNotify(title, { singleLine: true, maxLength: 120 }).trim() ||\n      (file ? baseFromName(file.name) : '') ||\n      (mode === 'text' ? 'Notiz' : mode === 'pdf' ? 'PDF' : 'Foto');",
  ],
  [
    "    if (mode === 'text') {\n      if (!text.trim()) {\n        setError('Bitte füge den Text ein.');\n        return;\n      }\n      const cleanText = text.trim().slice(0, MAX_TEXT);",
    "    if (mode === 'text') {\n      const cleanText = cleanAndNotify(text, { maxLength: MAX_TEXT }).trim();\n      if (!cleanText) {\n        setError('Bitte füge den Text ein.');\n        return;\n      }",
  ],
  [
    "      const previewText = mode === 'image' ? text.trim().slice(0, MAX_TEXT) : '';",
    "      const previewText = mode === 'image' ? cleanAndNotify(text, { maxLength: MAX_TEXT }).trim() : '';",
  ],
  [
    "        IS_PUBLIC_APP && mode === 'image' ? text.trim().slice(0, MAX_TEXT) : '';",
    "        IS_PUBLIC_APP && mode === 'image' ? cleanAndNotify(text, { maxLength: MAX_TEXT }).trim() : '';",
  ],
  [
    "  const handleSave = (event) => {\n    event.preventDefault();\n    const cleanTitle = title.trim();\n    if (!cleanTitle) {\n      setError('Bitte gib einen Titel für das Material ein.');\n      return;\n    }\n    if (!subjectId && !examId) {\n      setError('Bitte wähle ein Fach oder eine Arbeit aus.');\n      return;\n    }\n    if (material.kind === 'text' && !text.trim()) {\n      setError('Der Text ist leer. Bitte füge einen Text ein oder lösche das Material.');\n      return;\n    }\n    if (IS_PUBLIC_APP && text.trim()) {\n      const existing = findDuplicateMaterial(learning, text.trim(), material.id);\n      if (existing) {\n        setDuplicate(existing);\n        setError('');\n        return;\n      }\n    }",
    "  const handleSave = (event) => {\n    event.preventDefault();\n    const cleanTitle = cleanAndNotify(title, { singleLine: true, maxLength: 120 }).trim();\n    const cleanText = cleanAndNotify(text, { maxLength: MAX_TEXT }).trim();\n    if (!cleanTitle) {\n      setError('Bitte gib einen Titel für das Material ein.');\n      return;\n    }\n    if (!subjectId && !examId) {\n      setError('Bitte wähle ein Fach oder eine Arbeit aus.');\n      return;\n    }\n    if (material.kind === 'text' && !cleanText) {\n      setError('Der Text ist leer. Bitte füge einen Text ein oder lösche das Material.');\n      return;\n    }\n    if (IS_PUBLIC_APP && cleanText) {\n      const existing = findDuplicateMaterial(learning, cleanText, material.id);\n      if (existing) {\n        setDuplicate(existing);\n        setError('');\n        return;\n      }\n    }",
  ],
  [
    "                  title: cleanTitle,\n                  subjectId,\n                  examId: examId || null,\n                  text: text.trim(),\n                  textOrigin: text.trim() ? (origin === 'ai' ? 'ai' : 'manual') : 'none',",
    "                  title: cleanTitle,\n                  subjectId,\n                  examId: examId || null,\n                  text: cleanText,\n                  textOrigin: cleanText ? (origin === 'ai' ? 'ai' : 'manual') : 'none',",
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
    "        <p className=\"learn-quiet learn-history__legend\">\n          Balkenhöhe: erfasste Lernzeit. Q = Quiz, P = Probeklausur, K = Kartenbewertungen. Es werden\n          keine Werte geschätzt oder aufgefüllt. Prozentwerte sind gerundet.\n        </p>\n        </section>\n      </details>\n\n      {!hasActivity ? (",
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

// Runde 4: klarer Browser-Benachrichtigungs-Schalter und ruhige Timer-Hinweise.
// Public-only patches; private data/settings/reminders/StudyTimer stay unchanged.
const patchPublicReminderSettings = patch([
  [
    'export const DEFAULT_REMINDERS = {\n  enabled: true,\n  eventsEnabled: true,',
    'export const DEFAULT_REMINDERS = {\n  enabled: true,\n  browserNotificationsEnabled: true,\n  eventsEnabled: true,',
  ],
  [
    '    enabled: bool(source.enabled, DEFAULT_REMINDERS.enabled),\n    eventsEnabled: bool(source.eventsEnabled, DEFAULT_REMINDERS.eventsEnabled),',
    '    enabled: bool(source.enabled, DEFAULT_REMINDERS.enabled),\n    browserNotificationsEnabled: bool(\n      source.browserNotificationsEnabled,\n      DEFAULT_REMINDERS.browserNotificationsEnabled,\n    ),\n    eventsEnabled: bool(source.eventsEnabled, DEFAULT_REMINDERS.eventsEnabled),',
  ],
]);

const patchPublicReminders = patch([
  [
    "import { normalizeReminders } from '../data/settings.js';",
    "import { loadReminders, normalizeReminders } from '../data/settings.js';",
  ],
  [
    "      icon: 'icons/tagesklar-icon-192.png',\n      badge: 'icons/tagesklar-icon-192.png',",
    "      // Public builds ship Dayclear icons only.\n      icon: 'icons/dayclear-icon-192.png',\n      badge: 'icons/dayclear-icon-192.png',",
  ],
  [
    "export function notificationPermission() {\n  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';\n  return window.Notification.permission;",
    "export function notificationPermission() {\n  if (typeof window === 'undefined' || !window.Notification) return 'unsupported';\n  return window.Notification.permission || 'default';",
  ],
  [
    "export async function requestNotificationPermission() {\n  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';",
    "export async function requestNotificationPermission() {\n  if (typeof window === 'undefined' || !window.Notification) return 'unsupported';",
  ],
  [
    "export async function showBrowserNotification(item) {\n  if (typeof window === 'undefined' || !('Notification' in window)) return false;\n  if (window.Notification.permission !== 'granted') return false;",
    "export async function showBrowserNotification(item) {\n  if (typeof window === 'undefined' || !window.Notification) return false;\n  if (!item || (item.kind !== 'task' && item.kind !== 'focus')) return false;\n  if (window.Notification.permission !== 'granted') return false;\n  const prefs = loadReminders();\n  if (prefs.enabled === false || prefs.browserNotificationsEnabled === false) return false;",
  ],
]);

// Fünfte Runde: ein gemeinsamer Benachrichtigungsweg für Erinnerungen und Fokusblöcke.
const patchPublicUseReminders = patch([
  [
    "import { useEffect, useRef, useState } from 'react';",
    "import { useEffect, useState } from 'react';",
  ],
  [
    "import {\n  findDueReminderItems,\n  isReminderStillRelevant,\n  loadReminderLog,\n  saveReminderLog,\n  showBrowserNotification,\n} from '../lib/reminders.js';",
    "import {\n  findDueReminderItems,\n  isReminderStillRelevant,\n} from '../lib/reminders.js';\nimport { getNotificationPipeline } from '../../app/src/notificationPipeline.js';",
  ],
  [
    "  const logRef = useRef(null);\n  if (logRef.current === null) logRef.current = new Set(loadReminderLog());",
    "  const pipeline = getNotificationPipeline();",
  ],
  [
    "        settings: reminders,\n        shown: logRef.current,\n      });\n      if (due.length === 0) return;\n\n      for (const item of due) {\n        logRef.current.add(item.key);\n        void showBrowserNotification(item);\n      }\n      saveReminderLog([...logRef.current]);\n\n      setActiveReminders((previous) => {\n        const known = new Set(previous.map((item) => item.key));\n        const added = due.filter((item) => !known.has(item.key));\n        return added.length ? [...previous, ...added] : previous;\n      });",
    "        settings: reminders,\n        shown: pipeline,\n      });\n      if (due.length === 0) return;\n\n      const fresh = pipeline.dispatch(due);\n      if (fresh.length === 0) return;\n\n      setActiveReminders((previous) => {\n        const known = new Set(previous.map((item) => item.key));\n        const added = fresh.filter((item) => !known.has(item.key));\n        return added.length ? [...previous, ...added] : previous;\n      });",
  ],
]);

const patchPublicStudyTimer = patch([
  [
    "import { useEffect, useState } from 'react';",
    "import { useEffect, useRef, useState } from 'react';",
  ],
  [
    "import { STUDY_RHYTHMS, formatStudyTime } from '../../lib/study.js';\n",
    "import { STUDY_RHYTHMS, formatStudyTime } from '../../lib/study.js';\nimport { advanceFocusSession, focusBlockMessage, sessionTotals } from '../../../app/src/focusTimer.js';\nimport { getNotificationPipeline } from '../../../app/src/notificationPipeline.js';\n",
  ],
  [
    "  const [error, setError] = useState('');\n  const [feedback, setFeedback] = useState('');\n",
    "  const [error, setError] = useState('');\n  const [feedback, setFeedback] = useState('');\n  const [blockNotice, setBlockNotice] = useState('');\n  const notifiedBlockRef = useRef('');\n",
  ],
  [
    "  // Fixed rhythm: switch between focus and break when the phase time is over.\n  useEffect(() => {\n    if (!session?.running) return;\n    const rhythm = STUDY_RHYTHMS.find((entry) => entry.id === session.rhythmId);\n    if (!rhythm || rhythm.id === 'off') return;\n    const limitMs = (session.phase === 'focus' ? rhythm.focusMinutes : rhythm.breakMinutes) * 60000;\n    const elapsed = session.phaseBaseMs + Math.max(0, Date.now() - session.phaseStartedAt);\n    if (elapsed < limitMs) return;\n    setSession((previous) => {\n      if (!previous?.running) return previous;\n      const previousRhythm = STUDY_RHYTHMS.find((entry) => entry.id === previous.rhythmId);\n      if (!previousRhythm || previousRhythm.id === 'off') return previous;\n      const previousLimit =\n        (previous.phase === 'focus' ? previousRhythm.focusMinutes : previousRhythm.breakMinutes) * 60000;\n      const previousElapsed =\n        previous.phaseBaseMs + Math.max(0, Date.now() - previous.phaseStartedAt);\n      if (previousElapsed < previousLimit) return previous;\n      const overflow = Math.min(5000, Math.max(0, previousElapsed - previousLimit));\n      const now = Date.now();\n      if (previous.phase === 'focus') {\n        return {\n          ...previous,\n          phase: 'break',\n          completedFocusMs: previous.completedFocusMs + previousLimit,\n          phaseBaseMs: overflow,\n          phaseStartedAt: now,\n        };\n      }\n      return {\n        ...previous,\n        phase: 'focus',\n        completedBreakMs: previous.completedBreakMs + previousLimit,\n        phaseBaseMs: overflow,\n        phaseStartedAt: now,\n      };\n    });\n    setClock(Date.now());\n  }, [clock, session]);",
    "  // Fixed rhythm: advance by wall-clock time over every completed phase, so a\n  // throttled background tab catches up and never counts a block twice.\n  useEffect(() => {\n    if (!session?.running) return;\n    const now = Date.now();\n    const advanced = advanceFocusSession(session, now);\n    if (!advanced.changed) return;\n    setSession(advanced.session);\n    setClock(now);\n    const message = focusBlockMessage(advanced);\n    if (message && notifiedBlockRef.current !== message.key) {\n      notifiedBlockRef.current = message.key;\n      setBlockNotice(message.meta);\n      getNotificationPipeline().dispatch([message]);\n    }\n  }, [clock, session]);\n\n  // Refresh immediately when the tab becomes visible again after background time.\n  useEffect(() => {\n    if (!session?.running) return undefined;\n    const refresh = () => setClock(Date.now());\n    document.addEventListener('visibilitychange', refresh);\n    window.addEventListener('focus', refresh);\n    return () => {\n      document.removeEventListener('visibilitychange', refresh);\n      window.removeEventListener('focus', refresh);\n    };\n  }, [session?.running]);",
  ],
  [
    "  const startSession = () => {\n    setError('');\n    setFeedback('');\n    const now = Date.now();",
    "  const startSession = () => {\n    setError('');\n    setFeedback('');\n    setBlockNotice('');\n    notifiedBlockRef.current = '';\n    const now = Date.now();",
  ],
  [
    "  const pauseSession = () => {\n    setClock(Date.now());\n    setSession((previous) => {\n      if (!previous || !previous.running) return previous;\n      const elapsed = previous.phaseBaseMs + Math.max(0, Date.now() - previous.phaseStartedAt);\n      return { ...previous, running: false, phaseBaseMs: elapsed, phaseStartedAt: null };\n    });\n  };",
    "  const pauseSession = () => {\n    const now = Date.now();\n    setClock(now);\n    if (session?.running) {\n      const advanced = advanceFocusSession(session, now);\n      const message = focusBlockMessage(advanced);\n      if (message && notifiedBlockRef.current !== message.key) {\n        notifiedBlockRef.current = message.key;\n        setBlockNotice(message.meta);\n        getNotificationPipeline().dispatch([message]);\n      }\n    }\n    setSession((previous) => {\n      if (!previous || !previous.running) return previous;\n      const current = advanceFocusSession(previous, now).session;\n      const elapsed =\n        current.phaseBaseMs + Math.max(0, now - Number(current.phaseStartedAt || now));\n      return { ...current, running: false, phaseBaseMs: elapsed, phaseStartedAt: null };\n    });\n  };",
  ],
  [
    "  const skipBreak = () => {\n    const now = Date.now();\n    setClock(now);\n    setSession((previous) => {\n      if (!previous || previous.phase !== 'break') return previous;\n      const elapsed = previous.phaseBaseMs + (previous.running ? Math.max(0, now - previous.phaseStartedAt) : 0);\n      return {\n        ...previous,\n        phase: 'focus',\n        completedBreakMs: previous.completedBreakMs + elapsed,\n        phaseBaseMs: 0,\n        phaseStartedAt: previous.running ? now : null,\n        running: previous.running,\n      };\n    });\n  };",
    "  const skipBreak = () => {\n    const now = Date.now();\n    setClock(now);\n    setBlockNotice('');\n    setSession((previous) => {\n      if (!previous || previous.phase !== 'break') return previous;\n      const current = advanceFocusSession(previous, now).session;\n      if (current.phase !== 'break') return current;\n      const elapsed =\n        current.phaseBaseMs +\n        (current.running ? Math.max(0, now - Number(current.phaseStartedAt || now)) : 0);\n      return {\n        ...current,\n        phase: 'focus',\n        completedBreakMs: current.completedBreakMs + elapsed,\n        phaseBaseMs: 0,\n        phaseStartedAt: current.running ? now : null,\n        running: current.running,\n      };\n    });\n  };",
  ],
  [
    "  const endSession = () => {\n    if (!session) return;\n    const now = Date.now();\n    const elapsed = session.phaseBaseMs + (session.running ? Math.max(0, now - session.phaseStartedAt) : 0);\n    const totalFocusMs = session.completedFocusMs + (session.phase === 'focus' ? elapsed : 0);\n    const totalBreakMs = session.completedBreakMs + (session.phase === 'break' ? elapsed : 0);",
    "  const endSession = () => {\n    if (!session) return;\n    const now = Date.now();\n    const totals = sessionTotals(session, now);\n    const totalFocusMs = totals.focusMs;\n    const totalBreakMs = totals.breakMs;",
  ],
  [
    "    setSession(null);\n    setError('');",
    "    setSession(null);\n    setBlockNotice('');\n    setError('');",
  ],
  [
    '              <div className="learn-timer-actions">\n',
    "              {blockNotice ? (\n                <p className=\"learn-feedback\" role=\"status\" data-timer-block-notice>\n                  {blockNotice}\n                </p>\n              ) : null}\n\n              <div className=\"learn-timer-actions\">\n",
  ],
]);

// Runde 4: Klappbereiche statt gedeckelter Scrolllisten (Karten, Projekte, Woche).
// Kompakte Quelltext-Transformationen: Die gemeinsamen JSX-Bausteine bleiben im
// Shared-Code; hier stehen nur Anker und die neuen Hüllen, keine Kopien.
const indentBlock = (text, spaces) =>
  String(text)
    .split('\n')
    .map((line) => (line.trim() ? ' '.repeat(spaces) + line : line))
    .join('\n');

const foldProjectCard = (code) => {
  const input = String(code || '');
  const open =
    '  return (\n    <article className={`project-card glass tone-${tone}`}>\n      <div className="project-card__top">\n';
  const close = '        </form>\n      </div>\n    </article>\n  );\n}';
  const bodyMarker = '      <div className="project-card__body">';
  const actionsOpen = '        <div className="project-card__actions">\n';
  const actionsAt = input.indexOf(actionsOpen);
  const bodyAt = input.indexOf(bodyMarker, actionsAt);
  const statusAt = input.indexOf(
    '          <span className="status-pill" data-status={project.status}>',
    actionsAt,
  );
  const statusEnd = statusAt >= 0 ? input.indexOf('</span>', statusAt) + 7 : -1;
  const actionsEnd = input.indexOf(`        </div>\n      </div>\n\n${bodyMarker}`, actionsAt);
  const bodyCloseAt =
    bodyAt >= 0 ? input.indexOf('      </div>', input.indexOf('{project.note ?', bodyAt)) : -1;
  if (
    !input.includes(open) ||
    !input.includes(close) ||
    actionsAt < 0 ||
    bodyAt < 0 ||
    statusAt < 0 ||
    statusEnd < 7 ||
    actionsEnd < 0 ||
    bodyCloseAt < 0
  ) {
    return input;
  }
  const actions = input
    .slice(input.indexOf('\n', statusEnd) + 1, actionsEnd)
    .replace(/\n$/, '');
  const status = input
    .slice(statusAt, statusEnd)
    .split('\n')
    .map((line) => (line.startsWith('  ') ? line.slice(2) : line))
    .join('\n');
  const body = [
    '        <span className="dc-project-fold__title">',
    '          <strong title={project.title}>{project.title}</strong>',
    '          <small>',
    "            {linked.length ? `${done} von ${linked.length} erledigt · ${open} offen` : 'Noch keine Aufgaben'}",
    '          </small>',
    '        </span>',
    status,
    '        <span className="dc-fold__chevron" aria-hidden="true">›</span>',
    '      </summary>',
    '      <div className="dc-project-fold__body">',
    '        <div className="project-card__actions dc-project-fold__actions">',
    actions,
    '        </div>',
    '        {project.note ? <p className="project-card__note">{project.note}</p> : null}',
  ].join('\n');
  const folded =
    input.slice(0, actionsAt) +
    body +
    input.slice(bodyCloseAt + '      </div>'.length);
  return folded
    .replace(
      open,
      '  return (\n    <details className={`project-card glass tone-${tone} dc-project-fold`}>\n      <summary className="dc-project-fold__summary">\n',
    )
    .replace(
      close,
      '        </form>\n      </div>\n      </div>\n    </details>\n  );\n}',
    );
};

// Topbar (public): compact search trigger for the overlay search.
const patchPublicTopbar = patch([
  [
    "import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';",
    "import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';",
  ],
  [
    '  progress,\n  showCalendar = true,\n}) {',
    '  progress,\n  showCalendar = true,\n  onOpenSearch = null,\n}) {',
  ],
  [
    '        <h1>{viewTitle}</h1>\n        <p className="topbar__hint">{viewHint}</p>',
    '        <div className="topbar__heading">\n          <h1>{viewTitle}</h1>\n          {onOpenSearch ? (\n            <button\n              type="button"\n              className="icon-btn topbar__search"\n              onClick={onOpenSearch}\n              aria-label="Suche öffnen"\n              title="Suche"\n              data-open-search\n            >\n              <Search size={18} aria-hidden="true" />\n            </button>\n          ) : null}\n        </div>\n        <p className="topbar__hint">{viewHint}</p>',
  ],
  [
    '  const dateNavRef = useRef(null);',
    '  const dateNavRef = useRef(null);\n  const dateBtnRef = useRef(null);',
  ],
  [
    "      if (event.key === 'Escape') setOpen(false);",
    "      if (event.key === 'Escape') {\n        setOpen(false);\n        dateBtnRef.current?.focus();\n      }",
  ],
  [
    '  const chooseDate = (key) => {\n    if (key) onSelectDate(key);\n    setOpen(false);\n  };',
    '  const chooseDate = (key) => {\n    if (key) onSelectDate(key);\n    setOpen(false);\n    window.requestAnimationFrame(() => dateBtnRef.current?.focus());\n  };',
  ],
  [
    '          <button\n            type="button"\n            className="date-btn"',
    '          <button\n            ref={dateBtnRef}\n            type="button"\n            className="date-btn"',
  ],
]);

const foldWeeklyDays = (code) => {
  const input = String(code || '');
  const headOpen = '                <div className="weekly-day__head">\n';
  const headAt = input.indexOf(headOpen);
  const headEnd = headAt >= 0 ? input.indexOf('                </div>\n', headAt) : -1;
  const statsLine =
    "                <div className={`weekly-day__stats${showClosure ? '' : ' weekly-day__stats--two'}`}>\n";
  const statsAt = input.indexOf(statsLine, headEnd);
  const close = '                  ) : null}\n                </div>\n              </li>\n            );\n          })}\n        </ol>';
  if (headAt < 0 || headEnd < 0 || statsAt < 0 || !input.includes(close)) return input;
  const headBlock = input.slice(headAt, headEnd + '                </div>'.length);
  const foldedHead =
    '                <details className="weekly-day__fold" name="dc-weekly-days">\n' +
    '                <summary className="weekly-day__summary">\n' +
    indentBlock(headBlock, 2) +
    '\n' +
    '                  <span className="weekly-day__summary-meta">\n' +
    "                    {day.tasksDone > 0 ? `${day.tasksDone} erledigt` : 'Nichts erledigt'} ·{' '}\n" +
    '                    {formatStudyTime(day.focusSeconds)}\n' +
    '                  </span>\n' +
    '                  <span className="dc-fold__chevron" aria-hidden="true">›</span>\n' +
    '                </summary>';
  const withSummary =
    input.slice(0, headAt) + foldedHead + input.slice(headEnd + '                </div>'.length);
  return withSummary.replace(
    close,
    '                  ) : null}\n                </div>\n                </details>\n              </li>\n            );\n          })}\n        </ol>',
  );
};

const foldLearnCard = (code) => {
  const input = String(code || '');
  const startTag = '                  <article key={card.id} className="learn-card-row glass">';
  const start = input.indexOf(startTag);
  const endTag = '                  </article>\n';
  const end = start >= 0 ? input.indexOf(endTag, start) : -1;
  const metaOpen = '                      <div className="learn-card-row__meta">\n';
  const metaAt = input.indexOf(metaOpen, start);
  const labelsAt =
    metaAt >= 0 ? input.indexOf('                        {labels.map((label) => (', metaAt) : -1;
  const actionsOpen = '                    <div className="learn-card-row__actions">\n';
  const actionsAt = input.indexOf(actionsOpen, start);
  const actionsClose = '                    </div>\n                  </article>';
  const actionsEnd = actionsAt >= 0 ? input.indexOf(actionsClose, actionsAt) : -1;
  if (start < 0 || end < 0 || metaAt < 0 || labelsAt < 0 || actionsAt < 0 || actionsEnd < 0) {
    return input;
  }
  const metaCore = indentBlock(
    input.slice(metaAt + metaOpen.length, labelsAt).replace(/\n$/, ''),
    2,
  );
  const actions = indentBlock(
    input.slice(actionsAt + actionsOpen.length, actionsEnd).replace(/\n$/, ''),
    2,
  );
  const folded = [
    '                  <details key={card.id} className="learn-card-row learn-card-row--fold glass dc-card-fold">',
    '                    <summary className="dc-card-fold__summary">',
    '                      <div className="learn-card-row__text">',
    '                        <p className="learn-card-row__front">{card.front}</p>',
    '                        <div className="learn-card-row__meta">',
    metaCore,
    '                        </div>',
    '                      </div>',
    '                      <span className="dc-fold__chevron" aria-hidden="true">›</span>',
    '                    </summary>',
    '                    <div className="dc-card-fold__body">',
    '                      <p className="learn-card-row__back">{card.back}</p>',
    '                      {labels.length > 0 ? (',
    '                        <div className="learn-card-row__meta">',
    '                          {labels.map((label) => (',
    '                            <span key={label} className="learn-card-row__source">',
    '                              Quelle: {label}',
    '                            </span>',
    '                          ))}',
    '                        </div>',
    '                      ) : null}',
    '                      <div className="learn-card-row__actions">',
    actions,
    '                      </div>',
    '                    </div>',
    '                  </details>\n',
  ].join('\n');
  return input.slice(0, start) + folded + input.slice(end + endTag.length);
};

const patchPublicProjectsFold = (code) => foldProjectCard(code);
const patchPublicWeeklyFold = (code) => foldWeeklyDays(code);
const patchPublicLearnCardsFold = (code) => foldLearnCard(code);

// Demo mode ("?demo=1"): all storage keys move to the "dayclear.demo."
// namespace. Real Dayclear keys, settings and databases stay untouched.
const patchPublicAppVariant = patch([
  [
    "/** Remembered once the four-page Dayclear intro was finished or skipped. */\nexport const INTRO_STORAGE_KEY = 'dayclear.intro.v1';\n\nexport function buildStorageKeys(variant = 'private') {\n  const publicApp = variant === 'public';\n  const prefix = publicApp ? PUBLIC_PREFIX : 'tagesklar.';",
    "/** Demo mode (\"?demo=1\") keeps every sample-data write in its own namespace. */\nexport const DEMO_PREFIX = 'dayclear.demo.';\nexport function isDemoSearch(search = '') {\n  try {\n    return new URLSearchParams(String(search || '')).get('demo') === '1';\n  } catch {\n    return false;\n  }\n}\nconst DEMO_RUNTIME = typeof window !== 'undefined' && isDemoSearch(window.location.search);\n\n/** Remembered once the four-page Dayclear intro was finished or skipped. */\nexport const INTRO_STORAGE_KEY = DEMO_RUNTIME ? `${DEMO_PREFIX}intro.v1` : 'dayclear.intro.v1';\n\nexport function buildStorageKeys(variant = 'private', { demo = false } = {}) {\n  const publicApp = variant === 'public';\n  const prefix = publicApp ? (demo === true ? DEMO_PREFIX : PUBLIC_PREFIX) : 'tagesklar.';",
  ],
  [
    'export const STORAGE_KEYS = buildStorageKeys(APP_VARIANT);',
    'export const STORAGE_KEYS = buildStorageKeys(APP_VARIANT, { demo: APP_VARIANT === \'public\' && DEMO_RUNTIME });',
  ],
]);

// Runde 14: WebKit/Chromium blocken Inline-Styles unter der strengen CSP.
// Alles Dynamische läuft über feste CSS-Klassen (dc-w-*, dc-h-*) oder
// konstruierbare Stylesheets; die Quelltexte in src/** bleiben unberührt.
const stylePatch = (label, edits) => (code) => {
  let input = String(code || '');
  let changed = false;
  for (const [find, replacement] of edits) {
    // A replacement may repeat the anchor (e.g. lines inserted after it), so
    // check the replacement first to keep the patch idempotent.
    if (input.includes(replacement)) continue;
    if (!input.includes(find)) {
      throw new Error(`Dayclear inline-style patch did not match ${label}.`);
    }
    input = input.replace(find, replacement);
    changed = true;
  }
  return changed ? input : String(code || '');
};

const patchPublicTopbarStyles = stylePatch('Topbar.jsx', [
  [
    '<span style={{ width: `${progress.pct}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(progress.pct) || 0)))}`} />',
  ],
]);

const patchPublicTodayViewStyles = stylePatch('TodayView.jsx', [
  [
    "                style={{\n                  opacity: dayPct === 0 ? 0 : 1,\n                  filter: 'drop-shadow(0 0 6px var(--ring-glow, rgba(122, 167, 255, 0.45)))',\n                  transition: 'stroke-dashoffset 0.5s ease, opacity 0.25s ease',\n                }}",
    "                className={dayPct === 0 ? 'dc-ring-fill is-empty' : 'dc-ring-fill'}",
  ],
  [
    '<span style={{ width: `${pct}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(pct) || 0)))}`} />',
  ],
]);

const patchPublicProjectsViewStyles = stylePatch('ProjectsView.jsx', [
  [
    '<span style={{ width: `${pct}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(pct) || 0)))}`} />',
  ],
]);

const patchPublicWeeklyViewStyles = stylePatch('WeeklyView.jsx', [
  [
    '<span className="weekly-bar__fill" style={{ width: `${widthPct}%` }} />',
    '<span className={`weekly-bar__fill dc-w-${Math.max(0, Math.min(100, Math.round(Number(widthPct) || 0)))}`} />',
  ],
]);

const patchPublicStudyTimerStyles = stylePatch('StudyTimer.jsx', [
  [
    "                    <span\n                      style={{\n                        width: `${phaseLimitMs > 0 ? Math.min(100, Math.round((elapsedPhaseMs / phaseLimitMs) * 100)) : 0}%`,\n                      }}\n                    />",
    "                    <span\n                      className={`dc-w-${Math.max(0, Math.min(100, Math.round(phaseLimitMs > 0 ? (elapsedPhaseMs / phaseLimitMs) * 100 : 0)))}`}\n                    />",
  ],
]);

const patchPublicAiPlanUiStyles = stylePatch('AiPlanUi.jsx', [
  [
    '<span style={{ width: `${quota.percentUsed}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(quota.percentUsed) || 0)))}`} />',
  ],
]);

const patchPublicAiPanelStyles = stylePatch('AiPanel.jsx', [
  [
    '<span style={{ width: `${percentUsed}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(percentUsed) || 0)))}`} />',
  ],
]);

const patchPublicPracticeSessionStyles = stylePatch('PracticeSession.jsx', [
  [
    '<span style={{ width: `${progress}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(progress) || 0)))}`} />',
  ],
]);

const patchPublicLearnQuizStyles = stylePatch('LearnQuiz.jsx', [
  [
    '<span style={{ width: `${Math.round((index / questions.length) * 100)}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round((index / questions.length) * 100)))}`} />',
  ],
]);

const patchPublicGradeUiStyles = stylePatch('GradeUi.jsx', [
  [
    "          style={{\n            opacity: display <= 0 ? 0 : 1,\n            filter: 'drop-shadow(0 0 8px rgba(203, 209, 219, 0.22))',\n          }}",
    "          className={display <= 0 ? 'dc-grade-ring-fill is-empty' : 'dc-grade-ring-fill'}",
  ],
  [
    '<span style={{ width: `${pct}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(pct) || 0)))}`} />',
  ],
]);

const patchPublicLearnProgressStyles = stylePatch('LearnProgress.jsx', [
  [
    '<span style={{ width: `${stats.total ? stats.pct : 0}%` }} />',
    '<span className={`dc-w-${Math.max(0, Math.min(100, Math.round(Number(stats.total ? stats.pct : 0) || 0)))}`} />',
  ],
  [
    "            const height =\n              day.focusSeconds > 0\n                ? `${Math.max(7, Math.round((day.focusSeconds / maxFocus) * 100))}%`\n                : '0%';",
    "            const heightPct =\n              day.focusSeconds > 0\n                ? Math.max(7, Math.min(100, Math.round((day.focusSeconds / maxFocus) * 100)))\n                : 0;",
  ],
  [
    '<span className="learn-history__bar" style={{ height }} />',
    '<span className={`learn-history__bar dc-h-${heightPct}`} />',
  ],
]);

const patchPublicDeviceSyncStyles = stylePatch('DeviceSyncSection.jsx', [
  [
    '                  className="sync-qr__frame"\n                  style={{ width: `min(${QR_PREVIEW_WIDTH}px, 100%)` }}\n',
    '                  className="sync-qr__frame dc-sync-qr-frame"\n',
  ],
]);

const patchPublicMobileViewport = stylePatch('useMobileViewport.js', [
  [
    '    const root = document.documentElement;\n    const viewport = window.visualViewport;\n',
    "    const root = document.documentElement;\n    const viewport = window.visualViewport;\n    let metricsSheet = null;\n    try {\n      if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {\n        metricsSheet = new CSSStyleSheet();\n        document.adoptedStyleSheets = [...document.adoptedStyleSheets, metricsSheet];\n      }\n    } catch {\n      metricsSheet = null;\n    }\n    const writeMetrics = (height, offsetTop) => {\n      if (metricsSheet) {\n        metricsSheet.replaceSync(\n          `:root { --app-height: ${height}px; --vv-top: ${offsetTop}px; }`,\n        );\n        return;\n      }\n      root.style.setProperty('--app-height', `${height}px`);\n      root.style.setProperty('--vv-top', `${offsetTop}px`);\n    };\n",
  ],
  [
    "      const { height, offsetTop, inset } = visualMetrics();\n      root.style.setProperty('--app-height', `${height}px`);\n      root.style.setProperty('--vv-top', `${offsetTop}px`);\n",
    "      const { height, offsetTop, inset } = visualMetrics();\n      writeMetrics(height, offsetTop);\n",
  ],
  [
    '    return () => {\n      window.clearTimeout(revealTimer);\n      window.clearTimeout(focusOutTimer);',
    '    return () => {\n      if (metricsSheet) {\n        try {\n          document.adoptedStyleSheets = document.adoptedStyleSheets.filter(\n            (sheet) => sheet !== metricsSheet,\n          );\n        } catch {\n          // The page is unloading; the adopted sheet disappears with it.\n        }\n      }\n      window.clearTimeout(revealTimer);\n      window.clearTimeout(focusOutTimer);',
  ],
]);

// Demo isolation for the shared input-cleanup notice key (sessionStorage).
const patchPublicCleanInputKey = (code) => {
  const input = String(code || '');
  const find = "export const INPUT_CLEANED_STORAGE_KEY = 'dayclear.input-cleaned.v1';";
  const replacement = [
    'export const INPUT_CLEANED_STORAGE_KEY = (() => {',
    '  try {',
    '    const demo =',
    "      typeof window !== 'undefined' &&",
    "      new URLSearchParams(String(window.location.search || '')).get('demo') === '1';",
    "    return demo ? 'dayclear.demo.input-cleaned.v1' : 'dayclear.input-cleaned.v1';",
    '  } catch {',
    "    return 'dayclear.input-cleaned.v1';",
    '  }',
    '})();',
  ].join('\n');
  if (input.includes(replacement)) return input;
  if (!input.includes(find)) {
    throw new Error('Dayclear demo patch did not match cleanInput.js.');
  }
  return input.replace(find, replacement);
};


// Modal.jsx: keep keyboard focus inside the dialog and return it to the opener.
// Native <dialog> restores focus usually; in some flows (lazy material modal)
// focus fell to <body>. This public-only patch adds an explicit Tab loop and
// a safe opener restore without touching src/**.
const patchPublicModal = (code) => {
  const input = String(code || '');
  const refAnchor = '  const dialogRef = useRef(null);\n  const titleId = useId();';
  const effectAnchor = '  useEffect(() => {\n    const dialog = dialogRef.current;\n    if (!dialog) return undefined;';
  const effectEnd = '  }, []);\n';
  if (!input.includes(refAnchor) || !input.includes(effectAnchor)) return input;
  const start = input.indexOf(effectAnchor);
  const end = input.indexOf(effectEnd, start);
  if (end < 0) return input;
  const effectBlock = input.slice(start, end + effectEnd.length);
  const replacement = `  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();
    const getFocusable = () =>
      [...dialog.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
        (element) =>
          element.getClientRects().length > 0 &&
          element.getAttribute('aria-hidden') !== 'true' &&
          !element.closest('[hidden]'),
      );
    const frame = window.requestAnimationFrame(() => {
      const preferred =
        dialog.querySelector('[data-autofocus]') ||
        dialog.querySelector(
          'input:not([aria-hidden="true"]):not(.learn-hidden-input), textarea, select',
        );
      if (preferred) preferred.focus();
    });
    const handleTab = (event) => {
      if (event.key !== 'Tab') return;
      const openDialogs = [...document.querySelectorAll('dialog[open]')];
      if (openDialogs.length && openDialogs[openDialogs.length - 1] !== dialog) return;
      const list = getFocusable();
      if (!list.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleTab, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleTab, true);
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
      window.requestAnimationFrame(() => {
        const fallback = document.querySelector('[data-modal-return-focus]');
        const openerVisible =
          opener && opener.isConnected && opener.getClientRects().length > 0;
        const target = openerVisible ? opener : fallback;
        if (target && target.isConnected && target.getClientRects().length > 0 && typeof target.focus === 'function') {
          target.focus({ preventScroll: true });
        }
      });
    };
  }, []);
`;
  let output = input.replace(effectBlock, replacement);
  output = output.replace(
    '<dialog\n      ref={dialogRef}\n      className={`modal modal--${size}`}',
    '<dialog\n      ref={dialogRef}\n      tabIndex={-1}\n      className={`modal modal--${size}`}',
  );
  return output;
};

// deviceSync.js (public): Fehlerheft im Abgleich-Code und beim Zusammenführen.
// Entries are matched by task key; the settled state and streak survive unless
// the other device has a newer wrong answer.
const patchPublicDeviceSyncMistakes = patch([
  [
    "import { IS_PUBLIC_APP } from './appVariant.js';",
    "import { IS_PUBLIC_APP } from './appVariant.js';\nimport { mergeMistakeBooks, mistakeBookLatestStamp } from '../../app/src/mistakeSync.js';\nimport { normalizeMistakeBook } from '../../app/src/mistakeBook.js';",
  ],
  [
    "  trainerReviews: ['Trainingswiederholung', 'Trainingswiederholungen'],\n};",
    "  trainerReviews: ['Trainingswiederholung', 'Trainingswiederholungen'],\n  mistakes: ['Fehlerheft-Eintrag', 'Fehlerheft-Einträge'],\n};",
  ],
  [
    "  trainerReviews: 'tr',\n};",
    "  trainerReviews: 'tr',\n  mistakes: 'f',\n};",
  ],
  [
    "export function latestDataStamp(state) {\n",
    "export function latestDataStamp(state, mistakeBook = null) {\n",
  ],
  [
    "    if (key === 'materials') consider(selectTextMaterials(learning.materials));\n    else consider(learning[key]);\n  }\n  return best;\n}",
    "    if (key === 'materials') consider(selectTextMaterials(learning.materials));\n    else consider(learning[key]);\n  }\n  const mistakeStamp = mistakeBookLatestStamp(normalizeMistakeBook(mistakeBook || state?.mistakeBook));\n  if (stampMs(mistakeStamp) > bestMs) {\n    bestMs = stampMs(mistakeStamp);\n    best = mistakeStamp;\n  }\n  return best;\n}",
  ],
  [
    "export function syncCounts(data) {\n  const learning = isObject(data?.learning) ? data.learning : {};\n  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];\n  const counts = { tasks: tasks.length };",
    "export function syncCounts(data) {\n  const learning = isObject(data?.learning) ? data.learning : {};\n  const tasks = Array.isArray(data?.tasks) ? data.tasks : [];\n  const counts = {\n    tasks: tasks.length,\n    mistakes: Array.isArray(data?.mistakeBook?.entries) ? data.mistakeBook.entries.length : 0,\n  };",
  ],
  [
    "export function hasSyncableData(state) {\n  if (!isObject(state)) return false;\n  const tasks = cleanTasks(state.tasks);\n  const learning = cleanLearning(state.learning);\n  return countSyncData(syncCounts({ tasks, learning })) > 0;\n}",
    "export function hasSyncableData(state, mistakeBook = null) {\n  if (!isObject(state)) return false;\n  const tasks = cleanTasks(state.tasks);\n  const learning = cleanLearning(state.learning);\n  const mistakes = normalizeMistakeBook(mistakeBook || state.mistakeBook);\n  return countSyncData(syncCounts({ tasks, learning, mistakeBook: mistakes })) > 0;\n}",
  ],
  [
    "function buildPayloadData(state, scope, trainerAttempts = null) {",
    "function buildPayloadData(state, scope, trainerAttempts = null, mistakeBook = null) {",
  ],
  [
    "  return { tasks, learning: learningPart };\n}",
    "  return {\n    tasks,\n    learning: learningPart,\n    mistakeBook: normalizeMistakeBook(mistakeBook || state?.mistakeBook),\n  };\n}",
  ],
  [
    "    if (name === 'tasks') d[key] = data.tasks;\n    else if (name === 'examSubjects') d[key] = data.learning.examSubjects || {};\n    else d[key] = data.learning[name] || [];",
    "    if (name === 'tasks') d[key] = data.tasks;\n    else if (name === 'examSubjects') d[key] = data.learning.examSubjects || {};\n    else if (name === 'mistakes') d[key] = { entries: data.mistakeBook?.entries || [], processed: data.mistakeBook?.processed || [] };\n    else d[key] = data.learning[name] || [];",
  ],
  [
    "  const learning = cleanLearning(learningRaw);\n  // Only text materials are ever transferred; never accept file references.\n  learning.materials = selectTextMaterials(learning.materials);\n  const tasks = cleanTasks(d.t);\n  const scope = raw.s === 'important' ? 'important' : 'full';\n  const exportedAt = validTimestamp(raw.c) || '';\n  const updatedAt = validTimestamp(raw.u) || latestDataStamp({ tasks, learning }) || exportedAt;\n  const data = { tasks, learning };",
    "  const learning = cleanLearning(learningRaw);\n  // Only text materials are ever transferred; never accept file references.\n  learning.materials = selectTextMaterials(learning.materials);\n  const tasks = cleanTasks(d.t);\n  const mistakeBook = normalizeMistakeBook(d.f);\n  const scope = raw.s === 'important' ? 'important' : 'full';\n  const exportedAt = validTimestamp(raw.c) || '';\n  const updatedAt = validTimestamp(raw.u) || latestDataStamp({ tasks, learning }, mistakeBook) || exportedAt;\n  const data = { tasks, learning, mistakeBook };",
  ],
  [
    "export async function buildSyncCode(state, { mode = 'full', now = new Date(), preferCompress = true } = {}) {\n  if (mode !== 'full' && mode !== 'important') throw new Error('Unbekannter Abgleich-Umfang.');\n  const exportedAt = toIso(now);\n  const updatedAt = latestDataStamp(state) || exportedAt;",
    "export async function buildSyncCode(state, { mode = 'full', now = new Date(), preferCompress = true, mistakeBook = null } = {}) {\n  if (mode !== 'full' && mode !== 'important') throw new Error('Unbekannter Abgleich-Umfang.');\n  const exportedAt = toIso(now);\n  const mistakes = normalizeMistakeBook(mistakeBook || state?.mistakeBook);\n  const updatedAt = latestDataStamp(state, mistakes) || exportedAt;",
  ],
  [
    "    const data = buildPayloadData(state, mode, attempts);",
    "    const data = buildPayloadData(state, mode, attempts, mistakes);",
  ],
  [
    "export function compareSyncStamps(incomingStamp, localState) {\n  const localStamp = latestDataStamp(localState);",
    "export function compareSyncStamps(incomingStamp, localState, mistakeBook = null) {\n  const localStamp = latestDataStamp(localState, mistakeBook);",
  ],
  [
    "export function mergeSyncState(state, bundle, { now = new Date() } = {}) {",
    "export function mergeSyncState(state, bundle, { now = new Date(), mistakeBook = null } = {}) {",
  ],
  [
    "  const incomingLearning = cleanLearning(incoming.data.learning);\n  const incomingTasks = cleanTasks(incoming.data.tasks);",
    "  const incomingLearning = cleanLearning(incoming.data.learning);\n  const incomingTasks = cleanTasks(incoming.data.tasks);\n  const mistakeMerge = mergeMistakeBooks(\n    normalizeMistakeBook(mistakeBook || state?.mistakeBook),\n    incoming.data.mistakeBook || {},\n  );",
  ],
  [
    "  const added = {\n    tasks: countIds(mergedTasks, taskMerge.addedIds),\n    examSubjects: addedExamSubjects,\n  };\n  const updated = { tasks: countIds(mergedTasks, taskMerge.updatedIds), examSubjects: 0 };",
    "  const added = {\n    tasks: countIds(mergedTasks, taskMerge.addedIds),\n    examSubjects: addedExamSubjects,\n    mistakes: mistakeMerge.added,\n  };\n  const updated = {\n    tasks: countIds(mergedTasks, taskMerge.updatedIds),\n    examSubjects: 0,\n    mistakes: mistakeMerge.updated,\n  };",
  ],
  [
    "  return {\n    state: mergedState,\n    summary: {",
    "  return {\n    state: mergedState,\n    mistakeBook: mistakeMerge.book,\n    summary: {",
  ],
  [
    "export async function previewSyncCode(code, state, { now = new Date() } = {}) {\n  const bundle = await decodeSyncText(code);\n  const comparison = compareSyncStamps(bundle.updatedAt, state);\n  const merge = mergeSyncState(state, bundle, { now });",
    "export async function previewSyncCode(code, state, { now = new Date(), mistakeBook = null } = {}) {\n  const bundle = await decodeSyncText(code);\n  const comparison = compareSyncStamps(bundle.updatedAt, state, mistakeBook);\n  const merge = mergeSyncState(state, bundle, { now, mistakeBook });",
  ],
  [
    "  for (const key of ['tasks', ...LEARNING_LIST_KEYS, 'examSubjects']) {",
    "  for (const key of ['tasks', ...LEARNING_LIST_KEYS, 'examSubjects', 'mistakes']) {",
  ],
]);

// DeviceSyncSection.jsx (public): load the mistake book, pass it to the sync
// helpers and show it in the preview.
const patchPublicDeviceSyncMistakesUi = patch([
  [
    "import CardHead from './CardHead.jsx';",
    "import CardHead from './CardHead.jsx';\nimport { loadMistakeBook } from '../../app/src/mistakeBook.js';",
  ],
  [
    "  'trainerTopics',\n  'trainerAttempts',\n  'trainerReviews',\n];",
    "  'trainerTopics',\n  'trainerAttempts',\n  'trainerReviews',\n  'mistakes',\n];",
  ],
  [
    "  'plans',\n  'sessions',\n  'reviews',\n];",
    "  'plans',\n  'sessions',\n  'reviews',\n  'mistakes',\n];",
  ],
  [
    "export default function DeviceSyncSection({ state, onMergeSync }) {\n  const [mode, setMode] = useState('full');",
    "export default function DeviceSyncSection({ state, onMergeSync }) {\n  const [mistakeBook, setMistakeBook] = useState(() => loadMistakeBook());\n  const [mode, setMode] = useState('full');",
  ],
  [
    "  const canSync = hasSyncableData(state);",
    "  const canSync = hasSyncableData(state, mistakeBook);",
  ],
  [
    "      const next = await buildSyncCode(state, { mode: nextMode, now: new Date() });",
    "      const currentMistakeBook = loadMistakeBook();\n      setMistakeBook(currentMistakeBook);\n      const next = await buildSyncCode(state, { mode: nextMode, now: new Date(), mistakeBook: currentMistakeBook });",
  ],
  [
    "      const next = await previewSyncCode(value, state, { now: new Date() });",
    "      const currentMistakeBook = loadMistakeBook();\n      setMistakeBook(currentMistakeBook);\n      const next = await previewSyncCode(value, state, { now: new Date(), mistakeBook: currentMistakeBook });",
  ],
  [
    "      const summary = await onMergeSync(preview.bundle);\n      setMergeMessage(`Zusammengeführt. ${summarizeMerge(summary)}`);",
    "      const summary = await onMergeSync(preview.bundle);\n      setMistakeBook(loadMistakeBook());\n      setMergeMessage(`Zusammengeführt. ${summarizeMerge(summary)}`);",
  ],
  [
    "        Aufgaben, Fächer, Prüfungen, Lernfortschritt, Karteikarten und Trainingsdaten werden\n        zusammengeführt statt überschrieben. Tagesabschlüsse kommen nur über die Sicherung mit.\n        Beide Geräte brauchen dafür kein Internet und kein Konto.",
    "        Aufgaben, Fächer, Prüfungen, Lernfortschritt, Karteikarten, Trainingsdaten und das\n        Fehlerheft (Einträge und „gesessen“-Stand) werden zusammengeführt statt überschrieben.\n        Tagesabschlüsse kommen nur über die Sicherung mit. Beide Geräte brauchen dafür kein\n        Internet und kein Konto. Dein KI-Schlüssel ist nie im Code.",
  ],
  [
    "            ? 'Alles: Aufgaben, Fächer, Prüfungen, Karten, Lernfortschritt, Trainingsdaten, Lernzettel und Textmaterialien.'\n            : 'Nur Wichtiges: Aufgaben, Fächer, Prüfungen, Karten und Trainingsdaten – ohne Lernzettel, Textmaterialien, Quizverlauf, Probeklausuren, Lernpläne, Lerntimer-Sitzungen und Kartenverlauf.'}",
    "            ? 'Alles: Aufgaben, Fächer, Prüfungen, Karten, Lernfortschritt, Trainingsdaten, Fehlerheft, Lernzettel und Textmaterialien.'\n            : 'Nur Wichtiges: Aufgaben, Fächer, Prüfungen, Karten, Trainingsdaten und Fehlerheft – ohne Lernzettel, Textmaterialien, Quizverlauf, Probeklausuren, Lernpläne, Lerntimer-Sitzungen und Kartenverlauf.'}",
  ],
  [
    "          <strong>Fotos und PDFs bleiben außen vor.</strong> Termine, Projekte, Trading,\n          Tagesabschlüsse, Einstellungen und Zugänge sind ebenfalls nicht im Code.",
    "          <strong>Fotos und PDFs bleiben außen vor.</strong> Termine, Projekte, Trading,\n          Tagesabschlüsse, Einstellungen und Zugänge (auch dein KI-Schlüssel) sind ebenfalls\n          nicht im Code. Das Fehlerheft ist in beiden Umfängen dabei.",
  ],
  [
    "            Es gibt noch keine Aufgaben oder Lerndaten, die übertragen werden könnten.\n            Tagesabschlüsse überträgst du mit der Sicherungsdatei.",
    "            Es gibt noch keine Aufgaben, Lerndaten oder Fehlerheft-Einträge, die übertragen\n            werden könnten. Tagesabschlüsse überträgst du mit der Sicherungsdatei.",
  ],
  [
    "                  „Nur Wichtiges“ enthält keine Lernzettel, Textmaterialien, Quizverläufe,\n                  Probeklausuren, Lernpläne, Lerntimer-Sitzungen und keinen Kartenverlauf.",
    "                  „Nur Wichtiges“ enthält keine Lernzettel, Textmaterialien, Quizverläufe,\n                  Probeklausuren, Lernpläne, Lerntimer-Sitzungen und keinen Kartenverlauf. Das\n                  Fehlerheft ist dabei; gesessen bleibt gesessen.",
  ],
]);

// aiApi.js (public): route browser AI calls through the encrypted key vault and call budget wrapper.
const patchPublicAiApiSecure = patch([
  [
    "import { getBrowserAiService } from './browserAi.js';",
    "import { getBrowserAiService } from '../../app/src/publicBrowserAi.js';",
  ],
]);

// learnApi.js (public): route browser AI calls through the encrypted key vault and call budget wrapper.
const patchPublicLearnApiSecure = patch([
  [
    "import { getBrowserAiService } from './browserAi.js';",
    "import { getBrowserAiService } from '../../app/src/publicBrowserAi.js';",
  ],
]);

// AiPanel.jsx (public): encrypted key display (last 4 only), no-key guidance, hard call budget and honest messages.
const AI_PANEL_R21_EDITS = [
  [
    "                    onClick={removeKey}\n                    disabled={busy.removeKey}",
    "                    onClick={removeKey}\n                    disabled={busy.removeKey}\n                    data-ai-key-remove",
  ],
  [
    "        text: pickText(\n          'Schlüssel gelöscht. Er wurde aus diesem Browser auf diesem Gerät entfernt. Ohne Schlüssel werden keine KI-Anfragen geschickt.',\n          'Schlüssel gelöscht. Er wurde von diesem PC entfernt. Ohne Schlüssel werden keine KI-Anfragen geschickt.',\n        ),",
    "        text: data.state.vaultCleared\n          ? pickText(\n              'Schlüssel gelöscht. Er wurde aus diesem Browser entfernt – samt verschlüsseltem Behälter und Geräteschlüssel im sicheren Speicher. Ohne Schlüssel werden keine KI-Anfragen geschickt.',\n              'Schlüssel gelöscht. Er wurde von diesem PC entfernt – samt verschlüsseltem Behälter und Geräteschlüssel im sicheren Speicher. Ohne Schlüssel werden keine KI-Anfragen geschickt.',\n            )\n          : pickText(\n              'Schlüssel gelöscht. Er wurde aus diesem Browser entfernt. Der Geräteschlüssel bleibt für weitere gespeicherte Schlüssel erhalten. Ohne Schlüssel werden keine KI-Anfragen geschickt.',\n              'Schlüssel gelöscht. Er wurde von diesem PC entfernt. Der Geräteschlüssel bleibt für weitere gespeicherte Schlüssel erhalten. Ohne Schlüssel werden keine KI-Anfragen geschickt.',\n            ),",
  ],
  [
    "  const limitUsd = Number(settings?.limitUsd ?? ai?.defaultLimitUsd ?? 8);\n  const spent = Number(usage?.costUsd || 0);",
    "  const limitUsd = Number(settings?.limitUsd ?? ai?.defaultLimitUsd ?? 8);\n  const budgetInfo = ai?.budget || null;\n  const dailyCalls = Number(budgetInfo?.dailyCalls || 0);\n  const dailyLimit = Number(budgetInfo?.dailyLimit || 8);\n  const monthlyCalls = Number(budgetInfo?.monthlyCalls || 0);\n  const monthlyLimit = Number(budgetInfo?.monthlyLimit || 248);\n  const callLimitReached = Boolean(ai?.callLimitReached);\n  const keyLast4ForForm =\n    typeof settings?.keysLast4?.[form.provider] === 'string' ? settings.keysLast4[form.provider] : '';\n  const keyMaskedForm = keyLast4ForForm ? '…' + keyLast4ForForm : '';\n  const keyReadError = Boolean(settings?.keyReadError);\n  const spent = Number(usage?.costUsd || 0);",
  ],
  [
    "  const canAsk = hasKey && !limitReached && !quotaBlocked && !busy.generate;",
    "  const canAsk = hasKey && !limitReached && !callLimitReached && !quotaBlocked && !busy.generate && !keyReadError;",
  ],
  [
    "              'Gespeichert. Der Schlüssel bleibt nur in diesem Browser auf diesem Gerät und wird direkt an den Anbieter geschickt.',",
    "              'Gespeichert. Der Schlüssel ist auf diesem Gerät verschlüsselt gespeichert' + (data.state.settings.keyLast4 ? ' (endet auf …' + data.state.settings.keyLast4 + ')' : '') + ' und wird nur direkt an den Anbieter geschickt. Er erscheint nie in Sicherung, Geräte-Sync oder Protokollen.',",
  ],
  [
    "              <KeyRound size={16} aria-hidden=\"true\" />\n              Anbieter &amp; Schlüssel\n            </h3>",
    "              <KeyRound size={16} aria-hidden=\"true\" />\n              Anbieter &amp; Schlüssel\n            </h3>\n            {!hasKey ? (\n              <p className=\"ai-info\" role=\"status\" data-ai-key-missing>\n                <Info size={15} aria-hidden=\"true\" />\n                <span>\n                  {keyReadError\n                    ? settings?.keyReadErrorMessage ||\n                      'Der gespeicherte KI-Schlüssel konnte auf diesem Gerät nicht entschlüsselt werden. Bitte trage ihn neu ein.'\n                    : 'Noch kein KI-Schlüssel gespeichert. KI-Knöpfe erklären kurz, dass ein Schlüssel fehlt; alles andere in Dayclear bleibt bedienbar.'}\n                </span>\n              </p>\n            ) : null}",
  ],
  [
    "                    placeholder={\n                      keyStored ? 'Gespeichert – leer lassen zum Beibehalten' : 'Schlüssel hier einfügen'\n                    }",
    "                    placeholder={\n                      keyStored\n                        ? keyMaskedForm\n                          ? 'Gespeichert (' + keyMaskedForm + ') – leer lassen zum Beibehalten'\n                          : 'Gespeichert – leer lassen zum Beibehalten'\n                        : 'Schlüssel hier einfügen'\n                    }",
  ],
  [
    "                  <p className=\"field__hint\">\n                    {keyStored\n                      ? pickText(\n                          'Ein Schlüssel für diesen Anbieter ist in diesem Browser auf diesem Gerät gespeichert.',\n                          'Ein Schlüssel für diesen Anbieter ist auf diesem PC gespeichert.',\n                        )\n                      : pickText(\n                          'Bleibt nur in diesem Browser auf diesem Gerät und wird direkt an den Anbieter geschickt – nicht an Tagesklar.',\n                          'Wird nur auf diesem PC gespeichert und nie an den Browser zurückgegeben.',\n                        )}\n                  </p>",
    "                  <p className=\"field__hint\" data-ai-key-hint data-ai-key-masked={keyLast4ForForm}>\n                    {keyStored ? (\n                      <>\n                        Verschlüsselt auf diesem Gerät gespeichert\n                        {keyMaskedForm ? ' (endet auf ' + keyMaskedForm + ')' : ''}. Der volle\n                        Schlüssel wird nie wieder angezeigt und steht nie in Sicherung, Geräte-Sync\n                        oder Protokollen. Er geht nur direkt an den Anbieter.\n                      </>\n                    ) : (\n                      'Noch kein Schlüssel gespeichert. Er wird auf diesem Gerät verschlüsselt abgelegt, nie vollständig angezeigt und nur direkt an den Anbieter geschickt.'\n                    )}\n                  </p>\n                  {keyReadError ? (\n                    <p className=\"source-feedback source-feedback--error\" role=\"alert\" data-ai-key-read-error>\n                      <TriangleAlert size={14} aria-hidden=\"true\" />\n                      <span>\n                        {settings.keyReadErrorMessage ||\n                          'Der gespeicherte Schlüssel konnte nicht entschlüsselt werden. Bitte trage ihn neu ein.'}\n                      </span>\n                    </p>\n                  ) : null}",
  ],
  [
    "                <strong>Dein Schlüssel bleibt nur in diesem Browser auf diesem Gerät.</strong> Die\n                App schickt ihn nur bei einer KI-Anfrage direkt an deinen KI-Anbieter. Wer Zugriff\n                auf dieses Gerät und diesen Browser hat, kann ihn sehen und nutzen. Dayclear zeigt\n                den Schlüssel nie wieder an und schreibt ihn nicht in Sicherungen. Das Monatslimit\n                zählt Dayclear hier auf diesem Gerät.",
    "                <strong>Dein Schlüssel bleibt nur verschlüsselt in diesem Browser auf diesem Gerät.</strong>{' '}\n                Die App schickt ihn nur bei einer KI-Anfrage direkt an deinen KI-Anbieter; sonst\n                wird er nirgendwohin geschickt. Dayclear zeigt den Schlüssel nach dem Speichern nie\n                wieder an – nur die letzten vier Zeichen. Er steht nie in der Sicherung, nie im\n                Geräte-Sync und nie in Protokollen. Wer Zugriff auf dieses Gerät und diesen Browser\n                hat, kann ihn über die App nutzen. Das Monatslimit und die Aufrufgrenzen zählt\n                Dayclear hier auf diesem Gerät.",
  ],
  [
    "                  {showLearning ? 'Klasse oder Projekte' : 'Projekte oder Aufgaben'} werden nicht\n                  mitgeschickt. Der KI-Schlüssel bleibt in diesem Browser auf diesem Gerät\n                  gespeichert. Dein KI-Anbieter verarbeitet die Anfrage nach seinen eigenen Regeln.",
    "                  {showLearning ? 'Klasse oder Projekte' : 'Projekte oder Aufgaben'} werden nicht\n                  mitgeschickt. Der KI-Schlüssel wird in diesem Browser auf diesem Gerät\n                  verschlüsselt gespeichert, nie wieder vollständig angezeigt und nie in Sicherung\n                  oder Geräte-Sync übernommen. Dein KI-Anbieter verarbeitet die Anfrage nach seinen\n                  eigenen Regeln.",
  ],
  [
    "    if (limitReached) statusPill = <span className=\"pill\">Limit erreicht</span>;\n    else if (hasKey) statusPill = <span className=\"pill pill--accent\">Schlüssel gespeichert</span>;",
    "    if (limitReached) statusPill = <span className=\"pill\">Limit erreicht</span>;\n    else if (callLimitReached)\n      statusPill = <span className=\"pill\">Aufrufgrenze erreicht</span>;\n    else if (hasKey) statusPill = <span className=\"pill pill--accent\">Schlüssel gespeichert</span>;",
  ],
  [
    "                  disabled={busy.test || busy.models || limitReached}",
    "                  disabled={busy.test || busy.models || limitReached || callLimitReached}",
  ],
  [
    "                <button type=\"button\" className=\"btn btn--soft\" onClick={runLoadModels} disabled={busy.models || busy.test}>",
    "                <button type=\"button\" className=\"btn btn--soft\" onClick={runLoadModels} disabled={busy.models || busy.test || limitReached || callLimitReached}>",
  ],
  [
    "            {limitReached ? (\n              <div className=\"source-feedback source-feedback--error\" role=\"alert\">\n                <TriangleAlert size={14} aria-hidden=\"true\" />\n                <span>\n                  Monatslimit erreicht: Der geschätzte Verbrauch liegt bei {formatUsd(spent)} und",
    "            <div className=\"ai-call-budget\" data-ai-budget>\n              <div className=\"ai-stats\">\n                <div className=\"ai-stat\">\n                  <span>KI-Aufrufe heute</span>\n                  <strong>\n                    {dailyCalls} / {dailyLimit}\n                  </strong>\n                  <small>\n                    {Math.max(0, dailyLimit - dailyCalls)} frei · harte Tagesgrenze\n                  </small>\n                </div>\n                <div className=\"ai-stat\">\n                  <span>KI-Aufrufe diesen Monat</span>\n                  <strong>\n                    {monthlyCalls} / {monthlyLimit}\n                  </strong>\n                  <small>\n                    {Math.max(0, monthlyLimit - monthlyCalls)} frei · harte Monatsgrenze\n                  </small>\n                </div>\n              </div>\n              <p className=\"source-note\">\n                Jeder Aufruf an den Anbieter zählt vorher – auch Verbindungstest und\n                fehlgeschlagene Anfragen. Ohne Schlüssel oder bei ungültiger Eingabe wird nichts\n                gezählt. Die Aufrufgrenzen sind fest (8 am Tag, 248 im Monat); zusätzlich gilt das\n                Monatslimit in US-Dollar (Standard 8,00 $).\n              </p>\n            </div>\n\n            {callLimitReached ? (\n              <div className=\"source-feedback source-feedback--error\" role=\"alert\" data-ai-call-limit>\n                <TriangleAlert size={14} aria-hidden=\"true\" />\n                <span>\n                  {ai.limitMessage ||\n                    'Die Aufrufgrenze ist erreicht. Es werden keine KI-Anfragen mehr geschickt; alles andere in Dayclear bleibt nutzbar.'}\n                </span>\n              </div>\n            ) : null}\n\n            {limitReached ? (\n              <div className=\"source-feedback source-feedback--error\" role=\"alert\">\n                <TriangleAlert size={14} aria-hidden=\"true\" />\n                <span>\n                  Monatslimit erreicht: Der geschätzte Verbrauch liegt bei {formatUsd(spent)} und",
  ],
  [
    "                  {form.provider !== settings.provider\n                    ? `Für ${savedProviderName} ist noch kein Schlüssel gespeichert. Trage oben den Schlüssel für ${formProviderName} ein und klicke auf „Verbindung testen“ oder „Speichern“. Ohne Schlüssel werden keine KI-Anfragen geschickt – alles andere in Tagesklar bleibt normal bedienbar.`\n                    : 'Noch kein Schlüssel gespeichert. Trage oben deinen KI-Schlüssel ein und klicke auf „Verbindung testen“ oder „Speichern“. Ohne Schlüssel werden keine KI-Anfragen geschickt – alles andere in Tagesklar bleibt normal bedienbar.'}",
    "                  {form.provider !== settings.provider\n                    ? `Für ${savedProviderName} ist noch kein Schlüssel gespeichert. Trage oben den Schlüssel für ${formProviderName} ein und klicke auf „Verbindung testen“ oder „Speichern“. Ohne Schlüssel werden keine KI-Anfragen geschickt – alles andere in Dayclear bleibt normal bedienbar.`\n                    : 'Noch kein Schlüssel gespeichert. Trage oben deinen KI-Schlüssel ein und klicke auf „Verbindung testen“ oder „Speichern“. Ohne Schlüssel werden keine KI-Anfragen geschickt – alles andere in Dayclear bleibt normal bedienbar.'}",
  ],
  [
    "            {hasKey && limitReached ? (\n              <p className=\"ai-info\" role=\"status\">\n                <Info size={15} aria-hidden=\"true\" />\n                <span>\n                  Das Monatslimit ist erreicht. Es werden keine KI-Anfragen mehr geschickt. Erhöhe\n                  oben das Limit, um wieder Vorschläge zu erstellen.\n                </span>\n              </p>\n            ) : null}",
    "            {hasKey && limitReached ? (\n              <p className=\"ai-info\" role=\"status\">\n                <Info size={15} aria-hidden=\"true\" />\n                <span>\n                  Das Monatslimit ist erreicht. Es werden keine KI-Anfragen mehr geschickt. Erhöhe\n                  oben das Limit, um wieder Vorschläge zu erstellen.\n                </span>\n              </p>\n            ) : null}\n            {hasKey && !limitReached && callLimitReached ? (\n              <p className=\"ai-info\" role=\"status\" data-ai-tool-call-limit>\n                <Info size={15} aria-hidden=\"true\" />\n                <span>\n                  {ai.limitMessage ||\n                    'Die Aufrufgrenze für KI ist erreicht. Es werden keine KI-Anfragen mehr geschickt; alles andere in Dayclear bleibt bedienbar.'}\n                </span>\n              </p>\n            ) : null}",
  ],
];
const patchPublicAiPanelRound21 = (code) => {
  const input = String(code || '');
  const apply = (edits) =>
    edits.every(([find]) => input.includes(find))
      ? edits.reduce((next, [find, replacement]) => next.replace(find, replacement), input)
      : input;
  const direct = apply(AI_PANEL_R21_EDITS);
  if (direct !== input) return direct;
  const branded = AI_PANEL_R21_EDITS.map(([find, replacement]) => [
    find.replaceAll('Tagesklar', 'Dayclear'),
    replacement.replaceAll('Tagesklar', 'Dayclear'),
  ]);
  return apply(branded);
};


export const PUBLIC_VIEW_PATCHES = Object.freeze([
  target('src/lib/appVariant.js', 'appVariant.js', patchPublicAppVariant, (code) => has('isDemoSearch')(code) && has('DEMO_RUNTIME')(code)),
  target('src/hooks/useMobileViewport.js', 'useMobileViewport.js', patchPublicMobileViewport, (code) => has('adoptedStyleSheets')(code) && has('writeMetrics')(code)),
  target('src/components/TaskRow.jsx', 'TaskRow.jsx', patchPublicTaskRow, (code) => has('className="tag__text"')(code) && has('title={task.title}')(code)),
  target('src/components/Modal.jsx', 'Modal.jsx', patchPublicModal, (code) => has('handleTab')(code) && has('openerVisible')(code) && has('data-modal-return-focus')(code) && has('target.focus')(code)),
  target('src/components/Topbar.jsx', 'Topbar.jsx', (code) => patchPublicTopbarStyles(patchPublicTopbar(code)), (code) => has('data-open-search')(code) && has('dateBtnRef.current?.focus()')(code) && has('dc-w-')(code)),
  target('src/views/TodayView.jsx', 'TodayView.jsx', (code) => patchPublicTodayViewStyles(patchPublicTodayView(code)), (code) => has('data-empty-action="tasks"')(code) && has('dc-ring-fill')(code)),
  target('src/views/TasksView.jsx', 'TasksView.jsx', patchPublicTasksView, (code) => has('data-task-add-toggle')(code) && has('data-task-form-error')(code)),
  target('src/data/settings.js', 'settings.js', patchPublicReminderSettings, has('browserNotificationsEnabled')),
  target('src/lib/reminders.js', 'reminders.js', patchPublicReminders, (code) => has('browserNotificationsEnabled')(code) && has('loadReminders')(code)),
  target('src/hooks/useReminders.js', 'useReminders.js', patchPublicUseReminders, (code) => has('findDueReminderItems')(code) && has('getNotificationPipeline')(code)),
  target('src/components/learn/StudyTimer.jsx', 'StudyTimer.jsx', (code) => patchPublicStudyTimerStyles(patchPublicStudyTimer(code)), (code) => has('advanceFocusSession')(code) && has('data-timer-block-notice')(code) && has('dc-w-')(code)),
  target('src/views/ProjectsView.jsx', 'ProjectsView.jsx', (code) => patchPublicProjectsFold(patchPublicProjectsViewStyles(patchPublicProjectsView(code))), (code) => has('data-project-form')(code) && has('dc-project-fold')(code) && has('cleanAndNotify(quickTitle')(code) && has('dc-w-')(code)),
  target('src/views/WeeklyView.jsx', 'WeeklyView.jsx', (code) => patchPublicWeeklyFold(patchPublicWeeklyViewStyles(patchPublicWeeklyView(code))), (code) => !String(code).includes('data-weekly-bars') && String(code).includes('<TopicWeeklySummary') && has('dc-weekly-days')(code) && has('dc-w-')(code)),
  target('src/components/AiPlanUi.jsx', 'AiPlanUi.jsx', (code) => patchPublicAiPlanUiStyles(patchPublicAiPlanUi(code)), (code) => !String(code).includes('Dayclear Pro ansehen') && !String(code).includes('Pläne ansehen') && has('dc-w-')(code)),
  target('src/lib/aiPlans.js', 'aiPlans.js', patchPublicAiPlans, (code) => !String(code).includes('Dayclear Pro') && !String(code).includes('größeren Plan')),
  target('src/lib/fileIntake.js', 'fileIntake.js', patchPublicFileIntake, (code) => !String(code).includes('Dayclear Pro')),
  target('src/components/AiPanel.jsx', 'AiPanel.jsx', (code) => patchPublicAiPanelRound21(patchPublicAiPanelStyles(patchPublicAiPanel(code))), (code) => has("topics: 'Themenvorschlag'")(code) && !String(code).includes('Dayclear Pro ansehen') && has('cleanAndNotify(text, { maxLength: 8000 })')(code) && has('dc-w-')(code) && has('data-ai-budget')(code) && has('data-ai-key-hint')(code)),
  target('src/components/DeviceSyncSection.jsx', 'DeviceSyncSection.jsx', (code) => patchPublicDeviceSyncMistakesUi(patchPublicDeviceSyncStyles(code)), (code) => has('dc-sync-qr-frame')(code) && has('loadMistakeBook')(code) && has("  'mistakes',\n];")(code)),
  target('src/lib/cleanInput.js', 'cleanInput.js', patchPublicCleanInputKey, (code) => has('dayclear.demo.input-cleaned.v1')(code)),
  target('src/lib/publicInput.js', 'publicInput.js', patchPublicInputErrors, has('NotAllowedError|NotFoundError|NetworkError')),
  target('src/lib/today.js', 'today.js', patchPublicToday, (code) => has('export function tradingGlance()')(code) && !String(code).includes('trading.js')),
  target('src/lib/learning.js', 'learning.js', patchPublicLearning, has('topicHistory: normalizeTopicHistory')),
  target('src/components/learn/LearnSubjects.jsx', 'LearnSubjects.jsx', patchPublicLearnSubjects, has('onRunAiAction={onRunAiAction}')),
  target('src/components/learn/LearnMaterials.jsx', 'LearnMaterials.jsx', (code) => stripProPromos(patchPublicLearnMaterialsClean(patchPublicLearnMaterials(code))), (code) => has('onPracticeStatus: setFeedback')(code) && has('cleanAndNotify(title, { singleLine: true, maxLength: 120 })')(code) && has('text: cleanText')(code)),
  target('src/components/learn/LearnCards.jsx', 'LearnCards.jsx', (code) => stripProPromos(patchPublicLearnCardsFold(patchPublicLearnCardsUndo(patch([[LEARNCARDS_QUOTA_HINT_OLD, LEARNCARDS_QUOTA_HINT_NEW]])(code)))), (code) => /\) : quotaBlocked \? \(\s*<p>\s*Alle KI-Aktionen[\s\S]*?\) : !ai\.hasKey \? \(/.test(String(code)) && has('dc-card-fold')(code) && has('data-undo-toast="card"')(code)),
  target('src/components/learn/PracticeSession.jsx', 'PracticeSession.jsx', (code) => patchPublicPracticeSessionStyles(patchPublicPracticeSession(code)), (code) => has('danach ist sie morgen wieder fällig')(code) && has('dc-w-')(code)),
  target('src/components/learn/LearnQuiz.jsx', 'LearnQuiz.jsx', (code) => patchPublicLearnQuizClean(patchPublicLearnQuizStyles(stripProPromos(patch([[LEARNQUIZ_QUOTA_HINT_OLD, LEARNQUIZ_QUOTA_HINT_NEW]])(code)))), (code) => /\) : quotaBlocked \? \(\s*<p>\s*Alle KI-Aktionen[\s\S]*?\) : !ai\.hasKey \? \(/.test(String(code)) && has('cleanAndNotify(answerText')(code) && has('dc-w-')(code)),
  target('src/components/learn/LearnTrainer.jsx', 'LearnTrainer.jsx', (code) => stripProPromos(patchPublicLearnTrainer(code)), (code) => has('data-trainer-panel="progress"')(code) && has('cleanAndNotify(topicDraft')(code) && has('PublicExerciseBank')(code) && has('PublicExamSim')(code) && has('PublicDailyPlan')(code)),
  target('src/components/learn/LearnMethods.jsx', 'LearnMethods.jsx', patchPublicLearnMethods, has('data-method-card={method.id}')),
  target('src/components/learn/LearnProgress.jsx', 'LearnProgress.jsx', (code) => patchPublicLearnProgressStyles(patchPublicLearnProgress(code)), (code) => has('dc-progress-history')(code) && has('data-progress-panel={entry.subject.id}')(code) && has('dc-w-')(code)),
  target('src/components/learn/LearnNotes.jsx', 'LearnNotes.jsx', (code) => patchPublicLearnNotesClean(patchNoProPromos(code)), (code) => !String(code).includes('Dayclear Pro ansehen') && has('cleanDeepStrings')(code) && has('title: safeDraft.title')(code)),
  target('src/components/learn/LearnMockExam.jsx', 'LearnMockExam.jsx', (code) => patchPublicLearnMockExam(patchNoProPromos(code)), (code) => !String(code).includes('Dayclear Pro ansehen') && has("origin: 'mock-exam'")(code)),
  target('src/components/learn/LearnLibrary.jsx', 'LearnLibrary.jsx', (code) => patchPublicLearnLibraryClean(patchPublicLearnLibraryLead(code)), (code) => has('gesamt belegt')(code) && has('cleanAndNotify(renameTitle')(code)),
  target('src/views/LearnView.jsx', 'LearnView.jsx', (code) => stripProPromos(patchPublicLearnView(code)), (code) => /<LearnSubjects\b(?:(?!\/>)[\s\S])*?onAiState=\{applyAiState\}/.test(String(code)) && has('data-learn-overview')(code)),
  target('src/components/learn/LearnExams.jsx', 'LearnExams.jsx', patchPublicLearnExams, has('data-exam-origin="ics"')),
  target('src/views/Timetable.jsx', 'Timetable.jsx', patchPublicTimetable, (code) => has('data-timetable-import-hint')(code) && has('cleanAndNotify(subject')(code)),
  target('src/components/learn/GradeUi.jsx', 'GradeUi.jsx', (code) => patchPublicGradeUiStyles(patchPublicGradeRing(code)), (code) => has("ariaLabel = ''")(code) && has('dc-grade-ring-fill')(code)),
  target('src/lib/browserAi.js', 'browserAi.js', patchPublicBrowserAi, has('async function proposeTopics(body)')),
  target('src/lib/aiApi.js', 'aiApi.js', (code) => patchPublicAiApiSecure(patchPublicAiApi(code)), (code) => has('proposeTopics: (payload)')(code) && has('../../app/src/publicBrowserAi.js')(code)),
  target('src/components/learn/ShareImportModal.jsx', 'ShareImportModal.jsx', patchPublicShareImportClean, (code) => has('cleanUserText(value')(code)),
  target('src/lib/deviceSync.js', 'deviceSync.js', (code) => patchPublicDeviceSyncMistakes(patchPublicDeviceSyncClean(code)), (code) => has('cleanUserText(input ??')(code) && has('mistakeMerge.added')(code) && has("mistakes: 'f'")(code)),
  target('src/lib/learnApi.js', 'learnApi.js', patchPublicLearnApiSecure, (code) => has('../../app/src/publicBrowserAi.js')(code)),
  target('src/lib/topicPackages.js', 'topicPackages.js', patchPublicTopicPackages, (code) => has('Beschleunigung berechnen sowie Weg-Zeit')(code) && has('sowie weiteren Gruppen')(code) && has('Wechselwirkungsgesetz erklären')(code)),
  target('src/data/sampleData.js', 'sampleData.js', patchPublicSampleData, (code) => has("'Die Steigung der Tangente an der Stelle x.'")(code) && has("card('card-math-1'")(code)),
]);
