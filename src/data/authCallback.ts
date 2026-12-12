/**
 * Links from Supabase mails (password reset) land on the app with the result in the URL hash.
 * This module reads and removes it before the hash router sees the URL, so it must load first.
 */
export type AuthCallback =
  | { kind: 'none' }
  | { kind: 'session'; recovery: boolean; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string }

function read(): AuthCallback {
  if (typeof window === 'undefined') return { kind: 'none' }
  const params = new URLSearchParams(window.location.hash.slice(1))
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  const failed = params.has('error') || params.has('error_code')
  if (!failed && !(accessToken && refreshToken)) return { kind: 'none' }

  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  if (failed) {
    const expired = params.get('error_code') === 'otp_expired'
    return {
      kind: 'error',
      message: expired
        ? 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an.'
        : `Der Link hat nicht funktioniert: ${params.get('error_description') ?? 'unbekannter Fehler'}`,
    }
  }
  return { kind: 'session', recovery: params.get('type') === 'recovery', accessToken: accessToken!, refreshToken: refreshToken! }
}

export const authCallback: AuthCallback = read()
