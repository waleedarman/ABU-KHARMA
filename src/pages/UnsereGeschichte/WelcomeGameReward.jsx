import { siteImages } from '@ak-site/site-assets.js'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
const logo = siteImages['/images/brand/logo-horizontal.png']
import artwork from '@ak-welcome/images/nablus-game-artwork.png'
import tatreez from '@ak-welcome/images/tatreez-border.png'
import iconClose from '@ak-welcome/icons/close.png'
import iconArrow from '@ak-welcome/icons/arrow.png'
import trophy from '@ak-game/results/trophy.png'
import gift from '@ak-game/results/gift.png'
import { GAME_CONFIG } from '../../game/gameConfig'
import { useLanguage } from '../../i18n/LanguageContext'
import './WelcomeGameInvite.css'

function WelcomeGameReward({ score, discountPercent, onClose }) {
  const { t, tf, isRtl } = useLanguage()
  const displayScore = Math.max(0, Math.min(GAME_CONFIG.maxScore, Number(score) || 0))
  const discount = Math.max(
    0,
    Math.min(GAME_CONFIG.maxDiscountPercent, Number(discountPercent) || 0),
  )

  return createPortal(
    <div
      className="ak-welcome-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ak-welcome-reward-title"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <button
        type="button"
        className="ak-welcome-modal__backdrop"
        aria-label={t.storyGameClose}
        onClick={onClose}
      />

      <div className="ak-welcome-modal__panel ak-welcome-modal__panel--reward">
        <header className="ak-welcome-modal__header">
          <div className="ak-welcome-modal__brand">
            <img
              src={logo}
              alt="Abu Kharma Nablus — Since 1918"
              className="ak-welcome-modal__logo"
            />
            <span className="ak-welcome-modal__brand-rule" aria-hidden="true" />
            <p className="ak-welcome-modal__eyebrow">{t.storyGameRewardEyebrow}</p>
          </div>

          <button
            type="button"
            className="ak-welcome-modal__close"
            aria-label={t.storyGameClose}
            onClick={onClose}
          >
            <img src={iconClose} alt="" />
          </button>
        </header>

        <div className="ak-welcome-modal__body">
          <div className="ak-welcome-modal__art">
            <img src={artwork} alt={t.storyGameArtAlt} className="ak-welcome-modal__artwork" />
          </div>

          <div className="ak-welcome-modal__content">
            <h2 id="ak-welcome-reward-title" className="ak-welcome-modal__title">
              {tf('storyGameRewardTitle', { discount })}
            </h2>

            <p className="ak-welcome-modal__lead">{t.storyGameRewardLead}</p>

            <div className="ak-welcome-modal__reward-stats">
              <article className="ak-welcome-modal__reward-stat">
                <img src={trophy} alt="" />
                <div>
                  <p className="ak-welcome-modal__reward-label">{t.storyGameRewardScoreLabel}</p>
                  <p className="ak-welcome-modal__reward-value">
                    {displayScore} / {GAME_CONFIG.maxScore}
                  </p>
                </div>
              </article>
              <article className="ak-welcome-modal__reward-stat">
                <img src={gift} alt="" />
                <div>
                  <p className="ak-welcome-modal__reward-label">{t.storyGameRewardDiscountLabel}</p>
                  <p className="ak-welcome-modal__reward-value">
                    <span className="ak-welcome-modal__highlight">{discount}%</span>
                  </p>
                </div>
              </article>
            </div>

            <div className="ak-welcome-modal__actions">
              <Link to="/shop" className="ak-welcome-modal__play" onClick={onClose}>
                {t.storyGameRewardShopCta}
                <img src={iconArrow} alt="" aria-hidden="true" />
              </Link>
              <button type="button" className="ak-welcome-modal__later" onClick={onClose}>
                {t.storyGameRewardLater}
              </button>
            </div>
          </div>
        </div>

        <img src={tatreez} alt="" className="ak-welcome-modal__tatreez" aria-hidden="true" />
      </div>
    </div>,
    document.body,
  )
}

export default WelcomeGameReward