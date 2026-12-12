import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Null when the build has no Supabase settings; the app then runs locally only (for development). */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // Mail links are read by authCallback.ts, because the hash router also uses the URL hash.
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'daily.auth' },
      })
    : null

/** Where links from Supabase mails lead. Must be listed in supabase/config.toml. */
export const appUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href
