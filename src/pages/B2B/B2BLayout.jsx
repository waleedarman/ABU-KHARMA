import { siteImages } from '@ak-site/site-assets.js'
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatedOutlet } from '../../components/PageTransition'
import Footer from '../../components/Footer'
import { useEffect, useMemo, useRef, useState } from 'react'
const logo = siteImages['/images/brand/logo-horizontal.png']
import { useLanguage } from '../../i18n/LanguageContext'
import { useAuthReady } from '../../auth/useAuthReady'
import { AuthService, CommercialOrderService, NotificationService } from '../../services'
import { businessKeyFromSession } from '../../services/mockDb'
import { readRequestDraft } from './requestDraft'
import './B2BTheme.css'
import SeasonalAnnouncementBar from '../../seasonal/SeasonalAnnouncementBar'

function IconBell() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5H4.5S6 13 6 9Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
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
  const { lang, setLang, isRtl, t } = useLanguage()
  const location = useLocation()
  const { pathname } = location
  const navigate = useNavigate()
  const rootRef = useRef(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notes, setNotes] = useState([])
  const [requestCount, setRequestCount] = useState(() => readRequestDraft().length)
  const { ready, isB2B } = useAuthReady()
  const user = AuthService.getCurrentUser()
  const loggedIn = isB2B

  const links = useMemo(
    () => [
      { to: '/unternehmen', label: t.b2bNavHome, end: true },
      { to: '/unternehmen/produkte', label: t.b2bNavProducts },
      { to: '/unternehmen/anfrage', label: t.b2bNavRequests, active: ['/unternehmen/anfrage', '/unternehmen/angebote'] },
      { to: '/unternehmen/auftraege', label: t.b2bNavOrders, active: ['/unternehmen/auftraege', '/unternehmen/sendungen'] },
      { to: '/unternehmen/dokumente', label: t.b2bNavDocuments, active: ['/unternehmen/dokumente', '/unternehmen/vereinbarungen', '/unternehmen/rechnungen'] },
    ],
    [t],
  )

  const accountLinks = useMemo(
    () => [
      { to: '/unternehmen/konto', label: t.b2bMenuCompanyInfo },
      { to: '/unternehmen/dashboard', label: t.b2bNavAccount },
      { to: '/unternehmen/konto?tab=settings', label: t.b2bAccountSettings },
    ],
    [t],
  )

  useEffect(() => {
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) {
        setAccountOpen(false)
        setNotifyOpen(false)
        setLangOpen(false)
        setMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    setAccountOpen(false)
    setNotifyOpen(false)
    setLangOpen(false)
  }, [pathname])

  useEffect(() => {
    const sync = () => setRequestCount(readRequestDraft().length)
    sync()
    window.addEventListener('abu-kharma-b2b-request', sync)
    return () => window.removeEventListener('abu-kharma-b2b-request', sync)
  }, [])

  useEffect(() => {
    function load() {
      if (!AuthService.isB2BLoggedIn()) {
        setNotes([])
        return
      }
      setNotes(NotificationService.listForBusiness(businessKeyFromSession()))
    }
    load()
    return CommercialOrderService.subscribe(() => load())
  }, [pathname])

  function signOut() {
    AuthService.signOut()
    setAccountOpen(false)
    navigate('/konto-auswaehlen')
  }

  const isHome = pathname === '/unternehmen' || pathname === '/unternehmen/'
  const unread = notes.filter((note) => !note.read).length
  const initial = (user?.companyName || user?.contactName || user?.email || 'A').trim().charAt(0).toUpperCase()

  if (!ready) {
    return <div className="ak-b2b" aria-busy="true" />
  }

  if (!loggedIn) {
    return (
      <Navigate
        to="/anmelden"
        replace
        state={{
          accountHint: 'b2b',
          next: `${location.pathname}${location.search}${location.hash}`,
        }}
      />
    )
  }

  return (
    <div className={`ak-b2b ak-app${isHome ? ' ak-b2b--home' : ''}`} dir={isRtl ? 'rtl' : 'ltr'} ref={rootRef}>
      <SeasonalAnnouncementBar />
      <header className="ak-b2b-refnav">
        <div className="ak-b2b-refnav__inner">
          <Link to="/unternehmen" className="ak-b2b-refnav__brand">
            <img src={logo} alt="Abu Kharma Nablus — Since 1918" />
            <span>{t.b2bShellBusiness}</span>
          </Link>

          <button
            type="button"
            className="ak-b2b-refnav__menu"
            aria-label={t.b2bNavMenu}
            aria-expanded={menuOpen}
            onClick={() => {
              setAccountOpen(false)
              setNotifyOpen(false)
              setLangOpen(false)
              setMenuOpen((value) => !value)
            }}
          >
            {t.b2bNavMenu}
          </button>

          <nav className={`ak-b2b-refnav__links${menuOpen ? ' is-open' : ''}`} aria-label={t.b2bShellNavAria}>
            {links.map((item) => {
              const active = item.end
                ? pathname === '/unternehmen' || pathname === '/unternehmen/'
                : item.active
                  ? item.active.some((path) => pathname === path || pathname.startsWith(`${path}/`))
                  : pathname === item.to || pathname.startsWith(`${item.to}/`)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={active ? 'is-active' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </NavLink>
              )
            })}
          </nav>

          <div className="ak-b2b-refnav__side">
            <div className="ak-b2b-refnav__lang">
              <button
                type="button"
                aria-label={t.b2bShellLanguage}
                aria-expanded={langOpen}
                onClick={() => {
                  setAccountOpen(false)
                  setNotifyOpen(false)
                  setLangOpen((v) => !v)
                }}
              >
                {lang.toUpperCase()}
                <span aria-hidden="true">▾</span>
              </button>
              {langOpen ? (
                <ul role="listbox">
                  {['de', 'en', 'ar'].map((code) => (
                    <li key={code}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={lang === code}
                        className={lang === code ? 'is-active' : undefined}
                        onClick={() => {
                          setLang(code)
                          setLangOpen(false)
                        }}
                      >
                        {code.toUpperCase()}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="ak-b2b-refnav__pop">
              <button
                type="button"
                className="ak-b2b-refnav__icon"
                aria-label={t.b2bShellNotifications}
                aria-expanded={notifyOpen}
                onClick={() => {
                  setAccountOpen(false)
                  setLangOpen(false)
                  setNotifyOpen((v) => !v)
                }}
              >
                <IconBell />
                {unread > 0 ? <i aria-hidden="true" /> : null}
              </button>
              {notifyOpen ? (
                <div className="ak-b2b-notify" role="status">
                  {notes.length ? notes.slice(0, 8).map((note) => (
                    <p key={note.id}>
                      <Link
                        to={note.href || '/unternehmen/dashboard'}
                        onClick={() => {
                          NotificationService.markRead(note.id, businessKeyFromSession())
                          setNotifyOpen(false)
                        }}
                      >
                        {note.title}
                      </Link>
                    </p>
                  )) : <p>{loggedIn ? t.b2bShellNotifyEmpty : t.b2bShellNotifyLogin}</p>}
                </div>
              ) : null}
            </div>
            <div className="ak-b2b-refnav__pop">
              {loggedIn ? (
                <>
                  <button
                    type="button"
                    className="ak-b2b-refnav__icon"
                    aria-label={t.b2bShellAccount}
                    aria-expanded={accountOpen}
                    onClick={() => {
                      setNotifyOpen(false)
                      setLangOpen(false)
                      setAccountOpen((v) => !v)
                    }}
                  >
                    <IconUser />
                  </button>
                  {accountOpen ? (
                    <div className="ak-b2b-nav__menu" role="menu">
                      <div className="ak-b2b-nav__menu-head">
                        <p className="label">{t.b2bShellBusinessCustomer}</p>
                        <p className="name">{user?.companyName || user?.email}</p>
                        <p className="email">{user?.email}</p>
                      </div>
                      {accountLinks.map((item) => (
                        <Link key={item.to} to={item.to} role="menuitem" onClick={() => setAccountOpen(false)}>
                          {item.label}
                        </Link>
                      ))}
                      <div className="ak-b2b-nav__menu-foot">
                        <button type="button" role="menuitem" onClick={signOut}>{t.b2bShellSignOut}</button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <Link to="/konto-auswaehlen" className="ak-b2b-refnav__icon" aria-label={t.b2bShellSignIn} state={{ next: '/unternehmen/dashboard' }}>
                  <IconUser />
                </Link>
              )}
            </div>
            <Link to="/unternehmen/anfrage" className="ak-b2b-refnav__request" aria-label={`${t.b2bMyRequest} (${requestCount})`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M8 7h11M8 12h11M8 17h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M5 7h.01M5 12h.01M5 17h.01" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
              <span>{t.b2bMyRequest} ({requestCount})</span>
            </Link>
          </div>
        </div>
      </header>
      <div className="ak-b2b__main">
        <AnimatedOutlet />
      </div>
      <Footer />
    </div>
  )
}

export default B2BLayout
