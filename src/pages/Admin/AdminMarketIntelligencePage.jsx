import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MarketIntelligenceService } from '../../services'
import { useAdminI18n } from './useAdminI18n'
import { useAdminPageLoad } from './useAdminPageLoad'
import {
  DataTable,
  EmptyState,
  Modal,
  NoticeModal,
  PageSkeleton,
  Status,
  Tabs,
  statusTone,
} from './AdminUi'
import GermanyMarketMap from './mi/GermanyMarketMap'
import {
  MiCampaignCompare,
  MiChannelArea,
  MiCustomerDonut,
  MiForecastLine,
  MiPlatformLines,
  MiSimpleBars,
} from './mi/MiCharts'

const PLATFORMS = ['instagram', 'tiktok', 'facebook', 'google']
const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'ended']

function bucketChart(days, rangeDays) {
  const labelDay = (iso) => {
    const d = new Date(`${iso}T12:00:00`)
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  }
  if (rangeDays <= 7) {
    return days.map((day) => ({
      id: day.day,
      label: labelDay(day.day),
      tipLabel: labelDay(day.day),
      b2c: day.b2c || 0,
      b2b: day.b2b || 0,
      total: day.total || 0,
    }))
  }
  if (rangeDays <= 30) {
    const buckets = []
    for (let i = 0; i < days.length; i += 7) {
      const slice = days.slice(i, i + 7)
      if (!slice.length) continue
      const b2c = slice.reduce((s, d) => s + (d.b2c || 0), 0)
      const b2b = slice.reduce((s, d) => s + (d.b2b || 0), 0)
      buckets.push({
        id: `${slice[0].day}_${slice[slice.length - 1].day}`,
        label: labelDay(slice[0].day),
        tipLabel: `${labelDay(slice[0].day)} – ${labelDay(slice[slice.length - 1].day)}`,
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
    if (!months[key]) {
      const d = new Date(`${day.day}T12:00:00`)
      months[key] = {
        id: key,
        label: d.toLocaleDateString(undefined, { month: 'short' }),
        tipLabel: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        b2c: 0,
        b2b: 0,
        total: 0,
      }
    }
    months[key].b2c += day.b2c || 0
    months[key].b2b += day.b2b || 0
    months[key].total = months[key].b2c + months[key].b2b
  })
  return Object.values(months)
}

function emptyCampaignForm() {
  return {
    id: '',
    name: '',
    platform: 'instagram',
    influencer: '',
    budgetEuro: '',
    discountCode: '',
    utmCampaign: '',
    startsOn: '',
    endsOn: '',
    status: 'draft',
    impressions: '',
    clicks: '',
    websiteVisits: '',
    conversions: '',
    attributedRevenueEuro: '',
    notes: '',
    isDemo: true,
  }
}

function KpiStrip({ items }) {
  return (
    <div className="ak-mi-kpis">
      {items.map((item, index) => (
        <div key={item.id || item.label || `kpi-${index}`} className={`ak-mi-kpi${item.warn ? ' is-warn' : ''}`}>
          <span className="ak-mi-kpi__label">{item.label}</span>
          <strong className="ak-mi-kpi__value">{item.value}</strong>
          {item.delta != null ? (
            <em className={`ak-mi-kpi__delta${item.delta < 0 ? ' is-down' : ' is-up'}`}>
              {item.delta >= 0 ? '+' : ''}
              {item.delta}%
            </em>
          ) : item.hint ? (
            <em className="ak-mi-kpi__hint">{item.hint}</em>
          ) : null}
        </div>
      ))}
    </div>
  )
}

function AdminMarketIntelligencePage() {
  const { t, tf, formatEuro, formatDate } = useAdminI18n()
  const navigate = useNavigate()
  const [tab, setTab] = useState('demand')
  const [range, setRange] = useState('30')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [mode, setMode] = useState('demo')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [selectedCity, setSelectedCity] = useState('berlin')
  const [forecastSku, setForecastSku] = useState(null)
  const [showAllRecs, setShowAllRecs] = useState(false)
  const [campaignOpen, setCampaignOpen] = useState(false)
  const [campaignForm, setCampaignForm] = useState(emptyCampaignForm)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [platformFilter, setPlatformFilter] = useState('all')
  const [reloadKey, setReloadKey] = useState(0)

  const ready = useAdminPageLoad(async () => {
    setError(null)
    try {
      const next = await MarketIntelligenceService.getDashboard({
        range,
        customFrom: range === 'custom' ? customFrom : null,
        customTo: range === 'custom' ? customTo : null,
        mode,
      })
      setData(next)
      if (!forecastSku && next.demand?.skus?.[0]) {
        setForecastSku(`${next.demand.skus[0].productId}|${next.demand.skus[0].sizeId}`)
      }
      if (next.analytics?.cities?.[0] && !next.analytics.cities.find((c) => c.id === selectedCity)) {
        setSelectedCity(next.analytics.cities[0].id)
      }
    } catch (err) {
      console.warn('[MI] load failed', err)
      setError(err?.message || 'load-failed')
      setData(null)
    }
  }, [range, customFrom, customTo, mode, reloadKey])

  const chartPoints = useMemo(() => bucketChart(data?.chart || [], data?.range?.days || 30), [data])

  const city = useMemo(
    () => data?.analytics?.cities?.find((c) => c.id === selectedCity) || data?.analytics?.cities?.[0],
    [data, selectedCity],
  )

  const forecastSeries = useMemo(() => {
    const sku = data?.demand?.skus?.find((s) => `${s.productId}|${s.sizeId}` === forecastSku)
    return sku?.series || []
  }, [data, forecastSku])

  const campaignRows = useMemo(() => {
    const list = data?.campaigns || []
    if (platformFilter === 'all') return list
    return list.filter((c) => c.platform === platformFilter)
  }, [data, platformFilter])

  const topRecs = useMemo(() => {
    const all = data?.demand?.recommendations || []
    return showAllRecs ? all : all.slice(0, 3)
  }, [data, showAllRecs])

  function openReplenish(productId, sizeId, qty) {
    const params = new URLSearchParams({
      product: productId,
      size: String(sizeId),
      qty: String(Math.max(1, Math.floor(Number(qty) || 1))),
      open: '1',
    })
    navigate(`/admin/germany-replenishment?${params.toString()}`)
  }

  function tipText(rec) {
    if (rec.kind === 'rising') return tf('miRecRising', rec.params)
    if (rec.kind === 'gap') return tf('miRecGap', rec.params)
    if (rec.kind === 'replenish') return tf('miRecReplenish', rec.params)
    return ''
  }

  function levelLabel(level) {
    if (level === 'critical') return t.miLevelCritical
    if (level === 'low') return t.miLevelLow
    return t.miLevelHealthy
  }

  function levelTone(level) {
    if (level === 'critical') return 'danger'
    if (level === 'low') return 'warn'
    return 'ok'
  }

  function platformLabel(p) {
    return t[`miPlatform_${p}`] || p
  }

  function statusLabel(s) {
    return t[`miCampaignStatus_${s}`] || s
  }

  async function submitCampaign() {
    setBusy(true)
    const result = await MarketIntelligenceService.saveCampaign({
      ...campaignForm,
      budgetEuro: Number(campaignForm.budgetEuro) || 0,
      impressions: Number(campaignForm.impressions) || 0,
      clicks: Number(campaignForm.clicks) || 0,
      websiteVisits: Number(campaignForm.websiteVisits) || 0,
      conversions: Number(campaignForm.conversions) || 0,
      attributedRevenueEuro: Number(campaignForm.attributedRevenueEuro) || 0,
    })
    setBusy(false)
    if (!result.ok) {
      setNotice({ title: t.adminNoticeError, message: result.reason || t.miCampaignSaveFail, error: true })
      return
    }
    setCampaignOpen(false)
    setCampaignForm(emptyCampaignForm())
    setNotice({ title: t.adminNoticeSaved, message: t.miCampaignSaved })
    setReloadKey((n) => n + 1)
  }

  if (!ready || !data) {
    if (error) {
      return (
        <div className="ak-mi">
          <div className="ak-mi-head">
            <h1>{t.miTitle}</h1>
          </div>
          <EmptyState title={t.miLoadError} description={error} />
        </div>
      )
    }
    return <PageSkeleton variant="dashboard" />
  }

  const k = data.kpis
  const growthPct = k.growth == null ? null : Math.round(k.growth * 100)
  const insights = data.campaignInsights || {}

  return (
    <div className="ak-mi">
      <header className="ak-mi-head">
        <h1>{t.miTitle}</h1>
        <div className="ak-mi-head__tools">
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t.miRange}>
            <option value="7">{t.adminRange7}</option>
            <option value="30">{t.adminRange30}</option>
            <option value="90">{t.adminRange90}</option>
            <option value="custom">{t.miRangeCustom}</option>
          </select>
          {range === 'custom' ? (
            <>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} aria-label={t.miFrom} />
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label={t.miTo} />
            </>
          ) : null}
          {data.liveAvailable ? (
            <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label={t.miDataMode}>
              <option value="demo">{t.miModeDemo}</option>
              <option value="live">{t.miModeLive}</option>
            </select>
          ) : null}
          <span className={`ak-mi__badge${data.mode === 'demo' ? ' is-demo' : ''}`}>
            {data.mode === 'demo' ? t.miDemoBadge : t.miLiveBadge}
          </span>
        </div>
      </header>

      <KpiStrip
        items={[
          { label: t.adminMetricRevenue, value: formatEuro(k.revenue), delta: growthPct },
          { label: t.adminMetricOrders, value: k.orders },
          {
            label: t.miGrowth,
            value: growthPct == null ? '—' : `${growthPct >= 0 ? '+' : ''}${growthPct}%`,
            hint: t.miGrowthHint,
            warn: growthPct != null && growthPct < 0,
          },
          {
            label: t.miConversion,
            value: k.conversion == null ? '—' : `${(k.conversion * 100).toFixed(1)}%`,
          },
          { label: t.miDeStock, value: k.deUnits },
          {
            label: t.miAtRisk,
            value: k.atRiskSkus,
            warn: k.atRiskSkus > 0,
          },
        ]}
      />

      {data.growth ? (
        <p className="ak-mi-growth-link">
          <Link to="/admin/customer-growth">
            {t.cgTitle}: {formatEuro(data.growth.referralRevenue)} / {formatEuro(data.growth.recoveredRevenue)}
          </Link>
        </p>
      ) : null}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'demand', label: t.miTabDemand },
          { id: 'analytics', label: t.miTabAnalytics },
          { id: 'campaigns', label: t.miTabCampaigns, count: data.campaigns?.length },
        ]}
      />

      {tab === 'demand' ? (
        <div className="ak-mi-panel">
          <div className="ak-mi-demand">
            <section className="ak-mi-pane ak-mi-pane--main">
              <div className="ak-mi-pane__bar">
                <h2>{t.miForecastTitle}</h2>
                <select
                  value={forecastSku || ''}
                  onChange={(e) => setForecastSku(e.target.value)}
                  aria-label={t.miForecastSku}
                >
                  {(data.demand.skus || []).map((s) => (
                    <option key={`${s.productId}|${s.sizeId}`} value={`${s.productId}|${s.sizeId}`}>
                      {s.name} · {s.sizeLabel}
                    </option>
                  ))}
                </select>
              </div>
              <MiForecastLine
                series={forecastSeries}
                labels={{ actual: t.miActual, forecast: t.miForecast }}
                emptyTitle={t.adminNoChart}
                unitLabel={t.adminUnitsShort}
              />
            </section>

            <aside className="ak-mi-pane ak-mi-pane--side">
              <div className="ak-mi-pane__bar">
                <h2>{t.miRecommendations}</h2>
              </div>
              {(data.demand.recommendations || []).length ? (
                <ul className="ak-mi-recs">
                  {topRecs.map((rec) => (
                    <li key={rec.id}>
                      <p>{tipText(rec)}</p>
                      <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => openReplenish(rec.productId, rec.sizeId, rec.qty)}>
                        {t.miCreateReplenish}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={t.miNoRecs} description={t.miNoRecsHint} />
              )}
              {(data.demand.recommendations || []).length > 3 ? (
                <button type="button" className="ak-mi-more" onClick={() => setShowAllRecs((v) => !v)}>
                  {showAllRecs ? t.miShowLess : t.miShowMore}
                </button>
              ) : null}
            </aside>
          </div>

          <section className="ak-mi-pane" style={{ marginTop: 14 }}>
            <div className="ak-mi-pane__bar">
              <h2>{t.miDemandTable}</h2>
            </div>
            <DataTable
              searchable
              searchPlaceholder={t.adminSmartSearch}
              searchKeys={['name', 'sizeLabel', 'level']}
              pageSize={6}
              rowKey={(r) => `${r.productId}-${r.sizeId}`}
              emptyTitle={t.miNoDemand}
              columns={[
                { key: 'name', label: t.adminColProduct },
                { key: 'sizeLabel', label: t.adminColSize },
                { key: 'available', label: t.miColDeStock },
                { key: 'avgDaily', label: t.miColAvgDaily },
                { key: 'inbound', label: t.miColInbound },
                {
                  key: 'daysCover',
                  label: t.miColDaysCover,
                  render: (r) => (r.daysCover == null ? '∞' : r.daysCover),
                },
                {
                  key: 'level',
                  label: t.miColLevel,
                  render: (r) => <Status tone={levelTone(r.level)}>{levelLabel(r.level)}</Status>,
                },
                { key: 'suggested', label: t.miColSuggested },
              ]}
              rows={data.demand.skus}
              getActions={(r) => [
                {
                  label: t.miCreateReplenish,
                  onClick: () => openReplenish(r.productId, r.sizeId, r.suggested || 1),
                  disabled: !r.suggested,
                },
              ]}
            />
          </section>
        </div>
      ) : null}

      {tab === 'analytics' ? (
        <div className="ak-mi-panel">
          <div className="ak-mi-analytics">
            <section className="ak-mi-pane ak-mi-pane--map">
              <div className="ak-mi-pane__bar">
                <h2>{t.miMapTitle}</h2>
                {city ? (
                  <span className="ak-mi-pane__meta">
                    {city.name} · {formatEuro(city.revenue)} · {city.orders}
                  </span>
                ) : null}
              </div>
              <div className="ak-mi-map-stage">
                <GermanyMarketMap
                  cities={data.analytics.cities}
                  selectedId={selectedCity}
                  onSelect={setSelectedCity}
                  formatEuro={formatEuro}
                  hint={t.miMapHint}
                />
                {city ? (
                  <dl className="ak-mi-city-stats">
                    <div>
                      <dt>{t.adminMetricOrders}</dt>
                      <dd>{city.orders}</dd>
                    </div>
                    <div>
                      <dt>{t.miCustomers}</dt>
                      <dd>{city.customers}</dd>
                    </div>
                    <div>
                      <dt>{t.miAov}</dt>
                      <dd>{formatEuro(city.aov)}</dd>
                    </div>
                    <div>
                      <dt>{t.miTopProduct}</dt>
                      <dd>{city.topProductLabel}</dd>
                    </div>
                    <div>
                      <dt>{t.miRepeatRate}</dt>
                      <dd>{`${Math.round(city.repeatRate * 100)}%`}</dd>
                    </div>
                  </dl>
                ) : null}
              </div>
            </section>
            <section className="ak-mi-pane">
              <div className="ak-mi-pane__bar">
                <h2>{t.miCityRanking}</h2>
              </div>
              <MiSimpleBars
                items={data.analytics.cities.map((c) => ({ id: c.id, label: c.name, value: c.revenue }))}
                formatValue={formatEuro}
              />
            </section>
          </div>

          <div className="ak-mi-analytics-lower">
            <section className="ak-mi-pane">
              <div className="ak-mi-pane__bar">
                <h2>{t.miChannelMix}</h2>
              </div>
              <MiChannelArea
                points={chartPoints}
                formatEuro={formatEuro}
                labels={{ b2c: t.adminNavB2C, b2b: t.adminNavB2B }}
              />
            </section>
            <section className="ak-mi-pane">
              <div className="ak-mi-pane__bar">
                <h2>{t.miTopProducts}</h2>
              </div>
              <MiSimpleBars
                items={data.analytics.topProducts.map((p) => ({
                  id: `${p.productId}-${p.sizeId}`,
                  label: p.label.replace(/\s*·\s*/g, ' '),
                  value: p.revenue,
                }))}
                formatValue={formatEuro}
              />
            </section>
            <section className="ak-mi-pane">
              <div className="ak-mi-pane__bar">
                <h2>{t.miCustomerMix}</h2>
              </div>
              <MiCustomerDonut
                newCustomers={data.analytics.newCustomers}
                returningCustomers={data.analytics.returningCustomers}
                labels={{ new: t.miNewCustomers, returning: t.miReturningCustomers }}
              />
            </section>
          </div>
        </div>
      ) : null}

      {tab === 'campaigns' ? (
        <div className="ak-mi-panel">
          <div className="ak-mi-campaign-kpis">
            <div>
              <span>{t.miColBudget}</span>
              <strong>{formatEuro(insights.totals?.spend || 0)}</strong>
            </div>
            <div>
              <span>{t.miColAttrRev}</span>
              <strong>{formatEuro(insights.totals?.revenue || 0)}</strong>
            </div>
            <div>
              <span>{t.miColConversions}</span>
              <strong>{insights.totals?.conversions || 0}</strong>
            </div>
            <div>
              <span>{t.miColRoas}</span>
              <strong>
                {insights.totals?.spend
                  ? `${((insights.totals.revenue || 0) / insights.totals.spend).toFixed(2)}x`
                  : '—'}
              </strong>
            </div>
          </div>

          <div className="ak-mi-campaign-bar">
            <p className="ak-mi__demo-note">{t.miCampaignDemoNote}</p>
            <div className="ak-mi__campaign-actions">
              <select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} aria-label={t.miPlatformFilter}>
                <option value="all">{t.adminAll}</option>
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {platformLabel(p)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="ak-admin-btn"
                onClick={() => {
                  setCampaignForm(emptyCampaignForm())
                  setCampaignOpen(true)
                }}
              >
                {t.miCampaignCreate}
              </button>
            </div>
          </div>

          <div className="ak-mi-campaign-charts">
            <section className="ak-mi-pane">
              <div className="ak-mi-pane__bar">
                <h2>{t.miCampaignCompare}</h2>
              </div>
              <MiCampaignCompare
                rows={campaignRows}
                formatEuro={formatEuro}
                labels={{
                  spend: t.miColBudget,
                  revenue: t.miColAttrRev,
                  empty: t.miNoCampaigns,
                }}
              />
            </section>
            <section className="ak-mi-pane">
              <div className="ak-mi-pane__bar">
                <h2>{t.miPlatformPerf}</h2>
              </div>
              <MiPlatformLines
                platforms={(insights.byPlatform || []).map((p) => ({
                  ...p,
                  platform: platformLabel(p.platform),
                }))}
                formatEuro={formatEuro}
                labels={{ revenue: t.miColAttrRev, conversions: t.miColConversions }}
              />
            </section>
          </div>

          <section className="ak-mi-pane" style={{ marginTop: 14 }}>
            <div className="ak-mi-pane__bar">
              <h2>{t.miCampaignTable}</h2>
            </div>
            <DataTable
              searchable
              searchPlaceholder={t.adminSmartSearch}
              searchKeys={['name', 'platform', 'influencer', 'status']}
              pageSize={6}
              rowKey={(r) => r.id}
              emptyTitle={t.miNoCampaigns}
              columns={[
                { key: 'name', label: t.miColCampaign },
                { key: 'platform', label: t.miColPlatform, render: (r) => platformLabel(r.platform) },
                { key: 'influencer', label: t.miColInfluencer, render: (r) => r.influencer || '—' },
                { key: 'budgetCents', label: t.miColBudget, render: (r) => formatEuro(r.budgetCents / 100) },
                { key: 'conversions', label: t.miColConversions },
                {
                  key: 'conversionRate',
                  label: t.miColCvr,
                  render: (r) => `${(r.conversionRate * 100).toFixed(1)}%`,
                },
                {
                  key: 'attributedRevenueCents',
                  label: t.miColAttrRev,
                  render: (r) => formatEuro(r.attributedRevenueCents / 100),
                },
                {
                  key: 'cac',
                  label: t.miColCac,
                  render: (r) => (r.cac == null ? '—' : formatEuro(r.cac / 100)),
                },
                {
                  key: 'roas',
                  label: t.miColRoas,
                  render: (r) => (r.roas == null ? '—' : `${r.roas.toFixed(2)}x`),
                },
                {
                  key: 'status',
                  label: t.adminColStatus,
                  render: (r) => <Status tone={statusTone(r.status)}>{statusLabel(r.status)}</Status>,
                },
              ]}
              rows={campaignRows}
              getActions={(r) => [
                {
                  label: t.adminEdit,
                  onClick: () => {
                    setCampaignForm({
                      id: r.id,
                      name: r.name,
                      platform: r.platform,
                      influencer: r.influencer,
                      budgetEuro: String(r.budgetCents / 100),
                      discountCode: r.discountCode,
                      utmCampaign: r.utmCampaign,
                      startsOn: r.startsOn || '',
                      endsOn: r.endsOn || '',
                      status: r.status,
                      impressions: String(r.impressions),
                      clicks: String(r.clicks),
                      websiteVisits: String(r.websiteVisits),
                      conversions: String(r.conversions),
                      attributedRevenueEuro: String(r.attributedRevenueCents / 100),
                      notes: r.notes,
                      isDemo: r.isDemo,
                    })
                    setCampaignOpen(true)
                  },
                },
              ]}
            />
          </section>
        </div>
      ) : null}

      <Modal
        open={campaignOpen}
        onClose={() => setCampaignOpen(false)}
        title={campaignForm.id ? t.miCampaignEdit : t.miCampaignCreate}
        size="lg"
        footer={
          <>
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setCampaignOpen(false)}>
              {t.adminCancel}
            </button>
            <button type="button" className="ak-admin-btn" disabled={busy} onClick={submitCampaign}>
              {t.adminSave}
            </button>
          </>
        }
      >
        <div className="ak-mi-form">
          <label>
            <span>{t.miColCampaign}</span>
            <input value={campaignForm.name} onChange={(e) => setCampaignForm((f) => ({ ...f, name: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColPlatform}</span>
            <select value={campaignForm.platform} onChange={(e) => setCampaignForm((f) => ({ ...f, platform: e.target.value }))}>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {platformLabel(p)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t.miColInfluencer}</span>
            <input value={campaignForm.influencer} onChange={(e) => setCampaignForm((f) => ({ ...f, influencer: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColBudget}</span>
            <input type="number" min="0" value={campaignForm.budgetEuro} onChange={(e) => setCampaignForm((f) => ({ ...f, budgetEuro: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColDiscount}</span>
            <input value={campaignForm.discountCode} onChange={(e) => setCampaignForm((f) => ({ ...f, discountCode: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColUtm}</span>
            <input value={campaignForm.utmCampaign} onChange={(e) => setCampaignForm((f) => ({ ...f, utmCampaign: e.target.value }))} />
          </label>
          <label>
            <span>{t.miFrom}</span>
            <input type="date" value={campaignForm.startsOn} onChange={(e) => setCampaignForm((f) => ({ ...f, startsOn: e.target.value }))} />
          </label>
          <label>
            <span>{t.miTo}</span>
            <input type="date" value={campaignForm.endsOn} onChange={(e) => setCampaignForm((f) => ({ ...f, endsOn: e.target.value }))} />
          </label>
          <label>
            <span>{t.adminColStatus}</span>
            <select value={campaignForm.status} onChange={(e) => setCampaignForm((f) => ({ ...f, status: e.target.value }))}>
              {CAMPAIGN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t.miColImpressions}</span>
            <input type="number" min="0" value={campaignForm.impressions} onChange={(e) => setCampaignForm((f) => ({ ...f, impressions: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColClicks}</span>
            <input type="number" min="0" value={campaignForm.clicks} onChange={(e) => setCampaignForm((f) => ({ ...f, clicks: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColVisits}</span>
            <input type="number" min="0" value={campaignForm.websiteVisits} onChange={(e) => setCampaignForm((f) => ({ ...f, websiteVisits: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColConversions}</span>
            <input type="number" min="0" value={campaignForm.conversions} onChange={(e) => setCampaignForm((f) => ({ ...f, conversions: e.target.value }))} />
          </label>
          <label>
            <span>{t.miColAttrRev}</span>
            <input type="number" min="0" step="0.01" value={campaignForm.attributedRevenueEuro} onChange={(e) => setCampaignForm((f) => ({ ...f, attributedRevenueEuro: e.target.value }))} />
          </label>
          <label className="ak-mi-form__wide">
            <span>{t.miColNotes}</span>
            <textarea rows={2} value={campaignForm.notes} onChange={(e) => setCampaignForm((f) => ({ ...f, notes: e.target.value }))} />
          </label>
        </div>
      </Modal>

      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.message}
        error={notice?.error}
        onClose={() => setNotice(null)}
      />
      <span className="ak-sr-only">{formatDate(data.range?.to)}</span>
    </div>
  )
}

export default AdminMarketIntelligencePage
