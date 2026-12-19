import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getSession, isB2BLoggedIn, isB2CLoggedIn } from '../auth/mockAuth'
import { useLanguage } from '../i18n/LanguageContext'
import './SignInPromoBar.css'

const DISMISS_KEY = 'ak-signin-promo-dismissed'
const HIDDEN_PREFIXES = [
  '/anmelden',
  '/registrieren',
  '/passwort-',
  '/admin',
  '/logistik',
  '/konto-auswaehlen',
  '/bestellung',
  '/unternehmen/anmelden',
  '/unternehmen/anfrage',
]

function SignInPromoBar() {
  const { pathname } = useLocation()
  const { t, isRtl } = useLanguage()
  const [authTick, setAuthTick] = useState(0)
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    const refresh = () => setAuthTick((n) => n + 1)
    window.addEventListener('abu-kharma-auth-change', refresh)
    return () => window.removeEventListener('abu-kharma-auth-change', refresh)
  }, [])

  const loggedIn = useMemo(() => {
    void authTick
    void getSession()
    return isB2CLoggedIn() || isB2BLoggedIn()
  }, [pathname, authTick])

  const hiddenRoute = HIDDEN_PREFIXES.some((path) => pathname.startsWith(path))

  const features = useMemo(
    () =>
      [t.signInPromoFeatureLoyalty, t.signInPromoFeatureGame, t.signInPromoFeatureOrders, t.signInPromoFeatureGift].filter(
        Boolean,
      ),
    [t],
  )

  if (dismissed || loggedIn || hiddenRoute || features.length === 0) return null

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* ignore */
    }
    setDismissed(true)
  }

  const loop = [...features, ...features]

  return (
    <div className="ak-signin-promo" dir={isRtl ? 'rtl' : 'ltr'} role="region" aria-label={t.signInPromoAria}>
      <div className="ak-signin-promo__inner">
        <p className="ak-signin-promo__lead">
          <span className="ak-signin-promo__mark" aria-hidden="true" />
          {t.signInPromoLead}
        </p>

        <div className="ak-signin-promo__rail" aria-hidden="true">
          <div className="ak-signin-promo__track">
            {loop.map((item, index) => (
              <span key={`${item}-${index}`} className="ak-signin-promo__chip">
                {item}
              </span>
            ))}
          </div>
        </div>

        <ul className="ak-signin-promo__features">
          {features.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <Link to="/konto-auswaehlen" className="ak-signin-promo__cta">
          {t.signInPromoCta || t.navSignIn}
        </Link>

        <button type="button" className="ak-signin-promo__close" onClick={dismiss} aria-label={t.navClose}>
          ×
        </button>
      </div>
    </div>
  )
}

export default SignInPromoBar
