/**
 * Admin authentication via Supabase Auth.
 * Admin access requires app_metadata.role in {admin,superadmin,operations,finance}
 * OR profiles.account_type = 'admin' (elevated only via SQL/dashboard — never self-signup).
 *
 * IMPORTANT: never call supabase.auth.getSession() inside onAuthStateChange —
 * that deadlocks the auth client and freezes every subsequent API call.
 *
 * JWT admin role unlocks the shell immediately; profile is enrichment only.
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

function buildAdmin(session, profile, role) {
  return {
    email: session.user.email,
    name:
      [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') ||
      profile?.company_name ||
      session.user.email ||
      'Abu Kharma Admin',
    role: role || 'admin',
    signedInAt: Date.parse(session.user.last_sign_in_at || '') || Date.now(),
    userId: session.user.id,
  }
}

let cached = { session: null, profile: null, admin: null }
let ready = null
let authListenerBound = false
let profileInflight = null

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

function enrichProfileInBackground(session) {
  const userId = session?.user?.id
  if (!userId) return
  if (profileInflight === userId) return
  profileInflight = userId
  fetchProfile(userId)
    .then((profile) => {
      if (cached.session?.user?.id !== userId) return
      cached = { ...cached, profile }
      if (cached.admin) {
        cached.admin = buildAdmin(cached.session, profile, cached.admin.role)
        emit()
      }
    })
    .finally(() => {
      if (profileInflight === userId) profileInflight = null
    })
}

async function applySession(session) {
  const nextSession = session || null
  if (!nextSession?.user) {
    cached = { session: null, profile: null, admin: null }
    return cached
  }

  const jwtRole = nextSession.user.app_metadata?.role || ''
  if (isAdminRole(jwtRole)) {
    // Fast path: JWT already proves admin — unlock UI + start data prefetch now.
    cached = {
      session: nextSession,
      profile: cached.profile?.id === nextSession.user.id ? cached.profile : null,
      admin: buildAdmin(nextSession, cached.profile, jwtRole),
    }
    enrichProfileInBackground(nextSession)
    try {
      const { prefetchAdminCore } = await import('../pages/Admin/adminPrefetch')
      prefetchAdminCore()
    } catch {
      // optional
    }
    return cached
  }

  // Slow path: admin only via profiles.account_type
  const profile = await fetchProfile(nextSession.user.id)
  const role = roleFromSession(nextSession, profile)
  const admin = isAdminRole(role) ? buildAdmin(nextSession, profile, role) : null
  cached = { session: nextSession, profile, admin }
  if (admin) {
    try {
      const { prefetchAdminCore } = await import('../pages/Admin/adminPrefetch')
      prefetchAdminCore()
    } catch {
      // optional
    }
  }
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
  DEMO: {
    email: 'admin@abukharma.de',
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
    await ensure()
    emit()
    return cached.admin
  },

  /** Node journey scripts only — never call from UI. Requires AK_TEST_MODE=1. */
  __setTestAdminForScripts({
    email = 'admin@abukharma.test',
    role = 'superadmin',
    userId = '00000000-0000-4000-8000-0000000000ad',
  } = {}) {
    if (typeof process === 'undefined' || process.env?.AK_TEST_MODE !== '1') {
      throw new Error('__setTestAdminForScripts requires AK_TEST_MODE=1')
    }
    const session = {
      user: {
        id: userId,
        email,
        app_metadata: { role },
        last_sign_in_at: new Date().toISOString(),
      },
    }
    cached = {
      session,
      profile: { id: userId, email, account_type: 'admin' },
      admin: buildAdmin(session, { id: userId, email, account_type: 'admin' }, role),
    }
    emit()
    return cached.admin
  },
}

export default AdminAuth
