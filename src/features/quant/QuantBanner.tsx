import { ChevronRight, Sigma } from 'lucide-react'
import { Link } from 'react-router'
import { useQuantData } from '../../data/quantData.ts'

const bg = `${import.meta.env.BASE_URL}quant/bg-portrait.webp`

/** Entry to the Quant Lab on the Lernen page: a slice of the painting behind glass. */
export function QuantBanner() {
  const data = useQuantData()
  const solved = data?.stats.solved.size ?? 0
  const total = data?.index.tracks.reduce((s, t) => s + t.module.reduce((n, m) => n + m.uebungen.length, 0), 0) ?? 0
  return (
    <Link
      to="/quant"
      className="pressable relative block overflow-hidden rounded-[1.75rem] border border-[rgb(255_214_170/0.16)] p-5 text-[#f6eee6]"
      style={{ backgroundImage: `linear-gradient(100deg, rgb(12 9 7 / 0.92) 30%, rgb(12 9 7 / 0.45)), url('${bg}')`, backgroundSize: 'cover', backgroundPosition: 'center 35%' }}
    >
      <p className="font-mono text-[0.6875rem] tracking-[0.08em] text-[#ffc58a] uppercase">Quant Lab · Jane Street / Citadel</p>
      <div className="mt-1 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-[rgb(255_159_74/0.5)] text-[#ff9f4a]">
          <Sigma size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[1.15rem] font-semibold tracking-tight">Programmieren, Algorithmen, Mathe</p>
          <p className="font-mono text-[0.8125rem] text-[#b6a796] tabular-nums">
            {data ? `${solved}/${total} gelöst · ${data.stats.streak} Tage Streak · ${data.stats.due.length} fällig` : 'Python läuft direkt im Browser'}
          </p>
        </div>
        <ChevronRight size={18} className="text-[#ffc58a]" />
      </div>
    </Link>
  )
}
