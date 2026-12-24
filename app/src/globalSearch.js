import { TOPIC_PACKAGES } from '../../src/lib/topicPackages.js';

/**
 * Small, pure search over the three content types the public app keeps
 * locally: tasks, flashcards and the offline topic packages. It never touches
 * the network and only returns items from modules that are active.
 */
export function normalizeSearchText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesQuery(text, tokens) {
  if (!tokens.length) return false;
  const haystack = normalizeSearchText(text);
  return tokens.every((token) => haystack.includes(token));
}

function taskDueRank(task) {
  if (task.done) return 1;
  return 0;
}

/**
 * Searches tasks, flashcards and topic packages.
 * `modules` is the current module list; pass it to hide results from areas
 * that are switched off. Omitting it searches all three areas.
 */
export function searchDayclear(state, query, { modules, limit = 4 } = {}) {
  const rawQuery = String(query ?? '').replace(/\s+/g, ' ').trim();
  const tokens = normalizeSearchText(rawQuery).split(' ').filter(Boolean);
  const safeLimit = Math.max(1, Math.round(Number(limit) || 4));
  const hasModule = (id) => !Array.isArray(modules) || modules.includes(id);
  const result = {
    query: rawQuery,
    active: tokens.length > 0 && rawQuery.length >= 2,
    tasks: [],
    cards: [],
    packages: [],
    totals: { tasks: 0, cards: 0, packages: 0, all: 0 },
  };
  if (!result.active) return result;

  if (hasModule('tasks')) {
    const tasks = (Array.isArray(state?.tasks) ? state.tasks : [])
      .filter(
        (task) =>
          task &&
          (matchesQuery(task.title, tokens) || matchesQuery(task.subject, tokens)),
      )
      .slice()
      .sort(
        (a, b) =>
          taskDueRank(a) - taskDueRank(b) ||
          String(a.dueDate || '').localeCompare(String(b.dueDate || '')) ||
          String(a.title || '').localeCompare(String(b.title || ''), 'de'),
      );
    result.totals.tasks = tasks.length;
    result.tasks = tasks.slice(0, safeLimit).map((task) => ({
      id: task.id,
      title: String(task.title || '').trim(),
      subject: String(task.subject || '').trim(),
      dueDate: String(task.dueDate || ''),
      priority: ['high', 'medium', 'normal'].includes(task.priority) ? task.priority : 'normal',
      done: task.done === true,
    }));
  }

  if (hasModule('cards')) {
    const learning = state?.learning && typeof state.learning === 'object' ? state.learning : {};
    const subjects = Array.isArray(learning.subjects) ? learning.subjects : [];
    const subjectNames = new Map(subjects.map((subject) => [subject?.id, subject?.name || '']));
    const cards = (Array.isArray(learning.cards) ? learning.cards : []).filter((card) => {
      if (!card) return false;
      const subjectName = subjectNames.get(card.subjectId) || '';
      return (
        matchesQuery(card.front, tokens) ||
        matchesQuery(card.back, tokens) ||
        matchesQuery(subjectName, tokens)
      );
    });
    result.totals.cards = cards.length;
    result.cards = cards.slice(0, safeLimit).map((card) => ({
      id: card.id,
      front: String(card.front || '').trim(),
      back: String(card.back || '').trim(),
      subjectName: String(subjectNames.get(card.subjectId) || '').trim(),
    }));
  }

  if (hasModule('topics')) {
    const entries = [];
    for (const pkg of TOPIC_PACKAGES) {
      const subjectText = [pkg.subject, ...(Array.isArray(pkg.aliases) ? pkg.aliases : [])].join(' ');
      if (matchesQuery(subjectText, tokens)) {
        entries.push({
          id: `package-${pkg.id}`,
          packageId: pkg.id,
          kind: 'package',
          subject: pkg.subject,
          title: pkg.subject,
          description: `${pkg.topics.length} Themen für die Klassen 9 und 10.`,
        });
      }
      if (!Array.isArray(pkg.topics)) continue;
      for (const topic of pkg.topics) {
        if (!topic) continue;
        if (matchesQuery(topic.title, tokens) || matchesQuery(topic.description, tokens)) {
          entries.push({
            id: `${pkg.id}-${topic.id}`,
            packageId: pkg.id,
            kind: 'topic',
            subject: pkg.subject,
            title: String(topic.title || '').trim(),
            description: String(topic.description || '').trim(),
          });
        }
      }
    }
    result.totals.packages = entries.length;
    result.packages = entries.slice(0, safeLimit);
  }

  result.totals.all = result.totals.tasks + result.totals.cards + result.totals.packages;
  return result;
}
