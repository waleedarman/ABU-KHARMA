import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { subscribeLoad } from '../../lib/async'
import { adminCommercialStatusLabel, adminContractStatusLabel } from './adminLabels'
import { DataTable, EmptyState, Modal, NoticeModal, PageSkeleton, Status, statusTone } from './AdminUi'

const STATUS_OPTIONS = [
  { id: '', labelKey: 'adminAll' },
  { id: 'entwurf', labelKey: null },
  { id: 'gesendet', labelKey: null },
  { id: 'akzeptiert', labelKey: null },
]

function orderDateParts(item) {
  if (!item?.createdAt) return null
  const d = new Date(item.createdAt)
  if (Number.isNaN(d.getTime())) return null
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

function resultNotice(t, result) {
  const map = {
    'not-found': t.adminReasonNotFound,
    'not-confirmed': t.adminReasonNotConfirmed || t.adminNoSourceHint,
    auth: t.adminReasonAuth,
    'admin-auth': t.adminReasonAuth,
  }
  return {
    title: t.adminNoticeError,
    text: map[result?.reason] || t.adminError,
    error: true,
  }
}

function AdminContractsPage() {
  const { t, formatEuro, formatDateTime } = useAdminI18n()
  const [contracts, setContracts] = useState([])
  const [orders, setOrders] = useState([])
  const [ready, setReady] = useState(false)
  const [orderId, setOrderId] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState(null)
  const [notice, setNotice] = useState(null)

  const selectedOrder = useMemo(() => orders.find((o) => o.id === orderId) || null, [orders, orderId])
  const existingForOrder = useMemo(
    () => (orderId ? contracts.find((c) => c.commercialOrderId === orderId) : null),
    [contracts, orderId],
  )

  async function load() {
    try {
      const [list, b2b] = await Promise.all([
        AdminService.listContracts(),
        AdminService.listB2BOrders({}),
      ])
      setContracts(list)
      setOrders(b2b.filter((o) => o.confirmedByAdmin))
    } finally {
      setReady(true)
    }
  }

  useEffect(() => subscribeLoad((cb) => AdminService.subscribe(cb), load), [])

  const yearOptions = useMemo(() => {
    const years = new Set()
    contracts.forEach((c) => {
      const parts = orderDateParts(c)
      if (parts) years.add(parts.year)
    })
    years.add(new Date().getFullYear())
    return [...years].sort((a, b) => b - a)
  }, [contracts])

  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: String(i + 1),
        label: t[`adminMonth${i + 1}`] || String(i + 1),
      })),
    [t],
  )

  const statusTabs = useMemo(
    () =>
      STATUS_OPTIONS.map((opt) => ({
        id: opt.id || 'all',
        label: opt.id ? adminContractStatusLabel(opt.id) : t.adminAll,
        count: opt.id
          ? contracts.filter((c) => c.status === opt.id).length
          : contracts.length,
      })),
    [contracts, t.adminAll],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return contracts.filter((c) => {
      if (status && c.status !== status) return false
      const parts = orderDateParts(c)
      if (year && (!parts || parts.year !== Number(year))) return false
      if (month && (!parts || parts.month !== Number(month))) return false
      if (!term) return true
      const hay = `${c.id} ${c.companyName || ''} ${c.status || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [contracts, query, status, year, month])

  async function create() {
    if (!orderId || creating) return
    if (existingForOrder) {
      setNotice({
        title: t.adminNoticeError,
        text: t.adminContractAlreadyExists || 'يوجد عقد مرتبط بهذا الطلب مسبقاً.',
        error: true,
      })
      return
    }
    setCreating(true)
    try {
      const result = await AdminService.createContractFromOrder(orderId)
      if (!result.ok) {
        setNotice(resultNotice(t, result))
        return
      }
      setCreateOpen(false)
      setOrderId('')
      setSelected(result.contract)
      load()
    } finally {
      setCreating(false)
    }
  }

  function openCreate() {
    setOrderId(orders[0]?.id || '')
    setCreateOpen(true)
  }

  async function setContractStatus(id, nextStatus) {
    const result = await AdminService.setContractStatus(id, nextStatus)
    if (!result.ok) {
      setNotice(resultNotice(t, result))
      return
    }
    load()
    if (selected?.id === id) {
      const list = await AdminService.listContracts()
      setSelected(list.find((c) => c.id === id) || null)
    }
  }

  function download(contract) {
    const blob = new Blob(
      [
        `Abu Kharma Liefervertrag\n${contract.id}\nFirma: ${contract.companyName}\nMenge: ${contract.liters} L\nWert: ${contract.totalLabel}\nStatus: ${adminContractStatusLabel(contract.status)}\n${contract.terms}\n`,
      ],
      { type: 'text/plain' },
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${contract.id}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const columns = [
    {
      key: 'id',
      label: t.adminColContract,
      sortable: true,
      width: '20%',
      render: (c) => <span className="ak-admin-linkish">{c.id}</span>,
    },
    {
      key: 'companyName',
      label: t.adminColCompany,
      sortable: true,
      width: '28%',
    },
    {
      key: 'liters',
      label: t.adminColQtyValue,
      sortable: true,
      width: '24%',
      render: (c) =>
        `${c.liters} L · ${c.totalCents != null ? formatEuro(Number(c.totalCents) / 100) : c.totalLabel || '—'}`,
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '20%',
      sortValue: (c) => adminContractStatusLabel(c.status),
      render: (c) => <Status tone={statusTone(c.status)}>{adminContractStatusLabel(c.status)}</Status>,
    },
  ]

  if (!ready) {
    return <PageSkeleton variant="table" rows={7} columns={5} tabs={4} />
  }

  return (
    <div className="ak-admin-orders">
      <div className="ak-admin-page-toolbar">
        <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={openCreate}>
          {t.adminCreateContractBtn}
        </button>
      </div>

      <section className="ak-admin-filterdeck" aria-label={t.adminContractsTitle}>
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
                placeholder={t.search}
                aria-label={t.search}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterYear}</span>
              <div className="ak-admin-filterdeck__select">
                <select value={year} onChange={(e) => setYear(e.target.value)} aria-label={t.adminFilterYear}>
                  <option value="">{t.adminAllYears}</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </label>

            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterMonth}</span>
              <div className="ak-admin-filterdeck__select">
                <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t.adminFilterMonth}>
                  <option value="">{t.adminAllMonths}</option>
                  {monthOptions.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </label>

            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterStatus}</span>
              <div className="ak-admin-filterdeck__select">
                <select
                  value={status || 'all'}
                  onChange={(e) => setStatus(e.target.value === 'all' ? '' : e.target.value)}
                  aria-label={t.adminFilterStatus}
                >
                  {statusTabs.map((tab) => (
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
        rowKey={(c) => c.id}
        selectedKey={selected?.id}
        onRowClick={setSelected}
        pageSize={10}
        emptyTitle={t.adminEmptyContracts}
        emptyDescription={t.adminEmptyContractsHint}
        getActions={(c) => [
          { label: t.adminOpen, onClick: () => setSelected(c) },
          { label: t.adminMarkSent, onClick: () => setContractStatus(c.id, 'gesendet') },
          { label: t.adminAccepted, onClick: () => setContractStatus(c.id, 'akzeptiert') },
          { label: t.adminDownload, onClick: () => download(c) },
        ]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected?.id || t.adminColContract}
        subtitle={selected?.companyName}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--primary"
                onClick={() => setContractStatus(selected.id, 'akzeptiert')}
              >
                {t.adminAccepted}
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-order-detail">
            <div className="ak-admin-order-detail__stats">
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColStatus}</span>
                <Status tone={statusTone(selected.status)}>{adminContractStatusLabel(selected.status)}</Status>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColValue}</span>
                <strong>
                  {selected.totalCents != null
                    ? formatEuro(Number(selected.totalCents) / 100)
                    : selected.totalLabel || '—'}
                </strong>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColQty}</span>
                <strong>{selected.liters} L</strong>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColDate}</span>
                <strong>{selected.createdAt ? formatDateTime(selected.createdAt) : '—'}</strong>
              </div>
            </div>

            <section className="ak-admin-order-detail__block">
              <h3>{t.adminTerms}</h3>
              <p className="ak-admin-note" style={{ margin: 0 }}>
                {selected.terms || '—'}
              </p>
              <div className="ak-admin-order-detail__actions" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost"
                  onClick={() => setContractStatus(selected.id, 'gesendet')}
                >
                  {t.adminMarkSent}
                </button>
                <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => download(selected)}>
                  {t.adminDownload}
                </button>
              </div>
            </section>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={createOpen}
        title={t.adminCreateContractTitle}
        subtitle={t.adminCreateContractHint}
        size="md"
        onClose={() => !creating && setCreateOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="ak-admin-btn ak-admin-btn--ghost"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              {t.adminClose}
            </button>
            <button
              type="button"
              className="ak-admin-btn ak-admin-btn--primary"
              onClick={create}
              disabled={!orderId || creating || Boolean(existingForOrder)}
            >
              {creating ? '…' : t.adminCreate}
            </button>
          </>
        }
      >
        {!orders.length ? (
          <div className="ak-admin-contract-create">
            <EmptyState title={t.adminNoSource} description={t.adminNoSourceHint} />
            <Link to="/admin/b2b-bestellungen" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setCreateOpen(false)}>
              {t.adminGoB2BOrders}
            </Link>
          </div>
        ) : (
          <div className="ak-admin-contract-create">
            <div className="ak-admin-field">
              <label htmlFor="contract-order">{t.adminConfirmedOrder}</label>
              <select
                id="contract-order"
                className="ak-admin-contract-create__select"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
              >
                <option value="">{t.adminChooseOrder}</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.companyName} · {o.liters} L
                  </option>
                ))}
              </select>
            </div>

            {selectedOrder ? (
              <section className="ak-admin-contract-create__preview" aria-label={t.adminContractPreview}>
                <h3>{t.adminContractPreview}</h3>
                <div className="ak-admin-order-detail__stats">
                  <div className="ak-admin-order-detail__stat">
                    <span>{t.adminColCompany}</span>
                    <strong>{selectedOrder.companyName}</strong>
                  </div>
                  <div className="ak-admin-order-detail__stat">
                    <span>{t.adminContractLinkedOrder}</span>
                    <strong>{selectedOrder.id}</strong>
                  </div>
                  <div className="ak-admin-order-detail__stat">
                    <span>{t.adminColQty}</span>
                    <strong>{selectedOrder.liters} L</strong>
                  </div>
                  <div className="ak-admin-order-detail__stat">
                    <span>{t.adminColEstimate}</span>
                    <strong>
                      {selectedOrder.totalCents != null
                        ? formatEuro(Number(selectedOrder.totalCents) / 100)
                        : selectedOrder.totalLabel || '—'}
                    </strong>
                  </div>
                  <div className="ak-admin-order-detail__stat">
                    <span>{t.adminColStatus}</span>
                    <Status tone={statusTone(selectedOrder.status)}>
                      {adminCommercialStatusLabel(selectedOrder.status)}
                    </Status>
                  </div>
                  <div className="ak-admin-order-detail__stat">
                    <span>{t.adminColDate}</span>
                    <strong>{selectedOrder.createdAt ? formatDateTime(selectedOrder.createdAt) : '—'}</strong>
                  </div>
                </div>
                <div className="ak-admin-contract-create__terms">
                  <span>{t.adminTerms}</span>
                  <p>{t.adminContractTermsDefault}</p>
                </div>
                {existingForOrder ? (
                  <p className="ak-admin-contract-create__warn">
                    {t.adminContractAlreadyExists || 'يوجد عقد مرتبط بهذا الطلب مسبقاً.'} ({existingForOrder.id})
                  </p>
                ) : (
                  <p className="ak-admin-note">{t.adminContractReadyHint}</p>
                )}
              </section>
            ) : (
              <p className="ak-admin-note">{t.adminChooseOrder}</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}

export default AdminContractsPage
