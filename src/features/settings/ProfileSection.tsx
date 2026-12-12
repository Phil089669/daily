import { useState } from 'react'
import { fieldLabel, sectionTitle, textInput } from '../../components/styles.ts'
import { store } from '../../data/instance.ts'
import { saveSetting, type Settings } from '../../data/settings.ts'
import { shortMinutes } from '../../domain/focus.ts'

// Half hours from 30 minutes to 8 hours.
const goalOptions = Array.from({ length: 16 }, (_, index) => (index + 1) * 30)

/** The name for the greeting and the daily goals behind the rings on "Heute". */
export function ProfileSection({ settings }: { settings: Settings }) {
  const [name, setName] = useState(settings.name)

  return (
    <section aria-labelledby="profile" className="mb-10">
      <h2 id="profile" className={sectionTitle}>
        Du und deine Ziele
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className={fieldLabel}>Name für die Begrüßung</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              if (name.trim() !== settings.name) void saveSetting(store, 'name', name.trim())
            }}
            autoComplete="given-name"
            placeholder="Optional"
            className={`${textInput} w-full`}
          />
        </label>
        <label className="block">
          <span className={fieldLabel}>Fokus pro Tag</span>
          <select
            value={settings.focusGoalMinutes}
            onChange={(event) => void saveSetting(store, 'focusGoalMinutes', Number(event.target.value))}
            className={`${textInput} w-full`}
          >
            {goalOptions.map((minutes) => (
              <option key={minutes} value={minutes}>
                {shortMinutes(minutes)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={fieldLabel}>Bildschirmzeit höchstens</span>
          <select
            value={settings.screenGoalMinutes}
            onChange={(event) => void saveSetting(store, 'screenGoalMinutes', Number(event.target.value))}
            className={`${textInput} w-full`}
          >
            {goalOptions.map((minutes) => (
              <option key={minutes} value={minutes}>
                {shortMinutes(minutes)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}
