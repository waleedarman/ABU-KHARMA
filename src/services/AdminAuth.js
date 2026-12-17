/**
 * Admin authentication via Supabase Auth.
 * Admin access requires app_metadata.role in {admin,superadmin,operations,finance}
 * OR profiles.account_type = 'admin' (elevated only via SQL/dashboard — never self-signup).
 */

import { supabase } from '../lib/supabaseClient'

const EVENT = 'abu-kharma-admin-auth'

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

async function load() {
  const { data } = await supabase.auth.getSession()
  const session = data.session || null
  let profile = null
  if (session?.user?.id) {
    const { data: row } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
    profile = row
  }
  const role = roleFromSession(session, profile)
  const admin = session && isAdminRole(role)
    ? {
        email: session.user.email,
        name:
          [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') ||
          profile?.company_name ||
          'Abu Kharma Admin',
        role: role || 'admin',
        signedInAt: Date.parse(session.user.last_sign_in_at || '') || Date.now(),
        userId: session.user.id,
      }
    : null

  cached = { session, profile, admin }
  return cached
}

function ensure() {
  if (!ready) {
    ready = load().then(() => {
      supabase.auth.onAuthStateChange(() => {
        load().then(() => emit())
      })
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
    await load()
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
    await load()
    emit()
    return cached.admin
  },
}

export default AdminAuth
