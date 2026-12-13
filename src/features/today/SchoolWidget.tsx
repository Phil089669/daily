import { GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '../../components/Sheet.tsx'
import { widgetAction } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import type { SchoolData } from '../../data/schoolHooks.ts'
import { addDays, clockText, type DayKey } from '../../domain/day.ts'
import { isDone, lessonsOn, todosBetween, upcomingExams, type SchoolItem } from '../../domain/school.ts'
import { ExamRow, SchoolItemDetails, SchoolTodoRow } from '../learn/SchoolRows.tsx'
import { useSchoolTick } from '../learn/useSchoolTick.ts'

/** What school wants today and tomorrow: homework to tick off, exams of the coming week and cancelled lessons. */
export function SchoolWidget({ school, today }: { school: SchoolData; today: DayKey }) {
  const { items, marks } = school
  const { justTicked, tick } = useSchoolTick()
  const [detail, setDetail] = useState<SchoolItem | null>(null)
  const todos = todosBetween(items, addDays(today, -7), addDays(today, 1)).filter((item) => item.day >= today || !isDone(item, marks))
  const exams = upcomingExams(items, today, 7)
  const cancelled = lessonsOn(items, today).filter((lesson) => lesson.status === 'cancelled')
  const empty = todos.length === 0 && exams.length === 0 && cancelled.length === 0

  return (
    <Widget
      id="today-school"
      title="Schule"
      icon={GraduationCap}
      color="var(--sys-purple)"
      flush
      action={
        <Link to="/lernen" className={widgetAction}>
          Lernen
        </Link>
      }
    >
      {empty && <p className="px-4 pb-3 text-small text-muted">Heute und morgen ist nichts fällig.</p>}
      {cancelled.length > 0 && (
        <p className="px-4 pb-2 text-small">
          <span className="font-semibold text-redpen">Entfällt: </span>
          {cancelled.map((lesson) => `${lesson.title}${lesson.startMinutes !== null ? ` (${clockText(lesson.startMinutes)})` : ''}`).join(', ')}
        </p>
      )}
      {todos.length > 0 && (
        <ul>
          {todos.map((item) => {
            const done = isDone(item, marks)
            return (
              <SchoolTodoRow
                key={item.id}
                item={item}
                done={done}
                today={today}
                justTicked={justTicked === item.id}
                onTick={() => void tick(item, !done)}
                onOpen={() => setDetail(item)}
              />
            )
          })}
        </ul>
      )}
      {exams.length > 0 && (
        <ul>
          {exams.map((item) => (
            <ExamRow key={item.id} item={item} today={today} onOpen={() => setDetail(item)} />
          ))}
        </ul>
      )}
      <Sheet open={detail !== null} onClose={() => setDetail(null)} title={detail?.title ?? ''}>
        {detail && <SchoolItemDetails item={detail} today={today} />}
      </Sheet>
    </Widget>
  )
}
