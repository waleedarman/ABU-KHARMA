import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Hero from './Hero'
import Products from './Products'
import DiscoverQizha from './DiscoverQizha'
import Heritage from './Heritage'
import PathToGermany from './PathToGermany'
import ForBusiness from './ForBusiness'
import RecipesAi from './RecipesAi'
import FaqSection from './FaqSection'
import SectionDivider from './SectionDivider'
import WelcomeGameInvite from './WelcomeGameInvite'
import WelcomeGameReward from './WelcomeGameReward'
import { AuthService, GameService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './UnsereGeschichte.css'
import './HeroHome.css'

const INVITE_DISMISS_KEY = 'abu-kharma-game-invite-dismissed'

function UnsereGeschichte() {
  const { isRtl } = useLanguage()
  const { hash, state } = useLocation()
  const navigate = useNavigate()
  const [showInvite, setShowInvite] = useState(false)
  const [reward, setReward] = useState(null)
  const [resumeAfterInvite, setResumeAfterInvite] = useState(null)

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    const id = hash.replace('#', '')
    const target = document.getElementById(id)
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }, [hash])

  useEffect(() => {
    let alive = true
    async function maybeInvite() {
      if (!AuthService.isB2CLoggedIn()) {
        if (alive) setShowInvite(false)
        return
      }
      const eligible = await GameService.isEligibleToPlay()
      if (!alive) return
      if (!eligible.ok) {
        setShowInvite(false)
        return
      }
      if (state?.welcomeGameInvite) {
        try {
          sessionStorage.removeItem(INVITE_DISMISS_KEY)
        } catch {
          // ignore
        }
        setShowInvite(true)
        setResumeAfterInvite({
          checkout: state.afterAuthCheckout || null,
          next: state.afterAuthNext || null,
        })
        navigate('.', { replace: true, state: null })
        return
      }
      try {
        if (sessionStorage.getItem(INVITE_DISMISS_KEY) === '1') {
          setShowInvite(false)
          return
        }
      } catch {
        // ignore
      }
    }
    maybeInvite()

    if (state?.welcomeGameReward) {
      setShowInvite(false)
      setReward(state.welcomeGameReward)
      navigate('.', { replace: true, state: null })
    }
    return () => {
      alive = false
    }
  }, [state, navigate])

  useEffect(() => {
    const open = showInvite || Boolean(reward)
    if (!open) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [showInvite, reward])

  function closeInvite({ resumeCheckout = true } = {}) {
    try {
      sessionStorage.setItem(INVITE_DISMISS_KEY, '1')
    } catch {
      // ignore
    }
    setShowInvite(false)
    if (!resumeCheckout) return
    const pending = AuthService.consumePendingIntent()
    const checkout = resumeAfterInvite?.checkout || pending?.checkout
    const next = resumeAfterInvite?.next
    setResumeAfterInvite(null)
    if (checkout) {
      navigate('/bestellung', { state: checkout })
      return
    }
    if (next) navigate(next)
  }

  function closeReward() {
    setReward(null)
  }

  return (
    <main className="ak-story-page" dir={isRtl ? 'rtl' : 'ltr'}>
      <Hero />
      <SectionDivider />
      <Products />
      <SectionDivider />
      <DiscoverQizha />
      <SectionDivider />
      <Heritage />
      <SectionDivider />
      <PathToGermany />
      <SectionDivider />
      <ForBusiness />
      <SectionDivider />
      <RecipesAi />
      <SectionDivider />
      <FaqSection />
      {showInvite ? <WelcomeGameInvite onClose={closeInvite} /> : null}
      {reward ? (
        <WelcomeGameReward
          score={reward.score}
          discountPercent={reward.discountPercent}
          onClose={closeReward}
        />
      ) : null}
    </main>
  )
}

export default UnsereGeschichte
