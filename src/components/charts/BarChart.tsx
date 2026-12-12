import { useState, type KeyboardEvent } from 'react'
import { useWidth } from '../../hooks/useWidth.ts'

export type BarDatum = {
  key: string
  /** Under the bar, e.g. "Mo" or "14." */
  label: string
  /** For the tooltip and table, e.g. "Montag, 14. Dezember". */
  longLabel: string
  value: number | null
}

type Props = {
  title: string
  data: BarDatum[]
  /** Series name, e.g. "Fokus". */
  name: string
  color: string
  format: (value: number) => string
  /** Short tick text, e.g. "2 Std.". */
  formatTick?: (value: number) => string
  /** A goal or limit, drawn as a dashed line with its name. */
  reference?: { label: string; value: number }
  /** A second series drawn as a line over the bars, e.g. the 7-day average. */
  line?: { name: string; values: (number | null)[]; color: string }
  /** Key of the bar to emphasise, e.g. today. */
  highlight?: string
  height?: number
}

const axisWidth = 44
const axisHeight = 22
const topPad = 18

/** Minute-friendly tick steps; the axis gets two steps above zero. */
const steps = [1, 2, 5, 10, 15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720]

function niceStep(max: number): number {
  return steps.find((step) => step * 2 >= max) ?? Math.ceil(max / 2 / 60) * 60
}

/** A rounded top, a square foot on the baseline. */
function barPath(x: number, y: number, width: number, height: number): string {
  const r = Math.min(4, width / 2, height)
  return `M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`
}

/**
 * Columns per day on one axis, with an optional line series and a dashed reference. Hover or arrow keys show a
 * tooltip; a hidden table carries every value for screen readers.
 */
export function BarChart({ title, data, name, color, format, formatTick = format, reference, line, highlight, height = 168 }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)

  const values = [...data.map((datum) => datum.value ?? 0), ...(line?.values.map((value) => value ?? 0) ?? []), reference?.value ?? 0]
  const step = niceStep(Math.max(1, ...values))
  const max = step * 2
  const plotWidth = Math.max(0, width - axisWidth)
  const plotHeight = height - axisHeight - topPad
  const band = data.length > 0 ? plotWidth / data.length : 0
  const barWidth = Math.min(24, Math.max(3, band * 0.62))
  const y = (value: number) => topPad + plotHeight - (value / max) * plotHeight
  const x = (index: number) => axisWidth + band * index + band / 2
  // Room for the longest label plus a gap, so "16.11." and "23.11." never touch.
  const labelSlot = Math.max(30, Math.max(0, ...data.map((datum) => datum.label.length)) * 6.2 + 12)
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotWidth / labelSlot))))

  const linePath = line
    ? line.values
        .map((value, index) => (value === null ? null : `${x(index)},${y(value)}`))
        .reduce<string[]>((parts, point, index, all) => {
          if (point === null) return parts
          parts.push(`${index === 0 || all[index - 1] === null ? 'M' : 'L'}${point}`)
          return parts
        }, [])
        .join(' ')
    : ''
  const lastLine = line ? line.values.findLastIndex((value) => value !== null) : -1

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') setActive((index) => Math.min(data.length - 1, (index ?? -1) + 1))
    else if (event.key === 'ArrowLeft') setActive((index) => Math.max(0, (index ?? data.length) - 1))
    else if (event.key === 'Escape') setActive(null)
    else return
    event.preventDefault()
  }

  const shown = active !== null ? data[active] : null
  const tooltipLeft = active !== null ? Math.min(Math.max(x(active), 70), Math.max(70, width - 70)) : 0

  return (
    <figure className="m-0">
      {line && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted" aria-hidden="true">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
            {name}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: line.color }} />
            {line.name}
          </span>
          {reference && (
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 border-t-[1.5px] border-dashed border-muted" />
              {reference.label}
            </span>
          )}
        </div>
      )}
      <div ref={ref} className="relative" style={{ height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={title}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            className="block overflow-visible outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {/* Grid and ticks: hairlines, quieter than the data. */}
            {[0, step, max].map((tick) => (
              <g key={tick}>
                <line x1={axisWidth} x2={width} y1={y(tick)} y2={y(tick)} stroke="var(--rule)" strokeOpacity={tick === 0 ? 1 : 0.55} strokeWidth={1} />
                <text x={axisWidth - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted text-[0.68rem]">
                  {formatTick(tick)}
                </text>
              </g>
            ))}

            {data.map((datum, index) => {
              const value = datum.value
              const isActive = active === index
              return (
                <g key={datum.key}>
                  {value !== null && value > 0 && (
                    <path
                      d={barPath(x(index) - barWidth / 2, y(value), barWidth, y(0) - y(value))}
                      fill={color}
                      opacity={active !== null && !isActive ? 0.45 : highlight && highlight !== datum.key && active === null ? 0.75 : 1}
                    />
                  )}
                  {index % labelEvery === (data.length - 1) % labelEvery && (
                    <text
                      x={x(index)}
                      y={height - 6}
                      textAnchor="middle"
                      className={`text-[0.68rem] ${datum.key === highlight ? 'fill-fg font-semibold' : 'fill-muted'}`}
                    >
                      {datum.label}
                    </text>
                  )}
                  {/* The whole band is the hit target, not just the painted bar. */}
                  <rect
                    x={axisWidth + band * index}
                    y={topPad}
                    width={band}
                    height={plotHeight}
                    fill="transparent"
                    onPointerEnter={() => setActive(index)}
                    onPointerMove={() => setActive(index)}
                  />
                </g>
              )
            })}

            {/* Reference line over the bars and under the data line; its name on top of everything. */}
            {reference && (
              <line
                x1={axisWidth}
                x2={width}
                y1={y(reference.value)}
                y2={y(reference.value)}
                stroke="var(--muted)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                pointerEvents="none"
              />
            )}

            {line && linePath && (
              <g pointerEvents="none">
                <path d={linePath} fill="none" stroke={line.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                {lastLine >= 0 && (
                  <circle cx={x(lastLine)} cy={y(line.values[lastLine]!)} r={4} fill={line.color} stroke="var(--sheet)" strokeWidth={2} />
                )}
              </g>
            )}

            {/* With a legend the goal is named there, so no label sits over the line's newest values. */}
            {reference && !line && (
              <g pointerEvents="none">
                <rect
                  x={width - reference.label.length * 5.4 - 10}
                  y={y(reference.value) - 17}
                  width={reference.label.length * 5.4 + 10}
                  height={14}
                  rx={4}
                  fill="var(--sheet)"
                  fillOpacity={0.92}
                />
                <text x={width - 5} y={y(reference.value) - 6.5} textAnchor="end" className="fill-muted text-[0.68rem] font-medium">
                  {reference.label}
                </text>
              </g>
            )}

            {active !== null && (
              <line x1={x(active)} x2={x(active)} y1={topPad} y2={y(0)} stroke="var(--muted)" strokeOpacity={0.5} strokeWidth={1} pointerEvents="none" />
            )}
          </svg>
        )}

        {shown && active !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 z-10 w-max max-w-[11rem] -translate-x-1/2 -translate-y-full rounded-xl bg-raised px-3 py-2 text-small shadow-[0_0.5rem_1.5rem_rgb(0_0_0/0.25)] ring-[0.5px] ring-rule"
            style={{ left: tooltipLeft }}
          >
            <p className="font-semibold">{shown.value === null ? '–' : format(shown.value)}</p>
            <p className="text-caption text-muted">{shown.longLabel}</p>
            {line && line.values[active] !== null && (
              <p className="mt-1 flex items-center gap-1.5 text-caption">
                <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: line.color }} />
                {format(line.values[active]!)} <span className="text-muted">{line.name}</span>
              </p>
            )}
          </div>
        )}
      </div>

      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Tag</th>
            <th scope="col">{name}</th>
            {line && <th scope="col">{line.name}</th>}
          </tr>
        </thead>
        <tbody>
          {data.map((datum, index) => (
            <tr key={datum.key}>
              <th scope="row">{datum.longLabel}</th>
              <td>{datum.value === null ? 'keine Angabe' : format(datum.value)}</td>
              {line && <td>{line.values[index] === null ? 'keine Angabe' : format(line.values[index]!)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {reference && <figcaption className="sr-only">{reference.label}</figcaption>}
    </figure>
  )
}
