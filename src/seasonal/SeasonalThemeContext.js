import { createContext, useContext } from 'react'

export const SeasonalThemeContext = createContext('default')

export function useSeasonalTheme() {
  const activeTheme = useContext(SeasonalThemeContext)
  return { activeTheme, isChristmas: activeTheme === 'christmas' }
}
