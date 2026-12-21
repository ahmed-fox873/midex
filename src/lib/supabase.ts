import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// The client is only created when both values are present, so the site runs and renders honestly
// before the database exists, instead of crashing or pretending to be connected.
// Supabase renamed its keys in December 2026: the browser gets the publishable key (sb_publishable_...),
// and the secret key (sb_secret_...) never leaves the server. The client library still calls its
// browser-side parameter "anon key", so the mapping happens here and nowhere else.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

export const isSupabaseConfigured = Boolean(url && publishableKey && url.startsWith('http'))

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  // supabase-js names this argument `anon`; it is the publishable key that goes here
  if (!client) client = createClient(url!, publishableKey!, { auth: { persistSession: true, autoRefreshToken: true } })
  return client
}
