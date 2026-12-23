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
    '          {showTasks && !hideWeekAheadOverlaps ? (\n          <section className="card glass">\n            <CardHead\n              icon={ListTodo}',
  ],
  [
    '      </section>\n\n      <div className="today-grid">',
    '      </section>\n\n      {weekAheadSlot}\n      {afterWeekSlot}\n\n      <div className="today-grid">',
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

const patchPublicAiPanel = patch([
  ['              <div className="ai-prices__scroll">', '              <div className="ai-prices__scroll" tabIndex={0} role="region" aria-label="Preistabelle der KI-Anbieter">'],
  [
    "  extract: 'Text auslesen',\n  notes: 'Lernzettel',",
    "  extract: 'Text auslesen',\n  topics: 'Themenvorschlag',\n  notes: 'Lernzettel',",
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
    "      {quota && (!publicScope || publicScope === 'learn') ? (\n        <PlanStatusCard",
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

export const PUBLIC_VIEW_PATCHES = Object.freeze([
  target('src/views/TodayView.jsx', 'TodayView.jsx', patchPublicTodayView, has('data-empty-action="tasks"')),
  target('src/views/TasksView.jsx', 'TasksView.jsx', patchPublicTasksView, has('data-task-form-error')),
  target('src/views/ProjectsView.jsx', 'ProjectsView.jsx', patchPublicProjectsView, has('data-project-form')),
  target('src/views/WeeklyView.jsx', 'WeeklyView.jsx', patchPublicWeeklyView, (code) => !String(code).includes('data-weekly-bars') && String(code).includes('<TopicWeeklySummary')),
  target('src/components/AiPanel.jsx', 'AiPanel.jsx', patchPublicAiPanel, has("topics: 'Themenvorschlag'")),
  target('src/lib/publicInput.js', 'publicInput.js', patchPublicInputErrors, has('NotAllowedError|NotFoundError|NetworkError')),
  target('src/lib/learning.js', 'learning.js', patchPublicLearning, has('topicHistory: normalizeTopicHistory')),
  target('src/components/learn/LearnSubjects.jsx', 'LearnSubjects.jsx', patchPublicLearnSubjects, has('onRunAiAction={onRunAiAction}')),
  target('src/components/learn/LearnMaterials.jsx', 'LearnMaterials.jsx', patchPublicLearnMaterials, has('onPracticeStatus: setFeedback')),
  target('src/components/learn/LearnCards.jsx', 'LearnCards.jsx', patch([[LEARNCARDS_QUOTA_HINT_OLD, LEARNCARDS_QUOTA_HINT_NEW]]), (code) => /\) : quotaBlocked \? \(\s*<p>\s*Alle KI-Aktionen[\s\S]*?\) : !ai\.hasKey \? \(/.test(String(code))),
  target('src/components/learn/LearnQuiz.jsx', 'LearnQuiz.jsx', patch([[LEARNQUIZ_QUOTA_HINT_OLD, LEARNQUIZ_QUOTA_HINT_NEW]]), (code) => /\) : quotaBlocked \? \(\s*<p>\s*Alle KI-Aktionen[\s\S]*?\) : !ai\.hasKey \? \(/.test(String(code))),
  target('src/components/learn/LearnLibrary.jsx', 'LearnLibrary.jsx', patchPublicLearnLibraryLead, has('gesamt belegt')),
  target('src/views/LearnView.jsx', 'LearnView.jsx', patchPublicLearnView, (code) => /<LearnSubjects\b(?:(?!\/>)[\s\S])*?onAiState=\{applyAiState\}/.test(String(code))),
  target('src/components/learn/GradeUi.jsx', 'GradeUi.jsx', patchPublicGradeRing, has("ariaLabel = ''")),
  target('src/lib/browserAi.js', 'browserAi.js', patchPublicBrowserAi, has('async function proposeTopics(body)')),
  target('src/lib/aiApi.js', 'aiApi.js', patchPublicAiApi, has('proposeTopics: (payload)')),
]);
