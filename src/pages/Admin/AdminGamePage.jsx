import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { DataTable, Metrics, Modal, PageSkeleton, Status } from './AdminUi'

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

function accountEmail(key) {
  return String(key || '')
    .replace(/^b2c:/i, '')
    .replace(/^b2b:/i, '')
}

function accountName(key) {
  const email = accountEmail(key)
  return nameFromEmail(email) || email || '—'
}

function accountInitials(key) {
  const name = accountName(key)
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function AdminGamePage() {
  const { t, tf, formatDateTime } = useAdminI18n()
  const [data, setData] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(null)

  useAdminPageLoad(
    async () => {
      const next = await AdminService.getGameAdmin()
      setData(next)
      if (selected) {
        const refreshed = next.participations.find((p) => p.customerKey === selected.customerKey)
        setSelected(refreshed || null)
      }
    },
    [],
    {
      onFailsafe: () =>
        setData((prev) => prev || {
          config: { enabled: true },
          participations: [],
          stats: { attempts: 0, redeemed: 0, conversion: 0, avgDiscount: 0 },
        }),
    },
  )

  const enabled = data?.config?.enabled !== false
  const maxDiscount = Number(data?.config?.maxDiscountPercent || 15)

  const filterTabs = useMemo(() => {
    const list = data?.participations || []
    return [
      { id: 'all', label: t.adminPlayers, count: list.length },
      {
        id: 'redeemed',
        label: t.adminRedeemed,
        count: list.filter((p) => p.appliedToOrderId).length,
      },
      {
        id: 'open',
        label: t.adminGameOpenReward || t.adminReady,
        count: list.filter((p) => !p.appliedToOrderId).length,
      },
    ]
  }, [data, t.adminPlayers, t.adminRedeemed, t.adminGameOpenReward, t.adminReady])

  const rows = useMemo(() => {
    const list = data?.participations || []
    const term = query.trim().toLowerCase()
    return list.filter((row) => {
      if (filter === 'redeemed' && !row.appliedToOrderId) return false
      if (filter === 'open' && row.appliedToOrderId) return false
      if (!term) return true
      const hay = `${accountName(row.customerKey)} ${accountEmail(row.customerKey)} ${row.appliedToOrderId || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [data, query, filter])

  const columns = [
    {
      key: 'customerKey',
      label: t.adminColAccount,
      sortable: true,
      width: '36%',
      sortValue: (p) => accountName(p.customerKey),
      render: (p) => <span className="ak-admin-linkish">{accountName(p.customerKey)}</span>,
    },
    {
      key: 'score',
      label: t.adminColScore,
      sortable: true,
      width: '16%',
    },
    {
      key: 'discountPercent',
      label: t.adminColDiscount,
      sortable: true,
      width: '16%',
      render: (p) => `${Number(p.discountPercent || 0)}%`,
    },
    {
      key: 'appliedToOrderId',
      label: t.adminRedeemed,
      sortable: true,
      width: '18%',
      sortValue: (p) => (p.appliedToOrderId ? 1 : 0),
      render: (p) =>
        p.appliedToOrderId ? (
          <Status tone="ok">{t.adminRedeemed}</Status>
        ) : (
          <Status tone="warn">{t.adminGamePendingRedeem || t.adminUnavailable}</Status>
        ),
    },
  ]

  if (!data) {
    return <PageSkeleton variant="metrics-table" metrics={4} rows={6} columns={5} tabs={2} />
  }

  return (
    <div className="ak-admin-orders">
      <div className="ak-admin-page-toolbar">
        <div className="ak-admin-game-status">
          <Status tone={enabled ? 'ok' : 'warn'}>{enabled ? t.adminActive : t.adminPaused}</Status>
          <span>
            {tf('adminGameStatusShort', {
              max: maxDiscount,
              n: data.participations.length,
            })}
          </span>
        </div>
        <Link className="ak-admin-btn ak-admin-btn--ghost" to="/admin/einstellungen?section=game">
          {t.adminEditGameSettings || t.adminGameSettings}
        </Link>
      </div>

      <Metrics
        items={[
          { label: t.adminAttempts, value: data.stats.attempts, hint: t.adminAttemptsHint },
          { label: t.adminRedeemed, value: data.stats.redeemed, hint: t.adminRedeemedHint },
          {
            label: t.adminConversion,
            value: `${Math.round(data.stats.conversion * 100)}%`,
            hint: t.adminConversionHint,
          },
          {
            label: t.adminAvgDiscount,
            value: `${Number(data.stats.avgDiscount || 0).toFixed(1)}%`,
            hint: t.adminAvgHint,
          },
        ]}
      />

      <section className="ak-admin-filterdeck" aria-label={t.adminPlayers}>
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
                placeholder={t.adminSearchGame || t.adminColAccount}
                aria-label={t.adminSearchGame || t.adminColAccount}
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
        rowKey={(p) => p.customerKey}
        selectedKey={selected?.customerKey}
        onRowClick={setSelected}
        pageSize={10}
        emptyTitle={t.adminEmptyGame}
        emptyDescription={t.adminEmptyGameHint}
        getActions={(p) => [{ label: t.adminOpen, onClick: () => setSelected(p) }]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected ? accountName(selected.customerKey) : t.adminPlayers}
        subtitle={
          selected && accountName(selected.customerKey) !== accountEmail(selected.customerKey)
            ? accountEmail(selected.customerKey)
            : ''
        }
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
                to={`/admin/kunden?q=${encodeURIComponent(accountEmail(selected.customerKey))}`}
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
                {accountInitials(selected.customerKey)}
              </div>
              <div className="ak-admin-customer-modal__hero-text">
                <strong>{accountName(selected.customerKey)}</strong>
                <span>{accountEmail(selected.customerKey)}</span>
              </div>
              <Status tone={selected.appliedToOrderId ? 'ok' : 'warn'}>
                {selected.appliedToOrderId ? t.adminRedeemed : t.adminGamePendingRedeem || t.adminUnavailable}
              </Status>
            </div>

            <div className="ak-admin-customer-modal__metrics">
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColScore}</span>
                <strong>{selected.score ?? 0}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColDiscount}</span>
                <strong>{Number(selected.discountPercent || 0)}%</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminRedeemed}</span>
                <strong>{selected.appliedToOrderId ? t.adminYes : t.adminNo}</strong>
              </div>
            </div>

            <section className="ak-admin-customer-modal__panel">
              <h3 className="ak-admin-customer-modal__panel-head">{t.adminPlayers}</h3>
              <dl className="ak-admin-customer-modal__rows">
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminEmail}</dt>
                  <dd>{accountEmail(selected.customerKey) || '—'}</dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminRedeemed}</dt>
                  <dd className={selected.appliedToOrderId ? undefined : 'is-empty'}>
                    {selected.appliedToOrderId || t.adminUnavailable}
                  </dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminPlayedAt || t.adminColDate}</dt>
                  <dd className={selected.completedAt ? undefined : 'is-empty'}>
                    {selected.completedAt ? formatDateTime(selected.completedAt) : t.adminUnavailable}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminGamePage
