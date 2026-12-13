import { BellRing, BookOpenCheck, CalendarDays, GraduationCap, ListTodo, NotebookPen, Plus, RefreshCw } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../../app/sessionContext.ts'
import { PageHeader } from '../../components/PageHeader.tsx'
import { PaneTabs } from '../../components/PaneTabs.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { StatTile } from '../../components/StatTile.tsx'
import { iconButton, primaryButton, quietButton } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { useHabitData } from '../../data/hooks.ts'
import { syncSchool } from '../../data/schoolApi.ts'
import { useSchoolData, type SchoolData } from '../../data/schoolHooks.ts'
import { addDays, formatDay, type DayKey } from '../../domain/day.ts'
import {
  daysUntil,
  eventsFrom,
  isConnected,
  isDone,
  lessonDays,
  lessonsOn,
  openTodos,
  recentNotices,
  todosBetween,
  upcomingExams,
  type SchoolItem,
  type SchoolStatus,
} from '../../domain/school.ts'
import { usePane } from '../../hooks/usePane.ts'
import { useToday } from '../../hooks/useToday.ts'
import { ExamRow, LessonRow, NoticeRow, SchoolItemDetails, SchoolTodoRow } from './SchoolRows.tsx'
import { StudyBoard } from './StudyBoard.tsx'
import { useSchoolTick } from './useSchoolTick.ts'

type LearnPane = 'overview' | 'todo' | 'exams'

const learnPanes: { value: LearnPane; label: string }[] = [
  { value: 'overview', label: 'Lernen' },
  { value: 'todo', label: 'Aufgaben' },
  { value: 'exams', label: 'Prüfungen' },
]
const learnPaneIds = learnPanes.map((pane) => pane.value)

const color = 'var(--sys-purple)'

export function LearnPage() {
  const data = useHabitData()
  const school = useSchoolData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !school) return null
  return <LearnBoard school={school} today={today} />
}

function lastSync(status: SchoolStatus): string | null {
  const times = [status.untis?.lastSyncAt, status.iserv?.lastSyncAt].filter((time): time is string => Boolean(time))
  if (times.length === 0) return null
  const newest = new Date(Math.max(...times.map((time) => Date.parse(time))))
  return newest.toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

function LearnBoard({ school, today }: { school: SchoolData; today: DayKey }) {
  const session = useSession()
  const [pane, setPane] = usePane('learn', learnPaneIds)
  const board = useRef<HTMLDivElement>(null)
  const [detail, setDetail] = useState<SchoolItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [showDone, setShowDone] = useState(false)
  const { justTicked, tick } = useSchoolTick()
  const { items, marks, status } = school

  if (!isConnected(status)) return <NotConnected today={today} />

  const todos = openTodos(items, marks, today)
  const finished = todosBetween(items, addDays(today, -14), '9999-12-31')
    .filter((item) => isDone(item, marks))
    .reverse()
  const exams = upcomingExams(items, today)
  const nextExam = exams[0]
  const schoolDays = lessonDays(items, today).slice(0, 8)
  const events = eventsFrom(items, today).slice(0, 6)
  const notices = recentNotices(items, today).slice(0, 6)
  const todayLessons = lessonsOn(items, today)
  const cancelledToday = todayLessons.filter((lesson) => lesson.status === 'cancelled').length
  const problems = [status.untis?.error, status.iserv?.error].filter(Boolean)
  const synced = lastSync(status)

  async function refresh() {
    setBusy(true)
    setSyncError(null)
    const result = await syncSchool(true)
    setBusy(false)
    if (!result.ok) setSyncError(result.error)
    else if (session.status === 'signedIn') session.sync?.request(0)
  }

  const groups: { title: string; items: SchoolItem[] }[] = [
    { title: 'Überfällig', items: todos.filter((item) => item.day < today) },
    { title: 'Heute', items: todos.filter((item) => item.day === today) },
    { title: 'Morgen', items: todos.filter((item) => item.day === addDays(today, 1)) },
    { title: 'Diese Woche', items: todos.filter((item) => item.day > addDays(today, 1) && item.day <= addDays(today, 7)) },
    { title: 'Später', items: todos.filter((item) => item.day > addDays(today, 7)) },
  ].filter((group) => group.items.length > 0)

  const shown = (of: LearnPane, order: string) => `${order} lg:order-none ${of === pane ? '' : 'max-lg:hidden'}`
  const subtitle = [
    todos.length === 0 ? 'Alles erledigt' : `${todos.length} ${todos.length === 1 ? 'Aufgabe' : 'Aufgaben'} offen`,
    nextExam ? `nächste Prüfung ${daysUntil(nextExam.day, today) === 0 ? 'heute' : `in ${daysUntil(nextExam.day, today)} ${daysUntil(nextExam.day, today) === 1 ? 'Tag' : 'Tagen'}`}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      <PageHeader
        title="Lernen"
        subtitle={subtitle}
        tabsBelow
        action={
          <div className="flex">
            <button type="button" onClick={() => void refresh()} disabled={busy} aria-label="Mit der Schule abgleichen" className={iconButton}>
              <RefreshCw size={21} strokeWidth={2.2} className={busy ? 'animate-spin' : ''} />
            </button>
            <NewExamLink />
          </div>
        }
      />

      {(syncError || problems.length > 0) && (
        <div className="fade-in card mb-4 rounded-[1.375rem] px-4 py-3 text-small" role="status">
          {syncError && <p className="text-redpen">{syncError}</p>}
          {problems.map((problem) => (
            <p key={problem} className="text-muted">
              {problem}
            </p>
          ))}
        </div>
      )}

      <PaneTabs name="learn-pane" legend="Ansicht" panes={learnPanes} value={pane} onChange={setPane} content={board} />

      <div ref={board} className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(20rem,1fr)] lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className={shown('overview', 'order-0')}>
            <StudyBoard today={today} schoolExams={exams} />
          </div>
          <Widget
            id="learn-todo"
            title="Aufgaben"
            icon={NotebookPen}
            color={color}
            className={shown('todo', 'order-4')}
            flush
            action={
              finished.length > 0 ? (
                <button type="button" onClick={() => setShowDone(!showDone)} className={`${quietButton} -mr-2 h-8 text-small`}>
                  {showDone ? 'Erledigte ausblenden' : `Erledigt (${finished.length})`}
                </button>
              ) : undefined
            }
          >
            {groups.length === 0 && <p className="px-4 pb-3 text-small text-muted">Keine offenen Hausaufgaben oder Aufgaben. Stark.</p>}
            {groups.map((group) => (
              <div key={group.title}>
                <p className={`px-4 pt-2 pb-0.5 text-caption font-semibold tracking-wide uppercase ${group.title === 'Überfällig' ? 'text-redpen' : 'text-muted'}`}>
                  {group.title}
                </p>
                <ul>
                  {group.items.map((item) => (
                    <SchoolTodoRow
                      key={item.id}
                      item={item}
                      done={false}
                      today={today}
                      justTicked={false}
                      onTick={() => void tick(item, true)}
                      onOpen={() => setDetail(item)}
                    />
                  ))}
                </ul>
              </div>
            ))}
            {showDone && (
              <div>
                <p className="px-4 pt-2 pb-0.5 text-caption font-semibold tracking-wide text-muted uppercase">Erledigt</p>
                <ul>
                  {finished.map((item) => (
                    <SchoolTodoRow
                      key={item.id}
                      item={item}
                      done
                      today={today}
                      justTicked={justTicked === item.id}
                      onTick={() => void tick(item, false)}
                      onOpen={() => setDetail(item)}
                    />
                  ))}
                </ul>
              </div>
            )}
          </Widget>

          <Widget id="learn-exams" title="Prüfungen" icon={GraduationCap} color="var(--sys-red)" className={shown('exams', 'order-5')} flush>
            {exams.length === 0 && <p className="px-4 pb-3 text-small text-muted">Keine Prüfungen eingetragen.</p>}
            <ul>
              {exams.map((item) => (
                <ExamRow key={item.id} item={item} today={today} onOpen={() => setDetail(item)} />
              ))}
            </ul>
          </Widget>

        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className={`grid grid-cols-3 gap-3 ${shown('overview', 'order-1')}`}>
            <StatTile label="Offen" value={String(todos.length)} icon={ListTodo} color={color} compact />
            <StatTile
              label="Prüfung"
              value={nextExam ? (daysUntil(nextExam.day, today) === 0 ? 'Heute' : `${daysUntil(nextExam.day, today)} T.`) : '–'}
              detail={nextExam?.title}
              icon={GraduationCap}
              color="var(--sys-red)"
              compact
            />
            <StatTile
              label="Heute"
              value={todayLessons.length === 0 ? 'frei' : `${todayLessons.length - cancelledToday} Std.`}
              detail={cancelledToday > 0 ? `${cancelledToday} entfällt` : undefined}
              tone={cancelledToday > 0 ? 'good' : 'neutral'}
              icon={BookOpenCheck}
              color="var(--sys-blue)"
              compact
            />
          </div>

          <Timetable items={items} days={schoolDays} today={today} className={shown('overview', 'order-2')} />

          {(events.length > 0 || notices.length > 0) && (
            <Widget id="learn-news" title="Neu in IServ" icon={BellRing} color="var(--sys-orange)" className={shown('overview', 'order-3')} flush>
              <ul>
                {[...events, ...notices].map((item) => (
                  <NoticeRow key={item.id} item={item} today={today} onOpen={() => setDetail(item)} />
                ))}
              </ul>
            </Widget>
          )}

          {synced && <p className={`px-1 text-caption text-muted ${shown('overview', 'order-3')}`}>Zuletzt abgeglichen {synced}</p>}
        </div>
      </div>

      <Sheet open={detail !== null} onClose={() => setDetail(null)} title={detail?.title ?? ''}>
        {detail && <SchoolItemDetails item={detail} today={today} />}
      </Sheet>
    </>
  )
}

function Timetable({ items, days, today, className }: { items: SchoolItem[]; days: DayKey[]; today: DayKey; className: string }) {
  const [chosen, setChosen] = useState<DayKey | null>(null)
  const day = chosen && days.includes(chosen) ? chosen : (days[0] ?? today)
  const lessons = lessonsOn(items, day)
  const label = (key: DayKey) =>
    key === today ? 'Heute' : key === addDays(today, 1) ? 'Morgen' : formatDay(key, { weekday: 'short', day: 'numeric', month: 'numeric' })
  return (
    <Widget id="learn-timetable" title="Stundenplan" icon={CalendarDays} color="var(--sys-blue)" className={className} flush>
      {days.length > 1 && (
        <div className="-mt-1 flex gap-1.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" role="group" aria-label="Tag wählen">
          {days.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === day}
              onClick={() => setChosen(key)}
              className={`pressable h-8 shrink-0 rounded-full px-3 text-small font-medium ${key === day ? 'btn-accent' : 'bg-fill text-fg'}`}
            >
              {label(key)}
            </button>
          ))}
        </div>
      )}
      {lessons.length === 0 ? (
        <p className="px-4 pb-3 text-small text-muted">Kein Unterricht eingetragen.</p>
      ) : (
        <ul>
          {lessons.map((lesson) => (
            <LessonRow key={lesson.id} item={lesson} />
          ))}
        </ul>
      )}
    </Widget>
  )
}

function NewExamLink() {
  return (
    <Link to="/lernen/neu" aria-label="Prüfung anlegen" className={iconButton}>
      <Plus size={23} strokeWidth={2.2} />
    </Link>
  )
}

function NotConnected({ today }: { today: DayKey }) {
  return (
    <>
      <PageHeader title="Lernen" subtitle="Lernpfade für deine Prüfungen" action={<NewExamLink />} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)] lg:items-start lg:gap-6">
        <StudyBoard today={today} schoolExams={[]} />
        <section className="card rounded-[1.375rem] p-5">
          <span aria-hidden="true" className="chip-ring grid size-10 place-items-center rounded-full bg-fill" style={{ color }}>
            <GraduationCap size={20} strokeWidth={2} />
          </span>
          <h2 className="mt-3 font-semibold">Schule verbinden</h2>
          <p className="mt-1 text-small text-muted">
            Daily holt Stundenplan, Vertretungen, Hausaufgaben und Prüfungen aus WebUntis und Aufgaben, Termine und Neuigkeiten aus IServ. Prüfungen
            bekommen dann mit einem Tipp einen Lernplan.
          </p>
          <Link to="/einstellungen#schule" className={`${primaryButton} mt-4 w-full`}>
            In den Einstellungen verbinden
          </Link>
        </section>
      </div>
    </>
  )
}
