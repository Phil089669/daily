/**
 * Public-only fixes for shared non-learning views.
 *
 * The private app must stay byte-for-byte unchanged, so these small source
 * transforms run only in the public Vite build. Each transform is guarded: the
 * public build fails loudly if its source pattern stops matching.
 */

const TODAY_FORM_OLD = `<form className="event-form" onSubmit={handleEventSubmit}>`;
const TODAY_FORM_NEW = `<form className="event-form" onSubmit={handleEventSubmit} noValidate>`;

const TODAY_SUBMIT_OLD = `  const handleEventSubmit = (event) => {
    event.preventDefault();
    const title = eventTitle.trim();
    if (!title) {
      setEventError('Bitte gib einen Titel für den Termin ein.');
      return;
    }
    if (eventEnd && eventEnd <= eventStart) {`;
const TODAY_SUBMIT_NEW = `  const handleEventSubmit = (event) => {
    event.preventDefault();
    const title = eventTitle.trim();
    if (!title) {
      setEventError('Bitte gib einen Titel für den Termin ein.');
      return;
    }
    if (!eventStart) {
      setEventError('Bitte wähle eine Startzeit.');
      return;
    }
    if (eventEnd && eventEnd <= eventStart) {`;

const TODAY_SCROLL_OLD = `      eventsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });`;
const TODAY_SCROLL_NEW = `      const reduceMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      eventsSectionRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });`;

const TODAY_TASK_EMPTY_OLD = `                <EmptyState
                  icon={ListTodo}
                  tone="teal"
                  title="Noch keine Aufgaben"
                  text="Trag in „Aufgaben“ deine erste Aufgabe ein."
                />`;
const TODAY_TASK_EMPTY_NEW = `                <EmptyState
                  icon={ListTodo}
                  tone="teal"
                  title="Noch keine Aufgaben"
                  text="Trag in „Aufgaben“ deine erste Aufgabe ein."
                >
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    data-empty-action="tasks"
                    onClick={() => onNavigate('tasks')}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Aufgabe eintragen
                  </button>
                </EmptyState>`;

const TODAY_EVENT_EMPTY_OLD = `              <EmptyState
                icon={CalendarDays}
                tone="blue"
                title="Keine Termine"
                text={
                  showTimetable
                    ? 'Für diesen Tag stehen keine Stunden oder Termine an.'
                    : 'Für diesen Tag stehen keine Termine an.'
                }
              />`;
const TODAY_EVENT_EMPTY_NEW = `              <EmptyState
                icon={CalendarDays}
                tone="blue"
                title="Keine Termine"
                text={
                  showTimetable
                    ? 'Für diesen Tag stehen keine Stunden oder Termine an.'
                    : 'Für diesen Tag stehen keine Termine an.'
                }
              >
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  data-empty-action="events"
                  onClick={() => {
                    setEventFormOpen(true);
                    setEventError('');
                  }}
                >
                  <Plus size={15} aria-hidden="true" />
                  Termin eintragen
                </button>
              </EmptyState>`;

const TODAY_PROJECT_EMPTY_OLD = `              <EmptyState
                icon={FolderKanban}
                tone="indigo"
                title="Noch keine aktiven Projekte"
                text="Lege unter „Projekte“ dein erstes Vorhaben an."
              />`;
const TODAY_PROJECT_EMPTY_NEW = `              <EmptyState
                icon={FolderKanban}
                tone="indigo"
                title="Noch keine aktiven Projekte"
                text="Lege unter „Projekte“ dein erstes Vorhaben an."
              >
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  data-empty-action="projects"
                  onClick={() => onNavigate('projects')}
                >
                  <Plus size={15} aria-hidden="true" />
                  Projekt anlegen
                </button>
              </EmptyState>`;

export function patchPublicTodayView(code) {
  const input = String(code || '');
  if (input.includes('data-empty-action="tasks"')) return input;
  if (
    !input.includes(TODAY_FORM_OLD) ||
    !input.includes(TODAY_SUBMIT_OLD) ||
    !input.includes(TODAY_SCROLL_OLD) ||
    !input.includes(TODAY_TASK_EMPTY_OLD) ||
    !input.includes(TODAY_EVENT_EMPTY_OLD) ||
    !input.includes(TODAY_PROJECT_EMPTY_OLD)
  ) {
    return input;
  }
  return input
    .replace(TODAY_FORM_OLD, TODAY_FORM_NEW)
    .replace(TODAY_SUBMIT_OLD, TODAY_SUBMIT_NEW)
    .replace(TODAY_SCROLL_OLD, TODAY_SCROLL_NEW)
    .replace(TODAY_TASK_EMPTY_OLD, TODAY_TASK_EMPTY_NEW)
    .replace(TODAY_EVENT_EMPTY_OLD, TODAY_EVENT_EMPTY_NEW)
    .replace(TODAY_PROJECT_EMPTY_OLD, TODAY_PROJECT_EMPTY_NEW);
}

const TASKS_REF_OLD = `  const titleRef = useRef(null);\n`;
const TASKS_REF_NEW = `  const titleRef = useRef(null);\n  const [formError, setFormError] = useState('');\n`;

const TASKS_FORM_OLD = `      <form className="task-form glass" onSubmit={handleSubmit} aria-label="Neue Aufgabe">`;
const TASKS_FORM_NEW = `      <form className="task-form glass" onSubmit={handleSubmit} aria-label="Neue Aufgabe" noValidate data-task-form>`;

const TASKS_SUBMIT_OLD = `    if (!cleanTitle) return;

    onAddTask({`;
const TASKS_SUBMIT_NEW = `    if (!cleanTitle) {
      setFormError('Bitte gib eine Aufgabe ein.');
      return;
    }
    setFormError('');

    onAddTask({`;

const TASKS_CHANGE_OLD = `              onChange={(event) => setTitle(event.target.value)}`;
const TASKS_CHANGE_NEW = `              onChange={(event) => {
                setTitle(event.target.value);
                setFormError('');
              }}`;

const TASKS_END_OLD = `          <button type="submit" className="btn btn--primary task-form__submit">
            <Plus size={18} aria-hidden="true" />
            Hinzufügen
          </button>
        </div>
      </form>`;
const TASKS_END_NEW = `          <button type="submit" className="btn btn--primary task-form__submit">
            <Plus size={18} aria-hidden="true" />
            Hinzufügen
          </button>
        </div>
        {formError ? (
          <p className="form-error" role="alert" data-task-form-error>
            {formError}
          </p>
        ) : null}
      </form>`;

export function patchPublicTasksView(code) {
  const input = String(code || '');
  if (input.includes('data-task-form-error')) return input;
  if (
    !input.includes(TASKS_REF_OLD) ||
    !input.includes(TASKS_FORM_OLD) ||
    !input.includes(TASKS_SUBMIT_OLD) ||
    !input.includes(TASKS_CHANGE_OLD) ||
    !input.includes(TASKS_END_OLD)
  ) {
    return input;
  }
  return input
    .replace(TASKS_REF_OLD, TASKS_REF_NEW)
    .replace(TASKS_FORM_OLD, TASKS_FORM_NEW)
    .replace(TASKS_SUBMIT_OLD, TASKS_SUBMIT_NEW)
    .replace(TASKS_CHANGE_OLD, TASKS_CHANGE_NEW)
    .replace(TASKS_END_OLD, TASKS_END_NEW);
}

const PROJECTS_FORM_OLD = `      <form className="form-stack" onSubmit={handleSubmit}>`;
const PROJECTS_FORM_NEW = `      <form className="form-stack" onSubmit={handleSubmit} noValidate data-project-form>`;

export function patchPublicProjectsView(code) {
  const input = String(code || '');
  if (input.includes('data-project-form')) return input;
  if (!input.includes(PROJECTS_FORM_OLD)) return input;
  return input.replace(PROJECTS_FORM_OLD, PROJECTS_FORM_NEW);
}

const AI_PRICES_OLD = `              <div className="ai-prices__scroll">`;
const AI_PRICES_NEW = `              <div
                className="ai-prices__scroll"
                tabIndex={0}
                role="region"
                aria-label="Preistabelle der KI-Anbieter"
              >`;

export function patchPublicAiPanel(code) {
  const input = String(code || '');
  if (input.includes('aria-label="Preistabelle der KI-Anbieter"')) return input;
  if (!input.includes(AI_PRICES_OLD)) return input;
  return input.replace(AI_PRICES_OLD, AI_PRICES_NEW);
}

const PUBLIC_INPUT_TECHNICAL_OLD = `  const technical =
    /(?:[A-Za-z]:\\\\|\\/(?:Users|home|src|node_modules|var|etc|tmp)\\/|\\bat\\s+[^\\s]+\\s*\\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\\.js:\\d+|v\\d+\\.\\d+\\.\\d+)/i;`;
const PUBLIC_INPUT_TECHNICAL_NEW = `  const technical =
    /(?:[A-Za-z]:\\\\|\\/(?:Users|home|src|node_modules|var|etc|tmp)\\/|\\bat\\s+[^\\s]+\\s*\\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|Error):|stack|node_modules|\\.js:\\d+|v\\d+\\.\\d+\\.\\d+|\\b(?:The requested|The file|Failed to|Unable to|Could not|NotAllowedError|NotFoundError|NetworkError|AbortError|SecurityError|QuotaExceededError|InvalidStateError|DOMException)\\b)/i;`;

export function patchPublicInputErrors(code) {
  const input = String(code || '');
  if (input.includes('NotAllowedError|NotFoundError|NetworkError')) return input;
  if (!input.includes(PUBLIC_INPUT_TECHNICAL_OLD)) return input;
  return input.replace(PUBLIC_INPUT_TECHNICAL_OLD, PUBLIC_INPUT_TECHNICAL_NEW);
}

const WEEKLY_START = `      {IS_PUBLIC_APP ? (
        <section className="glass weekly-bars"`;
const WEEKLY_END = `      <section className="weekly-days glass" aria-labelledby="weekly-days-title">`;

export function patchPublicWeeklyView(code) {
  const input = String(code || '');
  if (!input.includes('data-weekly-bars')) return input;
  const start = input.indexOf(WEEKLY_START);
  const end = input.indexOf(WEEKLY_END, start);
  if (start < 0 || end < 0) return input;
  // Remove the second, compact bar chart: "Tag für Tag" below already shows
  // the same daily focus values with tasks, learning and closure details.
  return input.slice(0, start) + input.slice(end);
}

export const PUBLIC_VIEW_PATCHES = Object.freeze([
  {
    file: 'src/views/TodayView.jsx',
    name: 'TodayView.jsx',
    patch: patchPublicTodayView,
    applied: (code) => String(code).includes('data-empty-action="tasks"'),
    marker: 'data-empty-action="tasks"',
  },
  {
    file: 'src/views/TasksView.jsx',
    name: 'TasksView.jsx',
    patch: patchPublicTasksView,
    applied: (code) => String(code).includes('data-task-form-error'),
    marker: 'data-task-form-error',
  },
  {
    file: 'src/views/ProjectsView.jsx',
    name: 'ProjectsView.jsx',
    patch: patchPublicProjectsView,
    applied: (code) => String(code).includes('data-project-form'),
    marker: 'data-project-form',
  },
  {
    file: 'src/views/WeeklyView.jsx',
    name: 'WeeklyView.jsx',
    patch: patchPublicWeeklyView,
    applied: (code) => !String(code).includes('data-weekly-bars'),
    marker: 'data-weekly-bars',
  },
  {
    file: 'src/components/AiPanel.jsx',
    name: 'AiPanel.jsx',
    patch: patchPublicAiPanel,
    applied: (code) => String(code).includes('aria-label="Preistabelle der KI-Anbieter"'),
    marker: 'ai-prices__scroll',
  },
  {
    file: 'src/lib/publicInput.js',
    name: 'publicInput.js',
    patch: patchPublicInputErrors,
    applied: (code) => String(code).includes('NotAllowedError|NotFoundError|NetworkError'),
    marker: 'publicErrorMessage',
  },
]);
