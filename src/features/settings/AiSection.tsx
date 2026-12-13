import { useEffect, useState } from 'react'
import { Stepper } from '../../components/Stepper.tsx'
import { fieldLabel, sectionTitle, textInput } from '../../components/styles.ts'
import { store } from '../../data/instance.ts'
import { refreshUsage } from '../../data/learnApi.ts'
import { saveSetting, type Settings } from '../../data/settings.ts'
import { supabase } from '../../data/supabase.ts'
import { monthKey } from '../../../supabase/functions/_shared/learn.ts'

const dollars = (value: number) => `${value.toFixed(2).replace('.', ',')} $`

/** What the AI in Lernen costs this month, the limit, and the school year it writes for. */
export function AiSection({ settings }: { settings: Settings }) {
  const [now] = useState(() => new Date())
  const usage = settings.aiUsage.month === monthKey(now) ? settings.aiUsage : { costUsd: 0, calls: 0 }
  const limit = settings.aiMonthlyLimitUsd
  const share = limit > 0 ? Math.min(1, usage.costUsd / limit) : 1

  useEffect(() => {
    if (supabase) void refreshUsage()
  }, [])

  return (
    <section aria-labelledby="ai" className="mb-10">
      <h2 id="ai" className={sectionTitle}>
        KI beim Lernen
      </h2>
      <div className="card rounded-[1.375rem] p-4">
        <p className="text-small text-muted">Kosten diesen Monat</p>
        <p className="num-display mt-2 text-[2.4rem]">
          {dollars(usage.costUsd)}
          <span className="ml-1.5 text-small font-normal tracking-normal text-muted">von {dollars(limit)}</span>
        </p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill">
          <div className={`h-full rounded-full ${share >= 0.9 ? 'bg-redpen' : 'bg-accent'}`} style={{ width: `${Math.round(share * 100)}%` }} />
        </div>
        <p className="mt-2 text-small text-muted">
          {usage.calls} {usage.calls === 1 ? 'Anfrage' : 'Anfragen'} · Sonnet 5.5 schreibt Lernstoff, Haiku 5.5 bewertet Antworten und erklärt Fehler.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
          <div>
            <span className={fieldLabel}>Monatslimit in Dollar</span>
            <Stepper value={limit} min={1} max={100} onChange={(value) => void saveSetting(store, 'aiMonthlyLimitUsd', value)} label="Monatslimit in Dollar" />
          </div>
          <label className="block">
            <span className={fieldLabel}>Klassenstufe</span>
            <select
              value={settings.schoolYear ?? ''}
              onChange={(event) => void saveSetting(store, 'schoolYear', event.target.value ? Number(event.target.value) : null)}
              className={`${textInput} w-36`}
            >
              <option value="">Nicht gesetzt</option>
              {Array.from({ length: 9 }, (_, index) => index + 5).map((year) => (
                <option key={year} value={year}>
                  Klasse {year}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </section>
  )
}
