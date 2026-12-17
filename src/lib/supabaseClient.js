import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
// Prefer classic JWT anon key for PostgREST/Auth compatibility.
// sb_publishable_* can break some table writes while auth still appears fine.
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[Abu Kharma] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY / VITE_SUPABASE_PUBLISHABLE_KEY',
  )
}

export const supabase = createClient(supabaseUrl || 'http://127.0.0.1:54321', supabaseAnonKey || 'missing', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'abu-kharma-supabase-auth',
  },
})

export function getSupabaseConfigError() {
  if (!import.meta.env.VITE_SUPABASE_URL) return 'VITE_SUPABASE_URL is missing'
  if (!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY && !import.meta.env.VITE_SUPABASE_ANON_KEY) {
    return 'VITE_SUPABASE_PUBLISHABLE_KEY is missing'
  }
  return null
}
