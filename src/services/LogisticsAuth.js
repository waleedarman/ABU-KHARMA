/**
 * Logistics partner authentication.
 * Prefers Supabase Auth (account_type=logistics); falls back to local demo gate.
 */

import { LOGISTICS_SUPPLIER } from './wholesaleConfig'
import { supabase } from '../lib/supabaseClient'
import { getSession as getAppSession } from '../auth/mockAuth'

const KEY = 'abu-kharma-logistics-v1'
const EVENT = 'abu-kharma-logistics-auth'

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

function write(next) {
  localStorage.setItem(KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(EVENT))
}

function ensureSeed() {
  const store = read()
  store.users = store.users || {}
  const key = LOGISTICS_SUPPLIER.email.toLowerCase()
  if (!store.users[key]) {
    store.users[key] = {
      email: LOGISTICS_SUPPLIER.email,
      password: LOGISTICS_SUPPLIER.password,
      supplierId: LOGISTICS_SUPPLIER.id,
      userId: LOGISTICS_SUPPLIER.id,
      name: LOGISTICS_SUPPLIER.name,
      role: 'logistics',
      createdAt: Date.now(),
    }
    write(store)
  }
}

export const LogisticsAuth = {
  DEMO: LOGISTICS_SUPPLIER,

  subscribe(listener) {
    const onStorage = (event) => {
      if (event.key && event.key !== KEY) return
      listener?.()
    }
    window.addEventListener(EVENT, listener)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(EVENT, listener)
      window.removeEventListener('storage', onStorage)
    }
  },

  async refresh() {
    ensureSeed()
    if (!remoteEnabled()) return this.getSession()
    try {
      const { data } = await supabase.auth.getSession()
      const user = data?.session?.user
      if (!user) {
        if (read().session?.via === 'supabase') {
          const store = read()
          delete store.session
          write(store)
        }
        return this.getSession()
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('account_type, company_name, first_name, email')
        .eq('id', user.id)
        .maybeSingle()
      if (profile?.account_type && profile.account_type !== 'logistics') {
        return this.getSession()
      }
      const session = {
        email: profile?.email || user.email,
        supplierId: user.id,
        userId: user.id,
        name: profile?.company_name || profile?.first_name || LOGISTICS_SUPPLIER.name,
        role: 'logistics',
        via: 'supabase',
        signedInAt: Date.now(),
      }
      write({ ...read(), session })
      return session
    } catch {
      return this.getSession()
    }
  },

  isSupabaseSession() {
    const session = read().session
    return Boolean(session?.userId && session?.via === 'supabase')
  },

  isLoggedIn() {
    ensureSeed()
    if (read().session?.supplierId) return true
    const app = getAppSession()
    return app?.accountType === 'logistics' || app?.account_type === 'logistics'
  },

  getSession() {
    ensureSeed()
    const local = read().session
    if (local) return local
    const app = getAppSession()
    if (app?.accountType === 'logistics' || app?.account_type === 'logistics') {
      return {
        email: app.email,
        supplierId: app.userId || app.id,
        userId: app.userId || app.id,
        name: app.companyName || app.firstName || LOGISTICS_SUPPLIER.name,
        role: 'logistics',
        via: 'app',
      }
    }
    return null
  },

  async signIn(email, password) {
    ensureSeed()
    const normalized = String(email || '').trim().toLowerCase()
    const pass = String(password || '')

    if (remoteEnabled()) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalized,
        password: pass,
      })
      if (!error && data?.session?.user) {
        const userId = data.user.id
        const { data: profile } = await supabase
          .from('profiles')
          .select('account_type, company_name, first_name, email')
          .eq('id', userId)
          .maybeSingle()
        if (profile?.account_type && profile.account_type !== 'logistics') {
          await supabase.auth.signOut().catch(() => {})
          return { ok: false, reason: 'not-logistics' }
        }
        // Ensure live profile is marked logistics for RPC is_logistics().
        if (!profile || profile.account_type !== 'logistics') {
          await supabase.from('profiles').upsert({
            id: userId,
            email: data.user.email || normalized,
            account_type: 'logistics',
            company_name: profile?.company_name || LOGISTICS_SUPPLIER.name,
          })
        }
        const session = {
          email: profile?.email || data.user.email || normalized,
          supplierId: userId,
          userId,
          name: profile?.company_name || profile?.first_name || LOGISTICS_SUPPLIER.name,
          role: 'logistics',
          via: 'supabase',
          signedInAt: Date.now(),
        }
        write({ ...read(), session })
        return { ok: true, session }
      }
    }

    const user = read().users?.[normalized]
    if (!user || user.password !== pass) return { ok: false, reason: 'invalid' }
    const session = {
      email: user.email,
      supplierId: user.supplierId || LOGISTICS_SUPPLIER.id,
      userId: user.userId || user.supplierId || LOGISTICS_SUPPLIER.id,
      name: user.name,
      role: 'logistics',
      via: 'local',
      signedInAt: Date.now(),
    }
    write({ ...read(), session })
    return { ok: true, session }
  },

  async signInDemo() {
    return this.signIn(LOGISTICS_SUPPLIER.email, LOGISTICS_SUPPLIER.password)
  },

  async signOut() {
    const store = read()
    delete store.session
    write(store)
    if (remoteEnabled()) await supabase.auth.signOut().catch(() => {})
  },
}

export default LogisticsAuth
