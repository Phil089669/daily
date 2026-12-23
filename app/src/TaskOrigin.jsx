/**
 * Provenance line for generated tasks in the public Dayclear app.
 * Shows subject, grade level, topic and who made the task.
 */
export function taskOriginLabel(origin) {
  if (origin === 'ai') return 'von KI erstellt';
  if (origin === 'stored') return 'gespeicherte Aufgabe';
  return 'ohne KI erstellt';
}

export function taskOriginParts({ subject = '', grade = '', topic = '', origin = 'ai' } = {}) {
  const cleanSubject = String(subject || '').replace(/\s+/g, ' ').trim() || 'nicht angegeben';
  const cleanGrade = String(grade || '').replace(/\s+/g, ' ').trim() || 'nicht angegeben';
  const cleanTopic = String(topic || '').replace(/\s+/g, ' ').trim() || 'nicht angegeben';
  return {
    subject: cleanSubject,
    grade: cleanGrade,
    topic: cleanTopic,
    label: taskOriginLabel(origin),
    origin: origin === 'ai' ? 'ai' : origin === 'stored' ? 'stored' : 'local',
  };
}

export default function TaskOrigin({ subject = '', grade = '', topic = '', origin = 'ai', compact = false }) {
  const parts = taskOriginParts({ subject, grade, topic, origin });
  return (
    <p
      className={`dc-task-origin${compact ? ' is-compact' : ''}`}
      data-task-origin
      data-task-origin-kind={parts.origin}
    >
      <span data-task-origin-subject>Fach: {parts.subject}</span>{' '}
      <span data-task-origin-grade>Klassenstufe: {parts.grade}</span>{' '}
      <span data-task-origin-topic>Thema: {parts.topic}</span>{' '}
      <span data-task-origin-label>{parts.label}</span>
    </p>
  );
}
