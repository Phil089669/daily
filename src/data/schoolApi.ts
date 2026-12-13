import type { SchoolSource, SchoolStatus } from '../domain/school.ts'
import { supabase } from './supabase.ts'

export type SchoolResult = { ok: true; status: SchoolStatus } | { ok: false; error: string }

export type ConnectInput =
  | { kind: 'untis'; address: string; school: string; username: string; password: string }
  | { kind: 'iserv'; address: string; username: string; password: string }

/** Calls the school edge function. Passwords go there over HTTPS and are stored encrypted, never on this device. */
async function callSchool(body: Record<string, unknown>): Promise<SchoolResult> {
  if (!supabase) return { ok: false, error: 'Ohne Verbindung zu Supabase gibt es keinen Abgleich mit der Schule.' }
  if (!navigator.onLine) return { ok: false, error: 'Du bist offline.' }
  const { data, error } = await supabase.functions.invoke('school', { body })
  if (error) {
    // Non-2xx answers carry a message in their body.
    const context = (error as { context?: Response }).context
    const message = await context
      ?.json()
      .then((json: { error?: string }) => json.error)
      .catch(() => undefined)
    return { ok: false, error: message ?? 'Der Schul-Abgleich ist gerade nicht erreichbar.' }
  }
  const result = data as { ok?: boolean; status?: SchoolStatus; error?: string } | null
  if (result?.ok && result.status) return { ok: true, status: result.status }
  return { ok: false, error: result?.error ?? 'Unbekannte Antwort vom Server.' }
}

export function connectSchool(input: ConnectInput): Promise<SchoolResult> {
  return callSchool({ action: 'connect', ...input })
}

export function disconnectSchool(kind: SchoolSource): Promise<SchoolResult> {
  return callSchool({ action: 'disconnect', kind })
}

/** Without `force`, the server skips connections fetched in the last ten minutes. */
export function syncSchool(force = false): Promise<SchoolResult> {
  return callSchool({ action: 'sync', force })
}
