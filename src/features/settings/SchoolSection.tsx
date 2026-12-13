import { useState, type FormEvent } from 'react'
import { useSession } from '../../app/sessionContext.ts'
import { Sheet } from '../../components/Sheet.tsx'
import { dangerButton, fieldLabel, primaryButton, quietButton, secondaryButton, sectionTitle, textInput } from '../../components/styles.ts'
import { connectSchool, disconnectSchool, syncSchool, type ConnectInput, type SchoolResult } from '../../data/schoolApi.ts'
import { supabase } from '../../data/supabase.ts'
import { isConnected, sourceName, type SchoolAccountStatus, type SchoolSource, type SchoolStatus } from '../../domain/school.ts'

function when(time: string | null): string {
  if (!time) return 'noch nie'
  return new Date(time).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const hints: Record<SchoolSource, string> = {
  untis: 'Stundenplan mit Entfall und Vertretung, Hausaufgaben und Prüfungen.',
  iserv: 'Aufgaben, Termine und Benachrichtigungen.',
}

/** WebUntis and IServ logins. The password goes to the school edge function and is stored there encrypted. */
export function SchoolSection({ status }: { status: SchoolStatus }) {
  const session = useSession()
  const [editing, setEditing] = useState<SchoolSource | null>(null)
  const [removing, setRemoving] = useState<SchoolSource | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  function afterChange(result: SchoolResult, success: string) {
    setMessage(result.ok ? success : result.error)
    if (result.ok && session.status === 'signedIn') session.sync?.request(0)
  }

  async function syncNow() {
    setBusy(true)
    afterChange(await syncSchool(true), 'Abgeglichen.')
    setBusy(false)
  }

  async function disconnect(kind: SchoolSource) {
    setBusy(true)
    afterChange(await disconnectSchool(kind), `${sourceName[kind]} ist getrennt. Die Zugangsdaten sind gelöscht.`)
    setBusy(false)
    setRemoving(null)
  }

  return (
    <section id="schule" aria-labelledby="school" className="mb-10 scroll-mt-20">
      <h2 id="school" className={sectionTitle}>
        Schule
      </h2>
      <p className="mb-3 px-1 text-small text-muted">
        Daily gleicht beim Öffnen ab, höchstens alle 30 Minuten. Dein Passwort liegt verschlüsselt auf dem Server, nicht auf diesem Gerät.
      </p>
      {!supabase && <p className="mb-3 px-1 text-small text-redpen">Ohne Supabase (lokaler Modus) gibt es keinen Abgleich.</p>}

      <div className="flex flex-col gap-3">
        {(['untis', 'iserv'] as const).map((kind) => (
          <AccountCard
            key={kind}
            kind={kind}
            account={status[kind]}
            busy={busy}
            onEdit={() => {
              setMessage(null)
              setEditing(kind)
            }}
            onRemove={() => setRemoving(kind)}
          />
        ))}
      </div>

      {message && (
        <p className="mt-3 px-1 text-small" aria-live="polite">
          {message}
        </p>
      )}
      {isConnected(status) && (
        <button type="button" className={`${secondaryButton} mt-4`} disabled={busy} onClick={() => void syncNow()}>
          {busy ? 'Gleiche ab …' : 'Jetzt abgleichen'}
        </button>
      )}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing ? `${sourceName[editing]} verbinden` : ''}>
        {editing && (
          <ConnectForm
            key={editing}
            kind={editing}
            account={status[editing]}
            onDone={(result) => {
              afterChange(result, `${sourceName[editing]} ist verbunden.`)
              if (result.ok) setEditing(null)
            }}
          />
        )}
      </Sheet>

      <Sheet open={removing !== null} onClose={() => setRemoving(null)} title={removing ? `${sourceName[removing]} trennen?` : ''}>
        <p className="text-muted">Die Zugangsdaten werden gelöscht und die abgerufenen Einträge verschwinden aus Daily.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className={dangerButton} disabled={busy} onClick={() => removing && void disconnect(removing)}>
            Trennen
          </button>
          <button type="button" className={secondaryButton} onClick={() => setRemoving(null)}>
            Abbrechen
          </button>
        </div>
      </Sheet>
    </section>
  )
}

type CardProps = { kind: SchoolSource; account: SchoolAccountStatus | null; busy: boolean; onEdit: () => void; onRemove: () => void }

function AccountCard({ kind, account, busy, onEdit, onRemove }: CardProps) {
  return (
    <div className="card rounded-[1.375rem] px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{sourceName[kind]}</p>
          {account ? (
            <>
              <p className="truncate text-small text-muted">
                {account.username} · {account.school ? `${account.school} auf ` : ''}
                {account.server}
              </p>
              <p className="text-small text-muted">Zuletzt abgeglichen: {when(account.lastSyncAt)}</p>
              {account.error && <p className="mt-1 text-small text-redpen">{account.error}</p>}
            </>
          ) : (
            <p className="text-small text-muted">{hints[kind]}</p>
          )}
        </div>
        <span
          aria-hidden="true"
          className={`mt-1.5 size-2.5 shrink-0 rounded-full ${account ? (account.error ? 'bg-[var(--sys-orange)]' : 'bg-[var(--sys-green)]') : 'bg-fill'}`}
        />
      </div>
      <div className="-mb-1 mt-2 flex flex-wrap gap-1">
        <button type="button" className={`${quietButton} -ml-3 font-semibold`} disabled={busy || !supabase} onClick={onEdit}>
          {account ? 'Zugang ändern' : 'Verbinden'}
        </button>
        {account && (
          <button type="button" className={`${quietButton} text-redpen`} disabled={busy} onClick={onRemove}>
            Trennen
          </button>
        )}
      </div>
    </div>
  )
}

function ConnectForm({ kind, account, onDone }: { kind: SchoolSource; account: SchoolAccountStatus | null; onDone: (result: SchoolResult) => void }) {
  const [address, setAddress] = useState(account ? (kind === 'untis' ? `https://${account.server}/WebUntis/?school=${account.school}` : account.server) : '')
  const [school, setSchool] = useState('')
  const [username, setUsername] = useState(account?.username ?? '')
  const [password, setPassword] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setChecking(true)
    setError(null)
    const input: ConnectInput = kind === 'untis' ? { kind, address, school, username, password } : { kind, address, username, password }
    const result = await connectSchool(input)
    setChecking(false)
    if (!result.ok) setError(result.error)
    onDone(result)
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      {kind === 'untis' ? (
        <p className="text-small text-muted">
          Öffne WebUntis im Browser, wähle deine Schule und kopiere die Adresse der Anmeldeseite. Sie enthält Server und Schule, z. B.
          „https://…webuntis.com/WebUntis/?school=…“.
        </p>
      ) : (
        <p className="text-small text-muted">Die Adresse, unter der du IServ im Browser öffnest, z. B. „meine-schule.de“. Zwei-Faktor-Anmeldung geht noch nicht.</p>
      )}
      <label>
        <span className={fieldLabel}>{kind === 'untis' ? 'Adresse der Untis-Seite' : 'IServ-Adresse'}</span>
        <input
          className={`${textInput} w-full`}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          placeholder={kind === 'untis' ? 'https://…webuntis.com/WebUntis/?school=…' : 'meine-schule.de'}
        />
      </label>
      {kind === 'untis' && !/school=/.test(address) && (
        <label>
          <span className={fieldLabel}>Schulname (falls nicht in der Adresse)</span>
          <input className={`${textInput} w-full`} value={school} onChange={(event) => setSchool(event.target.value)} autoCapitalize="none" autoCorrect="off" />
        </label>
      )}
      <label>
        <span className={fieldLabel}>Benutzername</span>
        <input
          className={`${textInput} w-full`}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </label>
      <label>
        <span className={fieldLabel}>Passwort</span>
        <input
          className={`${textInput} w-full`}
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="off"
          required
        />
      </label>
      {error && (
        <p className="text-small text-redpen" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={primaryButton} disabled={checking}>
        {checking ? 'Prüfe Anmeldung …' : 'Verbinden'}
      </button>
    </form>
  )
}
