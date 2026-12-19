import { useEffect, useMemo, useRef, useState } from 'react'
import { AdminService } from '../services'
import { createGameAudio } from '../game/sound'
import { SeasonalThemeContext } from './SeasonalThemeContext.js'

export const SEASONAL_CHANGE_EVENT = 'abu-kharma-seasonal-change'

export function SeasonalThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => AdminService.getSettings()?.seasonal?.activeTheme || 'default')
  const prevThemeRef = useRef(theme)
  const audioRef = useRef(null)

  useEffect(() => {
    let alive = true
    async function pull() {
      try {
        await AdminService.loadRemoteSettings?.()
      } catch {
        // keep cached theme
      }
      if (!alive) return
      setTheme(AdminService.getSettings()?.seasonal?.activeTheme || 'default')
    }
    pull()
    const onLocal = () => setTheme(AdminService.getSettings()?.seasonal?.activeTheme || 'default')
    window.addEventListener(SEASONAL_CHANGE_EVENT, onLocal)
    const poll = window.setInterval(pull, 45_000)
    // Offline mockDb only — never open order Realtime on the public storefront.
    const unsub = import.meta.env.VITE_SUPABASE_URL ? null : AdminService.subscribe(onLocal)
    return () => {
      alive = false
      window.removeEventListener(SEASONAL_CHANGE_EVENT, onLocal)
      window.clearInterval(poll)
      unsub?.()
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.seasonalTheme = theme
    return () => delete document.documentElement.dataset.seasonalTheme
  }, [theme])

  useEffect(() => {
    const prev = prevThemeRef.current
    prevThemeRef.current = theme
    if (prev !== 'christmas' && theme === 'christmas') {
      if (!audioRef.current) audioRef.current = createGameAudio()
      audioRef.current.unlock?.()
      audioRef.current.playChristmasMode?.()
    }
  }, [theme])

  useEffect(() => () => audioRef.current?.dispose?.(), [])

  const value = useMemo(() => theme, [theme])
  return (
    <SeasonalThemeContext.Provider value={value}>
      {children}
    </SeasonalThemeContext.Provider>
  )
}
