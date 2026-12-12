import { useState } from 'react'
import { primaryButton } from '../../components/styles.ts'
import { NewPasswordForm } from './NewPasswordForm.tsx'

/** Target of the reset link. On the iPhone it opens in Safari, not in the home-screen app. */
export function SetPasswordPage({ email }: { email: string | null }) {
  const [done, setDone] = useState(false)

  return (
    <main className="min-h-dvh px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)] pb-12">
      <div className="mx-auto max-w-sm">
        <h1 className="px-1 text-display font-bold">Daily</h1>
        {done ? (
          <div className="mt-8">
            <p>Dein neues Passwort ist gespeichert.</p>
            <p className="mt-2 text-muted">Auf dem iPhone öffnest du jetzt die App vom Homescreen und meldest dich dort damit an.</p>
            <button type="button" className={`${primaryButton} mt-6 w-full`} onClick={() => window.location.reload()}>
              Hier weiter
            </button>
          </div>
        ) : (
          <div className="mt-8">
            <p className="mb-6 text-muted">Lege ein neues Passwort{email ? ` für ${email}` : ''} fest.</p>
            <NewPasswordForm email={email} onDone={() => setDone(true)} />
          </div>
        )}
      </div>
    </main>
  )
}
