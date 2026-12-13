/**
 * Mock authentication layer.
 * Swap these methods with Supabase Auth later without rewriting page UI.
 */

const STORAGE_KEY = 'abu-kharma-auth-mock'
const ACCOUNT_TYPE_KEY = 'abu-kharma-account-type'

function delay(ms = 700) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function writeStore(next) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

export function getAccountType() {
  try {
    return localStorage.getItem(ACCOUNT_TYPE_KEY) || 'b2c'
  } catch {
    return 'b2c'
  }
}

export function setAccountType(type) {
  try {
    localStorage.setItem(ACCOUNT_TYPE_KEY, type)
  } catch {
    // ignore
  }
}

export function getSession() {
  return readStore().session || null
}

/** Full user profile for the active session (demo store). */
export function getCurrentUser() {
  const session = getSession()
  if (!session?.email) return null
  const user = readStore().users?.[String(session.email).toLowerCase()]
  if (!user) {
    return {
      email: session.email,
      accountType: session.accountType,
      firstName: '',
      lastName: '',
      phone: '',
    }
  }
  return {
    email: user.email,
    accountType: user.accountType,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phone: user.phone || '',
    companyName: user.companyName || '',
    contactName: user.contactName || '',
    businessType: user.businessType || '',
    address: user.address || '',
    city: user.city || '',
    postalCode: user.postalCode || '',
    country: user.country || 'DE',
    vatId: user.vatId || '',
    website: user.website || '',
    billingStreet: user.billingStreet || '',
    billingPostalCode: user.billingPostalCode || '',
    billingCity: user.billingCity || '',
    billingCountry: user.billingCountry || user.country || 'DE',
  }
}

/** Persist B2B profile fields in the demo store. Swap for a Supabase profile update later. */
export function updateBusinessProfile(patch = {}) {
  const session = getSession()
  if (!session?.email || session.accountType !== 'b2b') return { ok: false, reason: 'auth' }
  const store = readStore()
  const key = String(session.email).toLowerCase()
  const user = store.users?.[key]
  if (!user || user.accountType !== 'b2b') return { ok: false, reason: 'auth' }
  const fields = [
    'companyName',
    'businessType',
    'vatId',
    'website',
    'contactName',
    'phone',
    'address',
    'city',
    'postalCode',
    'country',
    'billingStreet',
    'billingPostalCode',
    'billingCity',
    'billingCountry',
  ]
  fields.forEach((field) => {
    if (patch[field] !== undefined) user[field] = String(patch[field] ?? '').trim()
  })
  user.updatedAt = Date.now()
  store.users[key] = user
  writeStore(store)
  return { ok: true, user: getCurrentUser() }
}

export function isLoggedIn() {
  return Boolean(getSession())
}

export function isB2CLoggedIn() {
  const session = getSession()
  return Boolean(session && session.accountType === 'b2c')
}

export function isB2BLoggedIn() {
  const session = getSession()
  return Boolean(session && session.accountType === 'b2b')
}

export function signOut() {
  const store = readStore()
  delete store.session
  writeStore(store)
}

export const mockAuth = {
  async signIn({ email, password, remember }) {
    await delay()
    const store = readStore()
    const user = store.users?.[email.toLowerCase()]

    if (!user || user.password !== password) {
      const error = new Error('INVALID_CREDENTIALS')
      error.code = 'INVALID_CREDENTIALS'
      throw error
    }

    store.session = {
      email: user.email,
      accountType: user.accountType,
      remember: Boolean(remember),
      signedInAt: Date.now(),
    }
    writeStore(store)
    return { user: store.session }
  },

  async signUpB2C(payload) {
    await delay()
    const store = readStore()
    store.users = store.users || {}
    const key = payload.email.toLowerCase()

    if (store.users[key]) {
      const error = new Error('EMAIL_EXISTS')
      error.code = 'EMAIL_EXISTS'
      throw error
    }

    store.users[key] = {
      accountType: 'b2c',
      email: payload.email,
      password: payload.password,
      firstName: payload.firstName,
      lastName: payload.lastName,
      phone: payload.phone,
      createdAt: Date.now(),
    }
    store.session = {
      email: store.users[key].email,
      accountType: 'b2c',
      remember: true,
      signedInAt: Date.now(),
    }
    writeStore(store)
    setAccountType('b2c')
    return { user: store.session, next: '/unsere-geschichte' }
  },

  async signUpB2B(payload) {
    await delay()
    const store = readStore()
    store.users = store.users || {}
    const key = payload.email.toLowerCase()

    if (store.users[key]) {
      const error = new Error('EMAIL_EXISTS')
      error.code = 'EMAIL_EXISTS'
      throw error
    }

    store.users[key] = {
      accountType: 'b2b',
      email: payload.email,
      password: payload.password,
      companyName: payload.companyName,
      businessType: payload.businessType,
      contactName: payload.contactName,
      phone: payload.phone,
      address: payload.address,
      city: payload.city,
      postalCode: payload.postalCode,
      country: payload.country || 'DE',
      vatId: payload.vatId || '',
      website: payload.website || '',
      createdAt: Date.now(),
    }
    store.session = {
      email: store.users[key].email,
      accountType: 'b2b',
      remember: true,
      signedInAt: Date.now(),
    }
    writeStore(store)
    setAccountType('b2b')
    return { user: store.session, next: '/unternehmen' }
  },

  async requestPasswordReset(email) {
    await delay()
    const store = readStore()
    store.passwordResetEmail = email
    store.passwordResetToken = `mock-reset-${Date.now()}`
    writeStore(store)
    return { ok: true }
  },

  async resetPassword({ email, password, token }) {
    await delay()
    const store = readStore()
    if (!store.passwordResetToken || (token && token !== store.passwordResetToken)) {
      const error = new Error('INVALID_RESET_TOKEN')
      error.code = 'INVALID_RESET_TOKEN'
      throw error
    }

    const key = (email || store.passwordResetEmail || '').toLowerCase()
    if (!key || !store.users?.[key]) {
      const error = new Error('USER_NOT_FOUND')
      error.code = 'USER_NOT_FOUND'
      throw error
    }

    store.users[key].password = password
    store.passwordResetToken = null
    store.passwordResetEmail = null
    writeStore(store)
    return { ok: true }
  },

  getPasswordResetEmail() {
    return readStore().passwordResetEmail || ''
  },

  async signInWithGoogle() {
    await delay(400)
    const error = new Error('GOOGLE_NOT_CONFIGURED')
    error.code = 'GOOGLE_NOT_CONFIGURED'
    throw error
  },
}
