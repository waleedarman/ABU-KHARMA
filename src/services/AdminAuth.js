/**
 * Admin authentication via Supabase Auth.
 * Admin access requires app_metadata.role in {admin,superadmin,operations,finance}
 * OR profiles.account_type = 'admin' (elevated only via SQL/dashboard — never self-signup).
 *
 * IMPORTANT: never call supabase.auth.getSession() inside onAuthStateChange —
 * that deadlocks the auth client and freezes every subsequent API call.
 */

import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/async'

const EVENT = 'abu-kharma-admin-auth'
const PROFILE_TIMEOUT_MS = 2000

function emit() {
  window.dispatchEvent(new Event(EVENT))
}

function roleFromSession(session, profile) {
  const jwtRole = session?.user?.app_metadata?.role || ''
  if (['admin', 'superadmin', 'operations', 'finance'].includes(jwtRole)) return jwtRole
  if (profile?.account_type === 'admin') return 'admin'
  return ''
}

function isAdminRole(role) {
  return ['admin', 'superadmin', 'operations', 'finance'].includes(role)
}

let cached = { session: null, profile: null, admin: null }
let ready = null
let authListenerBound = false

async function fetchProfile(userId) {
  if (!userId) return null
  const result = await withTimeout(
    Promise.resolve(supabase.from('profiles').select('*').eq('id', userId).maybeSingle()),
    PROFILE_TIMEOUT_MS,
    { data: null, error: { message: 'profile timeout' } },
  )
  if (result?.error) {
    console.warn('[AdminAuth] profile fetch failed', result.error.message)
    return null
  }
  return result?.data || null
}

async function applySession(session) {
  const nextSession = session || null
  let profile = null
  if (nextSession?.user?.id) {
    profile = await fetchProfile(nextSession.user.id)
  }
  const role = roleFromSession(nextSession, profile)
  const admin =
    nextSession && isAdminRole(role)
      ? {
          email: nextSession.user.email,
          name:
            [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') ||
            profile?.company_name ||
            'Abu Kharma Admin',
          role: role || 'admin',
          signedInAt: Date.parse(nextSession.user.last_sign_in_at || '') || Date.now(),
          userId: nextSession.user.id,
        }
      : null

  cached = { session: nextSession, profile, admin }
  return cached
}

async function loadFromStorage() {
  const { data } = await supabase.auth.getSession()
  return applySession(data.session || null)
}

function ensure() {
  if (!ready) {
    ready = loadFromStorage().then((state) => {
      if (!authListenerBound) {
        authListenerBound = true
        supabase.auth.onAuthStateChange((_event, session) => {
          // Use session from the event — do NOT call getSession() here.
          applySession(session).then(() => emit())
        })
      }
      return state
    })
  }
  return ready
}

ensure()

export const AdminAuth = {
  /** Kept for UI hints — create this user in Supabase then elevate via SQL. */
  DEMO: {
    email: 'admin@abukharma.de',
    password: 'Admin123!',
    name: 'Abu Kharma Admin',
    role: 'superadmin',
  },

  isLoggedIn() {
    return Boolean(cached.admin)
  },

  getSession() {
    if (!cached.admin) return null
    return {
      email: cached.admin.email,
      role: cached.admin.role,
      signedInAt: cached.admin.signedInAt,
      userId: cached.admin.userId,
    }
  },

  getAdmin() {
    return cached.admin
  },

  async signIn({ email, password }) {
    await ensure()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || ''),
    })
    if (error) return { ok: false, reason: 'credentials' }
    // onAuthStateChange will also fire; apply immediately for snappy UI
    await applySession(data.session)
    if (!cached.admin) {
      await supabase.auth.signOut()
      cached = { session: null, profile: null, admin: null }
      emit()
      return { ok: false, reason: 'not_admin' }
    }
    emit()
    return { ok: true, admin: cached.admin, user: data.user }
  },

  async signOut() {
    await supabase.auth.signOut()
    cached = { session: null, profile: null, admin: null }
    emit()
  },

  subscribe(callback) {
    const handler = () => callback()
    window.addEventListener(EVENT, handler)
    window.addEventListener('storage', handler)
    return () => {
      window.removeEventListener(EVENT, handler)
      window.removeEventListener('storage', handler)
    }
  },

  async refresh() {
    // Wait for the single in-flight init — do not call getSession again
    // (onAuthStateChange INITIAL_SESSION already refreshes the cache).
    await ensure()
    emit()
    return cached.admin
  },
}

export default AdminAuth
