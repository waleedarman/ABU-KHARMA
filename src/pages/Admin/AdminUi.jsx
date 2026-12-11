import { useEffect, useMemo, useRef, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'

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
  return (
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
    </>
  )
}

export function Flash({ children }) {
  if (!children) return null
  return <p className="ak-admin-flash">{children}</p>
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

export function LoadingState({ title, description }) {
  const { t } = useAdminI18n()
  return (
    <div className="ak-admin-surface">
      <div className="ak-admin-surface__body">
        <div className="ak-admin-skeleton" aria-busy="true" aria-live="polite">
          <div className="ak-admin-skeleton__bar" style={{ width: '40%' }} />
          <div className="ak-admin-skeleton__bar" style={{ width: '72%' }} />
          <div className="ak-admin-skeleton__bar" style={{ width: '56%' }} />
        </div>
        <p className="ak-admin-note" style={{ marginTop: 14 }}>
          {title || t.adminLoadingTitle || t.adminDashLoading}
          {description ? ` — ${description}` : ''}
        </p>
      </div>
    </div>
  )
}

export function Metrics({ items }) {
  return (
    <div className="ak-admin-metrics">
      {items.map((item) => (
        <div key={item.label} className="ak-admin-metric">
          {item.icon ? <div className="ak-admin-metric__icon">{item.icon}</div> : null}
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          {item.hint ? <em>{item.hint}</em> : null}
        </div>
      ))}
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
              value={query}
              onChange={(event) => setQuery(event.target.value)}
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
                  className={col.align === 'right' ? 'is-right' : undefined}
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
                    <td key={col.key} className={col.align === 'right' ? 'is-right' : undefined}>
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
