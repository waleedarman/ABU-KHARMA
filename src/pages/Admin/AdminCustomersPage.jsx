import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { subscribeLoad } from '../../lib/async'
import { DataTable, Modal, PageSkeleton, Status, statusTone } from './AdminUi'

function nameFromEmail(email) {
  const local = String(email || '').split('@')[0]
  if (!local) return ''
  return local
    .replace(/[._+-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function customerName(row) {
  const name = `${row.firstName || ''} ${row.lastName || ''}`.trim()
  return name || nameFromEmail(row.email) || row.email || '—'
}

function customerInitials(row) {
  const name = customerName(row)
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function statusLabel(t, status) {
  const raw = String(status || '').toLowerCase()
  if (/aktiv|active|نشط/.test(raw)) return t.adminActive
  if (/inaktiv|inactive|blocked|gesperrt/.test(raw)) return t.adminInactive
  return status || '—'
}

function valueOrEmpty(value, emptyLabel) {
  if (value === 0) return { text: '0', empty: false }
  if (value == null || value === '' || value === false) return { text: emptyLabel, empty: true }
  return { text: String(value), empty: false }
}

function AdminCustomersPage() {
  const { t, tf, formatEuro, formatDate } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState(params.get('q') || '')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(null)

  async function load() {
    try {
      const list = await AdminService.listCustomers({ query: '' })
      setRows(list)
      const q = params.get('q')
      if (q) {
        const found = list.find((r) => r.email === q || r.email?.includes(q))
        if (found) setSelected(found)
      }
    } finally {
      setReady(true)
    }
  }

  useEffect(() => subscribeLoad((cb) => AdminService.subscribe(cb), load), [])

  const filterTabs = useMemo(
    () => [
      { id: 'all', label: t.adminAllCustomers, count: rows.length },
      {
        id: 'orders',
        label: t.adminWithOrders,
        count: rows.filter((r) => Number(r.orders || 0) > 0).length,
      },
      {
        id: 'stamps',
        label: t.adminWithStamps,
        count: rows.filter((r) => Number(r.loyalty?.stamps || 0) > 0).length,
      },
    ],
    [rows, t.adminAllCustomers, t.adminWithOrders, t.adminWithStamps],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter === 'orders' && !(Number(row.orders || 0) > 0)) return false
      if (filter === 'stamps' && !(Number(row.loyalty?.stamps || 0) > 0)) return false
      if (!term) return true
      const hay = `${row.firstName || ''} ${row.lastName || ''} ${row.email || ''} ${row.phone || ''} ${customerName(row)}`.toLowerCase()
      return hay.includes(term)
    })
  }, [rows, query, filter])

  function openRow(row) {
    setSelected(row)
  }

  const phone = selected ? valueOrEmpty(selected.phone, t.adminUnavailable) : null
  const registered = selected
    ? valueOrEmpty(selected.createdAt ? formatDate(selected.createdAt) : '', t.adminUnavailable)
    : null
  const gameText = selected?.game?.completed
    ? tf('adminGameScore', { score: selected.game.score, percent: selected.game.discountPercent })
    : t.adminNotPlayed

  const columns = [
    {
      key: 'name',
      label: t.adminColCustomer,
      sortable: true,
      width: '30%',
      sortValue: (row) => customerName(row),
      render: (row) => <span className="ak-admin-linkish">{customerName(row)}</span>,
    },
    {
      key: 'orders',
      label: t.adminColOrders,
      sortable: true,
      width: '14%',
    },
    {
      key: 'spent',
      label: t.adminColSpent,
      sortable: true,
      width: '16%',
      render: (row) => formatEuro(row.spent),
    },
    {
      key: 'stamps',
      label: t.adminColStamps,
      sortable: true,
      width: '14%',
      sortValue: (row) => row.loyalty?.stamps || 0,
      render: (row) => row.loyalty?.stamps || 0,
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '14%',
      render: (row) => <Status tone={statusTone(row.status)}>{statusLabel(t, row.status)}</Status>,
    },
  ]

  if (!ready) {
    return <PageSkeleton variant="table" rows={7} columns={5} tabs={3} />
  }

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={t.adminCustomersTitle}>
        <div className="ak-admin-filterdeck__bar">
          <label className="ak-admin-filterdeck__field ak-admin-filterdeck__field--search">
            <span className="ak-admin-filterdeck__label">{t.adminFilterSearch}</span>
            <div className="ak-admin-filterdeck__search">
              <span className="ak-admin-filterdeck__search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                value={query}
                onChange={(e) => {
                  const next = e.target.value
                  setQuery(next)
                  setParams(next ? { q: next } : {})
                }}
                placeholder={t.adminSearchCustomer || t.adminSearchNameEmail}
                aria-label={t.adminSearchCustomer || t.adminSearchNameEmail}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterStatus}</span>
              <div className="ak-admin-filterdeck__select">
                <select
                  value={filter || 'all'}
                  onChange={(e) => setFilter(e.target.value === 'all' ? '' : e.target.value)}
                  aria-label={t.adminFilterStatus}
                >
                  {filterTabs.map((tab) => (
                    <option key={tab.id} value={tab.id}>
                      {tab.label} ({tab.count})
                    </option>
                  ))}
                </select>
              </div>
            </label>
          </div>
        </div>
      </section>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => row.email}
        selectedKey={selected?.email}
        onRowClick={openRow}
        pageSize={10}
        emptyTitle={t.adminEmptyCustomers}
        emptyDescription={t.adminEmptyCustomersHint}
        getActions={(row) => [{ label: t.adminOpenProfile, onClick: () => openRow(row) }]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected ? customerName(selected) : t.adminColCustomer}
        subtitle={selected?.email && customerName(selected) !== selected.email ? selected.email : ''}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <Link
                className="ak-admin-btn ak-admin-btn--primary"
                to={`/admin/bestellungen?q=${encodeURIComponent(selected.email || '')}`}
                onClick={() => setSelected(null)}
              >
                {t.adminViewOrders}
              </Link>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-customer-modal">
            <div className="ak-admin-customer-modal__hero">
              <div className="ak-admin-customer-modal__avatar" aria-hidden="true">
                {customerInitials(selected)}
              </div>
              <div className="ak-admin-customer-modal__hero-text">
                <strong>{customerName(selected)}</strong>
                <span>{selected.email}</span>
              </div>
              <Status tone={statusTone(selected.status)}>{statusLabel(t, selected.status)}</Status>
            </div>

            <div className="ak-admin-customer-modal__metrics">
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColOrders}</span>
                <strong>{selected.orders}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColSpent}</span>
                <strong>{formatEuro(selected.spent)}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColStamps}</span>
                <strong>{selected.loyalty?.stamps || 0}</strong>
              </div>
            </div>

            <section className="ak-admin-customer-modal__panel">
              <h3 className="ak-admin-customer-modal__panel-head">{t.adminContactInfo}</h3>
              <dl className="ak-admin-customer-modal__rows">
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminPhone}</dt>
                  <dd className={phone.empty ? 'is-empty' : undefined}>{phone.text}</dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminRegistered}</dt>
                  <dd className={registered.empty ? 'is-empty' : undefined}>{registered.text}</dd>
                </div>
              </dl>
            </section>

            <section className="ak-admin-customer-modal__panel">
              <h3 className="ak-admin-customer-modal__panel-head">{t.adminEngagement}</h3>
              <dl className="ak-admin-customer-modal__rows">
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminLoyalty}</dt>
                  <dd>
                    <div className="ak-admin-customer-modal__chips">
                      <span className="ak-admin-customer-modal__chip is-on">
                        {tf('adminStampsCount', { n: selected.loyalty?.stamps || 0 })}
                      </span>
                      <span
                        className={`ak-admin-customer-modal__chip${selected.loyalty?.rewards?.discountUnlocked ? ' is-ok' : ''}`}
                      >
                        {t.adminDiscount}
                        {selected.loyalty?.rewards?.discountUnlocked ? ` · ${t.adminOpenUsed}` : ` · ${t.adminUnavailable}`}
                      </span>
                      <span
                        className={`ak-admin-customer-modal__chip${selected.loyalty?.rewards?.freeBottleAvailable ? ' is-ok' : ''}`}
                      >
                        {t.adminFreeBottle}
                        {selected.loyalty?.rewards?.freeBottleAvailable ? ` · ${t.adminReady}` : ` · ${t.adminUnavailable}`}
                      </span>
                    </div>
                  </dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminGame}</dt>
                  <dd className={selected.game?.completed ? undefined : 'is-empty'}>{gameText}</dd>
                </div>
              </dl>
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminCustomersPage
