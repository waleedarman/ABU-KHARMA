import {
  getCurrentUser,
  getSession,
  isB2BLoggedIn,
  isB2CLoggedIn,
  mockAuth,
  refreshProfile,
  setAccountType,
  updateBusinessProfile,
  updateCustomerProfile,
  signOut,
  waitForAuthReady,
} from '../auth/mockAuth'

const PENDING_KEY = 'abu-kharma-auth-pending'

export const AuthService = {
  getSession,
  getCurrentUser,
  refreshProfile,
  waitForAuthReady,
  updateBusinessProfile,
  updateCustomerProfile,
  isB2CLoggedIn,
  isB2BLoggedIn,
  setAccountType,
  signOut: () => signOut(),
  signIn: (payload) => mockAuth.signIn(payload),
  signUpB2C: (payload) => mockAuth.signUpB2C(payload),
  signUpB2B: (payload) => mockAuth.signUpB2B(payload),

  requireB2B(intent) {
    if (isB2BLoggedIn()) return { ok: true, session: getSession() }
    setAccountType('b2b')
    this.setPendingIntent(intent)
    return {
      ok: false,
      redirectTo: '/konto-auswaehlen',
      state: { next: intent?.next || '/unternehmen/konto', intent, accountHint: 'b2b' },
    }
  },

  /** Preserve checkout/cart intent across login/register. */
  setPendingIntent(intent) {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(intent || {}))
    } catch {
      // ignore
    }
  },

  peekPendingIntent() {
    try {
      const raw = sessionStorage.getItem(PENDING_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  },

  consumePendingIntent() {
    const intent = this.peekPendingIntent()
    try {
      sessionStorage.removeItem(PENDING_KEY)
    } catch {
      // ignore
    }
    return intent
  },

  requireB2C(intent) {
    if (isB2CLoggedIn()) return { ok: true, session: getSession() }
    this.setPendingIntent(intent)
    return {
      ok: false,
      redirectTo: '/konto-auswaehlen',
      state: { next: intent?.next || '/konto', intent },
    }
  },
}

export default AuthService
