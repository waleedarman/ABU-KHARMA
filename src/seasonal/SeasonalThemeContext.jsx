import { useEffect, useMemo, useState } from 'react'
import { AdminService } from '../services'
import { SeasonalThemeContext } from './SeasonalThemeContext.js'

export function SeasonalThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => AdminService.getSettings()?.seasonal?.activeTheme || 'default')

  useEffect(() => {
    const sync = () => setTheme(AdminService.getSettings()?.seasonal?.activeTheme || 'default')
    sync()
    return AdminService.subscribe(sync)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.seasonalTheme = theme
    return () => delete document.documentElement.dataset.seasonalTheme
  }, [theme])

  const value = useMemo(() => theme, [theme])
  return (
    <SeasonalThemeContext.Provider value={value}>
      {children}
    </SeasonalThemeContext.Provider>
  )
}
