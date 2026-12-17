import { useMemo, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { adminCacheGet, adminCacheSet } from './adminCache'
import { prefetchAdminCore } from './adminPrefetch'
import { adminProductLabel, adminSizeLabel } from './adminLabels'
import { DataTable, EmptyState, Modal, NoticeModal, PageSkeleton, Status } from './AdminUi'

function AdminInventoryPage() {
  const { t, tf, formatDateTime } = useAdminI18n()
  const cachedInv = adminCacheGet('admin:inventory')
  const [data, setData] = useState(
    () => cachedInv || { rows: [], movements: [], threshold: 15 },
  )
  const [delta, setDelta] = useState('5')
  const [note, setNote] = useState('')
  const [target, setTarget] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [tab, setTab] = useState('adjust')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [thresholdDraft, setThresholdDraft] = useState('15')
  const [notice, setNotice] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)

  const ready = useAdminPageLoad(
    async () => {
      await prefetchAdminCore()
      const next = adminCacheGet('admin:inventory') || (await AdminService.getInventory())
      adminCacheSet('admin:inventory', next)
      setData(next)
      setThresholdDraft(String(next.threshold ?? 15))
      if (target) {
        const refreshed = next.rows.find(
          (r) => r.productId === target.productId && String(r.sizeId) === String(target.sizeId),
        )
        if (refreshed) setTarget(refreshed)
      }
    },
    [],
    { initialReady: Boolean(cachedInv?.rows?.length) },
  )

  const filterTabs = useMemo(
    () => [
      { id: 'all', label: t.adminAllSkus, count: data.rows.length },
      { id: 'low', label: t.adminLowStock, count: data.rows.filter((r) => r.low).length },
    ],
    [data.rows, t.adminAllSkus, t.adminLowStock],
  )

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase()
    return data.rows.filter((row) => {
      if (filter === 'low' && !row.low) return false
      if (!term) return true
      const label = adminProductLabel(row.productId)
      const hay = `${row.name || ''} ${label} ${row.sizeLabel || ''} ${row.sizeId || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [data.rows, filter, query])

  const history = useMemo(() => {
    if (!target) return []
    return data.movements
      .filter((m) => m.productId === target.productId && String(m.sizeId) === String(target.sizeId))
      .slice(0, 20)
  }, [data.movements, target])

  const amount = Math.abs(Number(delta) || 0)
  const sellable = target ? Math.max(0, Number(target.available || 0) - Number(target.reserved || 0)) : 0
  const afterIn = target ? Number(target.available || 0) + amount : 0
  const afterOut = target ? Math.max(0, Number(target.available || 0) - amount) : 0
  const canOut = Boolean(target) && amount > 0 && amount <= Number(target.available || 0)
  const outBlocked = Boolean(target) && amount > 0 && !canOut
  const sizeText = target
    ? adminSizeLabel(target.sizeId) !== '—'
      ? adminSizeLabel(target.sizeId)
      : target.sizeLabel
    : ''

  function openRow(row) {
    setNotice(null)
    setConfirm(null)
    setTarget(row)
    setTab('adjust')
    setDelta('5')
    setNote('')
  }

  function requestAdjust(sign) {
    if (!target || busy) return
    const qty = Math.abs(Number(delta) || 0)
    if (!qty) {
      setNotice({
        title: t.adminNoticeError,
        text: t.adminReasonDelta || t.adminAdjustFailed,
        error: true,
      })
      return
    }
    if (sign < 0 && qty > Number(target.available || 0)) {
      setNotice({
        title: t.adminNoticeError,
        text: t.adminInsufficientStock,
        error: true,
      })
      return
    }
    const after = sign > 0 ? Number(target.available || 0) + qty : Math.max(0, Number(target.available || 0) - qty)
    setConfirm({
      sign,
      qty,
      after,
      note: note.trim(),
    })
  }

  async function confirmAdjust() {
    if (!target || !confirm || busy) return
    setBusy(true)
    try {
      const result = await AdminService.adjustInventory(
        target.productId,
        target.sizeId,
        confirm.sign * confirm.qty,
        confirm.note,
      )
      if (!result.ok) {
        setConfirm(null)
        setNotice({
          title: t.adminNoticeError,
          text: t.adminAdjustFailed,
          error: true,
        })
        return
      }
      setConfirm(null)
      setNote('')
      load()
    } finally {
      setBusy(false)
    }
  }

  async function saveThreshold() {
    setBusy(true)
    try {
      const result = await AdminService.updateSettings({
        lowStockThreshold: Number(thresholdDraft) || 15,
      })
      if (!result.ok) {
        setNotice({
          title: t.adminNoticeError,
          text: t.adminError,
          error: true,
        })
        return
      }
      setSettingsOpen(false)
      load()
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    {
      key: 'name',
      label: t.adminColProduct,
      sortable: true,
      width: '32%',
      sortValue: (row) => adminProductLabel(row.productId) || row.name,
      render: (row) => (
        <>
          <span className="ak-admin-linkish">{adminProductLabel(row.productId) || row.name}</span>
          <span className="ak-admin-table__meta">{row.name}</span>
        </>
      ),
    },
    {
      key: 'sizeLabel',
      label: t.adminColSize,
      sortable: true,
      width: '16%',
      render: (row) => (adminSizeLabel(row.sizeId) !== '—' ? adminSizeLabel(row.sizeId) : row.sizeLabel),
    },
    {
      key: 'available',
      label: t.adminColAvailable,
      sortable: true,
      width: '16%',
      render: (row) => <Status tone={row.low ? 'warn' : 'ok'}>{row.available}</Status>,
    },
    {
      key: 'reserved',
      label: t.adminColReserved,
      sortable: true,
      width: '16%',
    },
  ]

  if (!ready) {
    return <PageSkeleton variant="table" rows={8} columns={5} tabs={2} />
  }

  return (
    <div className="ak-admin-orders">
      <div className="ak-admin-page-toolbar">
        <button
          type="button"
          className="ak-admin-btn ak-admin-btn--ghost"
          onClick={() => {
            setThresholdDraft(String(data.threshold ?? 15))
            setSettingsOpen(true)
          }}
        >
          {tf('adminThreshold', { n: data.threshold })}
        </button>
      </div>

      <section className="ak-admin-filterdeck" aria-label={t.adminInventoryTitle}>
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
                placeholder={t.adminSearchInventory || t.search}
                aria-label={t.adminSearchInventory || t.search}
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
                  {filterTabs.map((tabItem) => (
                    <option key={tabItem.id} value={tabItem.id}>
                      {tabItem.label} ({tabItem.count})
                    </option>
                  ))}
                </select>
              </div>
            </label>
          </div>
        </div>
      </section>

      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />

      <NoticeModal
        open={Boolean(confirm)}
        title={
          !confirm
            ? ''
            : confirm.sign > 0
              ? t.adminConfirmStockInTitle
              : t.adminConfirmStockOutTitle
        }
        message={
          confirm
            ? tf(confirm.sign > 0 ? 'adminConfirmStockInMsg' : 'adminConfirmStockOutMsg', {
                n: confirm.qty,
                after: confirm.after,
              })
            : ''
        }
        danger={Boolean(confirm && confirm.sign < 0)}
        confirmLabel={
          !confirm ? '' : confirm.sign > 0 ? t.adminConfirmStockIn : t.adminConfirmStockOut
        }
        cancelLabel={t.adminCancel}
        onConfirm={confirmAdjust}
        onClose={() => {
          if (!busy) setConfirm(null)
        }}
        busy={busy}
      />

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => `${row.productId}-${row.sizeId}`}
        selectedKey={target ? `${target.productId}-${target.sizeId}` : null}
        onRowClick={openRow}
        pageSize={10}
        emptyTitle={filter === 'low' ? t.adminNoLowStock : t.adminNoInventory}
        emptyDescription={filter === 'low' ? t.adminNoLowStockHint : t.adminNoInventoryHint}
        getActions={(row) => [{ label: t.adminAdjust, onClick: () => openRow(row) }]}
      />

      <Modal
        open={Boolean(target)}
        title={target ? adminProductLabel(target.productId) || target.name : t.adminInventoryTitle}
        subtitle={sizeText}
        size="md"
        onClose={() => setTarget(null)}
        footer={
          target && tab === 'adjust' ? (
            <>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--ghost"
                onClick={() => setTarget(null)}
                disabled={busy}
              >
                {t.adminClose}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--danger"
                onClick={() => requestAdjust(-1)}
                disabled={busy || !amount || !canOut}
                title={outBlocked ? t.adminInsufficientStock : undefined}
              >
                {t.adminStockOut}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--primary"
                onClick={() => requestAdjust(1)}
                disabled={busy || !amount}
              >
                {t.adminStockIn}
              </button>
            </>
          ) : target ? (
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setTarget(null)}>
              {t.adminClose}
            </button>
          ) : null
        }
      >
        {target ? (
          <div className="ak-admin-order-detail">
            <div className="ak-admin-order-detail__stats ak-admin-order-detail__stats--3">
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColAvailable}</span>
                <Status tone={target.low ? 'warn' : 'ok'}>{target.available}</Status>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColReserved}</span>
                <strong>{target.reserved}</strong>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColSellable}</span>
                <strong>{sellable}</strong>
              </div>
            </div>

            <div className="ak-admin-order-detail__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'adjust'}
                className={tab === 'adjust' ? 'is-active' : undefined}
                onClick={() => setTab('adjust')}
              >
                {t.adminAdjust}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'history'}
                className={tab === 'history' ? 'is-active' : undefined}
                onClick={() => setTab('history')}
              >
                {t.adminHistory}
              </button>
            </div>

            {tab === 'adjust' ? (
              <section className="ak-admin-order-detail__block">
                <div className="ak-admin-form ak-admin-inv-form">
                  <div className="ak-admin-field">
                    <label htmlFor="inv-qty">{t.adminQty}</label>
                    <input
                      id="inv-qty"
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={delta}
                      onChange={(e) => setDelta(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div className="ak-admin-field">
                    <label htmlFor="inv-note">{t.adminNote}</label>
                    <input
                      id="inv-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t.adminNoteHint}
                    />
                  </div>
                </div>

                <div className="ak-admin-inv-preview" aria-live="polite">
                  <div className="ak-admin-inv-preview__label">{t.adminStockPreview}</div>
                  <div className="ak-admin-inv-preview__grid">
                    <div className="ak-admin-inv-preview__chip ak-admin-inv-preview__chip--in">
                      <span>{t.adminAfterIn}</span>
                      <strong>
                        <em>{target.available}</em>
                        <span aria-hidden="true">→</span>
                        {amount ? afterIn : '—'}
                      </strong>
                    </div>
                    <div
                      className={`ak-admin-inv-preview__chip ak-admin-inv-preview__chip--out${outBlocked ? ' is-blocked' : ''}`}
                    >
                      <span>{t.adminAfterOut}</span>
                      <strong>
                        <em>{target.available}</em>
                        <span aria-hidden="true">→</span>
                        {amount ? (outBlocked ? '!' : afterOut) : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="ak-admin-order-detail__block">
                {!history.length ? (
                  <EmptyState title={t.adminNoMovements} description={t.adminNoMovementsHint} />
                ) : (
                  <ul className="ak-admin-order-detail__items">
                    {history.map((m) => (
                      <li key={m.id} className={m.delta > 0 ? 'is-in' : 'is-out'}>
                        <div>
                          <strong>
                            {m.delta > 0 ? '+' : ''}
                            {m.delta}
                          </strong>
                          <span>
                            {m.note?.trim() || '—'}
                            {m.actor ? ` · ${m.actor}` : ''}
                          </span>
                          {m.at ? <span className="ak-admin-inv-move__meta">{formatDateTime(m.at)}</span> : null}
                        </div>
                        <em>{tf('adminMovementResult', { n: m.resultingStock })}</em>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={settingsOpen}
        title={t.adminThresholdTitle}
        subtitle={t.adminThresholdHint}
        size="sm"
        onClose={() => setSettingsOpen(false)}
        footer={
          <>
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSettingsOpen(false)}>
              {t.adminClose}
            </button>
            <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={saveThreshold} disabled={busy}>
              {t.save}
            </button>
          </>
        }
      >
        <div className="ak-admin-field">
          <label htmlFor="inv-threshold">{t.adminUnits}</label>
          <input
            id="inv-threshold"
            type="number"
            min="0"
            value={thresholdDraft}
            onChange={(e) => setThresholdDraft(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  )
}

export default AdminInventoryPage
