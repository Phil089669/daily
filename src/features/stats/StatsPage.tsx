import { CheckCircle2, ChevronRight, ListChecks, MoonStar, Smartphone, Timer } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router'
import { BarChart } from '../../components/charts/BarChart.tsx'
import { DotChart } from '../../components/charts/DotChart.tsx'
import { Heatmap, HeatmapLegend } from '../../components/Heatmap.tsx'
import { PageHeader } from '../../components/PageHeader.tsx'
import { PaneTabs } from '../../components/PaneTabs.tsx'
import { StatTile } from '../../components/StatTile.tsx'
import { groupedRow, rowSeparator } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { useDayData } from '../../data/dayHooks.ts'
import { useHabitData } from '../../data/hooks.ts'
import { usePlanData } from '../../data/planHooks.ts'
import { addDays, formatDay, logicalDay, startOfWeek } from '../../domain/day.ts'
import { average, dailyValues, moodLabels, rollingAverage } from '../../domain/dayEntry.ts'
import { minutesByDay, shortMinutes } from '../../domain/focus.ts'
import { addRates, habitRate, overallHeatmap } from '../../domain/stats.ts'
import { streak } from '../../domain/streaks.ts'
import { useNow } from '../../hooks/useNow.ts'
import { usePane } from '../../hooks/usePane.ts'
import { useToday } from '../../hooks/useToday.ts'
import { describeStreak } from '../habits/describe.ts'
import { heatmapStart, percent, periods } from './periods.ts'
import { RateGrid } from './RateGrid.tsx'
import { dayDatum, lastDays, minuteTick } from './series.ts'

const range = 30

type StatsPane = 'week' | 'month' | 'habits'

const statsPanes: { value: StatsPane; label: string }[] = [
  { value: 'week', label: 'Woche' },
  { value: 'month', label: '30 Tage' },
  { value: 'habits', label: 'Gewohnheiten' },
]
const statsPaneIds = statsPanes.map((candidate) => candidate.value)

export function StatsPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const days = useDayData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const now = useNow()
  const [pane, setPane] = usePane('stats', statsPaneIds)
  const board = useRef<HTMLDivElement>(null)
  if (!data || !plan || !days) return null
  const { allHabits, states } = data
  const { focusGoalMinutes, screenGoalMinutes, dayStartMinutes, timeZone } = data.settings

  const [thisWeek, lastWeek, thisMonth] = periods(today)
  const rates = periods(today).map(({ label, from, to }) => ({
    label,
    rate: addRates(allHabits.map((habit) => habitRate(habit, states, from, to, today))),
  }))
  const habitWeek = rates[0].rate
  const habitLastWeek = rates[1].rate

  const span = lastDays(today, range)
  const focus = minutesByDay(days.sessions, now)
  const sumFocus = (from: string, to: string) => [...focus].filter(([day]) => day >= from && day <= to).reduce((sum, [, minutes]) => sum + minutes, 0)
  const focusWeek = sumFocus(thisWeek.from, today)
  // The same stretch of last week, so a Monday is not compared with a whole week.
  const focusLastWeek = sumFocus(lastWeek.from, addDays(today, -7))
  const focusDelta = focusWeek - focusLastWeek

  const screen = dailyValues(days.entries, span[0], today, (entry) => entry.screenMinutes)
  const screenAverages = rollingAverage(
    dailyValues(days.entries, addDays(span[0], -6), today, (entry) => entry.screenMinutes).map((point) => point.value),
  ).slice(6)
  const screenWeek = average(screen.slice(-7).map((point) => point.value))
  const mood = dailyValues(days.entries, span[0], today, (entry) => entry.mood)
  const moodWeek = average(mood.slice(-7).map((point) => point.value))

  // Tasks ticked off per week, for the last eight weeks.
  const doneDays = plan.tasks.filter((task) => task.done && task.doneAt).map((task) => logicalDay(new Date(task.doneAt!), dayStartMinutes, timeZone))
  const weeks = Array.from({ length: 8 }, (_, index) => addDays(startOfWeek(today), (index - 7) * 7))
  const perWeek = weeks.map((monday) => doneDays.filter((day) => day >= monday && day <= addDays(monday, 6)).length)
  const tasksThisWeek = perWeek[7]
  const tasksTotal = perWeek.reduce((sum, count) => sum + count, 0)
  const tasksLastWeekSoFar = doneDays.filter((day) => day >= weeks[6] && day <= addDays(today, -7)).length

  // Narrow screens show one tab at a time; wide screens show everything.
  const shown = (of: StatsPane) => (of === pane ? '' : 'max-lg:hidden')

  return (
    <>
      <PageHeader title="Statistik" subtitle="Wie deine Tage laufen, Woche für Woche." tabsBelow />

      <PaneTabs name="stats-pane" legend="Ansicht" panes={statsPanes} value={pane} onChange={setPane} content={board} />

      <div ref={board}>
        <div className={`mb-4 grid grid-cols-2 gap-3 lg:mb-6 lg:grid-cols-4 lg:gap-4 ${shown('week')}`}>
          <StatTile
            label="Gewohnheiten"
            value={percent(habitWeek)}
            detail={habitLastWeek.due === 0 ? 'diese Woche' : `Vorwoche ${percent(habitLastWeek)}`}
            icon={CheckCircle2}
            color="var(--chart-habits)"
          />
          <StatTile
            label="Fokus"
            value={shortMinutes(focusWeek)}
            detail={focusWeek === 0 && focusLastWeek === 0 ? 'diese Woche' : `${focusDelta >= 0 ? '+' : '−'}${shortMinutes(Math.abs(focusDelta))} zur Vorwoche`}
            tone={focusDelta > 0 ? 'good' : focusDelta < 0 ? 'bad' : 'neutral'}
            icon={Timer}
            color="var(--chart-focus)"
          />
          <StatTile
            label="Aufgaben"
            value={String(tasksThisWeek)}
            detail={`erledigt · Vorwoche bis hier ${tasksLastWeekSoFar}`}
            icon={ListChecks}
            color="var(--sys-blue)"
          />
          <StatTile
            label="Bildschirm"
            value={screenWeek === null ? '–' : shortMinutes(screenWeek)}
            detail={screenWeek === null ? 'noch keine Einträge' : `Ø 7 Tage · Ziel ${shortMinutes(screenGoalMinutes)}`}
            tone={screenWeek === null ? 'neutral' : screenWeek <= screenGoalMinutes ? 'good' : 'bad'}
            icon={Smartphone}
            color="var(--chart-screen)"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Widget id="stats-focus" title="Fokus · 30 Tage" icon={Timer} color="var(--chart-focus)" className={shown('month')}>
            <BarChart
              title="Fokuszeit pro Tag, letzte 30 Tage"
              data={span.map((day) => dayDatum(day, focus.get(day) ?? 0, 'date'))}
              name="Fokus"
              color="var(--chart-focus)"
              format={shortMinutes}
              formatTick={minuteTick}
              reference={{ label: `Ziel ${shortMinutes(focusGoalMinutes)}`, value: focusGoalMinutes }}
              highlight={today}
            />
          </Widget>

          <Widget id="stats-screen" title="Bildschirmzeit · 30 Tage" icon={Smartphone} color="var(--chart-screen)" className={shown('month')}>
            <BarChart
              title="Bildschirmzeit pro Tag, letzte 30 Tage"
              data={screen.map((point) => dayDatum(point.day, point.value, 'date'))}
              name="Bildschirmzeit"
              color="var(--chart-screen)"
              format={shortMinutes}
              formatTick={minuteTick}
              reference={{ label: `Ziel ${shortMinutes(screenGoalMinutes)}`, value: screenGoalMinutes }}
              line={{ name: 'Ø 7 Tage', values: screenAverages, color: 'var(--fg)' }}
            />
          </Widget>

          <Widget id="stats-mood" title="Stimmung · 30 Tage" icon={MoonStar} color="var(--chart-mood)" className={shown('month')}>
            <p className="-mt-1 mb-2 text-small text-muted">
              {moodWeek === null ? 'Bewerte deinen Tag im Tagesrückblick auf „Heute“.' : `Ø 7 Tage: ${moodLabels[Math.round(moodWeek) - 1]}`}
            </p>
            <DotChart
              title="Stimmung pro Tag, letzte 30 Tage"
              data={mood.map((point) => dayDatum(point.day, point.value, 'date'))}
              name="Stimmung"
              color="var(--chart-mood)"
              min={1}
              max={5}
              ticks={[1, 3, 5]}
              tickLabel={(value) => moodLabels[value - 1]}
              format={(value) => moodLabels[value - 1]}
            />
          </Widget>

          <Widget id="stats-tasks" title="Aufgaben · 8 Wochen" icon={ListChecks} color="var(--sys-blue)" className={shown('week')}>
            <p className="-mt-1 mb-2 text-small text-muted">
              {tasksTotal === 0
                ? 'Hake Aufgaben ab, dann zählt hier jede Woche mit.'
                : `${tasksTotal} erledigt · Ø ${(tasksTotal / perWeek.length).toLocaleString('de-DE', { maximumFractionDigits: 1 })} pro Woche`}
            </p>
            <BarChart
              title="Erledigte Aufgaben pro Woche, letzte 8 Wochen"
              data={weeks.map((monday, index) => ({
                key: monday,
                label: formatDay(monday, { day: 'numeric', month: 'numeric' }),
                longLabel: `Woche ab ${formatDay(monday, { day: 'numeric', month: 'long' })}`,
                value: perWeek[index],
              }))}
              name="Erledigt"
              color="var(--sys-blue)"
              format={(value) => `${value} erledigt`}
              formatTick={(value) => String(value)}
              highlight={weeks[7]}
            />
          </Widget>

          <Widget id="stats-habits" title="Gewohnheiten" icon={CheckCircle2} color="var(--chart-habits)" className={`lg:col-span-2 ${shown('habits')}`}>
            {allHabits.length === 0 ? (
              <p className="text-small text-muted">Sobald du Gewohnheiten abhakst, siehst du hier Quoten, Streaks und die Heatmap.</p>
            ) : (
              <>
                <RateGrid rates={rates} />
                <div className="mt-3 overflow-x-auto rounded-xl bg-fill/40 p-4">
                  <Heatmap cells={overallHeatmap(allHabits, states, heatmapStart(today), today)} label="Heatmap aller Gewohnheiten der letzten zwölf Monate" />
                  <HeatmapLegend />
                </div>
              </>
            )}
          </Widget>

          {allHabits.length > 0 && (
            <Widget id="stats-single" title="Einzeln" icon={CheckCircle2} color="var(--sys-gray)" flush className={`lg:col-span-2 ${shown('habits')}`}>
              <ul className="lg:grid lg:grid-cols-2">
                {allHabits.map((habit) => {
                  const current = habit.schedules[habit.schedules.length - 1]
                  const streakText = describeStreak(streak(habit, states, today), current.frequency)
                  const monthRate = percent(habitRate(habit, states, thisMonth.from, thisMonth.to, today))
                  return (
                    <li key={habit.id} className={groupedRow}>
                      <Link to={`/statistik/${habit.id}`} className={rowSeparator}>
                        <span className="min-w-0 flex-1">
                          <span className="block">{habit.name}</span>
                          <span className="block text-small text-muted">
                            {[habit.archived ? 'archiviert' : null, streakText, `Monat ${monthRate}`].filter(Boolean).join(', ')}
                          </span>
                        </span>
                        <ChevronRight size={18} strokeWidth={2.4} className="shrink-0 text-muted/70" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </Widget>
          )}
        </div>
      </div>
    </>
  )
}
