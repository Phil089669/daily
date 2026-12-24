/** Lightweight helpers to recognise study-plan tasks without loading the planner. */
export const STUDY_PLAN_TASK_SOURCE = 'study-plan';

export function isStudyPlanTask(task) {
  return Boolean(task && (task.planId || task.source === STUDY_PLAN_TASK_SOURCE));
}
