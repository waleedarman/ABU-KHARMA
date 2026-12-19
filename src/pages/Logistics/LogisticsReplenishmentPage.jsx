import { useCallback, useEffect, useMemo, useState } from 'react'
import { StockTransferService, TRANSFER_STATUS } from '../../services'
import { transferStatusLabel } from '../../services/StockTransferService'
import { adminProductLabel, adminSizeLabel } from '../Admin/adminLabels'
import { DataTable, Modal, NoticeModal, PageSkeleton, Status, statusTone } from '../Admin/AdminUi'
import { useLogisticsI18n } from './useLogisticsI18n'

function LogisticsReplenishmentPage() {
  const { t, lang, formatDate } = useLogisticsI18n()
  const [rows, setRows] = useState([])
  const [ready, setReady] = useState(false)
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const refresh = useCallback(async () => {
    const list = await StockTransferService.listAssigned()
    setRows(list)
    setReady(true)
    return list
  }, [])

  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, 12000)
    return () => window.clearInterval(timer)
  }, [refresh])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter !== 'all' && row.status !== filter) return false
      if (!term) return true
      return `${row.id} ${row.notes || ''}`.toLowerCase().includes(term)
    })
  }, [rows, filter, query])

  async function runAction(action) {
    if (!selected) return
    setBusy(true)
    const result =
      action === 'pickup'
        ? await StockTransferService.confirmPickup(selected.id)
        : await StockTransferService.confirmArrival(selected.id)
    setBusy(false)
    if (!result.ok) {
      setNotice({ title: t.adminNoticeError, text: result.reason || t.logisticsActionFailed, error: true })
      return
    }
    setNotice({ title: t.adminNoticeSuccess, text: t.logisticsActionOk })
    const list = await refresh()
    setSelected(list.find((r) => r.id === selected.id) || null)
  }

  const columns = [
    {
      key: 'id',
      label: t.logisticsColShipment,
      sortable: true,
      width: '22%',
      render: (row) => <span className="ak-admin-linkish">{row.id}</span>,
    },
    {
      key: 'status',
      label: t.logisticsColStatus,
      sortable: true,
      width: '26%',
      render: (row) => (
        <Status tone={statusTone(row.status)}>{transferStatusLabel(row.status, lang)}</Status>
      ),
    },
    {
      key: 'expectedArrival',
      label: t.logisticsColEta,
      sortable: true,
      width: '18%',
      render: (row) => (row.expectedArrival ? formatDate(row.expectedArrival) : '—'),
    },
    {
      key: 'items',
      label: t.logisticsColQty,
      sortable: true,
      width: '14%',
      sortValue: (row) => (row.items || []).reduce((n, i) => n + (Number(i.qty) || 0), 0),
      render: (row) => (row.items || []).reduce((n, i) => n + (Number(i.qty) || 0), 0),
    },
  ]

  if (!ready) return <PageSkeleton variant="table" rows={8} columns={4} tabs={4} />

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={t.logisticsReplenishTitle}>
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
                placeholder={t.logisticsSearchPlaceholder}
                aria-label={t.logisticsSearchPlaceholder}
              />
            </div>
          </label>
          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterStatus}</span>
              <div className="ak-admin-filterdeck__select">
                <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="all">{t.logisticsFilterAll}</option>
                  <option value={TRANSFER_STATUS.READY}>{transferStatusLabel(TRANSFER_STATUS.READY, lang)}</option>
                  <option value={TRANSFER_STATUS.TRANSIT}>{transferStatusLabel(TRANSFER_STATUS.TRANSIT, lang)}</option>
                  <option value={TRANSFER_STATUS.ARRIVED}>{transferStatusLabel(TRANSFER_STATUS.ARRIVED, lang)}</option>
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

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => row.id}
        selectedKey={selected?.id}
        onRowClick={setSelected}
        pageSize={10}
        emptyTitle={t.logisticsReplenishEmpty || t.logisticsEmpty}
        emptyDescription={t.logisticsReplenishEmptyHint || t.logisticsEmptyHint}
        getActions={(row) => [{ label: t.logisticsDetails, onClick: () => setSelected(row) }]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected?.id || ''}
        subtitle={selected ? transferStatusLabel(selected.status, lang) : ''}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              {selected.status === TRANSFER_STATUS.READY ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => runAction('pickup')}>
                  {t.logisticsPickup}
                </button>
              ) : null}
              {selected.status === TRANSFER_STATUS.TRANSIT ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => runAction('arrive')}>
                  {t.logisticsConfirmArrival || 'تأكيد الوصول لألمانيا'}
                </button>
              ) : null}
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-order-detail">
            <p>
              {t.logisticsPickupAddr}: {t.adminWarehousePs || 'فلسطين'}
            </p>
            <p>
              {t.logisticsDeliverAddr}: {t.adminWarehouseDe || 'ألمانيا'}
            </p>
            {selected.expectedArrival ? (
              <p>
                {t.logisticsColEta}: {formatDate(selected.expectedArrival)}
              </p>
            ) : null}
            <h3>{t.logisticsProducts}</h3>
            <ul className="ak-admin-order-detail__list">
              {(selected.items || []).map((item, i) => (
                <li key={`${item.product_id}-${item.size_id}-${i}`}>
                  {item.qty}× {adminProductLabel(item.product_id)} · {adminSizeLabel(item.size_id)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default LogisticsReplenishmentPage
