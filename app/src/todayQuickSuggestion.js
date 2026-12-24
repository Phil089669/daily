/**
 * Quick learning suggestion for the top "Lernvorschlag" card.
 *
 * Uses only the saved learning data and tasks, so the start page does not need
 * the planner, readiness report or week overview. The detailed views load
 * those modules on demand.
 */
const KIND_ORDER = { learn: 0, review: 1, final: 2 };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function quickTodaySuggestion(state, today) {
  const learning = state?.learning && typeof state.learning === 'object' ? state.learning : {};
  const subjects = Array.isArray(learning.subjects) ? learning.subjects : [];
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const taskByEntry = new Map(
    tasks
      .filter((task) => task && task.planId && task.planEntryId)
      .map((task) => [`${task.planId}|${task.planEntryId}`, task]),
  );
  const openTasks = [];
  for (const plan of Array.isArray(learning.plans) ? learning.plans : []) {
    if (!plan || !DATE_RE.test(plan.examDate || '') || plan.examDate < today) continue;
    const subject = subjects.find((entry) => entry.id === plan.subjectId) || null;
    const subjectName = subject?.name || plan.subjectName || 'Fach';
    for (const entry of Array.isArray(plan.entries) ? plan.entries : []) {
      if (!entry || entry.date !== today) continue;
      const task = taskByEntry.get(`${plan.id}|${entry.id}`) || null;
      if (task?.done === true) continue;
      openTasks.push({
        ...entry,
        planId: plan.id,
        entryId: entry.id,
        examDate: plan.examDate,
        examId: plan.examId || null,
        subjectId: plan.subjectId || '',
        subjectName,
        taskId: task?.id || null,
      });
    }
  }
  openTasks.sort(
    (a, b) =>
      a.examDate.localeCompare(b.examDate) ||
      (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) ||
      a.subjectName.localeCompare(b.subjectName, 'de') ||
      String(a.topic || '').localeCompare(String(b.topic || ''), 'de') ||
      (a.step || 0) - (b.step || 0),
  );
  const openPlanTask = openTasks[0] || null;
  if (openPlanTask) {
    const final = openPlanTask.kind === 'final' || openPlanTask.planKind === 'final';
    return {
      kind: final ? 'exam' : 'practice',
      task: {
        ...openPlanTask,
        planEntryId: openPlanTask.planEntryId || openPlanTask.entryId || '',
        minutes: openPlanTask.minutes || 20,
      },
    };
  }
  const weakTopics = (Array.isArray(learning.trainerTopics) ? learning.trainerTopics : [])
    .filter(
      (topic) =>
        topic &&
        topic.id &&
        topic.subjectId &&
        String(topic.title || '').trim() &&
        (topic.status === 'cannot' || topic.status === 'unsure'),
    )
    .sort(
      (a, b) =>
        (a.status === 'cannot' ? 0 : 1) - (b.status === 'cannot' ? 0 : 1) ||
        String(a.title || '').localeCompare(String(b.title || ''), 'de'),
    );
  const topic = weakTopics[0] || null;
  if (!topic) return null;
  const subject = subjects.find((entry) => entry.id === topic.subjectId) || null;
  return {
    kind: 'topic',
    subjectName: subject?.name || 'Fach',
    topic: String(topic.title || '').trim().slice(0, 90),
    reason: topic.status === 'cannot' ? 'kann ich nicht' : 'unsicher',
    label: 'Zum Lernen',
  };
}
