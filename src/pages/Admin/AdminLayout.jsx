import { siteImages } from '@ak-site/site-assets.js'
import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AnimatedOutlet } from '../../components/PageTransition'
import {
  Boxes,
  Building2,
  FileText,
  Gamepad2,
  LayoutDashboard,
  Menu,
  Package,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
  LogOut,
  ArrowLeftRight,
  ChartColumn,
  TrendingUp,
} from 'lucide-react'
const logo = siteImages['/images/brand/logo-horizontal.png']
import { AdminAuth, AdminService } from '../../services'
import { ensureAdminDemoSeed } from '../../services/adminDemoSeed'
import { withTimeout } from '../../lib/async'
import { prefetchAdminCore } from './adminPrefetch'
import { useAdminI18n } from './useAdminI18n'
import './AdminTheme.css'

const GROUP_STORAGE = 'abu-kharma-admin-nav-groups'

const NAV = [
  {
    id: 'overview',
    groupKey: null,
    items: [{ to: '/admin', end: true, labelKey: 'adminNavDashboard', icon: LayoutDashboard }],
  },
  {
    id: 'commerce',
    groupKey: 'adminGroupCommerce',
    items: [
      { to: '/admin/bestellungen', labelKey: 'adminNavB2C', icon: ShoppingBag },
      { to: '/admin/b2b-bestellungen', labelKey: 'adminNavB2B', icon: Store },
      { to: '/admin/vertraege', labelKey: 'adminNavContracts', icon: FileText },
    ],
  },
  {
    id: 'catalog',
    groupKey: 'adminGroupCatalog',
    items: [
      { to: '/admin/produkte', labelKey: 'adminNavProducts', icon: Package },
      { to: '/admin/bestand', labelKey: 'adminNavInventory', icon: Boxes },
      { to: '/admin/germany-replenishment', labelKey: 'adminNavReplenish', icon: ArrowLeftRight },
    ],
  },
  {
    id: 'customers',
    groupKey: 'adminGroupCustomers',
    items: [
      { to: '/admin/kunden', labelKey: 'adminNavRetailCustomers', icon: Users },
      { to: '/admin/unternehmen', labelKey: 'adminNavCompanies', icon: Building2 },
    ],
  },
  {
    id: 'marketing',
    groupKey: 'adminGroupMarketing',
    items: [
      { to: '/admin/treue', labelKey: 'adminNavLoyalty', icon: Star },
      { to: '/admin/willkommensspiel', labelKey: 'adminNavGame', icon: Gamepad2 },
      { to: '/admin/customer-growth', labelKey: 'adminNavCustomerGrowth', icon: TrendingUp },
    ],
  },
  {
    id: 'intelligence',
    groupKey: 'adminGroupIntelligence',
    items: [
      { to: '/admin/finanzen', labelKey: 'adminNavFinance', icon: Wallet },
      { to: '/admin/market-intelligence', labelKey: 'adminNavMarketIntel', icon: ChartColumn },
      { to: '/admin/ki', labelKey: 'adminNavAi', icon: Sparkles },
    ],
  },
  {
    id: 'system',
    groupKey: 'adminGroupSystem',
    items: [{ to: '/admin/einstellungen', labelKey: 'adminNavSettings', icon: Settings }],
  },
]

const CRUMB_MAP = [
  { match: '/admin/bestellungen', key: 'adminB2CTitle' },
  { match: '/admin/b2b-bestellungen', key: 'adminB2BTitle' },
  { match: '/admin/vertraege', key: 'adminContractsTitle' },
  { match: '/admin/produkte', key: 'adminProductsTitle' },
  { match: '/admin/bestand', key: 'adminInventoryTitle' },
  { match: '/admin/germany-replenishment', key: 'adminReplenishTitle' },
  { match: '/admin/kunden', key: 'adminCustomersTitle' },
  { match: '/admin/unternehmen', key: 'adminCompaniesTitle' },
  { match: '/admin/treue', key: 'adminLoyaltyTitle' },
  { match: '/admin/willkommensspiel', key: 'adminGameTitle' },
  { match: '/admin/customer-growth', key: 'cgTitle' },
  { match: '/admin/finanzen', key: 'adminFinanceTitle' },
  { match: '/admin/market-intelligence', key: 'miTitle' },
  { match: '/admin/ki', key: 'adminAiTitle' },
  { match: '/admin/einstellungen', key: 'adminSettingsTitle' },
  { match: '/admin', key: 'adminNavDashboard', end: true },
]

function loadOpenGroups() {
  try {
    const raw = JSON.parse(localStorage.getItem(GROUP_STORAGE) || '{}')
    return raw && typeof raw === 'object' ? raw : {}
  } catch {
    return {}
  }
}

function AdminLayout() {
  const { t } = useAdminI18n()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [openGroups, setOpenGroups] = useState(loadOpenGroups)
  // If session was already restored, skip the full-page boot skeleton.
  const [authReady, setAuthReady] = useState(() => AdminAuth.isLoggedIn())
  const [adminLoggedIn, setAdminLoggedIn] = useState(() => AdminAuth.isLoggedIn())

  useEffect(() => {
    let alive = true
    const boot = withTimeout(AdminAuth.refresh(), 2000, null)
    boot.finally(() => {
      if (!alive) return
      setAdminLoggedIn(AdminAuth.isLoggedIn())
      setAuthReady(true)
    })
    const unsubscribe = AdminAuth.subscribe(() => {
      if (alive) setAdminLoggedIn(AdminAuth.isLoggedIn())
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

  useEffect(() => {
    // When Supabase is live, do not inject localStorage demo orders/customers.
    if (import.meta.env.VITE_SUPABASE_URL) {
      AdminService.loadRemoteSettings?.()
      if (adminLoggedIn) prefetchAdminCore()
    } else {
      ensureAdminDemoSeed()
    }
  }, [adminLoggedIn])

  useEffect(() => {
    const activeGroup = NAV.find((g) =>
      g.items.some((item) => pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`))),
    )
    if (activeGroup) {
      setOpenGroups((prev) => {
        if (prev[activeGroup.id] !== false) return prev
        const next = { ...prev, [activeGroup.id]: true }
        localStorage.setItem(GROUP_STORAGE, JSON.stringify(next))
        return next
      })
    }
  }, [pathname])

  const crumb = useMemo(() => {
    const hit = CRUMB_MAP.find((item) =>
      item.end ? pathname === item.match : pathname === item.match || pathname.startsWith(`${item.match}/`),
    )
    return hit ? t[hit.key] : t.adminNavDashboard
  }, [pathname, t])

  if (!authReady) {
    return (
      <div className="ak-admin ak-admin--booting" aria-busy="true">
        <aside className="ak-admin__side" aria-hidden="true">
          <div className="ak-admin__brand">
            <span className="ak-admin-skeleton__bar" style={{ width: 88, height: 18 }} />
          </div>
          <div className="ak-admin__nav-scroll" style={{ padding: 16, display: 'grid', gap: 10 }}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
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

  if (!adminLoggedIn) {
    return <Navigate to="/admin/anmelden" replace state={{ next: pathname }} />
  }

  function onSearch(event) {
    event.preventDefault()
    const q = search.trim()
    if (!q) return
    if (/^co-/i.test(q) || /b2b|liter/i.test(q)) navigate(`/admin/b2b-bestellungen?q=${encodeURIComponent(q)}`)
    else if (/^(order-|ord-)/i.test(q)) navigate(`/admin/bestellungen?q=${encodeURIComponent(q)}`)
    else if (/@/.test(q)) navigate(`/admin/kunden?q=${encodeURIComponent(q)}`)
    else navigate(`/admin/bestellungen?q=${encodeURIComponent(q)}`)
  }

  function signOut() {
    AdminAuth.signOut()
    navigate('/admin/anmelden')
  }

  return (
    <div className={`ak-admin${collapsed ? ' is-collapsed' : ''}`} dir="rtl" lang="ar">
      {mobileOpen ? (
        <button type="button" className="ak-admin__scrim" aria-label={t.adminClose} onClick={() => setMobileOpen(false)} />
      ) : null}

      <aside className={`ak-admin__side${mobileOpen ? ' is-open' : ''}`}>
        <Link to="/admin" className="ak-admin__brand" onClick={() => setMobileOpen(false)}>
          <img src={logo} alt="" />
          <span className="ak-admin__brand-text">{t.adminBrandSub}</span>
        </Link>

        <div className="ak-admin__nav-scroll">
          {NAV.map((section) => {
            const isOpen = collapsed || openGroups[section.id] !== false
            return (
              <div key={section.id} className={`ak-admin__nav-group${isOpen ? ' is-open' : ''}`}>
                {section.groupKey ? (
                  <span className="ak-admin__nav-group-label">{t[section.groupKey]}</span>
                ) : null}
                <nav className="ak-admin__nav" aria-label={section.groupKey ? t[section.groupKey] : t.adminNavAria}>
                  {section.items.map((item) => {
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
            )
          })}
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
              placeholder={t.adminSearchPlaceholder}
              aria-label={t.adminSearchAria}
            />
          </form>

          <div className="ak-admin__top-end">
            <p className="ak-admin__today">
              {new Intl.DateTimeFormat(undefined, {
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

export default AdminLayout
