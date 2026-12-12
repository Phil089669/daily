import { useState, type FormEvent } from 'react'
import { fieldLabel, primaryButton, quietButton, textInput } from '../../components/styles.ts'
import { appUrl, supabase } from '../../data/supabase.ts'
import { authErrorText, minPasswordLength } from './authErrors.ts'

const emailKey = 'daily.email'

function rememberedEmail(): string {
  try {
    return localStorage.getItem(emailKey) ?? ''
  } catch {
    return ''
  }
}

function rememberEmail(email: string) {
  try {
    localStorage.setItem(emailKey, email)
  } catch {
    // Remembering the address is only a convenience.
  }
}

type Mode = 'signIn' | 'signUp' | 'reset'

const intro: Record<Mode, string> = {
  signIn: 'Melde dich mit E-Mail-Adresse und Passwort an.',
  signUp: 'Lege dein Konto an. Danach wird die Registrierung abgeschaltet.',
  reset: 'Du bekommst einen Link per Mail. Er öffnet sich im Browser; dort legst du ein neues Passwort fest.',
}

const submitLabel: Record<Mode, string> = { signIn: 'Anmelden', signUp: 'Konto anlegen', reset: 'Link senden' }

/**
 * Email and password, so the whole sign-in happens inside the home-screen app.
 * The autocomplete values let the iPhone keychain suggest, fill and save the password.
 */
export function LoginPage({ notice }: { notice?: string }) {
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState(rememberedEmail)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(notice ?? null)

  function switchTo(next: Mode) {
    setMode(next)
    setPassword('')
    setMessage(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const address = email.trim()
    setBusy(true)
    setMessage(null)
    // On success the session provider swaps this page for the app.
    let error
    let next: string | null = null
    if (mode === 'signIn') {
      ;({ error } = await supabase.auth.signInWithPassword({ email: address, password }))
    } else if (mode === 'signUp') {
      const result = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: appUrl } })
      error = result.error
      if (!result.data.session) next = 'Bestätige deine Adresse über den Link in der Mail. Danach meldest du dich hier an.'
    } else {
      ;({ error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: appUrl }))
      next = `Wir haben dir einen Link an ${address} geschickt. Danach meldest du dich hier mit dem neuen Passwort an.`
    }
    setBusy(false)
    if (error) {
      setMessage(authErrorText(error))
      return
    }
    rememberEmail(address)
    if (next) {
      setMode('signIn')
      setMessage(next)
    }
  }

  return (
    <main className="grid-paper min-h-dvh px-6 pt-[calc(env(safe-area-inset-top)+4rem)] pb-12">
      <div className="max-w-sm">
        <h1 className="text-display font-bold tracking-tight">Daily</h1>
        <form onSubmit={submit} className="mt-8">
          <p className="mb-6 text-muted">{intro[mode]}</p>
          <label htmlFor="email" className={fieldLabel}>
            E-Mail-Adresse
          </label>
          <input
            id="email"
            name="email"
            className={`${textInput} w-full`}
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          {mode !== 'reset' && (
            <>
              <label htmlFor="password" className={`${fieldLabel} mt-5`}>
                Passwort
              </label>
              <input
                id="password"
                name="password"
                className={`${textInput} w-full`}
                type="password"
                autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
                minLength={mode === 'signUp' ? minPasswordLength : undefined}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              {mode === 'signUp' && <p className="mt-2 text-small text-muted">Mindestens {minPasswordLength} Zeichen.</p>}
            </>
          )}
          {message && (
            <p className="mt-3 text-small" aria-live="polite">
              {message}
            </p>
          )}
          <button type="submit" className={`${primaryButton} mt-6 w-full`} disabled={busy}>
            {submitLabel[mode]}
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-x-2">
          {mode === 'signIn' ? (
            <>
              <button type="button" className={quietButton} onClick={() => switchTo('reset')}>
                Passwort vergessen?
              </button>
              <button type="button" className={quietButton} onClick={() => switchTo('signUp')}>
                Konto anlegen
              </button>
            </>
          ) : (
            <button type="button" className={quietButton} onClick={() => switchTo('signIn')}>
              Zurück zur Anmeldung
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
