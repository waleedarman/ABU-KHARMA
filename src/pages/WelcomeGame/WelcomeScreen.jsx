import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getSeasonalTheme } from '../../game/seasonalThemes'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'

export default function WelcomeScreen({ onPlay }) {
  const { t, isRtl } = useLanguage()
  const [showRules, setShowRules] = useState(false)
  const { activeTheme, isChristmas } = useSeasonalTheme()
  const theme = getSeasonalTheme(activeTheme)
  const gameTitle = isChristmas ? t.gameWelcomeTitle : t.gameClassicTitle
  const gameIntro = isChristmas ? t.gameWelcomeText : t.gameClassicText
  return (
    <main className="ak-wg-welcome-season" dir={isRtl ? 'rtl' : 'ltr'} style={{ '--welcome-bg': `url("${theme.assets.background}")` }}>
      {isChristmas && (
        <div className="ak-wg-welcome-season__snow" aria-hidden="true">
          {Array.from({ length: 20 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 47 + 4) % 100}%`, animationDelay: `${i * -0.7}s` }} />
          ))}
        </div>
      )}
      {isChristmas && <img className="ak-wg-welcome-season__logo" src={theme.assets.logo} alt="Abu Kharma — Nablus since 1918" />}
      <section className="ak-wg-welcome-season__card">
        {isChristmas && <div className="ak-wg-welcome-season__eyebrow">✦ {t.gameWelcomeTitle} ✦</div>}
        <h1>{gameTitle}</h1>
        <p>{gameIntro}</p>
        <img className="ak-wg-welcome-season__hero" src={theme.assets.heroIdle} alt="" />
        <div className="ak-wg-welcome-season__actions">
          <button className="ak-wg-btn" onClick={onPlay}>
            {t.gameWelcomePlay}
          </button>
          <button className="ak-wg-btn ak-wg-btn--ghost" onClick={() => setShowRules(true)}>
            {t.gameWelcomeInstructions}
          </button>
        </div>
        <Link className="ak-wg-welcome-season__skip" to="/shop">
          {t.gameWelcomeSkip}
        </Link>
      </section>
      {showRules && (
        <div className="ak-wg-pause" onClick={() => setShowRules(false)}>
          <section className="ak-wg-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>{isChristmas ? t.gameInfoTitle : t.gameClassicTitle}</h2>
            <p>{t.gameInfoIntro}</p>
            <ul>
              <li>
                <img src={theme.assets.blackSeed} alt="" />
                {t.gameInfoBlackSeed}
              </li>
              <li>
                <img src={theme.assets.goldenSeed} alt="" />
                {t.gameInfoGoldenSeed}
              </li>
              <li>
                <img src={theme.assets.gift} alt="" />
                {t.gameInfoGift}
              </li>
              <li>
                <img src={theme.assets.heart} alt="" />
                {t.gameInfoHeart}
              </li>
              <li>{t.gameInfoHazard}</li>
            </ul>
            <button className="ak-wg-btn" onClick={() => setShowRules(false)}>
              {t.storyGameClose}
            </button>
          </section>
        </div>
      )}
    </main>
  )
}
