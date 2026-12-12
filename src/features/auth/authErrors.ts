import type { AuthError } from '@supabase/supabase-js'

/** Same value as `minimum_password_length` in supabase/config.toml. */
export const minPasswordLength = 10

export function authErrorText(error: AuthError): string {
  if (!navigator.onLine) return 'Keine Verbindung. Dafür brauchst du Internet.'
  switch (error.code) {
    case 'invalid_credentials':
      return 'E-Mail-Adresse oder Passwort stimmt nicht.'
    case 'weak_password':
      return `Das Passwort ist zu schwach. Nimm mindestens ${minPasswordLength} Zeichen.`
    case 'same_password':
      return 'Das neue Passwort muss sich vom alten unterscheiden.'
    case 'signup_disabled':
    case 'email_provider_disabled':
      return 'Neue Konten sind abgeschaltet. Melde dich mit deinem bestehenden Konto an.'
    case 'user_already_exists':
    case 'email_exists':
      return 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich an.'
    case 'email_address_not_authorized':
      return 'An diese Adresse darf Supabase ohne eigenen Mailserver nichts schicken.'
  }
  if (error.status === 429) return 'Zu viele Versuche. Warte ein paar Minuten und versuch es dann noch einmal.'
  return `Das hat nicht geklappt: ${error.message}`
}
