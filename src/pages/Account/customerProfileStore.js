import { getSession, isB2CLoggedIn } from '../../auth/mockAuth'

const AUTH_STORAGE_KEY = 'abu-kharma-auth-mock'

/** B2C account adapter for the existing auth store. Replace this adapter with Supabase later. */
export function updateCustomerProfile({ firstName, lastName, phone }) {
  if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
  const session = getSession()
  const key = String(session?.email || '').trim().toLowerCase()
  if (!key) return { ok: false, reason: 'auth' }

  let store
  try {
    store = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || '{}')
  } catch {
    return { ok: false, reason: 'store' }
  }

  const user = store.users?.[key]
  if (!user || user.accountType !== 'b2c') return { ok: false, reason: 'not-found' }

  store.users[key] = {
    ...user,
    firstName: String(firstName || '').trim(),
    lastName: String(lastName || '').trim(),
    phone: String(phone || '').trim(),
    updatedAt: Date.now(),
  }
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(store))
    return { ok: true, user: store.users[key] }
  } catch {
    return { ok: false, reason: 'store' }
  }
}
