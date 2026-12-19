import { siteImages } from '@ak-site/site-assets.js'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
const logo = siteImages['/images/brand/logo-horizontal.png']
import { getCurrentUser, getSession, isB2BLoggedIn, isB2CLoggedIn, signOut } from '../auth/mockAuth'
import { getCartCount, subscribeCart } from '../shop/cart'
import { useLanguage } from '../i18n/LanguageContext'
import { useSeasonalTheme } from '../seasonal/SeasonalThemeContext.js'
import SeasonalNavGarland from '../seasonal/SeasonalNavGarland'
import { openPwaInstallPrompt } from '../pwa/pwaInstallBus'
import { isStandaloneDisplay } from '../pwa/pwaStorage'
import flagDe from '@ak-login/flag-de.png'
import './Navbar.css'

function IconSearch() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="6.25" stroke="currentColor" strokeWidth="1.7" />
      <path d="m16.2 16.2 3.3 3.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function IconUser() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.6 19c1.5-3 3.9-4.5 6.4-4.5s4.9 1.5 6.4 4.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IconCart() {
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

function IconInstall() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3v10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="m8.5 10.5 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 18h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function Navbar() {
  const { pathname, hash } = useLocation()
  const navigate = useNavigate()
  const { lang, setLang, t, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const [authTick, setAuthTick] = useState(0)
  const session = useMemo(() => getSession(), [pathname, authTick])
  const user = useMemo(() => getCurrentUser(), [pathname, authTick])
  const b2c = isB2CLoggedIn()
  const b2b = isB2BLoggedIn()
  const loggedIn = b2c || b2b
  const [menuOpen, setMenuOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [langOpen, setLangOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [cartCount, setCartCount] = useState(() => getCartCount())
  const rootRef = useRef(null)
  const onHome = pathname === '/' || pathname === '/unsere-geschichte'

  useEffect(() => {
    const refresh = () => setAuthTick((n) => n + 1)
    window.addEventListener('abu-kharma-auth-change', refresh)
    return () => window.removeEventListener('abu-kharma-auth-change', refresh)
  }, [])

  const links = useMemo(
    () => [
      { id: 'geschichte', label: t.navSectionStory, accessibleLabel: t.navOurStory },
      { id: 'produkte', label: t.navProducts, accessibleLabel: t.storyProductsTitle },
      { id: 'qizha', label: t.navSectionQizha, accessibleLabel: t.storyQizhaTitle },
      { id: 'wurzeln', label: t.navSectionRoots, accessibleLabel: t.storyHeritageTitle },
      { id: 'qualitaet', label: t.navQuality, accessibleLabel: t.storyJourneyTitle },
      { id: 'unternehmen', label: t.navBusiness, accessibleLabel: t.storyBizTitle },
      { id: 'rezepte', label: t.navRecipes, accessibleLabel: t.storyRecipesTitle },
      { id: 'faq', label: t.navSectionFaq, accessibleLabel: t.storyFaqTitle },
    ],
    [t],
  )

  useEffect(() => subscribeCart(() => setCartCount(getCartCount())), [])

  useEffect(() => {
    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setMenuOpen(false)
        setLangOpen(false)
        setNavOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  useEffect(() => {
    setNavOpen(false)
    setMenuOpen(false)
    setLangOpen(false)
  }, [pathname, hash])

  function handleSignOut() {
    signOut()
    setMenuOpen(false)
    navigate('/konto-auswaehlen')
  }

  function handleSearch(event) {
    event.preventDefault()
    const q = searchQuery.trim()
    setSearchOpen(false)
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
  }

  return (
    <header className={`ak-navbar${isRtl ? ' is-rtl' : ''}`} ref={rootRef} dir={isRtl ? 'rtl' : 'ltr'}>
      <SeasonalNavGarland />
      <div className="ak-navbar__inner">
        <NavLink to="/unsere-geschichte" className="ak-navbar__brand">
          <img src={logo} alt="Abu Kharma Nablus — Since 1918" className="ak-navbar__logo" />
          {isChristmas && (
            <svg className="ak-navbar__seasonal-mark" viewBox="0 0 20 20" aria-hidden="true">
              <path d="m10 1.5 2.3 5.1 5.6.5-4.2 3.7 1.3 5.6-5-2.9-5 2.9 1.3-5.6-4.2-3.7 5.6-.5L10 1.5Z" />
              <circle cx="10" cy="10" r="1.3" />
            </svg>
          )}
        </NavLink>

        <nav className={`ak-navbar__nav${navOpen ? ' is-open' : ''}`} aria-label={t.navMainAria}>
          {links.map((item) => {
            const isShopLink = item.id === 'produkte'
            const isBusinessLink = item.id === 'unternehmen'
            const to = isShopLink
              ? '/shop'
              : isBusinessLink
                ? (b2b ? '/unternehmen' : '/anmelden')
                : '/unsere-geschichte#' + item.id
            const state = isBusinessLink && !b2b
              ? { accountHint: 'b2b', next: '/unternehmen' }
              : undefined
            const isActive = isShopLink
              ? pathname === '/shop' || pathname.startsWith('/shop/')
              : isBusinessLink
                ? pathname.startsWith('/unternehmen') || (onHome && hash === '#unternehmen')
              : onHome && (hash === '#' + item.id || (!hash && item.id === 'geschichte'))

            return (
              <Link
                key={item.id}
                to={to}
                state={state}
                aria-label={item.accessibleLabel}
                title={item.accessibleLabel}
                className={'ak-navbar__link' + (isActive ? ' ak-navbar__link--active' : '')}
                onClick={() => setNavOpen(false)}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="ak-navbar__actions">
          {!isStandaloneDisplay() ? (
            <button
              type="button"
              className="ak-navbar__icon-btn ak-navbar__icon-btn--install"
              aria-label={t.pwaInstallAction || t.pwaInstallTitle}
              title={t.pwaInstallAction || t.pwaInstallTitle}
              onClick={() => openPwaInstallPrompt()}
            >
              <IconInstall />
            </button>
          ) : null}
          {searchOpen ? (
            <form className="ak-navbar__search" onSubmit={handleSearch}>
              <IconSearch />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t.navSearchPlaceholder}
                aria-label={t.navSearch}
                autoFocus
              />
              <button
                type="button"
                className="ak-navbar__search-close"
                aria-label={t.navClose}
                onClick={() => setSearchOpen(false)}
              >
                ×
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="ak-navbar__icon-btn"
              aria-label={t.navSearch}
              onClick={() => setSearchOpen(true)}
            >
              <IconSearch />
            </button>
          )}

          <div className="ak-navbar__account">
            {loggedIn ? (
              <>
                <button
                  type="button"
                  className="ak-navbar__icon-btn ak-navbar__icon-btn--user"
                  aria-label={b2b ? t.navBusinessAccount : t.navRetailAccount}
                  aria-expanded={menuOpen}
                  onClick={() => {
                    setLangOpen(false)
                    setMenuOpen((v) => !v)
                  }}
                >
                  <IconUser />
                  <span className="ak-navbar__user-dot" aria-hidden="true" />
                </button>
                {menuOpen ? (
                  <div className="ak-navbar__menu" role="menu">
                    <div className="ak-navbar__menu-head">
                      <span className="ak-navbar__menu-avatar" aria-hidden="true">
                        {(user?.firstName || user?.contactName || user?.companyName || session?.email || 'A')
                          .trim()
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                      <div className="ak-navbar__menu-meta">
                        <p className="ak-navbar__menu-label">{b2b ? t.navBusinessCustomer : t.navRetailCustomer}</p>
                        <p className="ak-navbar__menu-name">
                          {b2b
                            ? user?.companyName || user?.contactName || t.navCompanyFallback
                            : [user?.firstName, user?.lastName].filter(Boolean).join(' ') || t.navAccountFallback}
                        </p>
                        <p className="ak-navbar__menu-email" title={session?.email || ''}>
                          {session?.email}
                        </p>
                      </div>
                    </div>

                    <div className="ak-navbar__menu-list">
                      {b2c ? (
                        <>
                          <Link to="/konto" role="menuitem" onClick={() => setMenuOpen(false)}>
                            {t.navMyAccount}
                          </Link>
                          <Link to="/konto?tab=orders" role="menuitem" onClick={() => setMenuOpen(false)}>
                            {t.navMyOrders}
                          </Link>
                          <Link to="/konto?tab=rewards" role="menuitem" onClick={() => setMenuOpen(false)}>
                            {t.navLoyalty}
                          </Link>
                        </>
                      ) : (
                        <>
                          <Link to="/unternehmen/konto" role="menuitem" onClick={() => setMenuOpen(false)}>
                            {t.navMyCompany}
                          </Link>
                          <Link to="/unternehmen/konto?tab=orders" role="menuitem" onClick={() => setMenuOpen(false)}>
                            {t.navMyOrders}
                          </Link>
                          <Link to="/unternehmen" role="menuitem" onClick={() => setMenuOpen(false)}>
                            {t.navWholesale}
                          </Link>
                        </>
                      )}
                    </div>

                    <div className="ak-navbar__menu-foot">
                      <button type="button" role="menuitem" onClick={handleSignOut}>
                        {t.navSignOut}
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <Link to="/konto-auswaehlen" className="ak-navbar__icon-btn" aria-label={t.navSignIn}>
                <IconUser />
              </Link>
            )}
          </div>

          <Link to="/warenkorb" className="ak-navbar__icon-btn ak-navbar__cart" aria-label={t.navCart}>
            <IconCart />
            <span className="ak-navbar__badge">{cartCount}</span>
          </Link>

          <span className="ak-navbar__divider" aria-hidden="true" />

          <div className="ak-navbar__lang-wrap">
            <button
              type="button"
              className="ak-navbar__lang"
              aria-label={t.navLanguage}
              aria-expanded={langOpen}
              onClick={() => {
                setMenuOpen(false)
                setNavOpen(false)
                setLangOpen((v) => !v)
              }}
            >
              <span className="ak-navbar__flag" aria-hidden="true">
                {lang === 'de' ? (
                  <img src={flagDe} alt="" width="16" height="12" />
                ) : (
                  <span className="ak-navbar__lang-code">{lang.toUpperCase()}</span>
                )}
              </span>
              <span>{lang.toUpperCase()}</span>
              <span className="ak-navbar__chevron" aria-hidden="true">
                ▾
              </span>
            </button>
            {langOpen ? (
              <ul className="ak-navbar__lang-menu" role="listbox">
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

          <button
            type="button"
            className="ak-navbar__burger"
            aria-label={t.navMainAria}
            aria-expanded={navOpen}
            onClick={() => {
              setMenuOpen(false)
              setLangOpen(false)
              setSearchOpen(false)
              setNavOpen((open) => !open)
            }}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  )
}

export default Navbar
