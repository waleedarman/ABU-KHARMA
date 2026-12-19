/**
 * Auth layer backed by Supabase Auth + public.profiles.
 * Keeps the previous mockAuth API so pages/services need minimal changes.
 */

import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/async'

const ACCOUNT_TYPE_KEY = 'abu-kharma-account-type'

function emailExistsError() {
  const err = new Error('EMAIL_EXISTS')
  err.code = 'EMAIL_EXISTS'
  return err
}

function mapAuthError(error) {
  const message = String(error?.message || '')
  const status = error?.status
  const code = String(error?.code || '')
  if (
    /already registered|already been registered|User already registered|email_exists|user_already_exists/i.test(
      `${message} ${code}`,
    )
  ) {
    return emailExistsError()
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

/** Supabase often returns a fake success for existing emails (empty identities, no session). */
function isDuplicateSignupResponse(data) {
  const user = data?.user
  if (!user) return false
  if (Array.isArray(user.identities) && user.identities.length === 0) return true
  return false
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

export async function updateCustomerProfile(patch = {}) {
  await ensureInit()
  const session = cachedSession
  if (!session?.user?.id) return { ok: false, reason: 'auth' }
  if ((cachedProfile?.account_type || getAccountType()) !== 'b2c') return { ok: false, reason: 'auth' }

  const update = {}
  if (patch.firstName !== undefined) update.first_name = String(patch.firstName ?? '').trim()
  if (patch.lastName !== undefined) update.last_name = String(patch.lastName ?? '').trim()
  if (patch.phone !== undefined) update.phone = String(patch.phone ?? '').trim()
  if (!Object.keys(update).length) return { ok: false, reason: 'empty' }

  const { data, error } = await supabase
    .from('profiles')
    .update(update)
    .eq('id', session.user.id)
    .select('*')
    .single()

  if (error) return { ok: false, reason: error.message }
  cachedProfile = data
  window.dispatchEvent(new Event('abu-kharma-auth-change'))
  return { ok: true, user: getCurrentUser() }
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
  window.dispatchEvent(new Event('abu-kharma-auth-change'))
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

/** Node journey scripts only — never call from UI. Requires AK_TEST_MODE=1. */
export function __setTestSessionForScripts({
  email,
  accountType = 'b2c',
  userId = '00000000-0000-4000-8000-000000000001',
  profile = {},
} = {}) {
  if (typeof process === 'undefined' || process.env?.AK_TEST_MODE !== '1') {
    throw new Error('__setTestSessionForScripts requires AK_TEST_MODE=1')
  }
  cachedSession = {
    user: {
      id: userId,
      email: String(email || '').trim().toLowerCase(),
      created_at: new Date().toISOString(),
      last_sign_in_at: new Date().toISOString(),
    },
  }
  cachedProfile = {
    id: userId,
    email: cachedSession.user.email,
    account_type: accountType,
    ...profile,
  }
  setAccountType(accountType)
  return getSession()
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
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const { data, error } = await supabase.auth.signUp({
      email,
      password: String(payload.password || ''),
      options: {
        emailRedirectTo: origin ? `${origin}/anmelden` : undefined,
        data: {
          account_type: 'b2c',
          first_name: payload.firstName || '',
          last_name: payload.lastName || '',
          phone: payload.phone || '',
        },
      },
    })
    if (error) throw mapAuthError(error)
    // Existing email: Supabase returns a user shell with zero identities (anti-enumeration).
    if (isDuplicateSignupResponse(data)) throw emailExistsError()

    if (data.session) {
      cachedSession = data.session
      cachedProfile = await fetchProfile(data.user.id)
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
    }

    // Fresh signup without session (e.g. confirm-email still on) — try immediate login.
    try {
      const signed = await this.signIn({ email, password: payload.password })
      setAccountType('b2c')
      return { user: signed.user, next: '/unsere-geschichte' }
    } catch (signInErr) {
      if (signInErr?.code === 'EMAIL_NOT_CONFIRMED') {
        return {
          user: { email, accountType: 'b2c', remember: true, signedInAt: Date.now() },
          next: '/anmelden',
          needsEmailConfirmation: true,
        }
      }
      if (signInErr?.code === 'INVALID_CREDENTIALS') throw emailExistsError()
      throw signInErr
    }
  },

  async signUpB2B(payload) {
    await ensureInit()
    const email = String(payload.email || '').trim()
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const { data, error } = await supabase.auth.signUp({
      email,
      password: String(payload.password || ''),
      options: {
        emailRedirectTo: origin ? `${origin}/anmelden` : undefined,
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
    if (isDuplicateSignupResponse(data)) throw emailExistsError()

    if (data.session) {
      cachedSession = data.session
      cachedProfile = await fetchProfile(data.user.id)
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
    }

    try {
      const signed = await this.signIn({ email, password: payload.password })
      setAccountType('b2b')
      return { user: signed.user, next: '/unternehmen' }
    } catch (signInErr) {
      if (signInErr?.code === 'EMAIL_NOT_CONFIRMED') {
        return {
          user: { email, accountType: 'b2b', remember: true, signedInAt: Date.now() },
          next: '/anmelden',
          needsEmailConfirmation: true,
        }
      }
      if (signInErr?.code === 'INVALID_CREDENTIALS') throw emailExistsError()
      throw signInErr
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
    return { ok: true, redirectTo }
  },

  async resetPassword({ password }) {
    await ensureInit()
    if (!cachedSession?.user) {
      const { data } = await supabase.auth.getSession()
      cachedSession = data.session || null
    }
    if (!cachedSession?.user) {
      const err = new Error('INVALID_RESET_TOKEN')
      err.code = 'INVALID_RESET_TOKEN'
      throw err
    }
    const { error } = await supabase.auth.updateUser({ password: String(password || '') })
    if (error) throw mapAuthError(error)
    await refreshCache()
    return { ok: true }
  },

  getPasswordResetEmail() {
    try {
      return sessionStorage.getItem('abu-kharma-password-reset-email') || ''
    } catch {
      return ''
    }
  },

  /** True when recovery/magic-link session is present for password update. */
  async hasRecoverySession() {
    await ensureInit()
    if (cachedSession?.user) return true
    const { data } = await supabase.auth.getSession()
    cachedSession = data.session || null
    return Boolean(cachedSession?.user)
  },

  async signInWithGoogle({ nextPath = '' } = {}) {
    const origin = window.location.origin
    const redirectTo = nextPath
      ? `${origin}/anmelden?oauth=1&next=${encodeURIComponent(nextPath)}`
      : `${origin}/anmelden?oauth=1`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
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

/** Re-fetch profiles row into cache (e.g. after SQL/admin edits or stale session). */
export async function refreshProfile() {
  await ensureInit()
  if (!cachedSession?.user?.id) {
    cachedProfile = null
    return null
  }
  cachedProfile = await fetchProfile(cachedSession.user.id)
  if (cachedProfile?.account_type) setAccountType(cachedProfile.account_type)
  window.dispatchEvent(new Event('abu-kharma-auth-change'))
  return getCurrentUser()
}
