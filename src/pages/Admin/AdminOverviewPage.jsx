import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Boxes, ShoppingBag, Wallet } from 'lucide-react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { EmptyState, LoadingState, Metrics, PageHeader, Status, statusTone } from './AdminUi'

function AdminOverviewPage() {
  const { t, tf, formatEuro, formatDateTime } = useAdminI18n()
  const [data, setData] = useState(null)
  const [range, setRange] = useState('30')

  useEffect(() => {
    let alive = true
    async function load() {
      const days = Number(range) || 30
      const from = Date.now() - days * 86400000
      const overview = await AdminService.getOverview({ from })
      if (alive) setData(overview)
    }
    load()
    return AdminService.subscribe(() => load())
  }, [range])

  const attention = useMemo(() => {
    if (!data) return []
    return [
      ...data.lowStock.slice(0, 4).map((item) => ({
        id: `stock-${item.productId}-${item.sizeId}`,
        label: `${item.productId} · ${item.sizeId} ml`,
        meta: `${item.stock} ${t.adminUnitsShort || 'Stk.'}`,
        to: '/admin/bestand',
        tone: 'warn',
      })),
      ...(data.pendingB2B
        ? [
            {
              id: 'pending-b2b',
              label: tf('adminPendingB2BAlert', { n: data.pendingB2B }),
              meta: t.adminReview,
              to: '/admin/b2b-bestellungen',
              tone: 'warn',
            },
          ]
        : []),
      ...(data.outstandingPayments
        ? [
            {
              id: 'open-pay',
              label: tf('adminOpenPaymentsAlert', { n: data.outstandingPayments }),
              meta: t.adminFinanceShort,
              to: '/admin/finanzen',
              tone: 'danger',
            },
          ]
        : []),
    ]
  }, [data, t, tf])

  const statusBreakdown = useMemo(() => {
    if (!data?.recentOrders?.length) return []
    const counts = {}
    data.recentOrders.forEach((order) => {
      const key = order.status || '—'
      counts[key] = (counts[key] || 0) + 1
    })
    const total = data.recentOrders.length || 1
    return Object.entries(counts)
      .map(([status, count]) => ({ status, count, pct: Math.round((count / total) * 100) }))
      .sort((a, b) => b.count - a.count)
  }, [data])

  if (!data) {
    return <LoadingState title={t.adminDashLoading} description={t.adminDashLoadingHint} />
  }

  const max = Math.max(1, ...data.chart.flatMap((d) => [d.b2c, d.b2b]))

  return (
    <div>
      <PageHeader
        title={t.adminDashTitle}
        description={t.adminDashLead}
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
          {
            label: t.adminMetricRevenue,
            value: formatEuro(data.revenueTotal),
            hint: `${t.adminNavB2C} ${formatEuro(data.revenueB2C)} · ${t.adminNavB2B} ${formatEuro(data.revenueB2B)}`,
            icon: <Wallet size={16} strokeWidth={1.75} aria-hidden="true" />,
          },
          {
            label: t.adminMetricOrders,
            value: data.ordersTotal,
            hint: `${data.ordersB2C} ${t.adminNavB2C} · ${data.ordersB2B} ${t.adminNavB2B}`,
            icon: <ShoppingBag size={16} strokeWidth={1.75} aria-hidden="true" />,
          },
          {
            label: t.adminMetricPendingB2B,
            value: data.pendingB2B,
            hint: t.adminHintPendingReview,
            icon: <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" />,
          },
          {
            label: t.adminMetricLowStock,
            value: data.lowStock.length,
            hint: tf('adminHintInventoryUnits', { n: data.inventoryUnits }),
            icon: <Boxes size={16} strokeWidth={1.75} aria-hidden="true" />,
          },
        ]}
      />

      <div className="ak-admin-dash-row">
        <section className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <h2>{t.adminChartTitle}</h2>
            <span className="ak-admin-list__meta">
              {t.adminNavB2C} · {t.adminNavB2B}
            </span>
          </div>
          <div className="ak-admin-surface__body">
            {data.chart.length ? (
              <>
                <div className="ak-admin-chart" aria-hidden="true">
                  {data.chart.map((day) => (
                    <div
                      key={day.day}
                      className="ak-admin-chart__col"
                      title={`${day.day}\nB2C ${formatEuro(day.b2c)}\nB2B ${formatEuro(day.b2b)}`}
                    >
                      <div className="ak-admin-chart__stack">
                        <div className="ak-admin-chart__bar ak-admin-chart__bar--b2b" style={{ height: `${(day.b2b / max) * 78}%` }} />
                        <div className="ak-admin-chart__bar ak-admin-chart__bar--b2c" style={{ height: `${(day.b2c / max) * 78}%` }} />
                      </div>
                      <span className="ak-admin-chart__label">{day.day.slice(5)}</span>
                    </div>
                  ))}
                </div>
                <div className="ak-admin-legend">
                  <span>
                    <i className="b2c" /> {t.adminNavB2C}
                  </span>
                  <span>
                    <i className="b2b" /> {t.adminNavB2B}
                  </span>
                </div>
              </>
            ) : (
              <EmptyState title={t.adminNoChart} description={t.adminNoChartHint} />
            )}
          </div>
        </section>

        <section className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <h2>{t.adminColStatus}</h2>
          </div>
          <div className="ak-admin-surface__body">
            {statusBreakdown.length ? (
              <div className="ak-admin-status-bars">
                {statusBreakdown.map((row) => (
                  <div key={row.status} className="ak-admin-status-bars__row">
                    <span>{row.status}</span>
                    <div className="ak-admin-status-bars__track">
                      <div className="ak-admin-status-bars__fill" style={{ width: `${row.pct}%` }} />
                    </div>
                    <span>{row.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t.adminNoOrders} description={t.adminNoOrdersHint} />
            )}
          </div>
        </section>
      </div>

      <div className="ak-admin-split">
        <section className="ak-admin-surface">
          <div className="ak-admin-surface__head">
            <h2>{t.adminRecentOrders}</h2>
            <Link to="/admin/bestellungen">{t.adminAll}</Link>
          </div>
          <div className="ak-admin-table-wrap" style={{ border: 0, borderRadius: 0, boxShadow: 'none' }}>
            <table className="ak-admin-table">
              <thead>
                <tr>
                  <th>{t.adminColReference}</th>
                  <th>{t.adminColChannel}</th>
                  <th>{t.adminColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {data.recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link
                        className="ak-admin-linkish"
                        to={
                          order.channel === 'b2b'
                            ? `/admin/b2b-bestellungen?q=${order.id}`
                            : `/admin/bestellungen?q=${order.id}`
                        }
                      >
                        {order.id}
                      </Link>
                    </td>
                    <td>{order.channel === 'b2b' ? t.adminNavB2B : t.adminNavB2C}</td>
                    <td>
                      <Status tone={statusTone(order.status)}>{order.status}</Status>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.recentOrders.length ? (
              <EmptyState title={t.adminNoOrders} description={t.adminNoOrdersHint} />
            ) : null}
          </div>
        </section>

        <div className="ak-admin-stack">
          <section className="ak-admin-surface">
            <div className="ak-admin-surface__head">
              <h2>{t.adminAttentionTitle}</h2>
              <Link to="/admin/bestand">{t.adminNavInventory}</Link>
            </div>
            <div className="ak-admin-surface__body">
              {attention.length ? (
                <ul className="ak-admin-list ak-admin-attention">
                  {attention.map((item) => (
                    <li key={item.id}>
                      <div>
                        <Link to={item.to}>{item.label}</Link>
                      </div>
                      <Status tone={item.tone}>{item.meta}</Status>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={t.adminAttentionQuiet} description={t.adminAttentionQuietHint} />
              )}
            </div>
          </section>

          <section className="ak-admin-surface">
            <div className="ak-admin-surface__head">
              <h2>{t.adminActivity}</h2>
            </div>
            <div className="ak-admin-surface__body">
              {data.activity.length ? (
                <ul className="ak-admin-list">
                  {data.activity.slice(0, 6).map((item) => (
                    <li key={item.id}>
                      <span>{item.message}</span>
                      <span className="ak-admin-list__meta">{formatDateTime(item.at)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={t.adminNoActivity} description={t.adminNoActivityHint} />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default AdminOverviewPage
