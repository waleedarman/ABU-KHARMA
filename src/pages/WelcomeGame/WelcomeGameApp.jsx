import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import WelcomeScreen from './WelcomeScreen'
import GameScreen from './GameScreen'
import ResultsScreen from './ResultsScreen'
import { createGameAudio } from '../../game/sound'
import { clearGameForceStart, peekGameForceStart } from '../../game/gameStorage'
import { AuthService, GameService } from '../../services'
import './WelcomeGame.css'

function isForceStartRequest(searchParams) {
  return searchParams?.get?.('start') === '1' || peekGameForceStart()
}

function WelcomeGameApp() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [audio] = useState(() => createGameAudio())
  const [eligible, setEligible] = useState(null)
  const [screen, setScreen] = useState('welcome')
  const [result, setResult] = useState({ score: 0, discountPercent: 0 })

  const loggedIn = AuthService.isB2CLoggedIn()

  useEffect(() => {
    return () => audio.dispose()
  }, [audio])

  useEffect(() => {
    if (!loggedIn) return undefined
    let alive = true
    GameService.isEligibleToPlay().then(async (check) => {
      if (!alive) return
      setEligible(check)
      const state = await GameService.getState()
      if (state?.completed) {
        setResult({ score: state.score, discountPercent: state.discountPercent })
        setScreen('results')
      } else if (isForceStartRequest(searchParams) && check.ok) {
        clearGameForceStart()
        audio.unlock()
        setScreen('playing')
        if (searchParams.get('start') === '1') navigate('/willkommensspiel', { replace: true })
      } else {
        setScreen('welcome')
      }
    })
    return () => {
      alive = false
    }
  }, [searchParams, audio, navigate, loggedIn])

  const handleStart = useCallback(async () => {
    const check = await GameService.isEligibleToPlay()
    setEligible(check)
    if (!check.ok) return
    audio.unlock()
    audio.playClick()
    clearGameForceStart()
    setScreen('playing')
  }, [audio])

  const handleComplete = useCallback(
    async ({ score, discountPercent }) => {
      const saved = await GameService.saveAttempt({ score, discountPercent })
      if (!saved.ok) {
        setScreen('results')
        return
      }
      const payload = {
        score: saved.state.score,
        discountPercent: saved.state.discountPercent,
      }
      setResult(payload)
      const pending = AuthService.peekPendingIntent()
      if (pending?.checkout) {
        navigate('/bestellung', { replace: true, state: pending.checkout })
        AuthService.consumePendingIntent()
        return
      }
      navigate('/unsere-geschichte', {
        replace: true,
        state: { welcomeGameReward: payload },
      })
    },
    [navigate],
  )

  const viewResults = useCallback(() => {
    audio.playClick()
    setScreen('results')
  }, [audio])

  const content = useMemo(() => {
    if (screen === 'playing') {
      return <GameScreen audio={audio} onComplete={handleComplete} />
    }
    if (screen === 'results') {
      return <ResultsScreen score={result.score} discountPercent={result.discountPercent} />
    }
    return (
      <WelcomeScreen
        onStart={handleStart}
        alreadyCompleted={Boolean(eligible && !eligible.ok && eligible.reason === 'already-played')}
        onViewResults={viewResults}
      />
    )
  }, [screen, audio, handleComplete, handleStart, result, viewResults, eligible])

  if (!loggedIn) {
    AuthService.setPendingIntent({ next: '/willkommensspiel', welcomeGameEligible: true })
    return <Navigate to="/anmelden" replace state={{ next: '/willkommensspiel' }} />
  }

  if (eligible && !eligible.ok && eligible.reason === 'already-purchased') {
    return (
      <main className="ak-wg-shell" style={{ padding: 48, textAlign: 'center' }}>
        <h1>Willkommensspiel</h1>
        <p>Der Erstabschlag gilt nur vor der ersten Bestellung.</p>
        <button type="button" onClick={() => navigate('/konto')}>
          Zum Konto
        </button>
      </main>
    )
  }

  return content
}

export default WelcomeGameApp
