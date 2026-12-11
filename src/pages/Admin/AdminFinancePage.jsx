import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, EmptyState, Flash, Metrics, PageHeader, Status, Tabs, statusTone } from './AdminUi'

function AdminFinancePage() {
  const { t, tf, formatEuro } = useAdminI18n()
  const [data, setData] = useState(null)
  const [range, setRange] = useState('30')
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState('invoices')

  useEffect(() => {
    let alive = true
    async function load() {
      const from = Date.now() - Number(range) * 86400000
      const finance = await AdminService.getFinance({ from })
      if (alive) setData(finance)
    }
    load()
    return AdminService.subscribe(() => load())
  }, [range])

  if (!data) {
    return (
      <div className="ak-admin-surface">
        <EmptyState title={t.adminFinanceLoading} description={t.adminFinanceLoadingHint} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t.adminFinanceTitle}
        description={t.adminFinanceLead}
        actions={
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t.adminRange30}>
            <option value="7">{t.adminRange7}</option>
            <option value="30">{t.adminRange30}</option>
            <option value="90">{t.adminRange90}</option>
          </select>
        }
      />

      <Metrics
        items={[
          { label: t.adminMetricTotal, value: formatEuro(data.revenueTotal), hint: t.adminHintB2CB2B },
          { label: t.adminMetricB2C, value: formatEuro(data.revenueB2C), hint: t.adminHintRetail },
          { label: t.adminMetricB2B, value: formatEuro(data.revenueB2B), hint: t.adminHintWholesale },
          { label: t.adminMetricOpen, value: data.outstandingPayments, hint: t.adminHintUnpaid },
        ]}
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'invoices', label: t.adminB2BInvoices, count: (data.b2bInvoices || []).length },
          { id: 'discounts', label: t.adminB2CDiscounts, count: (data.discounts || []).length },
        ]}
      />
      <Flash>{message}</Flash>

      {tab === 'invoices' ? (
        <DataTable
          columns={[
            { key: 'id', label: t.adminColId, sortable: true },
            { key: 'commercialOrderId', label: t.adminColOrder, sortable: true },
            {
              key: 'amount',
              label: t.adminColAmount,
              sortable: true,
              align: 'right',
              sortValue: (inv) => inv.totalCents || 0,
              render: (inv) => inv.totalLabel || formatEuro((inv.totalCents || 0) / 100),
            },
            {
              key: 'status',
              label: t.adminColStatus,
              sortable: true,
              render: (inv) => <Status tone={statusTone(inv.status)}>{inv.status}</Status>,
            },
          ]}
          rows={data.b2bInvoices || []}
          searchable
          searchKeys={['id', 'commercialOrderId', 'status']}
          searchPlaceholder={t.search}
          rowKey={(inv) => inv.id}
          pageSize={8}
          emptyTitle={t.adminEmptyInvoices}
          emptyDescription={t.adminEmptyInvoicesHint}
          getActions={(inv) =>
            inv.status !== 'bezahlt'
              ? [
                  {
                    label: t.adminMarkPaid,
                    onClick: async () => {
                      await AdminService.markInvoicePaid(inv.id)
                      setMessage(tf('adminInvoicePaid', { id: inv.id }))
                    },
                  },
                ]
              : []
          }
        />
      ) : (
        <div className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <h2>{t.adminDiscountedOrders}</h2>
            <span className="ak-admin-list__meta">{tf('adminInvoicesCount', { n: (data.b2cInvoices || []).length })}</span>
          </div>
          <div className="ak-admin-surface__body">
            {(data.discounts || []).length ? (
              <ul className="ak-admin-list">
                {(data.discounts || []).slice(0, 12).map((o) => (
                  <li key={o.id}>
                    <span>{o.id}</span>
                    <span>{formatEuro(o.totalValue)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t.adminEmptyDiscounts} description={t.adminEmptyDiscountsHint} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminFinancePage