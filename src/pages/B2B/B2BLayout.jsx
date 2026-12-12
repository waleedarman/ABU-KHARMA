import { siteImages } from '@ak-site/site-assets.js'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatedOutlet } from '../../components/PageTransition'
import { useEffect, useMemo, useRef, useState } from 'react'
const logo = siteImages['/images/brand/logo-horizontal.png']
import { useLanguage } from '../../i18n/LanguageContext'
import { AuthService, CommercialLeadService, CommercialOrderService } from '../../services'
import './B2BTheme.css'

function IconBell() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5H4.5S6 13 6 9Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M10 18a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function IconUser() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5.6 19c1.5-3 3.9-4.5 6.4-4.5s4.9 1.5 6.4 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function B2BLayout() {
  const { lang, setLang, isRtl, t, tf } = useLanguage()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const rootRef = useRef(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [notifyCount, setNotifyCount] = useState(0)
  const [notes, setNotes] = useState([])
  const user = AuthService.getCurrentUser()
  const loggedIn = AuthService.isB2BLoggedIn()

  const links = useMemo(
    () => [
      { to: '/unternehmen', end: true, label: t.b2bShellOverview },
      { to: '/unternehmen/grosshandel', label: t.b2bNavWholesale },
      { to: '/unternehmen/produktinformationen', label: t.b2bNavProductInfo },
      { to: '/unternehmen/ki-berater', label: t.b2bNavAi },
    ],
    [t],
  )

  useEffect(() => {
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) {
        setAccountOpen(false)
        setNotifyOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      if (!AuthService.isB2BLoggedIn()) {
        if (alive) {
          setNotifyCount(0)
          setNotes([{ text: t.b2bShellNotifyLogin }])
        }
        return
      }
      const [orders, samples, rfqs] = await Promise.all([
        CommercialOrderService.listForBusiness(),
        CommercialLeadService.listSamples(),
        CommercialLeadService.listQuotations(),
      ])
      if (!alive) return
      const pendingOrders = orders.filter((o) => o.status === 'eingegangen' || o.status === 'wird_geprueft')
      const pendingLeads = [...samples, ...rfqs].filter((item) => item.status === 'eingegangen')
      const nextNotes = []
      if (pendingOrders.length) nextNotes.push({ text: tf('b2bShellNotifyOrders', { n: pendingOrders.length }) })
      if (pendingLeads.length) nextNotes.push({ text: tf('b2bShellNotifyLeads', { n: pendingLeads.length }) })
      if (!nextNotes.length) nextNotes.push({ text: t.b2bShellNotifyEmpty })
      setNotes(nextNotes)
      setNotifyCount(pendingOrders.length + pendingLeads.length)
    }
    load()
    const unsubA = CommercialOrderService.subscribe(() => load())
    const unsubB = CommercialLeadService.subscribe(() => load())
    return () => {
      alive = false
      unsubA()
      unsubB()
    }
  }, [pathname, t, tf])

  const companyLabel = useMemo(
    () => user?.companyName || user?.contactName || user?.email || t.b2bShellAccount,
    [user, t],
  )

  function signOut() {
    AuthService.signOut()
    setAccountOpen(false)
    navigate('/anmelden')
  }

  const isHome = pathname === '/unternehmen' || pathname === '/unternehmen/'

  return (
    <div className={`ak-b2b${isHome ? ' ak-b2b--home' : ''}`} dir={isRtl ? 'rtl' : 'ltr'} ref={rootRef}>
      <header className="ak-b2b-nav">
        <div className="ak-b2b-nav__inner">
          <Link to="/unternehmen" className="ak-b2b-nav__brand" onClick={() => setMenuOpen(false)}>
            <img src={logo} alt="Abu Kharma" />
            <span className="ak-b2b-nav__mark">{t.b2bShellBusiness}</span>
          </Link>

          <button type="button" className="ak-b2b-nav__burger" onClick={() => setMenuOpen((v) => !v)}>
            {t.b2bNavMenu}
          </button>

          <nav className={`ak-b2b-nav__links${menuOpen ? ' is-open' : ''}`} aria-label={t.b2bShellNavAria}>
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? 'is-active' : undefined)}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ak-b2b-nav__side">
            <Link to="/shop" className="ak-b2b-nav__retail">
              {t.b2bShellRetailShort}
            </Link>

            <select
              className="ak-b2b-nav__lang"
              aria-label={t.b2bShellLanguage}
              value={lang}
              onChange={(event) => setLang(event.target.value)}
            >
              <option value="de">DE</option>
              <option value="en">EN</option>
              <option value="ar">AR</option>
            </select>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="ak-b2b-nav__icon"
                aria-label={t.b2bShellNotifications}
                aria-expanded={notifyOpen}
                onClick={() => {
                  setAccountOpen(false)
                  setNotifyOpen((v) => !v)
                }}
              >
                <IconBell />
                {notifyCount > 0 ? <span className="ak-b2b-nav__badge" aria-hidden="true" /> : null}
              </button>
              {notifyOpen ? (
                <div className="ak-b2b-notify" role="status">
                  {notes.map((item) => (
                    <p key={item.text}>{item.text}</p>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="ak-b2b-nav__account">
              {loggedIn ? (
                <>
                  <button
                    type="button"
                    className="ak-b2b-nav__icon"
                    aria-label={t.b2bShellAccount}
                    aria-expanded={accountOpen}
                    onClick={() => {
                      setNotifyOpen(false)
                      setAccountOpen((v) => !v)
                    }}
                  >
                    <IconUser />
                  </button>
                  {accountOpen ? (
                    <div className="ak-b2b-nav__menu" role="menu">
                      <div className="ak-b2b-nav__menu-head">
                        <p className="label">{t.b2bShellBusinessCustomer}</p>
                        <p className="name">{companyLabel}</p>
                        <p className="email">{user?.email}</p>
                      </div>
                      <Link to="/unternehmen/konto" role="menuitem" onClick={() => setAccountOpen(false)}>
                        {t.b2bNavAccount}
                      </Link>
                      <Link to="/unternehmen/konto?tab=orders" role="menuitem" onClick={() => setAccountOpen(false)}>
                        {t.b2bShellOrders}
                      </Link>
                      <Link to="/unternehmen/konto?tab=samples" role="menuitem" onClick={() => setAccountOpen(false)}>
                        {t.b2bShellSamples}
                      </Link>
                      <Link to="/unternehmen/konto?tab=rfqs" role="menuitem" onClick={() => setAccountOpen(false)}>
                        {t.b2bShellRfqs}
                      </Link>
                      <div className="ak-b2b-nav__menu-foot">
                        <button type="button" role="menuitem" onClick={signOut}>
                          {t.b2bShellSignOut}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <Link
                  to="/anmelden"
                  className="ak-b2b-nav__icon"
                  aria-label={t.b2bShellSignIn}
                  state={{ accountHint: 'b2b', next: '/unternehmen' }}
                >
                  <IconUser />
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>
      <AnimatedOutlet />
    </div>
  )
}

export default B2BLayout
