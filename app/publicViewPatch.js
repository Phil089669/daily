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
]);

const patchPublicProjectsView = patch([
  ['      <form className="form-stack" onSubmit={handleSubmit}>', '      <form className="form-stack" onSubmit={handleSubmit} noValidate data-project-form>'],
]);

const patchPublicAiPanel = patch([
  ['              <div className="ai-prices__scroll">', '              <div className="ai-prices__scroll" tabIndex={0} role="region" aria-label="Preistabelle der KI-Anbieter">'],
]);

// Short English system errors fall back to German text.
const TECHNICAL_OLD = `  const technical =
    /(?:[A-Za-z]:\\\\|\\/(?:Users|home|src|node_modules|var|etc|tmp)\\/|\\bat\\s+[^\\s]+\\s*\\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\\.js:\\d+|v\\d+\\.\\d+\\.\\d+)/i;`;
const TECHNICAL_NEW = `  const technical =
    /(?:[A-Za-z]:\\\\|\\/(?:Users|home|src|node_modules|var|etc|tmp)\\/|\\bat\\s+[^\\s]+\\s*\\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\\.js:\\d+|v\\d+\\.\\d+\\.\\d+|\\b(?:The requested|The file|Failed to|Unable to|Could not|NotAllowedError|NotFoundError|NetworkError|AbortError|SecurityError|QuotaExceededError|InvalidStateError|DOMException)\\b)/i;`;
const patchPublicInputErrors = patch([[TECHNICAL_OLD, TECHNICAL_NEW]]);

// WeeklyView: remove the duplicate compact bar chart, keep "Tag für Tag".
const WEEKLY_START = '      {IS_PUBLIC_APP ? (\n        <section className="glass weekly-bars"';
const WEEKLY_END = '      <section className="weekly-days glass" aria-labelledby="weekly-days-title">';
const patchPublicWeeklyView = (code) => {
  const input = String(code || '');
  if (!input.includes('data-weekly-bars')) return input;
  const start = input.indexOf(WEEKLY_START);
  const end = input.indexOf(WEEKLY_END, start);
  return start < 0 || end < 0 ? input : input.slice(0, start) + input.slice(end);
};

// learning.js: keep the topic self-assessment while normalising.
const LEARNING_OLD = "        : 'manual',\n      createdAt: item.createdAt || '',";
const LEARNING_NEW = "        : 'manual',\n      status: ['safe', 'unsure', 'cannot'].includes(item.status) ? item.status : 'unsure',\n      createdAt: item.createdAt || '',";
const patchPublicLearning = patch([[LEARNING_OLD, LEARNING_NEW]]);

// LearnSubjects.jsx: topic list, overall ring and weekly plan per subject.
const patchPublicLearnSubjects = patch([
  [
    "import Modal from '../Modal.jsx';\nimport { SubjectGlyph } from './SubjectGlyph.jsx';",
    "import Modal from '../Modal.jsx';\nimport SubjectTopics, { TopicOverview } from '../../../app/src/SubjectTopics.jsx';\nimport { SubjectGlyph } from './SubjectGlyph.jsx';",
  ],
  [
    '      </div>\n\n      {learning.subjects.length === 0 ? (',
    '      </div>\n\n      <TopicOverview learning={learning} />\n\n      {learning.subjects.length === 0 ? (',
  ],
  [
    '                  <p className="learn-subject__next is-quiet">Keine kommende Arbeit eingetragen.</p>\n                )}\n              </article>',
    '                  <p className="learn-subject__next is-quiet">Keine kommende Arbeit eingetragen.</p>\n                )}\n                <SubjectTopics subject={subject} learning={learning} mutate={mutate} today={today} requestConfirm={requestConfirm} />\n              </article>',
  ],
]);

// GradeUi.jsx: the existing ring can describe topic safety instead of a grade.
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
]);

export const PUBLIC_VIEW_PATCHES = Object.freeze([
  target('src/views/TodayView.jsx', 'TodayView.jsx', patchPublicTodayView, has('data-empty-action="tasks"')),
  target('src/views/TasksView.jsx', 'TasksView.jsx', patchPublicTasksView, has('data-task-form-error')),
  target('src/views/ProjectsView.jsx', 'ProjectsView.jsx', patchPublicProjectsView, has('data-project-form')),
  target('src/views/WeeklyView.jsx', 'WeeklyView.jsx', patchPublicWeeklyView, (code) => !String(code).includes('data-weekly-bars')),
  target('src/components/AiPanel.jsx', 'AiPanel.jsx', patchPublicAiPanel, has('aria-label="Preistabelle der KI-Anbieter"')),
  target('src/lib/publicInput.js', 'publicInput.js', patchPublicInputErrors, has('NotAllowedError|NotFoundError|NetworkError')),
  target('src/lib/learning.js', 'learning.js', patchPublicLearning, has("status: ['safe', 'unsure', 'cannot']")),
  target('src/components/learn/LearnSubjects.jsx', 'LearnSubjects.jsx', patchPublicLearnSubjects, has("'../../../app/src/SubjectTopics.jsx'")),
  target('src/components/learn/GradeUi.jsx', 'GradeUi.jsx', patchPublicGradeRing, has("ariaLabel = ''")),
]);
