/**
 * Admin authentication — separate from public B2C/B2B registration.
 * Demo-only frontend protection; replace with Supabase Auth + RLS later.
 */

const ADMIN_KEY = 'abu-kharma-admin-v1'
const DEMO_ADMIN = {
  email: 'admin@abukharma.demo',
  password: 'Admin123!',
  name: 'Abu Kharma Admin',
  role: 'superadmin',
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(ADMIN_KEY) || '{}')
  } catch {
    return {}
  }
}

function write(next) {
  localStorage.setItem(ADMIN_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event('abu-kharma-admin-auth'))
}

function ensureSeed() {
  const store = read()
  store.users = store.users || {}
  const key = DEMO_ADMIN.email.toLowerCase()
  if (!store.users[key]) {
    store.users[key] = {
      email: DEMO_ADMIN.email,
      password: DEMO_ADMIN.password,
      name: DEMO_ADMIN.name,
      role: DEMO_ADMIN.role,
      createdAt: Date.now(),
    }
    write(store)
  }
  return store
}

export const AdminAuth = {
  DEMO: DEMO_ADMIN,

  isLoggedIn() {
    ensureSeed()
    return Boolean(read().session?.email)
  },

  getSession() {
    ensureSeed()
    return read().session || null
  },

  getAdmin() {
    const session = this.getSession()
    if (!session?.email) return null
    const user = read().users?.[String(session.email).toLowerCase()]
    if (!user) return { ...session }
    return {
      email: user.email,
      name: user.name,
      role: user.role,
      signedInAt: session.signedInAt,
    }
  },

  async signIn({ email, password }) {
    await new Promise((r) => setTimeout(r, 350))
    const store = ensureSeed()
    const user = store.users?.[String(email || '').toLowerCase()]
    if (!user || user.password !== password) {
      return { ok: false, reason: 'credentials' }
    }
    store.session = {
      email: user.email,
      role: user.role,
      signedInAt: Date.now(),
    }
    write(store)
    return { ok: true, admin: this.getAdmin() }
  },

  signOut() {
    const store = read()
    delete store.session
    write(store)
  },

  subscribe(callback) {
    const handler = () => callback()
    window.addEventListener('abu-kharma-admin-auth', handler)
    window.addEventListener('storage', handler)
    return () => {
      window.removeEventListener('abu-kharma-admin-auth', handler)
      window.removeEventListener('storage', handler)
    }
  },
}

export default AdminAuth
