import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import gsap from 'gsap'
import { useAdminI18n } from './useAdminI18n'

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** @deprecated Prefer `formatEuro` from `useAdminI18n()` */
export function euro(n) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0)
}

export function PageHeader({ title, description, actions, eyebrow }) {
  return (
    <div className="ak-admin__page-head">
      <div>
        {eyebrow ? <p className="ak-admin__eyebrow">{eyebrow}</p> : null}
        <h1 className="ak-admin__title">{title}</h1>
        {description ? <p className="ak-admin__lead">{description}</p> : null}
      </div>
      {actions ? <div className="ak-admin__page-actions">{actions}</div> : null}
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="ak-admin-tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className={value === tab.id ? 'is-active' : undefined}
          onClick={() => onChange(tab.id)}
        >
          <span>{tab.label}</span>
          {typeof tab.count === 'number' ? <em>{tab.count}</em> : null}
        </button>
      ))}
    </div>
  )
}

export function Drawer({ open, title, subtitle, onClose, children, footer, wide }) {
  const { t } = useAdminI18n()

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <>
      <button type="button" className="ak-admin-drawer-scrim" aria-label={t.adminClose} onClick={onClose} />
      <aside
        className={`ak-admin-drawer${wide ? ' ak-admin-drawer--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="ak-admin-drawer__head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="ak-admin-drawer__close" aria-label={t.adminClose} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="ak-admin-drawer__body">{children}</div>
        {footer ? <div className="ak-admin-drawer__foot">{footer}</div> : null}
      </aside>
    </>,
    document.body,
  )
}

/** Centered modal with blurred backdrop + soft open/close motion. */
export function Modal({ open, title, subtitle, onClose, children, footer, size = 'md' }) {
  const { t } = useAdminI18n()
  const [present, setPresent] = useState(open)
  const [snapshot, setSnapshot] = useState({ title, subtitle, children, footer, size })
  const rootRef = useRef(null)
  const scrimRef = useRef(null)
  const panelRef = useRef(null)
  const tweenRef = useRef(null)

  useEffect(() => {
    if (open) {
      setSnapshot({ title, subtitle, children, footer, size })
      setPresent(true)
    }
  }, [open, title, subtitle, children, footer, size])

  useLayoutEffect(() => {
    if (!present) return undefined

    const scrim = scrimRef.current
    const panel = panelRef.current
    if (!scrim || !panel) return undefined

    tweenRef.current?.kill()

    if (prefersReducedMotion()) {
      if (open) {
        gsap.set(scrim, { autoAlpha: 1 })
        gsap.set(panel, { autoAlpha: 1, y: 0, scale: 1 })
      } else {
        setPresent(false)
      }
      return undefined
    }

    if (open) {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      gsap.set(scrim, { autoAlpha: 0 })
      gsap.set(panel, { autoAlpha: 0, y: 14, scale: 1 })
      tl.to(scrim, { autoAlpha: 1, duration: 0.28 }, 0)
      tl.to(panel, { autoAlpha: 1, y: 0, duration: 0.38 }, 0.03)
      tweenRef.current = tl
    } else {
      // Fade only — no shrink (scale) so content doesn't look crushed on close
      const tl = gsap.timeline({
        defaults: { ease: 'power2.out' },
        onComplete: () => setPresent(false),
      })
      tl.to(panel, { autoAlpha: 0, y: 8, duration: 0.2 }, 0)
      tl.to(scrim, { autoAlpha: 0, duration: 0.24 }, 0)
      tweenRef.current = tl
    }

    return () => {
      tweenRef.current?.kill()
    }
  }, [open, present])

  useEffect(() => {
    if (!present) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      // Nested notice/confirm owns Escape while visible
      if (document.querySelector('.ak-admin-notice-root')) return
      onClose?.()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [present, onClose])

  if (!present) return null

  return createPortal(
    <div ref={rootRef} className="ak-admin-modal-root" role="presentation">
      <button
        ref={scrimRef}
        type="button"
        className="ak-admin-modal-scrim"
        aria-label={t.adminClose}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={`ak-admin-modal ak-admin-modal--${snapshot.size}`}
        role="dialog"
        aria-modal="true"
        aria-label={snapshot.title}
        dir="rtl"
        lang="ar"
      >
        <div className="ak-admin-modal__head">
          <div>
            <h2>{snapshot.title}</h2>
            {snapshot.subtitle ? <p>{snapshot.subtitle}</p> : null}
          </div>
          <button type="button" className="ak-admin-modal__close" aria-label={t.adminClose} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="ak-admin-modal__body">{snapshot.children}</div>
        {snapshot.footer ? <div className="ak-admin-modal__foot">{snapshot.footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

export function Flash({ children }) {
  if (!children) return null
  return <p className="ak-admin-flash">{children}</p>
}

/** Compact confirmation / feedback dialog above other modals. */
export function NoticeModal({
  open,
  message,
  error = false,
  title,
  onClose,
  confirmLabel,
  onConfirm,
  cancelLabel,
  danger = false,
  busy = false,
}) {
  const { t } = useAdminI18n()
  const [present, setPresent] = useState(open)
  const [snapshot, setSnapshot] = useState({
    title,
    message,
    error,
    danger,
    confirmLabel,
    cancelLabel,
    isConfirm: typeof onConfirm === 'function',
  })
  const scrimRef = useRef(null)
  const panelRef = useRef(null)
  const tweenRef = useRef(null)
  const onConfirmRef = useRef(onConfirm)
  const onCloseRef = useRef(onClose)
  const closingGuardRef = useRef(false)

  onConfirmRef.current = onConfirm
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    setSnapshot({
      title,
      message,
      error,
      danger,
      confirmLabel,
      cancelLabel,
      isConfirm: typeof onConfirm === 'function',
    })
    setPresent(true)
    closingGuardRef.current = false
  }, [open, title, message, error, danger, confirmLabel, cancelLabel, onConfirm])

  useLayoutEffect(() => {
    if (!present) return undefined
    const scrim = scrimRef.current
    const panel = panelRef.current
    if (!scrim || !panel) return undefined
    tweenRef.current?.kill()

    if (prefersReducedMotion()) {
      if (open) {
        gsap.set(scrim, { autoAlpha: 1 })
        gsap.set(panel, { autoAlpha: 1, y: 0 })
      } else {
        setPresent(false)
      }
      return undefined
    }

    if (open) {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      gsap.set(scrim, { autoAlpha: 0 })
      gsap.set(panel, { autoAlpha: 0, y: 8 })
      tl.to(scrim, { autoAlpha: 1, duration: 0.18 }, 0)
      tl.to(panel, { autoAlpha: 1, y: 0, duration: 0.24 }, 0.02)
      tweenRef.current = tl
    } else {
      const tl = gsap.timeline({
        defaults: { ease: 'power2.out' },
        onComplete: () => setPresent(false),
      })
      // Fade only — keep content stable, no content swap mid-close
      tl.to(panel, { autoAlpha: 0, duration: 0.14 }, 0)
      tl.to(scrim, { autoAlpha: 0, duration: 0.16 }, 0)
      tweenRef.current = tl
    }

    return () => tweenRef.current?.kill()
  }, [open, present])

  useEffect(() => {
    if (!present) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape' || busy || !open) return
      e.preventDefault()
      e.stopImmediatePropagation()
      onCloseRef.current?.()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [present, open, busy])

  function requestClose(e) {
    if (busy || closingGuardRef.current) return
    closingGuardRef.current = true
    e?.stopPropagation?.()
    onCloseRef.current?.()
    // Block accidental click-through onto the parent modal scrim
    window.setTimeout(() => {
      closingGuardRef.current = false
    }, 280)
  }

  if (!present || (!snapshot.message && !snapshot.title)) return null

  return createPortal(
    <div
      className={`ak-admin-notice-root${snapshot.isConfirm ? ' is-nested' : ''}`}
      role="presentation"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        ref={scrimRef}
        type="button"
        className="ak-admin-notice-scrim"
        aria-label={t.adminClose}
        onClick={requestClose}
        disabled={busy}
      />
      <div
        ref={panelRef}
        className={`ak-admin-notice${snapshot.error || snapshot.danger ? ' is-error' : ''}${snapshot.isConfirm ? ' is-confirm' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-label={snapshot.title || snapshot.message}
      >
        {snapshot.title ? <h3 className="ak-admin-notice__title">{snapshot.title}</h3> : null}
        {snapshot.message ? <p className="ak-admin-notice__text">{snapshot.message}</p> : null}
        {snapshot.isConfirm ? (
          <div className="ak-admin-notice__actions">
            <button
              type="button"
              className="ak-admin-notice__btn ak-admin-notice__btn--ghost"
              onClick={requestClose}
              disabled={busy}
            >
              {snapshot.cancelLabel || t.adminCancel || t.adminClose}
            </button>
            <button
              type="button"
              className={`ak-admin-notice__btn${snapshot.danger ? ' ak-admin-notice__btn--danger' : ' ak-admin-notice__btn--solid'}`}
              onClick={() => onConfirmRef.current?.()}
              disabled={busy}
            >
              {snapshot.confirmLabel || t.adminConfirm}
            </button>
          </div>
        ) : (
          <button type="button" className="ak-admin-notice__btn" onClick={requestClose}>
            {t.adminGotIt || t.adminClose}
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function EmptyState({ title, description }) {
  return (
    <div className="ak-admin-empty">
      <div className="ak-admin-empty__mark" aria-hidden="true" />
      <strong>{title}</strong>
      {description ? <span>{description}</span> : null}
    </div>
  )
}

function SkelBar({ width = '100%', height = 12, radius = 6, className = '' }) {
  return (
    <span
      className={`ak-admin-skeleton__bar ${className}`.trim()}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  )
}

function SkelMetrics({ count = 4 }) {
  return (
    <div className="ak-admin-metrics">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ak-admin-metric ak-admin-dash-skel__metric">
          <div className="ak-admin-metric__copy">
            <SkelBar width="42%" />
            <SkelBar width="58%" height={22} />
            <SkelBar width="70%" height={10} />
          </div>
        </div>
      ))}
    </div>
  )
}

function SkelTable({ rows = 8, columns = 5 }) {
  const widths = ['18%', '22%', '16%', '14%', '12%', '18%', '10%']
  return (
    <section className="ak-admin-surface ak-admin-page-skel__table">
      <div className="ak-admin-page-skel__thead">
        {Array.from({ length: columns }, (_, i) => (
          <SkelBar key={i} width={widths[i % widths.length]} height={10} />
        ))}
      </div>
      <div className="ak-admin-page-skel__tbody">
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="ak-admin-page-skel__tr">
            {Array.from({ length: columns }, (_, c) => (
              <SkelBar
                key={c}
                width={widths[(c + r) % widths.length]}
                height={c === columns - 1 ? 22 : 12}
                radius={c === columns - 1 ? 999 : 6}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function SkelToolbar({ tabs = 4 }) {
  return (
    <div className="ak-admin-page-skel__toolbar">
      <SkelBar width={220} height={40} radius={12} className="ak-admin-page-skel__search" />
      <div className="ak-admin-page-skel__tabs">
        {Array.from({ length: tabs }, (_, i) => (
          <SkelBar key={i} width={88 + (i % 3) * 12} height={34} radius={999} />
        ))}
      </div>
    </div>
  )
}

/** Layout-matched skeleton for the admin dashboard (metrics + chart + lists). */
export function DashboardSkeleton() {
  return (
    <div className="ak-admin-dash ak-admin-dash--skel" aria-busy="true" aria-live="polite">
      <div className="ak-admin__page-actions ak-admin-dash-skel__actions">
        <SkelBar width={132} height={36} radius={10} />
      </div>

      <SkelMetrics count={4} />

      <div className="ak-admin-dash-row">
        <section className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <SkelBar width={140} height={16} />
            <SkelBar width={88} height={12} />
          </div>
          <div className="ak-admin-surface__body">
            <div className="ak-admin-dash-skel__chart" aria-hidden="true">
              {[40, 70, 55, 85, 45, 62, 78, 50].map((h, i) => (
                <SkelBar key={i} width="100%" height={`${h}%`} radius={8} className="ak-admin-dash-skel__bar-col" />
              ))}
            </div>
          </div>
        </section>
        <section className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <SkelBar width={120} height={16} />
          </div>
          <div className="ak-admin-surface__body ak-admin-dash-skel__best">
            <SkelBar width="48%" height={12} />
            <SkelBar width="64%" height={28} />
            <SkelBar width="80%" height={12} />
            <SkelBar width="72%" height={12} />
          </div>
        </section>
      </div>

      <div className="ak-admin-split">
        <section className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <SkelBar width={130} height={16} />
            <SkelBar width={56} height={12} />
          </div>
          <div className="ak-admin-order-list ak-admin-dash-skel__list">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="ak-admin-order-card ak-admin-dash-skel__row">
                <div style={{ flex: 1, display: 'grid', gap: 8 }}>
                  <SkelBar width="46%" />
                  <SkelBar width="62%" height={10} />
                </div>
                <SkelBar width={72} height={22} radius={999} />
              </div>
            ))}
          </div>
        </section>
        <div className="ak-admin-stack">
          {[0, 1].map((block) => (
            <section key={block} className="ak-admin-surface">
              <div className="ak-admin-surface__head">
                <SkelBar width={110} height={16} />
              </div>
              <div className="ak-admin-surface__body ak-admin-dash-skel__list">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="ak-admin-dash-skel__line">
                    <SkelBar width={`${58 + i * 8}%`} />
                    <SkelBar width={64} height={12} />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * Shared admin page skeletons.
 * variant: table | metrics-table | settings | ai | dashboard
 */
export function PageSkeleton({ variant = 'table', metrics = 4, rows = 8, columns = 5, tabs = 4 }) {
  if (variant === 'dashboard') return <DashboardSkeleton />

  if (variant === 'settings') {
    return (
      <div className="ak-admin-settings-page ak-admin-page-skel" aria-busy="true" aria-live="polite">
        <div className="ak-admin-settings">
          <nav className="ak-admin-settings__nav ak-admin-page-skel__settings-nav">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="ak-admin-page-skel__settings-nav-item">
                <SkelBar width={`${55 + i * 8}%`} height={14} />
                <SkelBar width={`${70 - i * 6}%`} height={10} />
              </div>
            ))}
          </nav>
          <section className="ak-admin-settings__main">
            <div className="ak-admin-surface">
              <div className="ak-admin-surface__head">
                <SkelBar width={160} height={18} />
              </div>
              <div className="ak-admin-surface__body ak-admin-page-skel__form">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="ak-admin-page-skel__field">
                    <SkelBar width={100} height={10} />
                    <SkelBar width="100%" height={40} radius={10} />
                  </div>
                ))}
                <SkelBar width={120} height={40} radius={10} />
              </div>
            </div>
          </section>
        </div>
      </div>
    )
  }

  if (variant === 'ai') {
    return (
      <div className="ak-admin-ai ak-admin-page-skel" aria-busy="true" aria-live="polite">
        <div className="ak-admin-page-skel__tabs" style={{ marginBottom: 14 }}>
          <SkelBar width={110} height={36} radius={999} />
          <SkelBar width={110} height={36} radius={999} />
        </div>
        <section className="ak-admin-surface ak-admin-page-skel__ai-stage">
          <div className="ak-admin-surface__head">
            <SkelBar width={180} height={16} />
            <SkelBar width={72} height={12} />
          </div>
          <div className="ak-admin-surface__body ak-admin-page-skel__ai-body">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`ak-admin-page-skel__ai-bubble${i % 2 ? ' is-user' : ''}`}>
                <SkelBar width={`${52 + i * 10}%`} height={12} />
                <SkelBar width={`${40 + i * 8}%`} height={12} />
              </div>
            ))}
            <SkelBar width="100%" height={48} radius={14} className="ak-admin-page-skel__ai-input" />
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="ak-admin-orders ak-admin-page-skel" aria-busy="true" aria-live="polite">
      {variant === 'metrics-table' ? <SkelMetrics count={metrics} /> : null}
      <SkelToolbar tabs={tabs} />
      <SkelTable rows={rows} columns={columns} />
    </div>
  )
}

export function LoadingState({ title, description, variant = 'table' }) {
  // Prefer layout skeletons; keep title only for screen readers
  return (
    <div>
      <span className="ak-sr-only">
        {title || ''}
        {description ? ` — ${description}` : ''}
      </span>
      <PageSkeleton variant={variant} />
    </div>
  )
}

export function Metrics({ items }) {
  return (
    <div className="ak-admin-metrics">
      {items.map((item) => {
        const className = `ak-admin-metric${item.accent ? ` ak-admin-metric--${item.accent}` : ''}${item.onClick ? ' is-clickable' : ''}`
        const body = (
          <div className="ak-admin-metric__copy">
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            {item.hint ? <em>{item.hint}</em> : null}
          </div>
        )
        if (item.onClick) {
          return (
            <button key={item.label} type="button" className={className} onClick={item.onClick}>
              {body}
            </button>
          )
        }
        return (
          <div key={item.label} className={className}>
            {body}
          </div>
        )
      })}
    </div>
  )
}

export function Status({ children, tone }) {
  return (
    <span className={`ak-admin-status${tone ? ` ak-admin-status--${tone}` : ''}`}>
      <i />
      {children}
    </span>
  )
}

export function statusTone(value = '') {
  const v = String(value).toLowerCase()
  if (/cancel|storn|reject|ablehn|gesperrt|inaktiv|fehl/.test(v)) return 'danger'
  if (/pending|wart|offen|low|prüf|gesendet|warn|schätz/.test(v)) return 'warn'
  if (/deliver|zugestell|aktiv|bezahlt|confirm|bestätigt|akzept/.test(v)) return 'ok'
  return undefined
}

export function RowMenu({ items }) {
  const { t } = useAdminI18n()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function onDoc(e) {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  if (!items?.length) return null

  return (
    <div className="ak-admin-menu" ref={ref}>
      <button
        type="button"
        className="ak-admin-menu__trigger"
        aria-label={t.adminTableActions}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
      >
        ···
      </button>
      {open ? (
        <div className="ak-admin-menu__panel" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={item.danger ? 'is-danger' : undefined}
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation()
                setOpen(false)
                item.onClick?.()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function compareValues(a, b, locale) {
  if (a == null && b == null) return 0
  if (a == null) return -1
  if (b == null) return 1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), locale, { numeric: true, sensitivity: 'base' })
}

export function DataTable({
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKey,
  pageSize = 10,
  emptyTitle,
  emptyDescription,
  getActions,
  searchable = false,
  searchPlaceholder = 'بحث…',
  searchKeys = [],
}) {
  const { t, tf, locale } = useAdminI18n()
  const resolvedEmptyTitle = emptyTitle ?? t.emptyDefault
  const [sort, setSort] = useState({ key: null, dir: 'asc' })
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [searchDraft, setSearchDraft] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchDraft), 180)
    return () => window.clearTimeout(timer)
  }, [searchDraft])

  useEffect(() => {
    setPage(0)
  }, [rows, sort.key, sort.dir, pageSize, query])

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase(locale)
    if (!term) return rows
    return rows.filter((row) =>
      searchKeys.some((key) => String(row[key] ?? '').toLocaleLowerCase(locale).includes(term)),
    )
  }, [rows, query, searchKeys, locale])

  const sorted = useMemo(() => {
    if (!sort.key) return filtered
    const col = columns.find((c) => c.key === sort.key)
    const next = [...filtered]
    next.sort((a, b) => {
      const av = col?.sortValue ? col.sortValue(a) : a[sort.key]
      const bv = col?.sortValue ? col.sortValue(b) : b[sort.key]
      const cmp = compareValues(av, bv, locale)
      return sort.dir === 'asc' ? cmp : -cmp
    })
    return next
  }, [filtered, sort, columns, locale])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize)
  const from = safePage * pageSize + 1
  const to = Math.min(sorted.length, (safePage + 1) * pageSize)

  function toggleSort(key, sortable) {
    if (!sortable) return
    setSort((prev) => {
      if (prev.key !== key) return { key, dir: 'asc' }
      if (prev.dir === 'asc') return { key, dir: 'desc' }
      return { key: null, dir: 'asc' }
    })
  }

  return (
    <div className="ak-admin-table-shell">
      {searchable ? (
        <div className="ak-admin-table-tools">
          <label className="ak-admin-table-search">
            <span className="ak-admin-table-search__icon" aria-hidden="true">⌕</span>
            <input
              type="search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
            />
          </label>
        </div>
      ) : null}
      <div className="ak-admin-table-wrap">
        <table className="ak-admin-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={[col.align === 'right' ? 'is-right' : '', col.className || ''].filter(Boolean).join(' ') || undefined}
                  style={col.width ? { width: col.width } : undefined}
                  aria-sort={col.sortable ? (sort.key === col.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      className={`ak-admin-th-btn${sort.key === col.key ? ' is-sorted' : ''}`}
                      onClick={() => toggleSort(col.key, true)}
                    >
                      {col.label}
                      <span className="ak-admin-th-btn__sort" aria-hidden="true">
                        {sort.key === col.key ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
              {getActions ? <th className="is-actions" aria-label={t.adminTableActions} /> : null}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => {
              const key = rowKey(row)
              const active = selectedKey != null && selectedKey === key
              return (
                <tr
                  key={key}
                  className={`${onRowClick ? 'is-clickable' : ''}${active ? ' is-active' : ''}`}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={[col.align === 'right' ? 'is-right' : '', col.className || ''].filter(Boolean).join(' ') || undefined}
                    >
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                  {getActions ? (
                    <td className="is-actions" onClick={(e) => e.stopPropagation()}>
                      <RowMenu items={getActions(row)} />
                    </td>
                  ) : null}
                </tr>
              )
            })}
          </tbody>
        </table>
        {!sorted.length ? <EmptyState title={resolvedEmptyTitle} description={emptyDescription} /> : null}
      </div>

      {sorted.length > pageSize ? (
        <div className="ak-admin-pager">
          <span>{tf('adminPagerOf', { from, to, total: sorted.length })}</span>
          <div className="ak-admin-pager__btns">
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" disabled={safePage <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
              {t.previous}
            </button>
            <button
              type="button"
              className="ak-admin-btn ak-admin-btn--ghost"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              {t.nextPage}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
