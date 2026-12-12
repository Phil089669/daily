import { useState, type FormEvent } from 'react'
import { fieldLabel, primaryButton, textInput } from '../../components/styles.ts'
import { supabase } from '../../data/supabase.ts'
import { authErrorText, minPasswordLength } from './authErrors.ts'

/** Sets the password of the signed-in account. The hidden username tells the keychain which entry to update. */
export function NewPasswordForm({ email, onDone }: { email: string | null; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (failed) {
      setError(authErrorText(failed))
      return
    }
    onDone()
  }

  return (
    <form onSubmit={save}>
      <input type="email" name="email" autoComplete="username" value={email ?? ''} readOnly hidden />
      <label htmlFor="new-password" className={fieldLabel}>
        Neues Passwort
      </label>
      <input
        id="new-password"
        name="new-password"
        className={`${textInput} w-full`}
        type="password"
        autoComplete="new-password"
        minLength={minPasswordLength}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <p className="mt-2 text-small text-muted">Mindestens {minPasswordLength} Zeichen. Am iPhone schlägt der Schlüsselbund eins vor.</p>
      {error && <p className="mt-3 text-small">{error}</p>}
      <button type="submit" className={`${primaryButton} mt-6 w-full`} disabled={busy}>
        Passwort speichern
      </button>
    </form>
  )
}
