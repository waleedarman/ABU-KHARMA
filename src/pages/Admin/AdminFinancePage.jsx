import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { DataTable, Modal, NoticeModal, PageSkeleton, Status } from './AdminUi'

const EMPTY_FINANCE = {
  b2bInvoices: [],
  discounts: [],
  revenueB2C: 0,
  revenueB2B: 0,
  outstanding: 0,
}

function invoiceStatusLabel(t, status) {
  const raw = String(status || '').toLowerCase()
  if (/bezahlt|paid|مدفوع/.test(raw)) return t.adminInvoiceStatusPaid
  if (/due-demo|due_on_terms/.test(raw)) return t.adminInvoiceStatusDue
  if (/offen|open|unpaid|مفتوح/.test(raw)) return t.adminInvoiceStatusOpen
  if (/issued-demo|demo/.test(raw)) return t.adminInvoiceStatusDemo
  return status || '—'
}

function invoiceTone(status) {
  const raw = String(status || '').toLowerCase()
  if (/bezahlt|paid|مدفوع/.test(raw)) return 'ok'
  if (/offen|open|unpaid|مفتوح/.test(raw)) return 'warn'
  return undefined
}

function isPaid(status) {
  return /bezahlt|paid|مدفوع/i.test(String(status || ''))
}

function discountSource(t, order) {
  if (order.loyaltyDiscount) return t.adminDiscountLoyalty
  if (order.gameDiscount) return t.adminDiscountGame
  if (order.discountPercent) return `${order.discountPercent}%`
  return t.adminDiscountOther
}

function AdminFinancePage() {
  const { t, tf, formatEuro, formatDateTime } = useAdminI18n()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [range, setRange] = useState('30')
  const [tab, setTab] = useState('invoices')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  const ready = useAdminPageLoad(
    async () => {
      const from = Date.now() - Number(range) * 86400000
      const finance = await AdminService.getFinance({ from })
      setData(finance)
      if (selected) {
        const refreshed = (finance.b2bInvoices || []).find((inv) => inv.id === selected.id)
        setSelected(refreshed || null)
      }
    },
    [range],
    { onFailsafe: () => setData((prev) => prev || EMPTY_FINANCE) },
  )
  void ready

  const invoices = data?.b2bInvoices || []
  const discounts = data?.discounts || []

  const filterTabs = useMemo(
    () => [
      { id: 'all', label: t.adminAllInvoices, count: invoices.length },
      {
        id: 'unpaid',
        label: t.adminUnpaidInvoices,
        count: invoices.filter((inv) => !isPaid(inv.status)).length,
      },
      {
        id: 'paid',
        label: t.adminPaidInvoices,
        count: invoices.filter((inv) => isPaid(inv.status)).length,
      },
    ],
    [invoices, t.adminAllInvoices, t.adminUnpaidInvoices, t.adminPaidInvoices],
  )

  const invoiceRows = useMemo(() => {
    const term = query.trim().toLowerCase()
    return invoices.filter((inv) => {
      if (filter === 'unpaid' && isPaid(inv.status)) return false
      if (filter === 'paid' && !isPaid(inv.status)) return false
      if (!term) return true
      const hay = `${inv.id || ''} ${inv.commercialOrderId || ''} ${inv.companyName || ''} ${inv.status || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [invoices, query, filter])

  const discountRows = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return discounts
    return discounts.filter((o) => {
      const hay = `${o.id || ''} ${o.customerName || ''} ${o.email || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [discounts, query])

  function requestPaid(inv) {
    setConfirm({ id: inv.id })
  }

  async function confirmPaid() {
    if (!confirm || busy) return
    setBusy(true)
    try {
      const result = await AdminService.markInvoicePaid(confirm.id)
      if (!result.ok) {
        setConfirm(null)
        setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
        return
      }
      setConfirm(null)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const invoiceColumns = [
    {
      key: 'id',
      label: t.adminColId,
      sortable: true,
      width: '26%',
      render: (inv) => <span className="ak-admin-linkish">{inv.id}</span>,
    },
    {
      key: 'commercialOrderId',
      label: t.adminColOrder,
      sortable: true,
      width: '24%',
      render: (inv) => inv.commercialOrderId || '—',
    },
    {
      key: 'amount',
      label: t.adminColAmount,
      sortable: true,
      width: '18%',
      align: 'right',
      sortValue: (inv) => inv.totalCents || 0,
      render: (inv) => inv.totalLabel || formatEuro((inv.totalCents || 0) / 100),
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '18%',
      render: (inv) => (
        <Status tone={invoiceTone(inv.status)}>{invoiceStatusLabel(t, inv.status)}</Status>
      ),
    },
  ]

  const discountColumns = [
    {
      key: 'id',
      label: t.adminColOrder,
      sortable: true,
      width: '34%',
      render: (o) => <span className="ak-admin-linkish">{o.id}</span>,
    },
    {
      key: 'source',
      label: t.adminDiscountSource,
      sortable: true,
      width: '24%',
      sortValue: (o) => discountSource(t, o),
      render: (o) => discountSource(t, o),
    },
    {
      key: 'totalValue',
      label: t.adminColAmount,
      sortable: true,
      width: '20%',
      align: 'right',
      render: (o) => formatEuro(o.totalValue || 0),
    },
  ]

  if (!data) {
    return <PageSkeleton variant="metrics-table" metrics={4} rows={7} columns={5} tabs={3} />
  }

  const stats = [
    { label: t.adminMetricTotal, value: formatEuro(data.revenueTotal), hint: t.adminHintB2CB2B },
    { label: t.adminMetricB2C, value: formatEuro(data.revenueB2C), hint: t.adminHintRetail },
    { label: t.adminMetricB2B, value: formatEuro(data.revenueB2B), hint: t.adminHintWholesale },
    { label: t.adminMetricOpen, value: data.outstandingPayments, hint: t.adminHintUnpaid },
  ]

  return (
    <div className="ak-admin-orders ak-admin-finance">
      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />

      <NoticeModal
        open={Boolean(confirm)}
        title={t.adminConfirmPaidTitle}
        message={confirm ? tf('adminConfirmPaidMsg', { id: confirm.id }) : ''}
        confirmLabel={t.adminConfirmPaid}
        cancelLabel={t.adminCancel}
        onConfirm={confirmPaid}
        onClose={() => {
          if (!busy) setConfirm(null)
        }}
        busy={busy}
      />

      <div className="ak-admin-game-metrics">
        {stats.map((item) => (
          <div key={item.label} className="ak-admin-game-metric">
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <em>{item.hint}</em>
          </div>
        ))}
      </div>

      <div className="ak-admin-order-detail__tabs" role="tablist" style={{ marginBottom: 14, maxWidth: 520 }}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'invoices'}
          className={tab === 'invoices' ? 'is-active' : undefined}
          onClick={() => {
            setTab('invoices')
            setQuery('')
            setFilter('')
            setSelected(null)
          }}
        >
          {t.adminB2BInvoices}
          {invoices.length ? ` (${invoices.length})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'discounts'}
          className={tab === 'discounts' ? 'is-active' : undefined}
          onClick={() => {
            setTab('discounts')
            setQuery('')
            setFilter('')
            setSelected(null)
          }}
        >
          {t.adminB2CDiscounts}
          {discounts.length ? ` (${discounts.length})` : ''}
        </button>
      </div>

      <section className="ak-admin-filterdeck" aria-label={tab === 'invoices' ? t.adminB2BInvoices : t.adminB2CDiscounts}>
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
                placeholder={tab === 'invoices' ? t.adminSearchFinance : t.adminSearchDiscount}
                aria-label={tab === 'invoices' ? t.adminSearchFinance : t.adminSearchDiscount}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            {tab === 'invoices' ? (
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
            ) : null}

            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFinanceRange}</span>
              <div className="ak-admin-filterdeck__select">
                <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t.adminFinanceRange}>
                  <option value="7">{t.adminRange7}</option>
                  <option value="30">{t.adminRange30}</option>
                  <option value="90">{t.adminRange90}</option>
                </select>
              </div>
            </label>
          </div>
        </div>
      </section>

      {tab === 'invoices' ? (
        <DataTable
          columns={invoiceColumns}
          rows={invoiceRows}
          rowKey={(inv) => inv.id}
          selectedKey={selected?.id}
          onRowClick={setSelected}
          pageSize={10}
          emptyTitle={t.adminEmptyInvoices}
          emptyDescription={t.adminEmptyInvoicesHint}
          getActions={(inv) => {
            const actions = [{ label: t.adminOpen, onClick: () => setSelected(inv) }]
            if (!isPaid(inv.status)) {
              actions.push({ label: t.adminMarkPaid, onClick: () => requestPaid(inv) })
            }
            return actions
          }}
        />
      ) : (
        <DataTable
          columns={discountColumns}
          rows={discountRows}
          rowKey={(o) => o.id}
          pageSize={10}
          emptyTitle={t.adminEmptyDiscounts}
          emptyDescription={t.adminEmptyDiscountsHint}
          getActions={(o) => [
            {
              label: t.adminOpen,
              onClick: () => navigate(`/admin/bestellungen?q=${encodeURIComponent(o.id)}`),
            },
          ]}
        />
      )}

      <Modal
        open={Boolean(selected)}
        title={selected?.id || t.adminInvoiceDetail}
        subtitle={selected?.companyName || selected?.commercialOrderId || ''}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              {!isPaid(selected.status) ? (
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--primary"
                  onClick={() => requestPaid(selected)}
                  disabled={busy}
                >
                  {t.adminMarkPaid}
                </button>
              ) : (
                <Link
                  className="ak-admin-btn ak-admin-btn--primary"
                  to={`/admin/b2b-bestellungen?q=${encodeURIComponent(selected.commercialOrderId || '')}`}
                  onClick={() => setSelected(null)}
                >
                  {t.adminOpenInB2B}
                </Link>
              )}
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-customer-modal">
            <div className="ak-admin-customer-modal__metrics">
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColAmount}</span>
                <strong>{selected.totalLabel || formatEuro((selected.totalCents || 0) / 100)}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColStatus}</span>
                <Status tone={invoiceTone(selected.status)}>{invoiceStatusLabel(t, selected.status)}</Status>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColOrder}</span>
                <strong>{selected.commercialOrderId || '—'}</strong>
              </div>
            </div>

            <section className="ak-admin-customer-modal__panel">
              <h3 className="ak-admin-customer-modal__panel-head">{t.adminInvoiceDetail}</h3>
              <dl className="ak-admin-customer-modal__rows">
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminColId}</dt>
                  <dd>{selected.id}</dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminCompanyName}</dt>
                  <dd className={selected.companyName ? undefined : 'is-empty'}>
                    {selected.companyName || t.adminUnavailable}
                  </dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminColOrder}</dt>
                  <dd>{selected.commercialOrderId || '—'}</dd>
                </div>
                <div className="ak-admin-customer-modal__row">
                  <dt>{t.adminColDate}</dt>
                  <dd className={selected.createdAt ? undefined : 'is-empty'}>
                    {selected.createdAt ? formatDateTime(selected.createdAt) : t.adminUnavailable}
                  </dd>
                </div>
                {selected.paidAt ? (
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminInvoiceStatusPaid}</dt>
                    <dd>{formatDateTime(selected.paidAt)}</dd>
                  </div>
                ) : null}
              </dl>
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminFinancePage
