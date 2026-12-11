import { siteImages } from '@ak-site/site-assets.js'
import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
const logo = siteImages['/images/brand/logo-horizontal.png']
import artwork from '@ak-welcome/images/nablus-game-artwork.png'
import tatreez from '@ak-welcome/images/tatreez-border.png'
import iconClose from '@ak-welcome/icons/close.png'
import iconSeed from '@ak-welcome/icons/seed.png'
import iconGift from '@ak-welcome/icons/gift.png'
import iconInstant from '@ak-welcome/icons/instant.png'
import iconArrow from '@ak-welcome/icons/arrow.png'
import { GAME_CONFIG } from '../../game/gameConfig'
import { markGameForceStart } from '../../game/gameStorage'
import { GameService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './WelcomeGameInvite.css'

function WelcomeGameInvite({ onClose }) {
  const navigate = useNavigate()
  const { t, tf, isRtl } = useLanguage()

  const benefits = useMemo(
    () => [
      { icon: iconSeed, label: t.storyGameBenefitSeeds },
      { icon: iconGift, label: t.storyGameBenefitDiscount },
      { icon: iconInstant, label: t.storyGameBenefitInstant },
    ],
    [t],
  )

  function handleStartGame() {
    markGameForceStart()
    // Dismiss modal without consuming pending checkout — game completion resumes it.
    if (typeof onClose === 'function') onClose({ resumeCheckout: false })
    navigate('/willkommensspiel?start=1')
  }

  return createPortal(
    <div
      className="ak-welcome-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ak-welcome-modal-title"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <button
        type="button"
        className="ak-welcome-modal__backdrop"
        aria-label={t.storyGameClose}
        onClick={onClose}
      />

      <div className="ak-welcome-modal__panel">
        <header className="ak-welcome-modal__header">
          <div className="ak-welcome-modal__brand">
            <img
              src={logo}
              alt="Abu Kharma Nablus — Since 1918"
              className="ak-welcome-modal__logo"
            />
            <span className="ak-welcome-modal__brand-rule" aria-hidden="true" />
            <p className="ak-welcome-modal__eyebrow">{t.storyGameInviteEyebrow}</p>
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
            <img
              src={artwork}
              alt={t.storyGameArtAlt}
              className="ak-welcome-modal__artwork"
            />
          </div>

          <div className="ak-welcome-modal__content">
            <h2 id="ak-welcome-modal-title" className="ak-welcome-modal__title">
              {t.storyGameInviteTitle}
            </h2>

            <p className="ak-welcome-modal__lead">{t.storyGameInviteLead}</p>

            <p className="ak-welcome-modal__offer">
              <span className="ak-welcome-modal__highlight">
                {tf('storyGameInviteOffer', { max: GAME_CONFIG.maxDiscountPercent })}
              </span>{' '}
              {t.storyGameInviteOfferSuffix}
            </p>

            <ul className="ak-welcome-modal__benefits">
              {benefits.map((item) => (
                <li key={item.label} className="ak-welcome-modal__benefit">
                  <img src={item.icon} alt="" className="ak-welcome-modal__benefit-icon" />
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>

            <div className="ak-welcome-modal__actions">
              <button type="button" className="ak-welcome-modal__play" onClick={handleStartGame}>
                {t.storyGamePlayNow}
                <img src={iconArrow} alt="" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ak-welcome-modal__later"
                onClick={() => {
                  GameService.markInviteSkipped()
                  onClose()
                }}
              >
                {t.storyGamePlayLater}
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

export default WelcomeGameInvite