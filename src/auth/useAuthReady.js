import { useEffect, useState } from 'react'
import {
  getSession,
  isB2BLoggedIn,
  isB2CLoggedIn,
  waitForAuthReady,
} from './mockAuth'

/**
 * Wait for Supabase session restore before auth-gated redirects.
 * Prevents false logouts on hard navigation / refresh.
 */
export function useAuthReady() {
  const [ready, setReady] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    waitForAuthReady().then(() => {
      if (!alive) return
      setReady(true)
      setTick((n) => n + 1)
    })
    const refresh = () => setTick((n) => n + 1)
    window.addEventListener('abu-kharma-auth-change', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      alive = false
      window.removeEventListener('abu-kharma-auth-change', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  // tick forces re-read after auth events / ready
  void tick
  const session = getSession()
  return {
    ready,
    session,
    isLoggedIn: Boolean(session),
    isB2C: isB2CLoggedIn(),
    isB2B: isB2BLoggedIn(),
  }
}

export default useAuthReady
