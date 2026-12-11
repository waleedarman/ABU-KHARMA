import { siteImages } from '@ak-site/site-assets.js'
import { Link } from 'react-router-dom'
const logo = siteImages['/images/brand/logo-vertical.png']
import divider from '@ak-game/shared/botanical-divider.png'
import tatreez from '@ak-game/shared/tatreez-border.png'
import heritage from '@ak-game/results/heritage-art.png'
import trophy from '@ak-game/results/trophy.png'
import gift from '@ak-game/results/gift.png'
import infoIcon from '@ak-game/results/info-icon.png'
import couponLogo from '@ak-game/results/coupon-logo.png'
import couponLeaf from '@ak-game/results/coupon-leaf.png'
import { GAME_CONFIG } from '../../game/gameConfig'

function ResultsScreen({ score, discountPercent }) {
  const displayScore = Math.max(0, Math.min(GAME_CONFIG.maxScore, Number(score) || 0))
  const discount = Math.max(
    0,
    Math.min(GAME_CONFIG.maxDiscountPercent, Number(discountPercent) || 0),
  )

  return (
    <main className="ak-wg-shell">
      <div className="ak-wg-frame ak-wg-results">
        <div className="ak-wg-results__art" aria-hidden="true">
          <img src={heritage} alt="" className="ak-wg-results__heritage" />
          <div className="ak-wg-results__fade" />
        </div>

        <div className="ak-wg-results__panel">
          <img src={logo} alt="Abu Kharma Nablus — Since 1918" className="ak-wg-logo" />
          <h1 className="ak-wg-title">Herzlichen Glückwunsch!</h1>
          <img src={divider} alt="" className="ak-wg-divider" />
          <p className="ak-wg-subtitle">
            Sie haben das ABU KHARMA Willkommensspiel erfolgreich abgeschlossen.
          </p>

          <div className="ak-wg-stats">
            <article className="ak-wg-stat">
              <img src={trophy} alt="" className="ak-wg-stat__icon" />
              <p className="ak-wg-stat__label">Ihre Punktzahl</p>
              <p className="ak-wg-stat__value">
                {displayScore} / {GAME_CONFIG.maxScore}
              </p>
            </article>
            <article className="ak-wg-stat">
              <img src={gift} alt="" className="ak-wg-stat__icon" />
              <p className="ak-wg-stat__label">Ihr Willkommensrabatt</p>
              <p className="ak-wg-stat__value">{discount}%</p>
            </article>
          </div>

          <div className="ak-wg-coupon" aria-label={`${discount}% Rabattgutschein`}>
            <div className="ak-wg-coupon__brand">
              <img src={couponLogo} alt="Abu Kharma" />
            </div>
            <div className="ak-wg-coupon__offer">
              <p className="ak-wg-coupon__percent">{discount}% Rabatt</p>
              <p className="ak-wg-coupon__note">Nur für Ihren ersten Einkauf</p>
            </div>
            <div className="ak-wg-coupon__stub">
              <img src={couponLeaf} alt="" />
            </div>
          </div>

          <div className="ak-wg-info">
            <img src={infoIcon} alt="" />
            <p>Ihr Spielversuch ist abgeschlossen und kann nicht wiederholt werden.</p>
          </div>

          <Link to="/shop" className="ak-wg-btn">
            Jetzt einkaufen <span aria-hidden="true">→</span>
          </Link>
        </div>

        <img src={tatreez} alt="" className="ak-wg-tatreez" aria-hidden="true" />
      </div>
    </main>
  )
}

export default ResultsScreen
