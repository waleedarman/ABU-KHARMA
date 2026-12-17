import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { DataTable, Modal, PageSkeleton, Status } from './AdminUi'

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

function memberName(row) {
  const name = `${row.firstName || ''} ${row.lastName || ''}`.trim()
  return name || nameFromEmail(row.email) || row.email || '—'
}

function memberInitials(row) {
  const name = memberName(row)
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function hasReward(row) {
  return Boolean(row.loyalty?.rewards?.discountUnlocked || row.loyalty?.rewards?.freeBottleAvailable)
}

function AdminLoyaltyPage() {
  const { t, tf, formatEuro } = useAdminI18n()
  const [data, setData] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(null)

  useAdminPageLoad(
    async () => {
      const next = await AdminService.getLoyaltyAdmin()
      setData(next)
      if (selected) {
        const refreshed = next.customers.find((c) => c.email === selected.email)
        setSelected(refreshed || null)
      }
    },
    [],
    { onFailsafe: () => setData((prev) => prev || { config: {}, customers: [], milestone: 8 }) },
  )

  const milestone = Number(data?.config?.freeBottleMilestone || 8)
  const discountAt = Number(data?.config?.discountMilestone || 5)

  const filterTabs = useMemo(() => {
    const list = data?.customers || []
    return [
      { id: 'all', label: t.adminMembers, count: list.length },
      {
        id: 'rewards',
        label: t.adminWithRewards,
        count: list.filter((c) => hasReward(c)).length,
      },
    ]
  }, [data, t.adminMembers, t.adminWithRewards])

  const rows = useMemo(() => {
    const list = data?.customers || []
    const term = query.trim().toLowerCase()
    return list.filter((row) => {
      if (filter === 'rewards' && !hasReward(row)) return false
      if (!term) return true
      const hay = `${memberName(row)} ${row.email || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [data, query, filter])

  const columns = [
    {
      key: 'name',
      label: t.adminColCustomer,
      sortable: true,
      width: '44%',
      sortValue: (c) => memberName(c),
      render: (c) => <span className="ak-admin-linkish">{memberName(c)}</span>,
    },
    {
      key: 'stamps',
      label: t.adminColStamps,
      sortable: true,
      width: '30%',
      className: 'is-stamps',
      sortValue: (c) => c.loyalty?.stamps || 0,
      render: (c) => {
        const stamps = Number(c.loyalty?.stamps || 0)
        const total = Math.max(milestone, 1)
        const pct = Math.min(100, Math.round((stamps / total) * 100))
        return (
          <div className="ak-admin-loyalty-progress">
            <div className="ak-admin-loyalty-progress__meta">
              <em>{tf('adminStampProgress', { n: stamps, total })}</em>
            </div>
            <div className="ak-admin-loyalty-progress__bar" aria-hidden="true">
              <div className="ak-admin-loyalty-progress__fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      },
    },
    {
      key: 'rewards',
      label: t.adminColRewards,
      width: '14%',
      align: 'right',
      render: (c) => {
        const chips = []
        if (c.loyalty?.rewards?.discountUnlocked) chips.push(t.adminRewardDiscount)
        if (c.loyalty?.rewards?.freeBottleAvailable) chips.push(t.adminRewardBottle)
        if (!chips.length) return <span className="ak-admin-table__meta">{t.adminNoRewardYet}</span>
        return (
          <div className="ak-admin-customer-modal__chips" style={{ justifyContent: 'flex-end' }}>
            {chips.map((label) => (
              <span key={label} className="ak-admin-customer-modal__chip is-ok">
                {label}
              </span>
            ))}
          </div>
        )
      },
    },
  ]

  if (!data) {
    return <PageSkeleton variant="table" rows={7} columns={5} tabs={2} />
  }

  const selectedStamps = Number(selected?.loyalty?.stamps || 0)
  const selectedPct = Math.min(100, Math.round((selectedStamps / Math.max(milestone, 1)) * 100))

  return (
    <div className="ak-admin-orders">
      <div className="ak-admin-page-toolbar">
        <Link className="ak-admin-btn ak-admin-btn--ghost" to="/admin/einstellungen?section=loyalty">
          {t.adminEditLoyaltyRules || t.adminRules}
        </Link>
      </div>

      <section className="ak-admin-filterdeck" aria-label={t.adminLoyaltyTitle}>
        <div className="ak-admin-filterdeck__bar">
          <label className="ak-admin-filterdeck__field ak-admin-filterdeck__field--search">
            <span className="ak-admin-filterdeck__label">{t.adminFilterSearch}</span>
            <div className="ak-admin-filterdeck__search">
              <span className="ak-admin-filterdeck__search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.adminSearchLoyalty}
                aria-label={t.adminSearchLoyalty}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminColRewards}</span>
              <div className="ak-admin-filterdeck__select">
                <select
                  value={filter || 'all'}
                  onChange={(e) => setFilter(e.target.value === 'all' ? '' : e.target.value)}
                  aria-label={t.adminColRewards}
                >
                  {filterTabs.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label} ({item.count})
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
        rows={rows}
        rowKey={(c) => c.email}
        selectedKey={selected?.email}
        onRowClick={setSelected}
        pageSize={10}
        emptyTitle={t.adminEmptyLoyalty}
        emptyDescription={t.adminEmptyLoyaltyHint}
        getActions={(c) => [{ label: t.adminOpen, onClick: () => setSelected(c) }]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected ? memberName(selected) : t.adminMembers}
        subtitle={selected?.email && memberName(selected) !== selected.email ? selected.email : ''}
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
                to={`/admin/kunden?q=${encodeURIComponent(selected.email || '')}`}
                onClick={() => setSelected(null)}
              >
                {t.adminOpenCustomer}
              </Link>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-customer-modal">
            <div className="ak-admin-customer-modal__hero">
              <div className="ak-admin-customer-modal__avatar" aria-hidden="true">
                {memberInitials(selected)}
              </div>
              <div className="ak-admin-customer-modal__hero-text">
                <strong>{memberName(selected)}</strong>
                <span>{selected.email}</span>
              </div>
              <Status tone={hasReward(selected) ? 'ok' : undefined}>
                {hasReward(selected) ? t.adminColRewards : t.adminNoRewardYet}
              </Status>
            </div>

            <div className="ak-admin-customer-modal__metrics">
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColStamps}</span>
                <strong>{selectedStamps}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminRewardDiscount}</span>
                <strong>
                  {selected.loyalty?.rewards?.discountUnlocked ? t.adminOpenUsed : t.adminUnavailable}
                </strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminRewardBottle}</span>
                <strong>
                  {selected.loyalty?.rewards?.freeBottleAvailable ? t.adminReady : t.adminUnavailable}
                </strong>
              </div>
            </div>

            <section className="ak-admin-customer-modal__panel">
              <h3 className="ak-admin-customer-modal__panel-head">{t.adminLoyaltyProgress}</h3>
              <div className="ak-admin-customer-modal__note-box">
                <div className="ak-admin-loyalty-progress">
                  <div className="ak-admin-loyalty-progress__meta">
                    <span>{tf('adminStampProgress', { n: selectedStamps, total: milestone })}</span>
                    <em>
                      {tf('adminMilestoneDiscount', { n: discountAt })}
                      {' · '}
                      {tf('adminMilestoneBottle', { n: milestone })}
                    </em>
                  </div>
                  <div className="ak-admin-loyalty-progress__bar" aria-hidden="true">
                    <div className="ak-admin-loyalty-progress__fill" style={{ width: `${selectedPct}%` }} />
                  </div>
                </div>
              </div>
              <div className="ak-admin-loyalty-stats-row">
                <div className="ak-admin-loyalty-stats-row__item">
                  <span>{t.adminColOrders}</span>
                  <strong>{selected.orders ?? 0}</strong>
                </div>
                <div className="ak-admin-loyalty-stats-row__item ak-admin-loyalty-stats-row__item--end">
                  <span>{t.adminColSpent}</span>
                  <strong>{formatEuro(selected.spent || 0)}</strong>
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminLoyaltyPage
