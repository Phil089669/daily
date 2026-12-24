import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { h, render } from 'preact';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;

globalThis.__TAGESKLAR_VARIANT__ = 'public';

// Minimal DOM for Preact's render() in Node. The test inspects the real
// rendered text, not the source. Effects are not flushed (no requestAnimationFrame),
// so no browser timers or listeners run.
class MiniNode {
  constructor(name, nodeType, data = '') {
    this.localName = name;
    this.nodeName = nodeType === 3 ? '#text' : name.toUpperCase();
    this.tagName = this.nodeName;
    this.nodeType = nodeType;
    this.data = data;
    this.childNodes = [];
    this.parentNode = null;
    this.attributes = {};
    this.namespaceURI = null;
    this.ownerSVGElement = null;
    this._listeners = {};
    this.style = {
      cssText: '',
      setProperty() {},
      removeProperty() {},
    };
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] || null;
  }
  get nextSibling() {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index >= 0 ? this.parentNode.childNodes[index + 1] || null : null;
  }
  get previousSibling() {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index > 0 ? this.parentNode.childNodes[index - 1] : null;
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  insertBefore(child, reference) {
    if (!reference) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = this.childNodes.indexOf(reference);
    if (index < 0) return this.appendChild(child);
    child.parentNode = this;
    this.childNodes.splice(index, 0, child);
    return child;
  }
  removeChild(child) {
    const index = this.childNodes.indexOf(child);
    if (index >= 0) {
      this.childNodes.splice(index, 1);
      child.parentNode = null;
    }
    return child;
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = String(value);
    if (name === 'hidden') this.hidden = true;
  }
  removeAttribute(name) {
    delete this.attributes[name];
    if (name === 'hidden') this.hidden = false;
  }
  addEventListener() {}
  removeEventListener() {}
  get textContent() {
    if (this.nodeType === 3) return this.data;
    return this.childNodes.map((child) => child.textContent).join('');
  }
  set textContent(value) {
    if (this.nodeType === 3) {
      this.data = String(value);
      return;
    }
    this.childNodes = [];
    if (value) this.appendChild(new MiniNode('#text', 3, String(value)));
  }
}

const documentShim = {
  documentElement: new MiniNode('html', 1),
  body: new MiniNode('body', 1),
  createElement(name) {
    return new MiniNode(String(name).toLowerCase(), 1);
  },
  createElementNS(namespace, name) {
    const node = new MiniNode(String(name), 1);
    node.namespaceURI = namespace;
    return node;
  },
  createTextNode(text) {
    return new MiniNode('#text', 3, String(text));
  },
  addEventListener() {},
  removeEventListener() {},
  getElementById() {
    return null;
  },
};

const storage = new Map();
const localStorageShim = {
  getItem(key) {
    return storage.has(key) ? storage.get(key) : null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  },
  removeItem(key) {
    storage.delete(key);
  },
};

const windowShim = {
  document: documentShim,
  localStorage: localStorageShim,
  location: { search: '', href: 'http://127.0.0.1/daily/app/' },
  innerWidth: 390,
  innerHeight: 844,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  addEventListener() {},
  removeEventListener() {},
  requestAnimationFrame: () => 0,
  cancelAnimationFrame() {},
  setInterval: () => 0,
  clearInterval() {},
  setTimeout: () => 0,
  clearTimeout() {},
};

function installDomShim() {
  globalThis.document = documentShim;
  globalThis.localStorage = localStorageShim;
  globalThis.window = windowShim;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
}

function restoreDomShim(saved) {
  for (const key of ['document', 'localStorage', 'window', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    if (saved[key] === undefined) delete globalThis[key];
    else globalThis[key] = saved[key];
  }
}

const TODAY = '2026-12-23';
const addDays = (date, days) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const TODAY_MARKER = 'Was jetzt ansteht';
const WEEK_MARKER = 'Was steht diese Woche an';
const REST_MARKER = 'Prüfungsreife';

function countOccurrences(text, needle) {
  let count = 0;
  let index = 0;
  while (needle && (index = text.indexOf(needle, index)) !== -1) {
    count += 1;
    index += needle.length;
  }
  return count;
}

function makeState() {
  return {
    meta: {},
    timetable: {},
    schoolLessons: [],
    events: [
      {
        id: 'ev-1',
        title: 'Zahnarzt Termin',
        date: TODAY,
        start: '16:00',
        end: '17:00',
        note: '',
      },
    ],
    tasks: [
      {
        id: 'task-atlas',
        title: 'Atlas Kapitel lesen',
        dueDate: TODAY,
        done: false,
        priority: 'normal',
        subjectId: '',
      },
      {
        id: 'task-vocab',
        title: 'Vokabeln wiederholen',
        dueDate: addDays(TODAY, 1),
        done: false,
        priority: 'normal',
        subjectId: '',
      },
      {
        id: 'task-plan-today',
        title: 'Lernen: Satz des Pythagoras',
        dueDate: TODAY,
        done: false,
        priority: 'normal',
        planId: 'plan-math',
        planEntryId: 'entry-today',
        source: 'study-plan',
        planKind: 'learn',
        subjectId: 's-math',
        subject: 'Mathematik',
        topic: 'Satz des Pythagoras',
        minutes: 20,
      },
      {
        id: 'task-plan-next',
        title: 'Lernen: Satz des Pythagoras',
        dueDate: addDays(TODAY, 1),
        done: false,
        priority: 'normal',
        planId: 'plan-math',
        planEntryId: 'entry-next',
        source: 'study-plan',
        planKind: 'learn',
        subjectId: 's-math',
        subject: 'Mathematik',
        topic: 'Satz des Pythagoras',
        minutes: 20,
      },
    ],
    learning: {
      subjects: [
        { id: 's-math', name: 'Mathematik', color: 'blue' },
        { id: 's-de', name: 'Deutsch', color: 'violet' },
      ],
      exams: [
        {
          id: 'exam-today',
          title: 'Klausur Analysis',
          subjectId: 's-math',
          date: TODAY,
          type: 'klassenarbeit',
        },
        {
          id: 'exam-week',
          title: 'Test Wahrscheinlichkeit',
          subjectId: 's-math',
          date: addDays(TODAY, 2),
          type: 'test',
        },
        {
          id: 'exam-far',
          title: 'Aufsatz Sprachbilder',
          subjectId: 's-de',
          date: addDays(TODAY, 10),
          type: 'klassenarbeit',
        },
      ],
      trainerTopics: [
        {
          id: 'topic-pyth',
          subjectId: 's-math',
          title: 'Satz des Pythagoras',
          status: 'unsure',
          source: 'manual',
        },
        {
          id: 'topic-poem',
          subjectId: 's-de',
          title: 'Gedichtanalyse',
          status: 'cannot',
          source: 'manual',
        },
      ],
      plans: [
        {
          id: 'plan-math',
          subjectId: 's-math',
          examId: 'exam-week',
          examDate: addDays(TODAY, 2),
          topics: ['Satz des Pythagoras'],
          entries: [
            {
              id: 'entry-today',
              date: TODAY,
              kind: 'learn',
              topic: 'Satz des Pythagoras',
              minutes: 20,
              step: 0,
            },
            {
              id: 'entry-next',
              date: addDays(TODAY, 1),
              kind: 'review',
              topic: 'Satz des Pythagoras',
              minutes: 15,
              step: 1,
            },
          ],
          skipDates: [],
          pauseDates: [],
          weakTopics: ['Satz des Pythagoras'],
        },
      ],
    },
    projects: [],
    priorities: {},
    dayClosures: {},
  };
}

test('Heute gerendert: drei Karten, Kacheln und Unteransichten halten Prüfungen, Themen, Aufgaben und Termine erreichbar', async () => {
  const savedGlobals = {
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    window: globalThis.window,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  installDomShim();
  let container = null;
  const vite = await createServer({
    configFile: path.join(root, 'app/vite.config.js'),
    mode: 'production',
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const { default: TodayPage } = await vite.ssrLoadModule('/src/TodayPage.jsx');
    const { default: WeekAhead } = await vite.ssrLoadModule('/src/WeekAhead.jsx');
    const { default: TodayOverview } = await vite.ssrLoadModule('/src/TodayOverview.jsx');
    assert.equal(typeof TodayPage, 'function');
    assert.equal(typeof WeekAhead, 'function');
    assert.equal(typeof TodayOverview, 'function');
    const state = makeState();
    const sharedState = { ...state, tasks: state.tasks.filter((task) => !task.planId) };
    const noop = () => {};
    const baseProps = {
      state,
      sharedState,
      today: TODAY,
      selectedDate: TODAY,
      showLearning: true,
      showTimetable: true,
      showClosureCard: true,
      showWeeklyLink: true,
      showTasks: true,
      showProjects: true,
      showTrainerPlan: true,
      hasCards: true,
      hasTrainer: true,
      mutate: noop,
      onSetPriority: noop,
      onToggleTask: noop,
      onDeleteTask: noop,
      onAddEvent: noop,
      onDeleteEvent: noop,
      onSaveDayClosure: noop,
      onNavigate: noop,
      onOpenPlan: noop,
      onPractice: noop,
      onOpenExam: noop,
      onSkipToday: noop,
      onPracticeReadiness: noop,
      onOpenCards: noop,
      onOpenMock: noop,
    };
    container = documentShim.createElement('div');
    render(h(TodayPage, baseProps), container);
    const text = container.textContent.replace(/\s+/g, ' ').trim();
    assert.ok(text.length > 200, 'Die Seite muss tatsächlich gerendert sein.');

    // The start page itself only holds the three essentials and the tile list.
    for (const tileLabel of [
      'Prüfungstag & Countdown',
      'Was diese Woche ansteht',
      'Prüfungsreife',
      'Tagesübersicht, Termine & Projekte',
    ]) {
      assert.ok(
        text.includes(tileLabel),
        `Kachel "${tileLabel}" muss auf der Heute-Startseite stehen.`,
      );
    }
    assert.equal(text.includes('Der nächste Eintrag steht oben.'), false);

    // The old duplicate learning/task blocks and the second recommendation list
    // must not be rendered any more.
    assert.equal(countOccurrences(text, 'Was jetzt am meisten bringt'), 0);
    assert.equal(countOccurrences(text, 'Offene Aufgaben'), 0);
    assert.equal(countOccurrences(text, 'Heutiges Lernen'), 0);

    // Week subview: every exam, topic and task from "Was steht diese Woche an"
    // is rendered there; the overview subview keeps the day agenda once.
    const collectNodes = (node, out = []) => {
      out.push(node);
      for (const child of node.childNodes || []) collectNodes(child, out);
      return out;
    };
    const weekBox = documentShim.createElement('div');
    render(h(TodayPage, { ...baseProps, initialMoreView: 'week' }), weekBox);
    const weekText = weekBox.textContent.replace(/\s+/g, ' ').trim();
    assert.ok(weekText.includes('Zurück zu Heute'), 'Unteransicht braucht einen Zurück-Weg.');
    // WeekAhead loads on demand (lazy) and is rendered directly for its content.
    const weekContentBox = documentShim.createElement('div');
    render(
      h(WeekAhead, {
        state,
        today: TODAY,
        showLearning: true,
        showTasks: true,
        recommendations: [],
        onOpenExams: noop,
        onOpenTopics: noop,
        onOpenTasks: noop,
        onOpenPlan: noop,
        onSkipToday: noop,
        onPracticeTask: noop,
        onOpenExam: noop,
        onToggleTask: noop,
        onPracticeReadiness: noop,
        onOpenCards: noop,
        onOpenMock: noop,
      }),
      weekContentBox,
    );
    const weekContentText = weekContentBox.textContent.replace(/\s+/g, ' ').trim();
    const uniqueEntries = [
      'Klausur Analysis',
      'Test Wahrscheinlichkeit',
      'Aufsatz Sprachbilder',
      'Satz des Pythagoras',
      'Gedichtanalyse',
      'Atlas Kapitel lesen',
      'Vokabeln wiederholen',
    ];
    for (const entry of uniqueEntries) {
      assert.ok(
        countOccurrences(weekContentText, entry) >= 1,
        `"${entry}" muss in der Wochen-Unteransicht stehen (gefunden: ${countOccurrences(weekContentText, entry)}).`,
      );
    }
    const weekNodes = collectNodes(weekBox);
    assert.ok(
      weekNodes.some((node) => node.attributes['data-today-sub'] === 'week'),
      'Wochen-Unteransicht braucht data-today-sub="week".',
    );
    const overviewBox = documentShim.createElement('div');
    render(
      h(TodayOverview, {
        glanceProps: { state, today: TODAY, showLearning: true, showTasks: true, showTimetable: true },
        viewProps: {
          ...baseProps,
          state: sharedState,
          showTrading: false,
          hideWeekAheadOverlaps: true,
          weekAheadSlot: null,
          afterWeekSlot: null,
        },
      }),
      overviewBox,
    );
    const overviewText = overviewBox.textContent.replace(/\s+/g, ' ').trim();
    assert.ok(overviewText.includes('Zahnarzt Termin'), 'Heutiger Termin fehlt in der Tagesübersicht.');
    assert.ok(overviewText.includes('Nächste Termine'), 'Terminbereich fehlt in der Tagesübersicht.');
    render(null, weekBox);
    render(null, weekContentBox);
    render(null, overviewBox);

    // DOM: the top area and three essentials are real elements; both secondary
    // details sections exist and are closed by default (no open attribute).
    const walk = (node, out = []) => {
      out.push(node);
      for (const child of node.childNodes || []) walk(child, out);
      return out;
    };
    const nodes = walk(container);
    assert.ok(nodes.some((node) => node.attributes['data-today-top'] !== undefined), 'Heute wichtig braucht data-today-top');
    const essentials = nodes
      .filter((node) => node.attributes['data-today-essentials'] !== undefined)
      .map((node) => node.attributes['data-today-essentials']);
    assert.deepEqual(essentials, ['exam', 'tasks', 'learning']);
    const folding = nodes.filter((node) => node.localName === 'details' && node.attributes['data-today-details'] !== undefined);
    assert.deepEqual(folding.map((node) => node.attributes['data-today-details']), ['learning', 'overview']);
    for (const details of folding) {
      assert.equal(details.attributes.open, undefined, 'Einklappbare Bereiche müssen standardmäßig zu sein');
      assert.ok(details.childNodes.some((child) => child.localName === 'summary'), 'Jeder Einklappbereich braucht eine Zusammenfassung');
    }

    // New order: the three essentials are open at the top, then the two closed
    // tile sections (learning subviews first, day overview second).
    const topIndex = text.indexOf('Heute wichtig');
    const examIndex = text.indexOf('Nächste Prüfung');
    const tasksIndex = text.indexOf('Heute fällige Aufgaben');
    const learnIndex = text.indexOf('Lernvorschlag');
    assert.ok(topIndex >= 0, 'Heute wichtig fehlt');
    assert.ok(examIndex > topIndex, 'Nächste Prüfung fehlt oben');
    assert.ok(tasksIndex > examIndex, 'Heute fällige Aufgaben fehlen oben');
    assert.ok(learnIndex > tasksIndex, 'Lernvorschlag fehlt oben');
    const learningFold = text.indexOf('Lernstand, Woche & Rückblick');
    const overviewFold = text.indexOf('Tagesübersicht, Termine & Projekte', learningFold);
    assert.ok(learningFold > learnIndex, 'Einklappbarer Lernbereich fehlt unten');
    assert.ok(overviewFold > learningFold, 'Tagesübersicht muss nach dem Lernbereich folgen');

    // Task provenance: every generated task shows subject, grade, topic and
    // the exact AI label; missing values are named honestly.
    const { default: TaskOrigin } = await vite.ssrLoadModule('/src/TaskOrigin.jsx');
    const originBox = documentShim.createElement('div');
    render(
      h(TaskOrigin, {
        subject: 'Mathematik',
        grade: '11',
        topic: 'Ableitungen',
        origin: 'ai',
      }),
      originBox,
    );
    const originText = originBox.textContent.replace(/\s+/g, ' ').trim();
    assert.equal(originText, 'Fach: Mathematik Klassenstufe: 11 Thema: Ableitungen von KI erstellt');
    assert.match(originBox.childNodes[0].attributes.class, /dc-task-origin/);
    assert.equal(originBox.childNodes[0].attributes['data-task-origin-kind'], 'ai');
    render(null, originBox);

    const storedBox = documentShim.createElement('div');
    render(h(TaskOrigin, { subject: '', grade: '', topic: '', origin: 'stored' }), storedBox);
    assert.equal(
      storedBox.textContent.replace(/\s+/g, ' ').trim(),
      'Fach: nicht angegeben Klassenstufe: nicht angegeben Thema: nicht angegeben gespeicherte Aufgabe',
    );
    render(null, storedBox);
  } finally {
    // Unmount first so queued effects are skipped, then let Preact's afterPaint
    // timer finish while the DOM shim is still installed.
    if (container) render(null, container);
    await new Promise((resolve) => setTimeout(resolve, 160));
    await vite.close();
    restoreDomShim(savedGlobals);
  }
});
