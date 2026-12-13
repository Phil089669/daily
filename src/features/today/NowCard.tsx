import { CalendarPlus } from 'lucide-react'
import { Link } from 'react-router'
import { quietButton } from '../../components/styles.ts'
import { marketLabels, marketStatus, type MarketId } from '../../domain/markets.ts'
import { durationText, exchangeDayOf, kindLabels, nowAndNext, type ColorName, type PlanItem, type Project } from '../../domain/plan.ts'
import { colorVar, instantText, itemTimes, kindColor } from '../plan/format.ts'

type Props = {
  items: PlanItem[]
  offset: number
  dayStartMinutes: number
  now: Date
  timeZone: string
  markets: MarketId[]
  hasTemplate: boolean
  projects: Map<string, Project>
}

/** "2:20" with "Std." or "45" with "Min.", for the ring. */
function shortDuration(minutes: number): { value: string; unit: string } {
  const rounded = Math.max(0, Math.round(minutes))
  if (rounded < 60) return { value: String(rounded), unit: 'Min.' }
  return { value: `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`, unit: 'Std.' }
}

function Ring({ progress, color, minutes, label }: { progress: number; color: string; minutes: number; label: string }) {
  const radius = 30
  const circumference = 2 * Math.PI * radius
  const { value, unit } = shortDuration(minutes)
  const filled = Math.min(1, Math.max(0.001, progress)) * circumference
  return (
    <div className="relative size-[4.75rem] shrink-0" role="img" aria-label={label}>
      <svg viewBox="0 0 72 72" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={radius} fill="none" strokeWidth="4" stroke="rgb(255 255 255 / 0.18)" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          stroke={color}
          className="transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div aria-hidden="true" className="absolute inset-0 grid place-content-center text-center leading-none">
        <span className="text-title font-light tabular-nums">{value}</span>
        <span className="mt-0.5 text-[0.65rem] font-medium text-white/70">{unit}</span>
      </div>
    </div>
  )
}

/** What is on right now, what comes next, and whether the markets are open. */
export function NowCard({ items, offset, dayStartMinutes, now, timeZone, markets, hasTemplate, projects }: Props) {
  const { running, next } = nowAndNext(items, offset)
  const colorOf = (item: PlanItem): ColorName => (item.projectId ? projects.get(item.projectId)?.color : undefined) ?? kindColor(item.kind)

  if (!hasTemplate && running.length === 0 && next === null && markets.length === 0) {
    return (
      <section aria-label="Tagesplan einrichten" className="card rounded-3xl p-5 lg:p-6">
        <p className="text-heading font-bold">Plane deinen Tag</p>
        <p className="mt-1 max-w-md text-small text-muted">
          Lege feste Zeiten wie Schule, Lernen und Trading in der Wochenvorlage an. Dann siehst du hier, was gerade dran ist.
        </p>
        <Link to="/planen/woche" className={`${quietButton} -ml-3 mt-2 font-semibold`}>
          <CalendarPlus size={19} />
          Wochenvorlage öffnen
        </Link>
      </section>
    )
  }

  const current = running[0]
  const color = current ? colorVar(colorOf(current)) : 'var(--accent)'
  const project = current?.projectId ? projects.get(current.projectId) : undefined
  const currentTimes = current ? itemTimes(current, dayStartMinutes) : null

  // In a gap, the ring fills from the end of the previous entry to the start of the next one.
  const gapStart = Math.max(
    0,
    ...items.filter((item) => item.source !== 'market' && !item.cancelled && item.end !== null && item.end <= offset).map((item) => item.end!),
  )
  const progress = current
    ? (offset - current.start!) / Math.max(1, current.end! - current.start!)
    : next
      ? (offset - gapStart) / Math.max(1, next.start! - gapStart)
      : 1

  const detail = current
    ? [`${currentTimes?.start}–${currentTimes?.end}`, project?.name ?? (current.source === 'block' ? kindLabels[current.kind as keyof typeof kindLabels] : null)]
        .filter(Boolean)
        .join(' · ')
    : next
      ? `bis ${itemTimes(next, dayStartMinutes)?.start}`
      : 'Für heute ist nichts mehr geplant.'

  return (
    <section
      aria-label="Jetzt und als Nächstes"
      className="card-hero relative overflow-hidden rounded-[1.75rem] p-5 lg:p-6"
    >
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-caption font-semibold tracking-wider text-white/75 uppercase">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />
            Jetzt
          </p>
          <p className="mt-1 line-clamp-2 text-[1.75rem] leading-tight font-light tracking-tight lg:text-[2.4rem] lg:leading-[2.6rem]">
            {current ? current.title : next ? 'Frei' : 'Feierabend'}
          </p>
          <p className="mt-1.5 text-small text-white/70">{detail}</p>
          {running.length > 1 && (
            <p className="mt-1 text-small text-white/70">
              Gleichzeitig: {running
                .slice(1)
                .map((item) => item.title)
                .join(', ')}
            </p>
          )}
        </div>
        {current && <Ring progress={progress} color="#fff" minutes={current.end! - offset} label={`Noch ${durationText(current.end! - offset)}`} />}
        {!current && next && (
          <Ring progress={progress} color="rgb(255 255 255 / 0.6)" minutes={next.start! - offset} label={`${durationText(next.start! - offset)} bis ${next.title}`} />
        )}
      </div>

      {next && next.start !== null && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/14 backdrop-blur-sm px-3.5 py-2.5">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorVar(colorOf(next)) }} />
          <div className="min-w-0 flex-1">
            <p className="text-caption font-semibold tracking-wide text-white/70 uppercase">Danach</p>
            <p className="truncate font-medium">{next.title}</p>
          </div>
          <div className="shrink-0 text-right leading-tight">
            <p className="font-semibold tabular-nums">{itemTimes(next, dayStartMinutes)?.start}</p>
            <p className="text-caption text-white/70">in {durationText(next.start - offset)}</p>
          </div>
        </div>
      )}

      {markets.length > 0 && <MarketChips markets={markets} now={now} timeZone={timeZone} />}
    </section>
  )
}

function MarketChips({ markets, now, timeZone }: { markets: MarketId[]; now: Date; timeZone: string }) {
  const exchangeDay = exchangeDayOf(now)
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {markets.map((market) => {
        const status = marketStatus(market, now, exchangeDay)
        const when = instantText(status.until, timeZone, now)
        const text = status.open
          ? `offen bis ${when}`
          : market === 'us'
            ? status.holiday
              ? `zu (${status.holiday}), öffnet ${when}`
              : `öffnet ${when}`
            : `zu bis ${when}`
        return (
          <li key={market} className="flex items-center gap-1.5 rounded-full bg-white/14 px-3 py-1.5 text-small">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${status.open ? 'bg-ink shadow-[0_0_0_3px_color-mix(in_srgb,var(--ink)_25%,transparent)]' : 'bg-white/40'}`}
            />
            <span className="font-medium">{marketLabels[market]}</span>
            <span className="text-white/70">{text}</span>
          </li>
        )
      })}
    </ul>
  )
}
