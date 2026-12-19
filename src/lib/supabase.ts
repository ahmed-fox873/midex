import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// The client is only created when both values are present, so the site runs and renders honestly
// before the database exists, instead of crashing or pretending to be connected.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey && url.startsWith('http'))

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  if (!client) client = createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true } })
  return client
}
