import { siteImages } from '@ak-site/site-assets.js'
import { Link, useNavigate } from 'react-router-dom'
const logo = siteImages['/images/brand/logo-vertical.png']
import divider from '@ak-game/shared/botanical-divider.png'
import tatreez from '@ak-game/shared/tatreez-border.png'
import heritage from '@ak-game/results/heritage-art.png'
import playerSprite from '@ak-game/game/player.png'
import blackSeed from '@ak-game/game/black-seed.png'
import goldenSeed from '@ak-game/game/golden-seed.png'
import gift from '@ak-game/results/gift.png'
import { GAME_CONFIG } from '../../game/gameConfig'
import { AuthService, GameService } from '../../services'

function WelcomeScreen({ onStart, alreadyCompleted, onViewResults }) {
  const navigate = useNavigate()

  function handleSkip(event) {
    event.preventDefault()
    GameService.markInviteSkipped()
    const pending = AuthService.consumePendingIntent()
    if (pending?.checkout) {
      navigate('/bestellung', { state: pending.checkout })
      return
    }
    if (typeof pending?.next === 'string' && pending.next) {
      navigate(pending.next)
      return
    }
    navigate('/shop')
  }

  return (
    <main className="ak-wg-shell">
      <div className="ak-wg-frame ak-wg-welcome">
        <div className="ak-wg-welcome__art" aria-hidden="true">
          <img src={heritage} alt="" className="ak-wg-welcome__heritage" />
          <div className="ak-wg-welcome__fade" />
        </div>

        <div className="ak-wg-welcome__panel">
          <div className="ak-wg-welcome__card">
            <img src={logo} alt="Abu Kharma Nablus — Since 1918" className="ak-wg-logo" />
            <h1 className="ak-wg-title">Willkommen!</h1>
            <img src={divider} alt="" className="ak-wg-divider" />
            <p className="ak-wg-subtitle">
              Starten Sie das ABU KHARMA Spiel und ernten Sie Schwarzkümmelsamen, um einen
              exklusiven Rabatt auf Ihre <strong>erste Bestellung</strong> zu erhalten!
            </p>

            <div className="ak-wg-welcome__body">
              <div className="ak-wg-welcome__hero-char" aria-hidden="true">
                <img src={playerSprite} alt="" />
              </div>

              <ul className="ak-wg-welcome__tips">
                <li>
                  <span className="ak-wg-welcome__tip-icon">
                    <img src={blackSeed} alt="" />
                  </span>
                  <span>
                    Sammeln Sie so viele Schwarzkümmelsamen wie möglich (+
                    {GAME_CONFIG.points.black}, goldene Samen +{GAME_CONFIG.points.golden}).
                  </span>
                </li>
                <li>
                  <span className="ak-wg-welcome__tip-icon">
                    <img src={gift} alt="" />
                  </span>
                  <span>
                    Erreichen Sie eine höhere Punktzahl für einen größeren Rabatt (bis zu{' '}
                    {GAME_CONFIG.maxDiscountPercent}%).
                  </span>
                </li>
                <li>
                  <span className="ak-wg-welcome__tip-icon">
                    <img src={goldenSeed} alt="" />
                  </span>
                  <span>
                    Das Spiel kann nur einmal pro Konto gespielt werden. Vermeiden Sie Steine.
                  </span>
                </li>
              </ul>
            </div>

            {alreadyCompleted ? (
              <>
                <p className="ak-wg-welcome__locked">
                  Ihr Spielversuch ist bereits abgeschlossen und kann nicht wiederholt werden.
                </p>
                <button type="button" className="ak-wg-btn" onClick={onViewResults}>
                  Ergebnis ansehen <span aria-hidden="true">→</span>
                </button>
                <Link to="/shop" className="ak-wg-btn ak-wg-btn--ghost">
                  Zum Shop
                </Link>
              </>
            ) : (
              <>
                <button type="button" className="ak-wg-btn" onClick={onStart}>
                  <span aria-hidden="true">▶</span> Jetzt spielen
                </button>
                <button type="button" className="ak-wg-btn ak-wg-btn--ghost" onClick={handleSkip}>
                  Überspringen
                </button>
              </>
            )}
          </div>
        </div>

        <img src={tatreez} alt="" className="ak-wg-tatreez" aria-hidden="true" />
      </div>
    </main>
  )
}

export default WelcomeScreen
