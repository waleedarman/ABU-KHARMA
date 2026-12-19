import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { adminCacheGet, adminCacheSet } from './adminCache'
import { prefetchAdminCore } from './adminPrefetch'
import { EmptyState, Metrics, Modal, PageSkeleton, Status, statusTone } from './AdminUi'

const EMPTY_OVERVIEW = {
  revenueTotal: 0,
  revenueB2C: 0,
  revenueB2B: 0,
  ordersTotal: 0,
  ordersB2C: 0,
  ordersB2B: 0,
  pendingB2B: 0,
  customers: 0,
  companies: 0,
  inventoryUnits: 0,
  outstandingPayments: 0,
  bestVariant: '',
  bestSize: '',
  lowStock: [],
  chart: [],
  recentOrders: [],
  activity: [],
}

function AdminOverviewPage() {
  const { t, tf, formatEuro, formatDateTime } = useAdminI18n()
  const cacheKey = 'admin:overview-30'
  const cached = adminCacheGet(cacheKey)
  const [data, setData] = useState(() => cached || null)
  const [range, setRange] = useState('30')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [metricModal, setMetricModal] = useState(null)
  const [chartTip, setChartTip] = useState(null)

  useAdminPageLoad(
    async () => {
      const days = Number(range) || 30
      const from = Date.now() - days * 86400000
      try {
        if (days === 30) await prefetchAdminCore()
        const overview =
          (days === 30 && adminCacheGet(cacheKey)) ||
          (await AdminService.getOverview({ from }))
        if (days === 30) adminCacheSet(cacheKey, overview)
        setData(overview)
      } catch (err) {
        console.warn('[AdminOverview] getOverview failed', err)
        setData(EMPTY_OVERVIEW)
      }
    },
    [range],
    { initialReady: Boolean(cached) },
  )

  const attention = useMemo(() => {
    if (!data) return []
    return [
      ...data.lowStock.slice(0, 4).map((item) => ({
        id: `stock-${item.productId}-${item.sizeId}`,
        label: `${item.productId} · ${item.sizeId} ml`,
        meta: `${item.stock} ${t.adminUnitsShort || 'Stk.'}`,
        to: `/admin/germany-replenishment?product=${encodeURIComponent(item.productId)}&size=${encodeURIComponent(item.sizeId)}&qty=10&open=1`,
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

  const chartPoints = useMemo(() => {
    const days = data?.chart || []
    const daysRange = Number(range) || 30

    const labelDay = (iso) => {
      const d = new Date(`${iso}T12:00:00`)
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    }

    if (daysRange <= 7) {
      return days.map((day) => ({
        id: day.day,
        label: labelDay(day.day),
        tipLabel: labelDay(day.day),
        b2c: day.b2c || 0,
        b2b: day.b2b || 0,
        total: (day.b2c || 0) + (day.b2b || 0),
      }))
    }

    if (daysRange <= 30) {
      const buckets = []
      for (let i = 0; i < days.length; i += 7) {
        const slice = days.slice(i, i + 7)
        if (!slice.length) continue
        const b2c = slice.reduce((s, d) => s + (d.b2c || 0), 0)
        const b2b = slice.reduce((s, d) => s + (d.b2b || 0), 0)
        const start = slice[0].day
        const end = slice[slice.length - 1].day
        buckets.push({
          id: `${start}_${end}`,
          label: labelDay(start),
          tipLabel: `${labelDay(start)} – ${labelDay(end)}`,
          b2c,
          b2b,
          total: b2c + b2b,
        })
      }
      return buckets
    }

    const months = {}
    days.forEach((day) => {
      const key = day.day.slice(0, 7)
      if (!months[key]) months[key] = { id: key, label: key.slice(5), tipLabel: key, b2c: 0, b2b: 0, total: 0 }
      months[key].b2c += day.b2c || 0
      months[key].b2b += day.b2b || 0
      months[key].total = months[key].b2c + months[key].b2b
      const d = new Date(`${day.day}T12:00:00`)
      months[key].label = d.toLocaleDateString(undefined, { month: 'short' })
      months[key].tipLabel = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    })
    return Object.values(months)
  }, [data?.chart, range])

  const bestPeriod = useMemo(() => {
    if (!chartPoints.length) return null
    return chartPoints.reduce((best, point) => {
      if (!best || point.total > best.total) return point
      return best
    }, null)
  }, [chartPoints])

  if (!data) {
    return <PageSkeleton variant="dashboard" />
  }

  const chartMax = Math.max(0, ...chartPoints.map((p) => p.total))
  const hasChartValues = chartMax > 0
  const max = hasChartValues ? chartMax : 1
  const chartPlotH = 200
  const formatAxis = (n) => {
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`
    return String(Math.round(n))
  }
  const stackHeight = (value) => {
    if (!hasChartValues || !value) return 0
    return Math.min(chartPlotH, Math.max(6, Math.round((value / max) * chartPlotH)))
  }

  return (
    <div className="ak-admin-dash">
      <div className="ak-admin__page-actions" style={{ marginBottom: 14, justifyContent: 'space-between', width: '100%' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link to="/admin/germany-replenishment" className="ak-admin-btn ak-admin-btn--primary">
            {t.adminDashRequestReplenish || t.adminReplenishCreate}
          </Link>
          <Link to="/admin/produkte?new=1" className="ak-admin-btn ak-admin-btn--ghost">
            {t.adminDashAddProduct || t.adminAddProduct}
          </Link>
          <Link to="/admin/bestand" className="ak-admin-btn ak-admin-btn--ghost">
            {t.adminDashOpenInventory || t.adminNavInventory}
          </Link>
        </div>
        <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t.adminRange30}>
          <option value="7">{t.adminRange7}</option>
          <option value="30">{t.adminRange30}</option>
          <option value="90">{t.adminRange90}</option>
        </select>
      </div>

      <Metrics
        items={[
          {
            label: t.adminMetricRevenue,
            value: formatEuro(data.revenueTotal),
            hint: `${t.adminNavB2C} ${formatEuro(data.revenueB2C)} · ${t.adminNavB2B} ${formatEuro(data.revenueB2B)}`,
            onClick: () => setMetricModal('revenue'),
          },
          {
            label: t.adminMetricOrders,
            value: data.ordersTotal,
            hint: `${data.ordersB2C} ${t.adminNavB2C} · ${data.ordersB2B} ${t.adminNavB2B}`,
            onClick: () => setMetricModal('orders'),
          },
          {
            label: t.adminMetricPendingB2B,
            value: data.pendingB2B,
            hint: t.adminHintPendingReview,
            onClick: () => setMetricModal('pending'),
          },
          {
            label: t.adminMetricLowStock,
            value: data.lowStock.length,
            hint: tf('adminHintInventoryUnits', { n: data.inventoryUnits }),
            onClick: () => setMetricModal('stock'),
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
            {chartPoints.length && hasChartValues ? (
              <>
                <div className="ak-admin-chart-wrap ak-admin-chart-wrap--bold">
                  <div className="ak-admin-chart__y" aria-hidden="true">
                    <span>€{formatAxis(max)}</span>
                    <span>€{formatAxis(max / 2)}</span>
                    <span>€0</span>
                  </div>
                  <div className="ak-admin-chart__frame" onMouseLeave={() => setChartTip(null)}>
                    <div className="ak-admin-chart__grid" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                    <div className="ak-admin-chart ak-admin-chart--bold">
                      {chartPoints.map((point) => {
                        const active = chartTip?.id === point.id
                        const hB2c = stackHeight(point.b2c)
                        const hB2b = stackHeight(point.b2b)
                        return (
                          <div
                            key={point.id}
                            className={`ak-admin-chart__col${active ? ' is-active' : ''}${chartTip && !active ? ' is-dim' : ''}`}
                            onMouseEnter={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect()
                              setChartTip({
                                id: point.id,
                                tipLabel: point.tipLabel,
                                b2c: point.b2c,
                                b2b: point.b2b,
                                total: point.total,
                                x: rect.left + rect.width / 2,
                                y: rect.top,
                              })
                            }}
                          >
                            <strong className="ak-admin-chart__value">
                              {point.total >= 1000
                                ? `€${(point.total / 1000).toFixed(1)}k`
                                : `€${Math.round(point.total)}`}
                            </strong>
                            <div className="ak-admin-chart__stack">
                              <div
                                className={`ak-admin-chart__seg ak-admin-chart__seg--b2c${!point.b2c ? ' is-empty' : ''}`}
                                style={{ height: `${hB2c}px` }}
                              />
                              <div
                                className={`ak-admin-chart__seg ak-admin-chart__seg--b2b${!point.b2b ? ' is-empty' : ''}`}
                                style={{ height: `${hB2b}px` }}
                              />
                            </div>
                            <span className="ak-admin-chart__label">{point.label}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
                {chartTip
                  ? createPortal(
                      <div
                        className="ak-admin-chart__tip"
                        style={{ left: `${chartTip.x}px`, top: `${chartTip.y}px` }}
                        role="status"
                      >
                        <strong>{chartTip.tipLabel}</strong>
                        <div className="ak-admin-chart__tip-row">
                          <span>
                            <i className="b2c" /> {t.adminNavB2C}
                          </span>
                          <em>{formatEuro(chartTip.b2c)}</em>
                        </div>
                        <div className="ak-admin-chart__tip-row">
                          <span>
                            <i className="b2b" /> {t.adminNavB2B}
                          </span>
                          <em>{formatEuro(chartTip.b2b)}</em>
                        </div>
                        <div className="ak-admin-chart__tip-total">
                          <span>{t.adminMetricRevenue}</span>
                          <strong>{formatEuro(chartTip.total)}</strong>
                        </div>
                      </div>,
                      document.body,
                    )
                  : null}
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
            <h2>{t.adminBestRevenueTitle || 'أعلى إيراد'}</h2>
          </div>
          <div className="ak-admin-surface__body">
            {bestPeriod ? (
              <div className="ak-admin-best">
                <p className="ak-admin-best__date">{bestPeriod.tipLabel}</p>
                <p className="ak-admin-best__total">{formatEuro(bestPeriod.total)}</p>
                <dl className="ak-admin-best__rows">
                  <div>
                    <dt>{t.adminNavB2C}</dt>
                    <dd>{formatEuro(bestPeriod.b2c)}</dd>
                  </div>
                  <div>
                    <dt>{t.adminNavB2B}</dt>
                    <dd>{formatEuro(bestPeriod.b2b)}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <EmptyState title={t.adminNoChart} description={t.adminNoChartHint} />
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
          <div className="ak-admin-order-list">
            {data.recentOrders.length ? (
              data.recentOrders.slice(0, 6).map((order) => (
                <button
                  key={order.id}
                  type="button"
                  className="ak-admin-order-card"
                  onClick={() => setSelectedOrder(order)}
                >
                  <div>
                    <strong>{order.id}</strong>
                    <span style={{ display: 'block', marginTop: 4 }}>
                      {order.channel === 'b2b' ? t.adminNavB2B : t.adminNavB2C}
                      {order.createdAt ? ` · ${formatDateTime(order.createdAt)}` : ''}
                    </span>
                  </div>
                  <Status tone={statusTone(order.status)}>{order.status}</Status>
                </button>
              ))
            ) : (
              <EmptyState title={t.adminNoOrders} description={t.adminNoOrdersHint} />
            )}
          </div>
        </section>

        <div className="ak-admin-stack">
          <section className="ak-admin-surface">
            <div className="ak-admin-surface__head">
              <h2>{t.adminAttentionTitle}</h2>
              <Link to="/admin/germany-replenishment">{t.adminDashRequestReplenish || t.adminNavReplenish}</Link>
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

      <Modal
        open={Boolean(selectedOrder)}
        title={selectedOrder?.id || t.adminRecentOrders}
        subtitle={selectedOrder?.channel === 'b2b' ? t.adminNavB2B : t.adminNavB2C}
        onClose={() => setSelectedOrder(null)}
        footer={
          <>
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelectedOrder(null)}>
              {t.adminClose}
            </button>
            {selectedOrder ? (
              <Link
                className="ak-admin-btn ak-admin-btn--primary"
                to={
                  selectedOrder.channel === 'b2b'
                    ? `/admin/b2b-bestellungen?q=${selectedOrder.id}`
                    : `/admin/bestellungen?q=${selectedOrder.id}`
                }
                onClick={() => setSelectedOrder(null)}
              >
                {t.adminOpen || t.adminAll}
              </Link>
            ) : null}
          </>
        }
      >
        {selectedOrder ? (
          <div className="ak-admin-modal__section">
            <div>
              <span className="ak-admin-list__meta">{t.adminColStatus}</span>
              <div style={{ marginTop: 6 }}>
                <Status tone={statusTone(selectedOrder.status)}>{selectedOrder.status}</Status>
              </div>
            </div>
            {selectedOrder.createdAt ? (
              <div>
                <span className="ak-admin-list__meta">{t.adminColDate || 'Date'}</span>
                <strong style={{ display: 'block', marginTop: 4 }}>{formatDateTime(selectedOrder.createdAt)}</strong>
              </div>
            ) : null}
            {typeof selectedOrder.total === 'number' ? (
              <div>
                <span className="ak-admin-list__meta">{t.adminMetricRevenue}</span>
                <strong style={{ display: 'block', marginTop: 4 }}>{formatEuro(selectedOrder.total)}</strong>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(metricModal)}
        title={
          metricModal === 'revenue'
            ? t.adminMetricRevenue
            : metricModal === 'orders'
              ? t.adminMetricOrders
              : metricModal === 'pending'
                ? t.adminMetricPendingB2B
                : t.adminMetricLowStock
        }
        onClose={() => setMetricModal(null)}
        footer={
          <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={() => setMetricModal(null)}>
            {t.adminClose}
          </button>
        }
      >
        <div className="ak-admin-modal__section">
          {metricModal === 'revenue' ? (
            <>
              <strong style={{ fontSize: 28 }}>{formatEuro(data.revenueTotal)}</strong>
              <span>
                {t.adminNavB2C}: {formatEuro(data.revenueB2C)}
              </span>
              <span>
                {t.adminNavB2B}: {formatEuro(data.revenueB2B)}
              </span>
            </>
          ) : null}
          {metricModal === 'orders' ? (
            <>
              <strong style={{ fontSize: 28 }}>{data.ordersTotal}</strong>
              <span>
                {t.adminNavB2C}: {data.ordersB2C}
              </span>
              <span>
                {t.adminNavB2B}: {data.ordersB2B}
              </span>
            </>
          ) : null}
          {metricModal === 'pending' ? (
            <>
              <strong style={{ fontSize: 28 }}>{data.pendingB2B}</strong>
              <span>{t.adminHintPendingReview}</span>
              <Link to="/admin/b2b-bestellungen" onClick={() => setMetricModal(null)}>
                {t.adminNavB2B}
              </Link>
            </>
          ) : null}
          {metricModal === 'stock' ? (
            <>
              <strong style={{ fontSize: 28 }}>{data.lowStock.length}</strong>
              <span>{tf('adminHintInventoryUnits', { n: data.inventoryUnits })}</span>
              <Link to="/admin/germany-replenishment" onClick={() => setMetricModal(null)}>
                {t.adminDashRequestReplenish || t.adminNavReplenish}
              </Link>
            </>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}

export default AdminOverviewPage
