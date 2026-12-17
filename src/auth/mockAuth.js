/**
 * Auth layer backed by Supabase Auth + public.profiles.
 * Keeps the previous mockAuth API so pages/services need minimal changes.
 */

import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/async'

const ACCOUNT_TYPE_KEY = 'abu-kharma-account-type'

function mapAuthError(error) {
  const message = String(error?.message || '')
  const status = error?.status
  if (/already registered|already been registered|User already registered/i.test(message)) {
    const err = new Error('EMAIL_EXISTS')
    err.code = 'EMAIL_EXISTS'
    return err
  }
  if (/Invalid login credentials|invalid_credentials/i.test(message) || status === 400) {
    const err = new Error('INVALID_CREDENTIALS')
    err.code = 'INVALID_CREDENTIALS'
    return err
  }
  if (/Email not confirmed/i.test(message)) {
    const err = new Error('EMAIL_NOT_CONFIRMED')
    err.code = 'EMAIL_NOT_CONFIRMED'
    return err
  }
  const err = new Error(message || 'AUTH_ERROR')
  err.code = error?.code || 'AUTH_ERROR'
  return err
}

function profileToUser(profile, session) {
  if (!profile && !session?.user) return null
  const email = profile?.email || session?.user?.email || ''
  const accountType = profile?.account_type || 'b2c'
  return {
    email,
    accountType,
    firstName: profile?.first_name || '',
    lastName: profile?.last_name || '',
    phone: profile?.phone || '',
    companyName: profile?.company_name || '',
    contactName: profile?.contact_name || '',
    businessType: profile?.business_type || '',
    address: profile?.address || '',
    city: profile?.city || '',
    postalCode: profile?.postal_code || '',
    country: profile?.country || 'DE',
    vatId: profile?.vat_id || '',
    website: profile?.website || '',
    billingStreet: profile?.billing_street || '',
    billingPostalCode: profile?.billing_postal_code || '',
    billingCity: profile?.billing_city || '',
    billingCountry: profile?.billing_country || profile?.country || 'DE',
    id: profile?.id || session?.user?.id,
  }
}

async function fetchProfile(userId) {
  if (!userId) return null
  const result = await withTimeout(
    Promise.resolve(supabase.from('profiles').select('*').eq('id', userId).maybeSingle()),
    2000,
    { data: null, error: { message: 'profile timeout' } },
  )
  if (result?.error) {
    console.warn('[auth] profile fetch failed', result.error.message)
    return null
  }
  return result?.data || null
}

let cachedSession = null
let cachedProfile = null
let initPromise = null

async function refreshCache() {
  const { data } = await supabase.auth.getSession()
  cachedSession = data.session || null
  if (cachedSession?.user?.id) {
    cachedProfile = await fetchProfile(cachedSession.user.id)
    if (cachedProfile?.account_type) setAccountType(cachedProfile.account_type)
  } else {
    cachedProfile = null
  }
  return cachedSession
}

function ensureInit() {
  if (!initPromise) {
    initPromise = refreshCache()
      .then(async (session) => {
        supabase.auth.onAuthStateChange(async (_event, nextSession) => {
          cachedSession = nextSession
          if (nextSession?.user?.id) {
            cachedProfile = await fetchProfile(nextSession.user.id)
            if (cachedProfile?.account_type) setAccountType(cachedProfile.account_type)
          } else {
            cachedProfile = null
          }
          window.dispatchEvent(new Event('abu-kharma-auth-change'))
        })
        window.dispatchEvent(new Event('abu-kharma-auth-change'))
        return session
      })
  }
  return initPromise
}

ensureInit()

export function getAccountType() {
  try {
    return localStorage.getItem(ACCOUNT_TYPE_KEY) || cachedProfile?.account_type || 'b2c'
  } catch {
    return cachedProfile?.account_type || 'b2c'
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
  if (!cachedSession?.user) return null
  const accountType = cachedProfile?.account_type || getAccountType()
  return {
    email: cachedSession.user.email,
    accountType,
    remember: true,
    signedInAt: Date.parse(cachedSession.user.last_sign_in_at || cachedSession.user.created_at || '') || Date.now(),
    userId: cachedSession.user.id,
  }
}

export function getCurrentUser() {
  if (!cachedSession?.user) return null
  return profileToUser(cachedProfile, cachedSession)
}

export async function updateBusinessProfile(patch = {}) {
  await ensureInit()
  const session = cachedSession
  if (!session?.user?.id) return { ok: false, reason: 'auth' }
  if ((cachedProfile?.account_type || getAccountType()) !== 'b2b') return { ok: false, reason: 'auth' }

  const map = {
    companyName: 'company_name',
    businessType: 'business_type',
    vatId: 'vat_id',
    website: 'website',
    contactName: 'contact_name',
    phone: 'phone',
    address: 'address',
    city: 'city',
    postalCode: 'postal_code',
    country: 'country',
    billingStreet: 'billing_street',
    billingPostalCode: 'billing_postal_code',
    billingCity: 'billing_city',
    billingCountry: 'billing_country',
  }

  const update = {}
  Object.entries(map).forEach(([from, to]) => {
    if (patch[from] !== undefined) update[to] = String(patch[from] ?? '').trim()
  })

  const { data, error } = await supabase
    .from('profiles')
    .update(update)
    .eq('id', session.user.id)
    .select('*')
    .single()

  if (error) return { ok: false, reason: error.message }
  cachedProfile = data
  return { ok: true, user: getCurrentUser() }
}

export function isLoggedIn() {
  return Boolean(cachedSession?.user)
}

export function isB2CLoggedIn() {
  const session = getSession()
  return Boolean(session && session.accountType === 'b2c')
}

export function isB2BLoggedIn() {
  const session = getSession()
  return Boolean(session && session.accountType === 'b2b')
}

export async function signOut() {
  await supabase.auth.signOut()
  cachedSession = null
  cachedProfile = null
  window.dispatchEvent(new Event('abu-kharma-auth-change'))
}

export const mockAuth = {
  async signIn({ email, password }) {
    await ensureInit()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || ''),
    })
    if (error) throw mapAuthError(error)
    cachedSession = data.session
    cachedProfile = await fetchProfile(data.user.id)
    if (cachedProfile?.account_type) setAccountType(cachedProfile.account_type)
    return {
      user: {
        email: data.user.email,
        accountType: cachedProfile?.account_type || 'b2c',
        remember: true,
        signedInAt: Date.now(),
        userId: data.user.id,
      },
    }
  },

  async signUpB2C(payload) {
    await ensureInit()
    const email = String(payload.email || '').trim()
    const { data, error } = await supabase.auth.signUp({
      email,
      password: String(payload.password || ''),
      options: {
        data: {
          account_type: 'b2c',
          first_name: payload.firstName || '',
          last_name: payload.lastName || '',
          phone: payload.phone || '',
        },
      },
    })
    if (error) throw mapAuthError(error)
    if (data.session) {
      cachedSession = data.session
      cachedProfile = await fetchProfile(data.user.id)
    } else {
      // Email confirmation may be required — try immediate password sign-in when disabled
      try {
        const signed = await this.signIn({ email, password: payload.password })
        setAccountType('b2c')
        return { user: signed.user, next: '/unsere-geschichte' }
      } catch {
        setAccountType('b2c')
        return {
          user: { email, accountType: 'b2c', remember: true, signedInAt: Date.now() },
          next: '/unsere-geschichte',
          needsEmailConfirmation: true,
        }
      }
    }
    setAccountType('b2c')
    return {
      user: {
        email,
        accountType: 'b2c',
        remember: true,
        signedInAt: Date.now(),
        userId: data.user?.id,
      },
      next: '/unsere-geschichte',
    }
  },

  async signUpB2B(payload) {
    await ensureInit()
    const email = String(payload.email || '').trim()
    const { data, error } = await supabase.auth.signUp({
      email,
      password: String(payload.password || ''),
      options: {
        data: {
          account_type: 'b2b',
          company_name: payload.companyName || '',
          business_type: payload.businessType || '',
          contact_name: payload.contactName || '',
          phone: payload.phone || '',
          address: payload.address || '',
          city: payload.city || '',
          postal_code: payload.postalCode || '',
          country: payload.country || 'DE',
          vat_id: payload.vatId || '',
          website: payload.website || '',
          first_name: payload.contactName || '',
        },
      },
    })
    if (error) throw mapAuthError(error)
    if (data.session) {
      cachedSession = data.session
      cachedProfile = await fetchProfile(data.user.id)
    } else {
      try {
        const signed = await this.signIn({ email, password: payload.password })
        setAccountType('b2b')
        return { user: signed.user, next: '/unternehmen' }
      } catch {
        setAccountType('b2b')
        return {
          user: { email, accountType: 'b2b', remember: true, signedInAt: Date.now() },
          next: '/unternehmen',
          needsEmailConfirmation: true,
        }
      }
    }
    setAccountType('b2b')
    return {
      user: {
        email,
        accountType: 'b2b',
        remember: true,
        signedInAt: Date.now(),
        userId: data.user?.id,
      },
      next: '/unternehmen',
    }
  },

  async requestPasswordReset(email) {
    const redirectTo = `${window.location.origin}/passwort-zuruecksetzen`
    const { error } = await supabase.auth.resetPasswordForEmail(String(email || '').trim(), { redirectTo })
    if (error) throw mapAuthError(error)
    try {
      sessionStorage.setItem('abu-kharma-password-reset-email', String(email || '').trim())
    } catch {
      // ignore
    }
    return { ok: true }
  },

  async resetPassword({ password }) {
    const { error } = await supabase.auth.updateUser({ password: String(password || '') })
    if (error) throw mapAuthError(error)
    return { ok: true }
  },

  getPasswordResetEmail() {
    try {
      return sessionStorage.getItem('abu-kharma-password-reset-email') || ''
    } catch {
      return ''
    }
  },

  async signInWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) {
      const err = new Error('GOOGLE_NOT_CONFIGURED')
      err.code = 'GOOGLE_NOT_CONFIGURED'
      throw err
    }
    return { ok: true }
  },
}

export async function waitForAuthReady() {
  await ensureInit()
  return getSession()
}
