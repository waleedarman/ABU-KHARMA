import { siteImages } from '@ak-site/site-assets.js'
import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Boxes, LayoutDashboard, LogOut, Menu, Package, Search, Store } from 'lucide-react'
import { AnimatedOutlet } from '../../components/PageTransition'
import { LogisticsAuth } from '../../services'
import { withTimeout } from '../../lib/async'
import { useLogisticsI18n } from './useLogisticsI18n'
import '../Admin/AdminTheme.css'

const logo = siteImages['/images/brand/logo-horizontal.png']

const NAV = [
  { to: '/logistics', end: true, labelKey: 'logisticsNavDashboard', icon: LayoutDashboard },
  { to: '/logistics/b2c', labelKey: 'logisticsNavB2C', icon: Package },
  { to: '/logistics/b2b', labelKey: 'logisticsNavB2B', icon: Store },
  { to: '/logistics/replenishment', labelKey: 'logisticsNavReplenish', icon: ArrowLeftRight },
  { to: '/logistics/inventory', labelKey: 'logisticsNavInventory', icon: Boxes },
]

const CRUMB_MAP = [
  { match: '/logistics/b2c', key: 'logisticsB2CTitle' },
  { match: '/logistics/b2b', key: 'logisticsB2BTitle' },
  { match: '/logistics/replenishment', key: 'logisticsReplenishTitle' },
  { match: '/logistics/inventory', key: 'logisticsInventoryTitle' },
  { match: '/logistics', key: 'logisticsNavDashboard', end: true },
]

function LogisticsLayout() {
  const { t } = useLogisticsI18n()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [authReady, setAuthReady] = useState(() => LogisticsAuth.isLoggedIn())
  const [loggedIn, setLoggedIn] = useState(() => LogisticsAuth.isLoggedIn())

  useEffect(() => {
    let alive = true
    const boot = withTimeout(LogisticsAuth.refresh(), 2000, null)
    boot.finally(() => {
      if (!alive) return
      setLoggedIn(LogisticsAuth.isLoggedIn())
      setAuthReady(true)
    })
    const unsubscribe = LogisticsAuth.subscribe(() => {
      if (alive) setLoggedIn(LogisticsAuth.isLoggedIn())
    })
    return () => {
      alive = false
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('ak-admin-lock')
    return () => root.classList.remove('ak-admin-lock')
  }, [])

  const crumb = useMemo(() => {
    const hit = CRUMB_MAP.find((item) =>
      item.end ? pathname === item.match : pathname === item.match || pathname.startsWith(`${item.match}/`),
    )
    return hit ? t[hit.key] : t.logisticsNavDashboard
  }, [pathname, t])

  if (!authReady) {
    return (
      <div className="ak-admin ak-admin--booting" aria-busy="true">
        <aside className="ak-admin__side" aria-hidden="true">
          <div className="ak-admin__brand">
            <span className="ak-admin-skeleton__bar" style={{ width: 88, height: 18 }} />
          </div>
          <div className="ak-admin__nav-scroll" style={{ padding: 16, display: 'grid', gap: 10 }}>
            {[0, 1, 2].map((i) => (
              <span key={i} className="ak-admin-skeleton__bar" style={{ width: `${58 + (i % 3) * 10}%`, height: 14 }} />
            ))}
          </div>
        </aside>
        <div className="ak-admin__main">
          <div className="ak-admin__content" style={{ paddingTop: 24 }}>
            <span className="ak-admin-skeleton__bar" style={{ width: 180, height: 22, marginBottom: 18, display: 'block' }} />
            <div className="ak-admin-metrics">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="ak-admin-metric">
                  <div className="ak-admin-metric__copy" style={{ width: '100%', gap: 10 }}>
                    <span className="ak-admin-skeleton__bar" style={{ width: '40%' }} />
                    <span className="ak-admin-skeleton__bar" style={{ width: '55%', height: 20 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!loggedIn) {
    return <Navigate to="/logistics/login" replace state={{ next: pathname }} />
  }

  function onSearch(event) {
    event.preventDefault()
    const q = search.trim()
    if (!q) return
    if (/^(ak-|co-|b2b)/i.test(q)) navigate(`/logistics/b2b?q=${encodeURIComponent(q)}`)
    else navigate(`/logistics/b2c?q=${encodeURIComponent(q)}`)
  }

  async function signOut() {
    await LogisticsAuth.signOut()
    navigate('/logistics/login')
  }

  return (
    <div className={`ak-admin${collapsed ? ' is-collapsed' : ''}`} dir="rtl" lang="ar">
      {mobileOpen ? (
        <button type="button" className="ak-admin__scrim" aria-label={t.adminClose} onClick={() => setMobileOpen(false)} />
      ) : null}

      <aside className={`ak-admin__side${mobileOpen ? ' is-open' : ''}`}>
        <Link to="/logistics" className="ak-admin__brand" onClick={() => setMobileOpen(false)}>
          <img src={logo} alt="" />
          <span className="ak-admin__brand-text">{t.logisticsBrandSub}</span>
        </Link>

        <div className="ak-admin__nav-scroll">
          <div className="ak-admin__nav-group is-open">
            <nav className="ak-admin__nav" aria-label={t.adminNavAria}>
              {NAV.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={t[item.labelKey]}
                    className={({ isActive }) => (isActive ? 'is-active' : undefined)}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t[item.labelKey]}</span>
                  </NavLink>
                )
              })}
            </nav>
          </div>
        </div>

        <div className="ak-admin__side-foot">
          <button type="button" className="ak-admin-btn ak-admin-btn--ghost ak-admin__signout" title={t.adminSignOut} onClick={signOut}>
            <LogOut size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{t.adminSignOut}</span>
          </button>
        </div>
      </aside>

      <div className="ak-admin__main">
        <header className="ak-admin__top">
          <div className="ak-admin__top-start">
            <button
              type="button"
              className="ak-admin__collapse"
              aria-label={t.adminNavAria}
              onClick={() => {
                if (window.innerWidth <= 900) setMobileOpen((v) => !v)
                else setCollapsed((v) => !v)
              }}
            >
              <Menu size={16} strokeWidth={1.75} />
            </button>
            <h1 className="ak-admin__page-title">{crumb}</h1>
          </div>

          <form className="ak-admin__search" onSubmit={onSearch}>
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.logisticsSearchPlaceholder}
              aria-label={t.adminSearchAria}
            />
          </form>

          <div className="ak-admin__top-end">
            <p className="ak-admin__today">
              {new Intl.DateTimeFormat('ar', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              }).format(new Date())}
            </p>
          </div>
        </header>

        <div className="ak-admin__content">
          <AnimatedOutlet />
        </div>
      </div>
    </div>
  )
}

export default LogisticsLayout
