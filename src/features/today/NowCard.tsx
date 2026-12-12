import { Link } from 'react-router'
import { quietButton } from '../../components/styles.ts'
import type { DayKey } from '../../domain/day.ts'
import { marketLabels, marketStatus, type MarketId } from '../../domain/markets.ts'
import { durationText, exchangeDayOf, nowAndNext, type ColorName, type PlanItem, type Project } from '../../domain/plan.ts'
import { colorVar, instantText, itemTimes, kindColor, tint } from '../plan/format.ts'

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

/** What is on right now, what comes next, and whether the markets are open. */
export function NowCard({ items, offset, dayStartMinutes, now, timeZone, markets, hasTemplate, projects }: Props) {
  const { running, next } = nowAndNext(items, offset)
  const colorOf = (item: PlanItem): ColorName => (item.projectId ? projects.get(item.projectId)?.color : undefined) ?? kindColor(item.kind)

  if (!hasTemplate && running.length === 0 && next === null && markets.length === 0) {
    return (
      <section aria-label="Tagesplan einrichten" className="mb-6 rounded-2xl bg-sheet p-4">
        <p className="text-title font-semibold">Plane deinen Tag</p>
        <p className="mt-1 text-small text-muted">
          Lege feste Zeiten wie Schule, Lernen und Trading in der Wochenvorlage an. Dann siehst du hier, was gerade dran ist.
        </p>
        <Link to="/planen/woche" className={`${quietButton} -ml-3 mt-1 font-semibold`}>
          Wochenvorlage öffnen
        </Link>
      </section>
    )
  }

  return (
    <section aria-label="Jetzt und als Nächstes" className="mb-6 overflow-hidden rounded-2xl bg-sheet">
      {running.length > 0 ? (
        running.map((item) => <Running key={item.key} item={item} color={colorVar(colorOf(item))} offset={offset} dayStartMinutes={dayStartMinutes} />)
      ) : (
        <div className="px-4 pt-3.5 pb-3">
          <p className="text-caption font-semibold tracking-wide text-muted uppercase">Jetzt</p>
          <p className="mt-0.5 text-title font-semibold">{next ? 'Frei' : 'Nichts mehr geplant'}</p>
          {next && <p className="text-small text-muted">bis {itemTimes(next, dayStartMinutes)?.start}</p>}
        </div>
      )}

      {next && next.start !== null && (
        <div className="flex items-center gap-3 border-t-[0.5px] border-rule px-4 py-3">
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={tint(colorOf(next))} />
          <div className="min-w-0 flex-1">
            <p className="text-caption font-semibold tracking-wide text-muted uppercase">Als Nächstes</p>
            <p className="line-clamp-2 font-medium">{next.title}</p>
          </div>
          <p className="shrink-0 text-right text-small text-muted">
            {itemTimes(next, dayStartMinutes)?.start}
            <br />
            in {durationText(next.start - offset)}
          </p>
        </div>
      )}

      {markets.length > 0 && <MarketLine markets={markets} now={now} timeZone={timeZone} />}
    </section>
  )
}

function Running({ item, color, offset, dayStartMinutes }: { item: PlanItem; color: string; offset: number; dayStartMinutes: number }) {
  const start = item.start ?? offset
  const end = item.end ?? offset
  const progress = Math.min(1, Math.max(0, (offset - start) / Math.max(1, end - start)))
  return (
    <div className="px-4 pt-3.5 pb-4 not-first:border-t-[0.5px] not-first:border-rule">
      <p className="text-caption font-semibold tracking-wide uppercase" style={{ color }}>
        Jetzt
      </p>
      <p className="mt-0.5 text-title font-semibold">{item.title}</p>
      <p className="text-small text-muted">
        bis {itemTimes(item, dayStartMinutes)?.end} · noch {durationText(end - offset)}
      </p>
      <div
        role="progressbar"
        aria-label={`${item.title} zu ${Math.round(progress * 100)} % vorbei`}
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill"
      >
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${progress * 100}%`, backgroundColor: color }} />
      </div>
    </div>
  )
}

function MarketLine({ markets, now, timeZone }: { markets: MarketId[]; now: Date; timeZone: string }) {
  const exchangeDay: DayKey = exchangeDayOf(now)
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t-[0.5px] border-rule px-4 py-2.5 text-small">
      {markets.map((market) => {
        const status = marketStatus(market, now, exchangeDay)
        const when = instantText(status.until, timeZone, now)
        const text =
          market === 'us'
            ? status.open
              ? `offen bis ${when}`
              : status.holiday
                ? `zu (${status.holiday}), öffnet ${when}`
                : `öffnet ${when}`
            : status.open
              ? `offen bis ${when}`
              : `zu bis ${when}`
        return (
          <li key={market} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2 rounded-full ${status.open ? 'bg-ink' : 'bg-muted/60'}`} />
            <span className="font-medium">{marketLabels[market]}</span>
            <span className="text-muted">{text}</span>
          </li>
        )
      })}
    </ul>
  )
}
