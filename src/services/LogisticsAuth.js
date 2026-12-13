/**
 * Logistics partner authentication for the existing /demo-logistik portal.
 * Frontend demo gate only — not production authorization.
 */

import { LOGISTICS_SUPPLIER } from './wholesaleConfig'

const KEY = 'abu-kharma-logistics-v1'

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

function write(next) {
  localStorage.setItem(KEY, JSON.stringify(next))
  window.dispatchEvent(new Event('abu-kharma-logistics-auth'))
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
      name: LOGISTICS_SUPPLIER.name,
      role: 'logistics',
      createdAt: Date.now(),
    }
    write(store)
  }
}

export const LogisticsAuth = {
  DEMO: LOGISTICS_SUPPLIER,

  isLoggedIn() {
    ensureSeed()
    return Boolean(read().session?.supplierId)
  },

  getSession() {
    ensureSeed()
    return read().session || null
  },

  signIn(email, password) {
    ensureSeed()
    const user = read().users?.[String(email || '').toLowerCase()]
    if (!user || user.password !== password) return { ok: false, reason: 'invalid' }
    const session = {
      email: user.email,
      supplierId: user.supplierId,
      name: user.name,
      role: 'logistics',
      signedInAt: Date.now(),
    }
    write({ ...read(), session })
    return { ok: true, session }
  },

  signInDemo() {
    return this.signIn(LOGISTICS_SUPPLIER.email, LOGISTICS_SUPPLIER.password)
  },

  signOut() {
    const store = read()
    delete store.session
    write(store)
  },
}

export default LogisticsAuth
