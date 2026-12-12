import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService, COMMERCIAL_STATUS } from '../../services'
import { adminCommercialStatusLabel } from './adminLabels'
import { DataTable, Modal, NoticeModal, Status, statusTone } from './AdminUi'

const STATUS_TAB_IDS = [
  '',
  COMMERCIAL_STATUS.RECEIVED,
  COMMERCIAL_STATUS.REVIEW,
  COMMERCIAL_STATUS.CONFIRMED,
  COMMERCIAL_STATUS.PRODUCTION,
  COMMERCIAL_STATUS.DELIVERED,
  COMMERCIAL_STATUS.REJECTED,
]

function orderDateParts(order) {
  if (!order?.createdAt) return null
  const d = new Date(order.createdAt)
  if (Number.isNaN(d.getTime())) return null
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

function resultNotice(t, result) {
  const map = {
    'already-delivered': t.adminReasonAlreadyDelivered,
    terminal: t.adminReasonTerminal,
    'cannot-advance': t.adminReasonCannotAdvance,
    'not-found': t.adminReasonNotFound,
    auth: t.adminReasonAuth,
    'admin-auth': t.adminReasonAuth,
    'quantity-range': t.adminReasonQuantityRange || t.adminError,
    configuration: t.adminReasonConfiguration || t.adminError,
    product: t.adminReasonNotFound,
  }
  return {
    title: t.adminNoticeError,
    text: map[result?.reason] || t.adminError,
    error: true,
  }
}

function AdminB2BOrdersPage() {
  const { t, tf, formatEuro, formatDateTime } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [allOrders, setAllOrders] = useState([])
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState(params.get('q') || '')
  const [status, setStatus] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [unitCents, setUnitCents] = useState('')
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState(null)
  const [tab, setTab] = useState('review')

  async function load() {
    const list = await AdminService.listB2BOrders({ query: '', status: '' })
    setAllOrders(list)
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [])

  useEffect(() => {
    const q = params.get('q')
    if (!q || !allOrders.length) return
    const found = allOrders.find((o) => o.id === q)
    if (found) {
      setSelected(found)
      setUnitCents(String(found.unitCents || ''))
    }
  }, [params, allOrders])

  const yearOptions = useMemo(() => {
    const years = new Set()
    allOrders.forEach((o) => {
      const parts = orderDateParts(o)
      if (parts) years.add(parts.year)
    })
    years.add(new Date().getFullYear())
    return [...years].sort((a, b) => b - a)
  }, [allOrders])

  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: String(i + 1),
        label: t[`adminMonth${i + 1}`] || String(i + 1),
      })),
    [t],
  )

  const dateScoped = useMemo(() => {
    return allOrders.filter((o) => {
      const parts = orderDateParts(o)
      if (!parts) return !year && !month
      if (year && parts.year !== Number(year)) return false
      if (month && parts.month !== Number(month)) return false
      return true
    })
  }, [allOrders, year, month])

  const statusTabs = useMemo(
    () =>
      STATUS_TAB_IDS.map((id) => ({
        id: id || 'all',
        label: id ? adminCommercialStatusLabel(id) : t.adminAll,
        count: id ? dateScoped.filter((o) => o.status === id).length : dateScoped.length,
      })),
    [dateScoped, t.adminAll],
  )

  const orders = useMemo(() => {
    const term = query.trim().toLowerCase()
    return dateScoped.filter((o) => {
      if (status && o.status !== status) return false
      if (!term) return true
      const hay = `${o.id} ${o.companyName || ''} ${o.contactName || ''} ${o.businessEmail || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [dateScoped, status, query])

  async function refreshSelected(id) {
    const order = await AdminService.getB2BOrder(id)
    if (selected?.id === id) {
      setSelected(order)
      if (order) setUnitCents(String(order.unitCents || ''))
    }
    load()
  }

  function openOrder(order) {
    setNotice(null)
    setSelected(order)
    setUnitCents(String(order.unitCents || ''))
    setTab('review')
  }

  function updateQuery(value) {
    setQuery(value)
    setParams(value ? { q: value } : {})
  }

  function handleResult(result) {
    if (!result?.ok) setNotice(resultNotice(t, result))
    return result?.ok
  }

  async function confirm() {
    if (!selected) return
    const result = await AdminService.confirmB2BOrder(selected.id, {
      finalUnitCents: Number(unitCents) || selected.unitCents,
      agreedDeliveryDate: selected.preferredDeliveryDate || null,
    })
    if (handleResult(result)) refreshSelected(selected.id)
  }

  async function reject() {
    if (!selected) return
    const result = await AdminService.rejectB2BOrder(selected.id, note || 'Abgelehnt')
    if (handleResult(result)) refreshSelected(selected.id)
  }

  async function modify() {
    if (!selected) return
    const result = await AdminService.requestB2BModification(selected.id, note)
    if (handleResult(result)) refreshSelected(selected.id)
  }

  async function adjustPrice() {
    if (!selected) return
    const result = await AdminService.adjustB2BPricing(selected.id, Number(unitCents))
    if (handleResult(result)) refreshSelected(selected.id)
  }

  async function sendOffer(orderId) {
    const id = orderId || selected?.id
    if (!id) return
    const result = await AdminService.sendB2BOffer(id)
    const ok = handleResult(result)
    if (ok && selected?.id === id) refreshSelected(id)
    else if (ok) load()
  }

  async function advanceDelivery() {
    if (!selected) return
    const result = await AdminService.advanceB2BOrder(selected.id)
    if (handleResult(result)) refreshSelected(selected.id)
  }

  async function issueInvoice() {
    if (!selected) return
    const result = await AdminService.issueB2BInvoice(selected.id)
    if (!handleResult(result)) return
  }

  async function createContract() {
    if (!selected) return
    const result = await AdminService.createContractFromOrder(selected.id)
    if (!handleResult(result)) return
  }

  const columns = [
    {
      key: 'id',
      label: t.adminColOrder,
      sortable: true,
      width: '18%',
      render: (order) => <span className="ak-admin-linkish">{order.id}</span>,
    },
    {
      key: 'companyName',
      label: t.adminColCompany,
      sortable: true,
      width: '28%',
      render: (order) => order.companyName || '—',
    },
    {
      key: 'liters',
      label: t.adminColQty,
      sortable: true,
      width: '14%',
      render: (order) => `${order.liters} L`,
    },
    {
      key: 'totalLabel',
      label: t.adminColEstimate,
      sortable: true,
      width: '18%',
      sortValue: (order) => Number(order.totalCents || 0),
      render: (order) =>
        order.totalCents != null ? formatEuro(Number(order.totalCents) / 100) : order.totalLabel || '—',
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '18%',
      sortValue: (order) => adminCommercialStatusLabel(order.status),
      render: (order) => (
        <Status tone={statusTone(order.status)}>{adminCommercialStatusLabel(order.status)}</Status>
      ),
    },
  ]

  const detailTabs = [
    { id: 'review', label: t.adminTabReview },
    { id: 'pricing', label: t.adminTabPricing },
    { id: 'fulfill', label: t.adminTabFulfill },
  ]

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={t.adminB2BTitle}>
        <div className="ak-admin-filterdeck__bar">
          <label className="ak-admin-filterdeck__field ak-admin-filterdeck__field--search">
            <span className="ak-admin-filterdeck__label">{t.adminFilterSearch}</span>
            <div className="ak-admin-filterdeck__search">
              <span className="ak-admin-filterdeck__search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                value={query}
                onChange={(e) => updateQuery(e.target.value)}
                placeholder={t.adminSearchOrderCompany}
                aria-label={t.adminSearchOrderCompany}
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
                  {statusTabs.map((tabItem) => (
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

      <DataTable
        columns={columns}
        rows={orders}
        rowKey={(o) => o.id}
        selectedKey={selected?.id}
        onRowClick={openOrder}
        pageSize={10}
        emptyTitle={t.adminEmptyB2B}
        emptyDescription={t.adminEmptyB2BHint}
        getActions={(order) => [
          { label: t.adminOpen || t.adminReviewAction, onClick: () => openOrder(order) },
          {
            label: t.adminSendOffer,
            onClick: () => sendOffer(order.id),
          },
        ]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected?.id || t.adminB2BTitle}
        subtitle={selected ? selected.companyName : ''}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={confirm}>
                {t.adminConfirm}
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
                <Status tone={statusTone(selected.status)}>{adminCommercialStatusLabel(selected.status)}</Status>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColEstimate}</span>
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

            <div className="ak-admin-order-detail__tabs" role="tablist">
              {detailTabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={tab === item.id ? 'is-active' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'review' ? (
              <section className="ak-admin-order-detail__block">
                <h3>{t.adminTabReview}</h3>
                <dl className="ak-admin-order-detail__dl">
                  <div>
                    <dt>{t.adminContact}</dt>
                    <dd>
                      {selected.contactName}
                      <span>{selected.businessEmail}</span>
                    </dd>
                  </div>
                  <div>
                    <dt>{t.adminVat}</dt>
                    <dd>{selected.vatId || '—'}</dd>
                  </div>
                  <div>
                    <dt>{t.adminVariety}</dt>
                    <dd>
                      {selected.variety} · {selected.packagingId}
                    </dd>
                  </div>
                  <div>
                    <dt>{t.adminDate}</dt>
                    <dd>{selected.preferredDeliveryDate || '—'}</dd>
                  </div>
                </dl>
                <p className="ak-admin-note">
                  {tf('adminMetaOffer', {
                    offer: selected.offerStatus || '—',
                    confirmed: selected.confirmedByAdmin ? t.adminYes : t.adminNo,
                    estimate: selected.estimateOnly ? t.adminYes : t.adminNo,
                  })}
                </p>
                <div className="ak-admin-field">
                  <label htmlFor="b2b-note">{t.adminNoteReject}</label>
                  <textarea id="b2b-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
                </div>
                <div className="ak-admin-order-detail__actions">
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={modify}>
                    {t.adminRequestChange}
                  </button>
                  <button type="button" className="ak-admin-btn ak-admin-btn--danger" onClick={reject}>
                    {t.adminReject}
                  </button>
                </div>
              </section>
            ) : null}

            {tab === 'pricing' ? (
              <section className="ak-admin-order-detail__block">
                <h3>{t.adminTabPricing}</h3>
                <div className="ak-admin-field">
                  <label htmlFor="b2b-unit">{t.adminPricePerLiter}</label>
                  <input
                    id="b2b-unit"
                    value={unitCents}
                    onChange={(e) => setUnitCents(e.target.value)}
                    type="number"
                    min="1"
                  />
                </div>
                <p className="ak-admin-note">{tf('adminCurrentEstimate', { label: selected.totalLabel })}</p>
                <div className="ak-admin-order-detail__actions">
                  <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={adjustPrice}>
                    {t.adminAdjustPrice}
                  </button>
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => sendOffer()}>
                    {t.adminSendOffer}
                  </button>
                </div>
              </section>
            ) : null}

            {tab === 'fulfill' ? (
              <section className="ak-admin-order-detail__block">
                <h3>{t.adminTabFulfill}</h3>
                <div className="ak-admin-order-detail__actions">
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={advanceDelivery}>
                    {t.adminAdvanceDelivery}
                  </button>
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={issueInvoice}>
                    {t.adminIssueInvoice}
                  </button>
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={createContract}>
                    {t.adminCreateContract}
                  </button>
                  <Link to={`/unternehmen/verfolgen/${selected.id}`} className="ak-admin-btn ak-admin-btn--ghost">
                    {t.adminCustomerViewShort}
                  </Link>
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminB2BOrdersPage
