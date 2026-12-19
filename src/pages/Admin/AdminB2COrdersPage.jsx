import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService, ORDER_STATUS } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { adminCacheGet, adminCacheSet } from './adminCache'
import { prefetchAdminCore } from './adminPrefetch'
import { adminOrderStatusLabel, adminProductLabel, adminSizeLabel } from './adminLabels'
import { DataTable, Modal, NoticeModal, PageSkeleton, Status, statusTone } from './AdminUi'

const B2C_CACHE_KEY = 'admin:b2c-orders'

const STATUS_TAB_IDS = [
  '',
  ORDER_STATUS.RECEIVED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.SHIPPED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.CANCELLED,
]

function customerLabel(order) {
  const name = order.customerName || order.name || ''
  if (name) return String(name)
  const raw = order.email || order.customerEmail || order.customerKey || '—'
  return String(raw).replace(/^b2c:/i, '')
}

const PAYMENT_AR = {
  paid: 'مدفوع',
  refunded: 'مسترد',
  pending: 'معلّق',
  card: 'بطاقة',
  transfer: 'تحويل',
  cash: 'نقداً',
}

function paymentLabel(order) {
  const raw = order.payment?.status || order.paymentStatus || order.payment?.method || ''
  if (!raw) return '—'
  return PAYMENT_AR[String(raw).toLowerCase()] || raw
}

function orderDateParts(order) {
  if (!order?.createdAt) return null
  const d = new Date(order.createdAt)
  if (Number.isNaN(d.getTime())) return null
  return { year: d.getFullYear(), month: d.getMonth() + 1 }
}

function resultMessage(t, result) {
  const map = {
    'already-delivered': t.adminReasonAlreadyDelivered,
    terminal: t.adminReasonTerminal,
    'cannot-advance': t.adminReasonCannotAdvance,
    'not-found': t.adminReasonNotFound,
    auth: t.adminReasonAuth,
    'admin-auth': t.adminReasonAuth,
    inventory: t.adminReasonInventory,
  }
  return {
    title: t.adminNoticeError,
    text: map[result?.reason] || t.adminError,
    error: true,
  }
}

function AdminB2COrdersPage() {
  const { t, formatEuro, formatDateTime } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const cached = adminCacheGet(B2C_CACHE_KEY)
  const [allOrders, setAllOrders] = useState(() => cached || [])
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState(params.get('q') || '')
  const [status, setStatus] = useState('')
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [notice, setNotice] = useState(null)

  const ready = useAdminPageLoad(
    async () => {
      // Soft refresh: keep current rows visible; never skeleton-flash on live events.
      const warm = adminCacheGet(B2C_CACHE_KEY)
      if (warm?.length) setAllOrders(warm)
      else await prefetchAdminCore()
      const list = await AdminService.listB2COrders({ query: '', status: '' })
      adminCacheSet(B2C_CACHE_KEY, list)
      setAllOrders(list)
      if (params.get('q')) {
        const found = list.find((o) => o.id === params.get('q'))
        if (found) setSelected(found)
      }
    },
    [],
    { initialReady: Array.isArray(cached) && cached.length > 0, live: true },
  )

  const statuses = useMemo(() => Object.values(ORDER_STATUS), [])

  const yearOptions = useMemo(() => {
    const years = new Set()
    allOrders.forEach((o) => {
      const parts = orderDateParts(o)
      if (parts) years.add(parts.year)
    })
    const current = new Date().getFullYear()
    years.add(current)
    return [...years].sort((a, b) => b - a)
  }, [allOrders])

  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const value = String(i + 1)
        return { value, label: t[`adminMonth${i + 1}`] || value }
      }),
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
        label: id ? adminOrderStatusLabel(id) : t.adminAll,
        count: id ? dateScoped.filter((o) => o.status === id).length : dateScoped.length,
      })),
    [dateScoped, t.adminAll],
  )

  const orders = useMemo(() => {
    const term = query.trim().toLowerCase()
    return dateScoped.filter((o) => {
      if (status && o.status !== status) return false
      if (!term) return true
      const hay = `${o.id} ${customerLabel(o)} ${o.email || ''} ${o.customerKey || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [dateScoped, status, query])

  function showNotice(payload) {
    setNotice(payload)
  }

  async function setStatusOf(orderId, next) {
    const result = await AdminService.setB2COrderStatus(orderId, next)
    if (!result.ok) showNotice(resultMessage(t, result))
    // Only refresh the open detail modal — don't open it from table actions
    if (result.ok && selected?.id === orderId) setSelected(result.order)
    load()
  }

  async function advance(orderId) {
    const result = await AdminService.advanceB2COrder(orderId)
    if (!result.ok) showNotice(resultMessage(t, result))
    if (result.ok && selected?.id === orderId) setSelected(result.order)
    load()
  }

  async function assignLogistics(orderId) {
    const result = await AdminService.assignB2CLogistics(orderId)
    if (!result.ok) showNotice(resultMessage(t, result))
    else showNotice({ title: t.adminAssignLogistics, text: t.adminAssignLogisticsOk })
    if (result.ok && selected?.id === orderId) setSelected(result.order)
    load()
  }

  async function invoice(orderId) {
    const result = await AdminService.createB2CInvoice(orderId)
    if (!result.ok) {
      showNotice({ title: t.adminNoticeError, text: t.adminInvoiceFailed, error: true })
      return
    }
    const blob = new Blob(
      [`Abu Kharma Invoice\n${result.invoice.id}\nOrder ${orderId}\n${formatEuro(result.invoice.totalValue)}\n`],
      { type: 'text/plain' },
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${result.invoice.id}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function openOrder(order) {
    setNotice(null)
    setSelected(order)
    // List fetch is light (no line items) — hydrate detail in background.
    if (order?.id && !(order.items || []).length) {
      const full = await AdminService.getB2COrder(order.id)
      if (full) setSelected(full)
    }
  }

  function updateQuery(value) {
    setQuery(value)
    setParams(value ? { q: value } : {})
  }

  const columns = [
    {
      key: 'id',
      label: t.adminColOrder,
      sortable: true,
      width: '22%',
      render: (order) => <span className="ak-admin-linkish">{order.id}</span>,
    },
    {
      key: 'customerKey',
      label: t.adminColCustomer,
      sortable: true,
      width: '22%',
      sortValue: (order) => customerLabel(order),
      render: (order) => customerLabel(order),
    },
    {
      key: 'totalValue',
      label: t.adminColValue,
      sortable: true,
      width: '16%',
      render: (order) => formatEuro(order.totalValue),
    },
    {
      key: 'paymentStatus',
      label: t.adminColPayment,
      sortable: true,
      width: '16%',
      sortValue: (order) => paymentLabel(order),
      render: (order) => paymentLabel(order),
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '18%',
      sortValue: (order) => adminOrderStatusLabel(order.status),
      render: (order) => (
        <Status tone={statusTone(order.status)}>{adminOrderStatusLabel(order.status)}</Status>
      ),
    },
  ]

  if (!ready) {
    return <PageSkeleton variant="table" rows={8} columns={5} tabs={6} />
  }

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={t.adminB2CTitle}>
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
                placeholder={t.adminSearchOrderCustomer}
                aria-label={t.adminSearchOrderCustomer}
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
        rows={orders}
        rowKey={(o) => o.id}
        selectedKey={selected?.id}
        onRowClick={openOrder}
        pageSize={10}
        emptyTitle={t.adminEmptyOrders}
        emptyDescription={t.adminEmptyOrdersHint}
        getActions={(order) => [
          { label: t.adminOpen, onClick: () => openOrder(order) },
          { label: t.adminAdvance, onClick: () => advance(order.id) },
          {
            label: t.adminAssignLogistics,
            onClick: () => assignLogistics(order.id),
          },
          { label: t.adminDelivered, onClick: () => setStatusOf(order.id, ORDER_STATUS.DELIVERED) },
          { label: t.adminCancelOrder, danger: true, onClick: () => setStatusOf(order.id, ORDER_STATUS.CANCELLED) },
        ]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected?.id || t.adminColOrder}
        subtitle={selected ? customerLabel(selected) : ''}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={() => advance(selected.id)}>
                {t.adminAdvance}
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
                <Status tone={statusTone(selected.status)}>{adminOrderStatusLabel(selected.status)}</Status>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColValue}</span>
                <strong>{formatEuro(selected.totalValue)}</strong>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColPayment}</span>
                <strong>{paymentLabel(selected)}</strong>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColDate}</span>
                <strong>{selected.createdAt ? formatDateTime(selected.createdAt) : '—'}</strong>
              </div>
            </div>

            <section className="ak-admin-order-detail__block">
              <h3>{t.adminLineItems}</h3>
              <ul className="ak-admin-order-detail__items">
                {(selected.items || []).map((item, idx) => (
                  <li key={`${item.productId}-${idx}`}>
                    <div>
                      <strong>{adminProductLabel(item.productId || item.name)}</strong>
                      <span>{adminSizeLabel(item.sizeId)}</span>
                    </div>
                    <em>×{item.qty}</em>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ak-admin-order-detail__block">
              <h3>{t.adminSetStatus}</h3>
              <select
                id="b2c-status"
                className="ak-admin-order-detail__select"
                value={selected.status}
                onChange={(e) => setStatusOf(selected.id, e.target.value)}
                aria-label={t.adminSetStatus}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {adminOrderStatusLabel(s)}
                  </option>
                ))}
              </select>

              <div className="ak-admin-order-detail__actions">
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost"
                  onClick={() => setStatusOf(selected.id, ORDER_STATUS.DELIVERED)}
                >
                  {t.adminDelivered}
                </button>
                <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => invoice(selected.id)}>
                  {t.adminCreateInvoice}
                </button>
                <Link to={`/bestellung/verfolgen/${selected.id}`} className="ak-admin-btn ak-admin-btn--ghost">
                  {t.adminCustomerView}
                </Link>
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--danger"
                  onClick={() => setStatusOf(selected.id, ORDER_STATUS.CANCELLED)}
                >
                  {t.adminCancelOrder}
                </button>
              </div>
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminB2COrdersPage
