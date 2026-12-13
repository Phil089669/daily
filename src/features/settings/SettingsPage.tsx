import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { reloadWithUpdate, useUpdateReady } from '../../app/pwa'
import { useSession } from '../../app/sessionContext.ts'
import { applyTheme, readTheme, type ThemeChoice } from '../../app/theme'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { groupedList, groupedRow, primaryButton, rowSeparator, sectionTitle, textInput } from '../../components/styles.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { saveSetting } from '../../data/settings.ts'
import { AccountSection } from './AccountSection.tsx'
import { AiSection } from './AiSection.tsx'
import { BackupSection } from './BackupSection.tsx'
import { ProfileSection } from './ProfileSection.tsx'
import { SchoolSection } from './SchoolSection.tsx'

const buildTime = new Date(__APP_BUILD__).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })

// 00:00 to 06:00 in half hours.
const dayStartOptions = Array.from({ length: 13 }, (_, index) => index * 30)

function clockTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function SettingsPage() {
  const data = useHabitData()
  const session = useSession()
  const [theme, setTheme] = useState(readTheme)
  const updateReady = useUpdateReady()
  const { hash } = useLocation()
  const loaded = data !== undefined

  // Links like "/einstellungen#schule" open the page at that section.
  useEffect(() => {
    if (loaded && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [loaded, hash])

  function chooseTheme(choice: ThemeChoice) {
    applyTheme(choice)
    setTheme(choice)
  }

  return (
    <>
      <PageHeader title="Einstellungen" showSettingsLink={false} />

      {session.status === 'signedIn' && session.sync && <AccountSection email={session.email} sync={session.sync} />}

      {data && <SchoolSection status={data.settings.schoolStatus} />}

      {data && <AiSection settings={data.settings} />}

      {data && <ProfileSection settings={data.settings} />}

      {data && (
        <section aria-labelledby="day" className="mb-10">
          <h2 id="day" className={sectionTitle}>
            Tageswechsel
          </h2>
          <p className="mb-3 px-1 text-small text-muted">Bis zu dieser Uhrzeit zählt alles noch zum Vortag.</p>
          <select
            aria-label="Tageswechsel"
            className={`${textInput} w-32`}
            value={data.settings.dayStartMinutes}
            onChange={(event) => void saveSetting(store, 'dayStartMinutes', Number(event.target.value))}
          >
            {dayStartOptions.map((minutes) => (
              <option key={minutes} value={minutes}>
                {clockTime(minutes)}
              </option>
            ))}
          </select>
        </section>
      )}

      <section aria-labelledby="habits" className="mb-10">
        <h2 id="habits" className={sectionTitle}>
          Planen
        </h2>
        <ul className={groupedList}>
          {[
            { to: '/planen', label: 'Tagesplan, Termine und Projekte' },
            { to: '/gewohnheiten', label: 'Gewohnheiten bearbeiten' },
            { to: '/kategorien', label: 'Kategorien bearbeiten' },
          ].map((link) => (
            <li key={link.to} className={groupedRow}>
              <Link to={link.to} className={`${rowSeparator} justify-between`}>
                {link.label}
                <ChevronRight size={18} strokeWidth={2.4} className="text-muted/70" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {data && <BackupSection settings={data.settings} />}

      <section aria-labelledby="appearance" className="mb-10">
        <h2 id="appearance" className={sectionTitle}>
          Darstellung
        </h2>
        <Segmented
          name="theme"
          legend="Farbschema"
          value={theme}
          onChange={chooseTheme}
          options={[
            { value: 'dark', label: 'Dunkel' },
            { value: 'light', label: 'Hell' },
            { value: 'system', label: 'Wie System' },
          ]}
        />
      </section>

      <section aria-labelledby="app">
        <h2 id="app" className={sectionTitle}>
          App
        </h2>
        <p className="px-1 text-small text-muted">Version vom {buildTime}</p>
        {updateReady && (
          <div className="mt-4 flex items-center justify-between gap-4">
            <p className="text-small">Eine neue Version ist bereit. Sie wird beim nächsten Start geladen.</p>
            <button type="button" onClick={reloadWithUpdate} className={`${primaryButton} shrink-0`}>
              Jetzt laden
            </button>
          </div>
        )}
      </section>
    </>
  )
}
