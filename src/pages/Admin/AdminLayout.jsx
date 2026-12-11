import { siteImages } from '@ak-site/site-assets.js'
import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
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
  ChevronRight,
} from 'lucide-react'
const logo = siteImages['/images/brand/logo-horizontal.png']
import { AdminAuth, AdminService } from '../../services'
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
    ],
  },
  {
    id: 'intelligence',
    groupKey: 'adminGroupIntelligence',
    items: [
      { to: '/admin/finanzen', labelKey: 'adminNavFinance', icon: Wallet },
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
  { match: '/admin/bestellungen', key: 'adminNavB2C' },
  { match: '/admin/b2b-bestellungen', key: 'adminNavB2B' },
  { match: '/admin/vertraege', key: 'adminNavContracts' },
  { match: '/admin/produkte', key: 'adminNavProducts' },
  { match: '/admin/bestand', key: 'adminNavInventory' },
  { match: '/admin/kunden', key: 'adminNavRetailCustomers' },
  { match: '/admin/unternehmen', key: 'adminNavCompanies' },
  { match: '/admin/treue', key: 'adminNavLoyalty' },
  { match: '/admin/willkommensspiel', key: 'adminNavGame' },
  { match: '/admin/finanzen', key: 'adminNavFinance' },
  { match: '/admin/ki', key: 'adminNavAi' },
  { match: '/admin/einstellungen', key: 'adminNavSettings' },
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
  const { t, tf } = useAdminI18n()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [notes, setNotes] = useState([])
  const [openGroups, setOpenGroups] = useState(loadOpenGroups)
  const admin = AdminAuth.getAdmin()

  useEffect(() => {
    let alive = true
    async function load() {
      const list = await AdminService.listNotifications()
      if (alive) setNotes(list)
    }
    load()
    return AdminService.subscribe(() => load())
  }, [pathname])

  useEffect(() => {
    setNotifyOpen(false)
    setProfileOpen(false)
    setMobileOpen(false)
  }, [pathname])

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

  const initials = useMemo(
    () =>
      (admin?.name || 'A')
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
    [admin?.name],
  )

  const crumb = useMemo(() => {
    const hit = CRUMB_MAP.find((item) =>
      item.end ? pathname === item.match : pathname === item.match || pathname.startsWith(`${item.match}/`),
    )
    return hit ? t[hit.key] : t.adminNavDashboard
  }, [pathname, t])

  if (!AdminAuth.isLoggedIn()) {
    return <Navigate to="/admin/anmelden" replace state={{ next: pathname }} />
  }

  function onSearch(event) {
    event.preventDefault()
    const q = search.trim()
    if (!q) return
    if (/^co-/i.test(q) || /b2b|liter/i.test(q)) navigate(`/admin/b2b-bestellungen?q=${encodeURIComponent(q)}`)
    else if (/^order-/i.test(q)) navigate(`/admin/bestellungen?q=${encodeURIComponent(q)}`)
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
          <img src={logo} alt="Abu Kharma" />
          <div className="ak-admin__brand-text">
            <strong>{t.adminBrand}</strong>
            <span>{t.adminBrandSub}</span>
          </div>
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

          <nav className="ak-admin__crumbs" aria-label="Breadcrumb">
            <Link to="/admin">{t.adminBreadcrumbHome || t.adminBrandSub}</Link>
            <ChevronRight className="ak-admin__crumbs-sep" size={14} aria-hidden="true" />
            <strong>{crumb}</strong>
          </nav>

          <form className="ak-admin__search" onSubmit={onSearch}>
            <Search size={15} strokeWidth={1.75} aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.adminSearchPlaceholder}
              aria-label={t.adminSearchAria}
            />
          </form>

          <div className="ak-admin__top-actions">
            <button
              type="button"
              className="ak-admin__icon-btn"
              aria-label={t.adminNotifications}
              onClick={() => {
                setProfileOpen(false)
                setNotifyOpen((v) => !v)
              }}
            >
              <Bell size={15} strokeWidth={1.75} />
              {notes.some((n) => !n.read) ? <span className="dot" /> : null}
            </button>

            <button
              type="button"
              className="ak-admin__profile"
              onClick={() => {
                setNotifyOpen(false)
                setProfileOpen((v) => !v)
              }}
            >
              <span className="ak-admin__avatar">{initials}</span>
              <span>{admin?.name || t.adminBrandSub}</span>
            </button>
          </div>
        </header>

        {notifyOpen ? (
          <div className="ak-admin__dropdown" role="status">
            <div className="ak-admin__dropdown-head">
              <strong>{t.adminNotifications}</strong>
              <span>{tf('adminNotificationsNew', { n: notes.filter((n) => !n.read).length })}</span>
            </div>
            {notes.slice(0, 8).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  AdminService.markNotificationRead(n.id)
                  setNotifyOpen(false)
                }}
              >
                <strong style={{ display: 'block', fontSize: 12.5 }}>{n.title}</strong>
                <span style={{ color: '#737b73', fontSize: 12 }}>{n.text}</span>
              </button>
            ))}
            {!notes.length ? <button type="button">{t.adminNoNotifications}</button> : null}
          </div>
        ) : null}

        {profileOpen ? (
          <div className="ak-admin__dropdown">
            <div className="ak-admin__dropdown-head">
              <strong>{admin?.name}</strong>
              <span>{admin?.email}</span>
            </div>
            <Link to="/admin/einstellungen" onClick={() => setProfileOpen(false)}>
              {t.adminSettings}
            </Link>
            <Link to="/unternehmen" onClick={() => setProfileOpen(false)}>
              {t.adminBusinessPortal}
            </Link>
            <Link to="/shop" onClick={() => setProfileOpen(false)}>
              {t.adminShop}
            </Link>
            <button type="button" onClick={signOut}>
              {t.adminSignOut}
            </button>
          </div>
        ) : null}

        <div className="ak-admin__content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export default AdminLayout
