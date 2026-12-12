import { useState } from 'react'
import { useWidth } from '../../hooks/useWidth.ts'
import type { BarDatum } from './BarChart.tsx'

type Props = {
  title: string
  data: BarDatum[]
  name: string
  color: string
  min: number
  max: number
  /** Names for the ticks, e.g. 1 → "schlecht". */
  tickLabel: (value: number) => string
  ticks: number[]
  format: (value: number) => string
  height?: number
}

const axisWidth = 64
const axisHeight = 22
const pad = 10

/** One dot per day on a small ordinal scale, e.g. the mood from 1 to 5. Days without a value stay empty. */
export function DotChart({ title, data, name, color, min, max, tickLabel, ticks, format, height = 150 }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const plotWidth = Math.max(0, width - axisWidth)
  const plotHeight = height - axisHeight - pad * 2
  const band = data.length > 0 ? plotWidth / data.length : 0
  const x = (index: number) => axisWidth + band * index + band / 2
  const y = (value: number) => pad + plotHeight - ((value - min) / (max - min)) * plotHeight
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotWidth / 30))))
  const shown = active !== null ? data[active] : null

  return (
    <figure className="m-0">
      <div ref={ref} className="relative" style={{ height }} onPointerLeave={() => setActive(null)}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={title} className="block overflow-visible">
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={axisWidth} x2={width} y1={y(tick)} y2={y(tick)} stroke="var(--rule)" strokeOpacity={0.55} />
                <text x={axisWidth - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted text-[0.68rem]">
                  {tickLabel(tick)}
                </text>
              </g>
            ))}
            {data.map((datum, index) => (
              <g key={datum.key}>
                {datum.value !== null && (
                  <circle
                    cx={x(index)}
                    cy={y(datum.value)}
                    r={active === index ? 6 : 4.5}
                    fill={color}
                    stroke="var(--sheet)"
                    strokeWidth={2}
                  />
                )}
                {index % labelEvery === (data.length - 1) % labelEvery && (
                  <text x={x(index)} y={height - 6} textAnchor="middle" className="fill-muted text-[0.68rem]">
                    {datum.label}
                  </text>
                )}
                <rect
                  x={axisWidth + band * index}
                  y={0}
                  width={band}
                  height={height - axisHeight}
                  fill="transparent"
                  onPointerEnter={() => setActive(index)}
                  onPointerMove={() => setActive(index)}
                />
              </g>
            ))}
          </svg>
        )}
        {shown && active !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 z-10 w-max -translate-x-1/2 -translate-y-full rounded-xl bg-raised px-3 py-2 text-small shadow-[0_0.5rem_1.5rem_rgb(0_0_0/0.25)] ring-[0.5px] ring-rule"
            style={{ left: Math.min(Math.max(x(active), 60), Math.max(60, width - 60)) }}
          >
            <p className="font-semibold">{shown.value === null ? 'nicht bewertet' : format(shown.value)}</p>
            <p className="text-caption text-muted">{shown.longLabel}</p>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Tag</th>
            <th scope="col">{name}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((datum) => (
            <tr key={datum.key}>
              <th scope="row">{datum.longLabel}</th>
              <td>{datum.value === null ? 'nicht bewertet' : format(datum.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
