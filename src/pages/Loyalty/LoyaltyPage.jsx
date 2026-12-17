import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import headingBg from '@ak-loyalty/heading-background.webp'
import bookletEmpty from '@ak-loyalty/booklet-scene-empty.webp'
import stampsIcon from '@ak-loyalty/status-stamps-icon.png'
import giftIcon from '@ak-loyalty/status-gift-icon.png'
import { STAMP_SLOTS, SCENE_ASPECT } from '../../loyalty/stampAssets'
import { AuthService, LoyaltyService } from '../../services'
import { useAuthReady } from '../../auth/useAuthReady'
import { useLanguage } from '../../i18n/LanguageContext'
import './LoyaltyPage.css'

function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 7h13l-1.35 7.9a1.4 1.4 0 0 1-1.38 1.15H9.15a1.4 1.4 0 0 1-1.38-1.15L6.3 4.6H4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="20" r="1.15" fill="currentColor" />
      <circle cx="16.8" cy="20" r="1.15" fill="currentColor" />
    </svg>
  )
}

function LoyaltyPage() {
  const { t, tf, isRtl } = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { ready: authReady, isB2C } = useAuthReady()
  const loggedIn = isB2C
  const [loyalty, setLoyalty] = useState(null)
  const [animatingIds, setAnimatingIds] = useState([])
  const prevVisible = useRef(0)

  useEffect(() => {
    if (!authReady || !loggedIn) return undefined
    let alive = true
    LoyaltyService.getStateAsync().then((state) => {
      if (alive) {
        setLoyalty(state)
        prevVisible.current = LoyaltyService.getVisibleStampCount(state)
      }
    })
    return LoyaltyService.subscribe(() => {
      LoyaltyService.getStateAsync().then((state) => {
        if (alive) setLoyalty(state)
      })
    })
  }, [authReady, loggedIn])

  useEffect(() => {
    if (!loggedIn) return undefined
    const setTo = searchParams.get('set')
    if (setTo == null || setTo === '') return undefined
    LoyaltyService.setStamps(Number(setTo)).then((next) => {
      setLoyalty(next)
      prevVisible.current = 0
      navigate('/treueprogramm', { replace: true })
    })
    return undefined
  }, [searchParams, navigate, loggedIn])

  const loyaltyCfg = LoyaltyService.getConfig()
  const milestone = loyaltyCfg.freeBottleMilestone
  const loyaltyState = loyalty || LoyaltyService.getState()
  const visible = loggedIn ? LoyaltyService.getVisibleStampCount(loyaltyState) : 0
  const ready = loggedIn ? LoyaltyService.isFreeBottleReady(loyaltyState) : false
  const remaining = Math.max(0, milestone - visible)
  const discountUnlocked = Boolean(loyaltyState?.rewards?.discountUnlocked)

  useEffect(() => {
    if (visible > prevVisible.current) {
      const gained = []
      for (let i = prevVisible.current + 1; i <= visible; i += 1) gained.push(i)
      setAnimatingIds(gained)
      const timer = window.setTimeout(() => setAnimatingIds([]), 1200)
      prevVisible.current = visible
      return () => window.clearTimeout(timer)
    }
    prevVisible.current = visible
    return undefined
  }, [visible])

  const statusCopy = useMemo(() => {
    if (!loggedIn) return t.loyaltyStatusGuest
    if (ready) return t.loyaltyStatusReady
    if (discountUnlocked && remaining > 0) {
      return tf('loyaltyStatusDiscountRemaining', { remaining })
    }
    if (remaining === 1) return t.loyaltyStatusOneLeft
    return tf('loyaltyStatusRemaining', { remaining })
  }, [loggedIn, ready, remaining, discountUnlocked, t, tf])

  async function handleRedeem() {
    if (!ready) {
      navigate('/shop')
      return
    }
    const result = await LoyaltyService.reserveFreeBottle()
    if (!result.ok) return
    setLoyalty(result.state)
    navigate('/bestellung', {
      state: {
        productId: 'gefiltert',
        qty: 1,
        sizeId: loyaltyCfg.freeBottleSizeId,
        sizeLabel: '250 ml',
        price: '0,00 €',
        loyaltyReward: true,
      },
    })
  }

  if (!authReady) {
    return <main className="ak-loyalty" dir={isRtl ? 'rtl' : 'ltr'} aria-busy="true" />
  }

  if (!loggedIn) {
    return <Navigate to="/anmelden" replace state={{ next: '/treueprogramm' }} />
  }

  return (
    <main className="ak-loyalty" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-loyalty__stage">
        <header className="ak-loyalty__heading" aria-labelledby="ak-loyalty-title">
          <img src={headingBg} alt="" className="ak-loyalty__heading-bg" aria-hidden="true" />
          <div className="ak-loyalty__heading-copy">
            <p className="ak-loyalty__eyebrow">
              <span className="ak-loyalty__rule" aria-hidden="true" />
              {t.loyaltyEyebrow}
              <span className="ak-loyalty__rule" aria-hidden="true" />
            </p>
            <h1 id="ak-loyalty-title" className="ak-loyalty__title">
              {loggedIn ? t.loyaltyTitleLoggedIn : t.loyaltyTitleGuest}
            </h1>
            <p className="ak-loyalty__tagline">
              {tf('loyaltyTagline', {
                milestone,
                discountMilestone: loyaltyCfg.discountMilestone,
              })}
            </p>
          </div>
        </header>

        <section className="ak-loyalty__scene-wrap" aria-label={t.loyaltySceneAria}>
          <div className="ak-loyalty__scene" style={{ aspectRatio: SCENE_ASPECT }}>
            <img
              src={bookletEmpty}
              alt={t.loyaltyBookletAlt}
              className="ak-loyalty__booklet"
              draggable={false}
            />

            {loggedIn
              ? STAMP_SLOTS.map((slot) => {
                  const filled = visible >= slot.id
                  const isNew = animatingIds.includes(slot.id)
                  return (
                    <div
                      key={slot.id}
                      className={`ak-loyalty__slot${filled ? ' is-filled' : ''}${isNew ? ' is-new' : ''}`}
                      style={{
                        left: `${slot.left}%`,
                        top: `${slot.top}%`,
                        width: `${slot.width}%`,
                        height: `${slot.height}%`,
                      }}
                    >
                      <span className="ak-loyalty__slot-ring" aria-hidden="true" />
                      {filled ? <img src={slot.src} alt="" className="ak-loyalty__stamp" /> : null}
                    </div>
                  )
                })
              : null}
          </div>
        </section>

        <div className="ak-loyalty__panel" role="status">
          <div className="ak-loyalty__panel-item">
            <img src={stampsIcon} alt="" />
            <p>
              {loggedIn ? (
                <>
                  <strong>
                    {visible} / {milestone}
                  </strong>{' '}
                  {t.loyaltyStampsCollected}
                </>
              ) : (
                <strong>{t.loyaltyLoginForCard}</strong>
              )}
            </p>
          </div>

          <div className="ak-loyalty__panel-item ak-loyalty__panel-item--status">
            <img src={giftIcon} alt="" />
            <p>
              <strong>{statusCopy}</strong>
            </p>
          </div>

          <div className="ak-loyalty__panel-actions">
            {!loggedIn ? (
              <Link to="/anmelden" className="ak-loyalty__cta" state={{ next: '/treueprogramm' }}>
                {t.loyaltySignInCta}
                <span aria-hidden="true">→</span>
              </Link>
            ) : ready ? (
              <button type="button" className="ak-loyalty__cta" onClick={handleRedeem}>
                <CartIcon />
                {t.loyaltyRedeemFree}
                <span aria-hidden="true">→</span>
              </button>
            ) : (
              <Link to="/shop" className="ak-loyalty__cta">
                {t.navContinueShopping}
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}

export default LoyaltyPage
