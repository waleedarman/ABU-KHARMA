import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService, ORDER_STATUS } from '../../services'
import { adminOrderStatusLabel } from './adminLabels'
import { DataTable, Drawer, Flash, PageHeader, Status, Tabs, statusTone } from './AdminUi'

const STATUS_TAB_IDS = [
  '',
  ORDER_STATUS.RECEIVED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.SHIPPED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.CANCELLED,
]

function AdminB2COrdersPage() {
  const { t, tf, formatEuro } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [allOrders, setAllOrders] = useState([])
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState(params.get('q') || '')
  const [status, setStatus] = useState('')
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState('overview')

  async function load() {
    const list = await AdminService.listB2COrders({ query, status: '' })
    setAllOrders(list)
    if (params.get('q')) {
      const found = list.find((o) => o.id === params.get('q'))
      if (found) setSelected(found)
    }
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [query])

  const statuses = useMemo(() => Object.values(ORDER_STATUS), [])
  const orders = useMemo(
    () => (status ? allOrders.filter((o) => o.status === status) : allOrders),
    [allOrders, status],
  )

  const statusTabs = useMemo(
    () =>
      STATUS_TAB_IDS.map((id) => ({
        id: id || 'all',
        label: id ? adminOrderStatusLabel(id) : t.adminAll,
        count: id ? allOrders.filter((o) => o.status === id).length : allOrders.length,
      })),
    [allOrders, t.adminAll],
  )

  async function setStatusOf(orderId, next) {
    const result = await AdminService.setB2COrderStatus(orderId, next)
    setMessage(result.ok ? t.adminStatusUpdated : result.reason || t.adminError)
    if (result.ok) setSelected(result.order)
    load()
  }

  async function advance(orderId) {
    const result = await AdminService.advanceB2COrder(orderId)
    setMessage(result.ok ? t.adminNextStep : result.reason || t.adminError)
    if (result.ok) setSelected(result.order)
    load()
  }

  async function invoice(orderId) {
    const result = await AdminService.createB2CInvoice(orderId)
    if (!result.ok) {
      setMessage(t.adminInvoiceFailed)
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
    setMessage(tf('adminInvoiceCreated', { id: result.invoice.id }))
  }

  function openOrder(order) {
    setSelected(order)
    setTab('overview')
  }

  const columns = [
    {
      key: 'id',
      label: t.adminColOrder,
      sortable: true,
      render: (order) => <span className="ak-admin-linkish">{order.id}</span>,
    },
    { key: 'customerKey', label: t.adminColCustomer, sortable: true },
    {
      key: 'totalValue',
      label: t.adminColValue,
      sortable: true,
      align: 'right',
      render: (order) => formatEuro(order.totalValue),
    },
    {
      key: 'paymentStatus',
      label: t.adminColPayment,
      sortable: true,
      render: (order) => order.paymentStatus || '—',
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      sortValue: (order) => adminOrderStatusLabel(order.status),
      render: (order) => (
        <Status tone={statusTone(order.status)}>{adminOrderStatusLabel(order.status)}</Status>
      ),
    },
  ]

  return (
    <div>
      <PageHeader title={t.adminB2CTitle} description={t.adminB2CLead} />

      <Tabs
        value={status || 'all'}
        onChange={(id) => setStatus(id === 'all' ? '' : id)}
        tabs={statusTabs}
      />

      <div className="ak-admin__toolbar">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setParams(e.target.value ? { q: e.target.value } : {})
          }}
          placeholder={t.adminSearchOrderCustomer}
        />
      </div>

      <Flash>{message}</Flash>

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
          { label: t.adminDelivered, onClick: () => setStatusOf(order.id, ORDER_STATUS.DELIVERED) },
          { label: t.adminCancelOrder, danger: true, onClick: () => setStatusOf(order.id, ORDER_STATUS.CANCELLED) },
        ]}
      />

      <Drawer
        open={Boolean(selected)}
        title={selected?.id || t.adminColOrder}
        subtitle={selected ? `${selected.customerKey} · ${formatEuro(selected.totalValue)}` : ''}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={() => advance(selected.id)}>
                {t.adminAdvance}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--ghost"
                onClick={() => setStatusOf(selected.id, ORDER_STATUS.DELIVERED)}
              >
                {t.adminDelivered}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--danger"
                onClick={() => setStatusOf(selected.id, ORDER_STATUS.CANCELLED)}
              >
                {t.adminCancelOrder}
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'overview', label: t.adminOverview },
                { id: 'actions', label: t.adminMore },
              ]}
            />

            {tab === 'overview' ? (
              <>
                <dl className="ak-admin-dl">
                  <dt>{t.adminColStatus}</dt>
                  <dd>
                    <Status tone={statusTone(selected.status)}>{adminOrderStatusLabel(selected.status)}</Status>
                  </dd>
                  <dt>{t.adminColPayment}</dt>
                  <dd>{selected.paymentStatus || '—'}</dd>
                  <dt>{t.adminColCustomer}</dt>
                  <dd>{selected.customerKey}</dd>
                </dl>

                <p className="ak-admin-section-label">{t.adminLineItems}</p>
                <ul className="ak-admin-list">
                  {(selected.items || []).map((item, idx) => (
                    <li key={`${item.productId}-${idx}`}>
                      <span>
                        {item.productId || item.name} · {item.sizeId} ml
                      </span>
                      <span className="ak-admin-list__meta">×{item.qty}</span>
                    </li>
                  ))}
                </ul>

                {(selected.discountPercent || selected.gameDiscount || selected.loyaltyDiscount) && (
                  <p className="ak-admin-note">
                    {tf('adminDiscountsLine', {
                      game: selected.gameDiscount || 0,
                      loyalty: selected.loyaltyDiscount || selected.discountPercent || 0,
                    })}
                  </p>
                )}
              </>
            ) : (
              <div className="ak-admin-form">
                <div className="ak-admin-field">
                  <label>{t.adminSetStatus}</label>
                  <select
                    className="ak-admin-detail-select"
                    value={selected.status}
                    onChange={(e) => setStatusOf(selected.id, e.target.value)}
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {adminOrderStatusLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ak-admin-actions ak-admin-actions--stack">
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => invoice(selected.id)}>
                    {t.adminCreateInvoice}
                  </button>
                  <Link to={`/bestellung/verfolgen/${selected.id}`} className="ak-admin-btn ak-admin-btn--ghost">
                    {t.adminCustomerView}
                  </Link>
                </div>
              </div>
            )}
          </>
        ) : null}
      </Drawer>
    </div>
  )
}

export default AdminB2COrdersPage
