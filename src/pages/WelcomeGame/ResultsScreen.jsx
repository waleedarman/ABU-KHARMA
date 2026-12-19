import { useNavigate } from 'react-router-dom'
import { GAME_CONFIG } from '../../game/gameConfig'
import { getSeasonalTheme } from '../../game/seasonalThemes'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'

function ResultsScreen({ score, discountPercent, highestCompletedLevel = 0, verified = false }) {
  const navigate = useNavigate()
  const { t, tf, isRtl } = useLanguage()
  const { activeTheme } = useSeasonalTheme()
  const theme = getSeasonalTheme(activeTheme)
  const displayScore = Math.max(0, Math.min(GAME_CONFIG.maxScore, Number(score) || 0))
  const discount = verified
    ? Math.max(0, Math.min(GAME_CONFIG.maxDiscountPercent, Number(discountPercent) || 0))
    : 0
  const won = verified && discount > 0

  const goShop = () => navigate('/shop', { replace: true })

  return (
    <div className="ak-wg-pause ak-wg-reward-overlay" dir={isRtl ? 'rtl' : 'ltr'} onClick={goShop}>
      <section
        className="ak-wg-modal ak-wg-reward-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wg-reward-title"
        onClick={(event) => event.stopPropagation()}
      >
        <img className="ak-wg-reward-card__logo" src={theme.assets.logo} alt="Abu Kharma" />
        <p className="ak-wg-modal__eyebrow">{won ? t.storyGameRewardEyebrow : t.gameRewardNoDiscountTitle}</p>
        <h2 id="wg-reward-title">
          {won ? tf('storyGameRewardTitle', { discount }) : t.gameResultsLead}
        </h2>
        {won ? (
          <p className="ak-wg-reward-card__lead">{t.gameRewardCheckoutHint}</p>
        ) : (
          <p className="ak-wg-reward-card__lead">{t.gameRewardUnverified}</p>
        )}

        <div className="ak-wg-reward-card__stats">
          <div>
            <span>{t.storyGameRewardScoreLabel}</span>
            <strong>
              {displayScore}
              <small> / {GAME_CONFIG.maxScore}</small>
            </strong>
          </div>
          <div>
            <span>{t.storyGameRewardDiscountLabel}</span>
            <strong className={won ? 'is-win' : ''}>{discount}%</strong>
          </div>
        </div>

        {won && (
          <p className="ak-wg-verified">
            {tf('gameRewardOnceHint', { discount })}
          </p>
        )}

        {highestCompletedLevel > 0 && (
          <p className="ak-wg-reward-card__level">
            {t.gameHighestLevel}: {highestCompletedLevel}
          </p>
        )}

        <div className="ak-wg-stage-actions">
          <button type="button" className="ak-wg-btn" onClick={goShop}>
            {t.storyGameRewardShopCta} <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>
    </div>
  )
}

export default ResultsScreen
