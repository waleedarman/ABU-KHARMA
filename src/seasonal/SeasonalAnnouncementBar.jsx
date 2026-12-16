import { useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { useSeasonalTheme } from './SeasonalThemeContext.js'
import snowflake from '../assets/welcome-game/christmas/icons/snowflake.svg'
import './SeasonalDecorations.css'

export default function SeasonalAnnouncementBar() {
  const { pathname } = useLocation()
  const { t, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const excluded = ['/bestellung', '/anmelden', '/registrieren', '/passwort-', '/admin', '/unternehmen/anfrage', '/unternehmen/konto']
  if (!isChristmas || excluded.some((path) => pathname.startsWith(path))) return null

  return (
    <div className="ak-seasonal-announcement" dir={isRtl ? 'rtl' : 'ltr'}>
      <img src={snowflake} alt="" aria-hidden="true" />
      <span>{t.seasonalAnnouncement}</span>
      <img src={snowflake} alt="" aria-hidden="true" />
    </div>
  )
}
