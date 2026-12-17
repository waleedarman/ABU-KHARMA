import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import GameScreen from './GameScreen'
import ResultsScreen from './ResultsScreen'
import WelcomeScreen from './WelcomeScreen'
import { createGameAudio } from '../../game/sound'
import { clearGameForceStart } from '../../game/gameStorage'
import { AuthService, GameService } from '../../services'
import { useAuthReady } from '../../auth/useAuthReady'
import { useLanguage } from '../../i18n/LanguageContext'
import { getSeasonalTheme } from '../../game/seasonalThemes'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'
import './WelcomeGame.css'

function WelcomeGameApp() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const autoStartRef = useRef(searchParams.get('start') === '1')
  const [audio] = useState(() => createGameAudio())
  const [screen, setScreen] = useState('loading')
  const [eligibility, setEligibility] = useState(null)
  const [result, setResult] = useState({ score: 0, discountPercent: 0, highestCompletedLevel: 0, verified: false })
  const { t } = useLanguage()
  const { activeTheme } = useSeasonalTheme()
  const theme = getSeasonalTheme(activeTheme)

  const { ready, isB2C } = useAuthReady()
  const loggedIn = isB2C

  useEffect(() => {
    return () => audio.dispose()
  }, [audio])

  useEffect(() => {
    if (!ready || !loggedIn) return undefined
    let alive = true
    GameService.isEligibleToPlay().then(async (check) => {
      if (!alive) return
      setEligibility(check)
      const state = await GameService.getState()
      if (!alive) return
      if (state?.completed) {
        const savedDiscount = Number(state.discountPercent) || 0
        const oldSavedReward = !state.rewardStatus && savedDiscount > 0
        setResult({ score: state.score, discountPercent: savedDiscount, highestCompletedLevel: state.highestCompletedLevel || (savedDiscount >= 15 ? 3 : savedDiscount >= 10 ? 2 : savedDiscount >= 5 ? 1 : 0), verified: state.rewardStatus === 'validated' || oldSavedReward })
        setScreen('results')
      } else if (check.ok) {
        clearGameForceStart()
        if (autoStartRef.current) {
          autoStartRef.current = false
          audio.unlock()
          setScreen('playing')
          navigate('/willkommensspiel', { replace: true })
        } else setScreen('welcome')
      } else {
        setScreen('unavailable')
      }
    })
    return () => {
      alive = false
    }
  }, [audio, navigate, ready, loggedIn])

  const handleComplete = useCallback(
    async ({ score, levelScores }) => {
      const saved = await GameService.saveAttempt({ score, levelScores })
      if (!saved.ok) {
        setResult({ score, discountPercent: 0, highestCompletedLevel: 0, verified: false })
        setScreen('results')
        return
      }
      const payload = {
        score: saved.state.score,
        discountPercent: saved.state.discountPercent,
        highestCompletedLevel: saved.state.highestCompletedLevel || 0,
        verified: saved.state.rewardStatus === 'validated',
      }
      setResult(payload)
      const pending = AuthService.peekPendingIntent()
      if (pending?.checkout) {
        navigate('/bestellung', { replace: true, state: pending.checkout })
        AuthService.consumePendingIntent()
        return
      }
      setScreen('results')
    },
    [navigate],
  )

  if (!ready) {
    return <main className="ak-wg-shell" aria-busy="true" />
  }

  if (!loggedIn) {
    AuthService.setPendingIntent({ next: '/willkommensspiel', welcomeGameEligible: true })
    return <Navigate to="/anmelden" replace state={{ next: '/willkommensspiel' }} />
  }

  const beginGame = () => {
    audio.unlock()
    setScreen('playing')
  }

  if (eligibility && !eligibility.ok && eligibility.reason === 'already-purchased') {
    return (
      <main className="ak-wg-shell" style={{ padding: 48, textAlign: 'center' }}>
        <h1>{t.gameWelcomeTitle}</h1>
        <p>{t.gameFirstPurchaseOnly}</p>
        <button type="button" onClick={() => navigate('/konto')}>
          Zum Konto
        </button>
      </main>
    )
  }

  if (screen === 'welcome') return <WelcomeScreen onPlay={beginGame} />
  if (screen === 'loading') {
    return (
      <main className="ak-wg-loading" aria-live="polite">
        {theme.assets.logo && <img src={theme.assets.logo} alt="Abu Kharma" />}
        <span className="ak-wg-loading__spinner" aria-hidden="true" />
        <p>{t.gameLoading}</p>
      </main>
    )
  }
  if (screen === 'playing') return <GameScreen audio={audio} onComplete={handleComplete} />
  if (screen === 'results') return <ResultsScreen {...result} />
  if (screen === 'unavailable') {
    return (
      <main className="ak-wg-shell" style={{ padding: 48, textAlign: 'center' }}>
        <h1>{t.gameWelcomeTitle}</h1>
        <p>{t.gameUnavailable}</p>
      </main>
    )
  }
  return null
}

export default WelcomeGameApp

