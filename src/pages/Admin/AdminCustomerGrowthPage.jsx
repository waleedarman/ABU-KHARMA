import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AbandonedCartService, ReferralService } from '../../services'
import { useAdminI18n } from './useAdminI18n'
import { useAdminPageLoad } from './useAdminPageLoad'
import {
  DataTable,
  EmptyState,
  Metrics,
  PageHeader,
  PageSkeleton,
  Status,
  Tabs,
  statusTone,
} from './AdminUi'
import { MiSimpleBars } from './mi/MiCharts'

function AdminCustomerGrowthPage() {
  const { t, tf, formatEuro, formatDate } = useAdminI18n()
  const [tab, setTab] = useState('referral')
  const [range, setRange] = useState('30')
  const [refStats, setRefStats] = useState(null)
  const [cartStats, setCartStats] = useState(null)
  const [settings, setSettings] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const ready = useAdminPageLoad(async () => {
    const days = Number(range) || 30
    const to = '2026-12-18'
    const fromDate = new Date(`${to}T12:00:00`)
    fromDate.setDate(fromDate.getDate() - (days - 1))
    const from = fromDate.toISOString().slice(0, 10)
    const [settingsNext, referral, carts] = await Promise.all([
      ReferralService.getSettings(),
      ReferralService.adminStats({ from, to }),
      AbandonedCartService.adminStats({ from, to }),
    ])
    setSettings(settingsNext)
    setRefStats(referral)
    setCartStats(carts)
  }, [range, reloadKey])

  const form = useMemo(() => {
    if (!settings) return null
    return {
      referral_enabled: settings.referralEnabled,
      points_per_referral: settings.pointsPerReferral,
      reward_coupon_points: settings.rewardCoupon10Points || settings.rewardCouponPoints,
      reward_coupon_10_points: settings.rewardCoupon10Points || settings.rewardCouponPoints,
      reward_coupon_20_points: settings.rewardCoupon20Points,
      reward_coupon_50_points: settings.rewardCoupon50Points,
      reward_coupon_percent: settings.rewardCouponPercent,
      reward_free_product_points: settings.rewardFreeProductPoints,
      cart_abandon_minutes: settings.cartAbandonMinutes,
      cart_recovery_enabled: settings.cartRecoveryEnabled,
      recovery_coupon_enabled: settings.recoveryCouponEnabled,
      recovery_coupon_percent: settings.recoveryCouponPercent,
    }
  }, [settings])

  const [draft, setDraft] = useState(null)
  const activeDraft = draft || form

  async function saveSettings() {
    if (!activeDraft) return
    setBusy(true)
    const result = await ReferralService.adminUpdateSettings(activeDraft)
    setBusy(false)
    if (!result.ok) {
      setNotice(result.reason || t.miCampaignSaveFail)
      return
    }
    setSettings(result.settings)
    setDraft(null)
    setNotice(t.adminNoticeSaved)
    setReloadKey((n) => n + 1)
  }

  if (!ready || !refStats || !cartStats || !activeDraft) {
    return <PageSkeleton variant="dashboard" />
  }

  return (
    <div className="ak-mi">
      <PageHeader
        title={t.cgTitle}
        description={t.cgLead}
        actions={
          <div className="ak-mi__toolbar">
            <Link className="ak-admin-btn ak-admin-btn--ghost" to="/admin/market-intelligence">
              {t.cgOpenMi}
            </Link>
            <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t.miRange}>
              <option value="7">{t.adminRange7}</option>
              <option value="30">{t.adminRange30}</option>
              <option value="90">{t.adminRange90}</option>
            </select>
          </div>
        }
      />

      {notice ? <p className="ak-mi__demo-note">{notice}</p> : null}
      <p className="ak-mi__demo-note">{t.cgDemoNote}</p>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'referral', label: t.cgTabReferral },
          { id: 'carts', label: t.cgTabCarts },
        ]}
      />

      {tab === 'referral' ? (
        <div className="ak-mi__panel">
          <Metrics
            items={[
              { label: t.cgInvites, value: refStats.totals.invites },
              { label: t.cgSignups, value: refStats.totals.signups },
              { label: t.cgSuccess, value: refStats.totals.success },
              { label: t.cgRefRevenue, value: formatEuro(refStats.totals.revenue) },
              { label: t.cgPointsIssued, value: refStats.totals.pointsIssued },
              { label: t.cgPointsRedeemed, value: refStats.totals.pointsRedeemed },
            ]}
          />

          <div className="ak-admin-dash-row">
            <section className="ak-admin-surface">
              <div className="ak-admin-surface__head">
                <h2>{t.cgLeaders}</h2>
              </div>
              <div className="ak-admin-surface__body">
                {(refStats.leaders || []).length ? (
                  <MiSimpleBars
                    items={refStats.leaders.slice(0, 8).map((a) => ({
                      id: a.userId,
                      label: a.code,
                      value: a.successfulCount,
                    }))}
                  />
                ) : (
                  <EmptyState title={t.cgNoLeaders} />
                )}
              </div>
            </section>
            <section className="ak-admin-surface">
              <div className="ak-admin-surface__head">
                <h2>{t.cgSettings}</h2>
              </div>
              <div className="ak-admin-surface__body">
                <div className="ak-mi-form">
                  <label>
                    <span>{t.cgEnabled}</span>
                    <select
                      value={activeDraft.referral_enabled ? '1' : '0'}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, referral_enabled: e.target.value === '1' })
                      }
                    >
                      <option value="1">{t.cgOn}</option>
                      <option value="0">{t.cgOff}</option>
                    </select>
                  </label>
                  <label>
                    <span>{t.cgPointsPer}</span>
                    <input
                      type="number"
                      value={activeDraft.points_per_referral}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, points_per_referral: Number(e.target.value) || 0 })
                      }
                    />
                  </label>
                  <label>
                    <span>{t.cgCoupon10Pts || '10% coupon points'}</span>
                    <input
                      type="number"
                      value={activeDraft.reward_coupon_10_points}
                      onChange={(e) =>
                        setDraft({
                          ...activeDraft,
                          reward_coupon_10_points: Number(e.target.value) || 0,
                          reward_coupon_points: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>{t.cgCoupon20Pts || '20% coupon points'}</span>
                    <input
                      type="number"
                      value={activeDraft.reward_coupon_20_points}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, reward_coupon_20_points: Number(e.target.value) || 0 })
                      }
                    />
                  </label>
                  <label>
                    <span>{t.cgCoupon50Pts || '50% coupon points'}</span>
                    <input
                      type="number"
                      value={activeDraft.reward_coupon_50_points}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, reward_coupon_50_points: Number(e.target.value) || 0 })
                      }
                    />
                  </label>
                  <label>
                    <span>{t.cgFreePts}</span>
                    <input
                      type="number"
                      value={activeDraft.reward_free_product_points}
                      onChange={(e) =>
                        setDraft({
                          ...activeDraft,
                          reward_free_product_points: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </label>
                </div>
                <button type="button" className="ak-admin-btn" style={{ marginTop: 12 }} disabled={busy} onClick={saveSettings}>
                  {t.adminSave || 'حفظ'}
                </button>
              </div>
            </section>
          </div>

          <section className="ak-admin-surface" style={{ marginTop: 16 }}>
            <div className="ak-admin-surface__head">
              <h2>{t.cgCoupons}</h2>
              <span className="ak-admin-list__meta">
                {tf('cgCouponsUsed', { n: refStats.totals.couponsUsed })}
              </span>
            </div>
            <div className="ak-admin-surface__body">
              <DataTable
                searchable
                searchKeys={['code', 'status', 'kind']}
                rowKey={(r) => r.id}
                pageSize={8}
                emptyTitle={t.cgNoCoupons}
                columns={[
                  { key: 'code', label: t.miColDiscount },
                  { key: 'kind', label: t.miColPlatform },
                  {
                    key: 'status',
                    label: t.adminColStatus,
                    render: (r) => <Status tone={statusTone(r.status)}>{r.status}</Status>,
                  },
                  {
                    key: 'created_at',
                    label: t.adminColDate || 'Date',
                    render: (r) => formatDate(r.created_at),
                  },
                ]}
                rows={refStats.coupons || []}
              />
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'carts' ? (
        <div className="ak-mi__panel">
          <Metrics
            items={[
              { label: t.cgAbandoned, value: cartStats.totals.abandoned },
              { label: t.cgAbandonedValue, value: formatEuro(cartStats.totals.abandonedValue) },
              { label: t.cgRecovered, value: cartStats.totals.recovered },
              { label: t.cgRecoveredRevenue, value: formatEuro(cartStats.totals.recoveredRevenue) },
              {
                label: t.cgRecoveryRate,
                value: `${Math.round((cartStats.recoveryRate || 0) * 100)}%`,
              },
            ]}
          />

          <div className="ak-admin-dash-row">
            <section className="ak-admin-surface">
              <div className="ak-admin-surface__head">
                <h2>{t.cgTopAbandonedProducts}</h2>
              </div>
              <div className="ak-admin-surface__body">
                {(cartStats.topProducts || []).length ? (
                  <MiSimpleBars
                    items={cartStats.topProducts.map((p) => ({
                      id: `${p.productId}-${p.sizeId}`,
                      label: `${p.productId} · ${p.sizeId}`,
                      value: p.qty,
                    }))}
                  />
                ) : (
                  <EmptyState title={t.cgNoCartProducts} />
                )}
              </div>
            </section>
            <section className="ak-admin-surface">
              <div className="ak-admin-surface__head">
                <h2>{t.cgCartSettings}</h2>
              </div>
              <div className="ak-admin-surface__body">
                <div className="ak-mi-form">
                  <label>
                    <span>{t.cgCartEnabled}</span>
                    <select
                      value={activeDraft.cart_recovery_enabled ? '1' : '0'}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, cart_recovery_enabled: e.target.value === '1' })
                      }
                    >
                      <option value="1">{t.cgOn}</option>
                      <option value="0">{t.cgOff}</option>
                    </select>
                  </label>
                  <label>
                    <span>{t.cgAbandonMinutes}</span>
                    <input
                      type="number"
                      value={activeDraft.cart_abandon_minutes}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, cart_abandon_minutes: Number(e.target.value) || 1 })
                      }
                    />
                  </label>
                  <label>
                    <span>{t.cgRecoveryCoupon}</span>
                    <select
                      value={activeDraft.recovery_coupon_enabled ? '1' : '0'}
                      onChange={(e) =>
                        setDraft({ ...activeDraft, recovery_coupon_enabled: e.target.value === '1' })
                      }
                    >
                      <option value="1">{t.cgOn}</option>
                      <option value="0">{t.cgOff}</option>
                    </select>
                  </label>
                  <label>
                    <span>{t.cgRecoveryPct}</span>
                    <input
                      type="number"
                      value={activeDraft.recovery_coupon_percent}
                      onChange={(e) =>
                        setDraft({
                          ...activeDraft,
                          recovery_coupon_percent: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </label>
                </div>
                <button type="button" className="ak-admin-btn" style={{ marginTop: 12 }} disabled={busy} onClick={saveSettings}>
                  {t.adminSave || 'حفظ'}
                </button>
              </div>
            </section>
          </div>

          <section className="ak-admin-surface" style={{ marginTop: 16 }}>
            <div className="ak-admin-surface__head">
              <h2>{t.cgCartTable}</h2>
            </div>
            <div className="ak-admin-surface__body">
              <DataTable
                searchable
                searchKeys={['id', 'status']}
                rowKey={(r) => r.id}
                pageSize={8}
                emptyTitle={t.cgNoCarts}
                columns={[
                  { key: 'id', label: 'ID' },
                  {
                    key: 'status',
                    label: t.adminColStatus,
                    render: (r) => <Status tone={statusTone(r.status)}>{r.status}</Status>,
                  },
                  {
                    key: 'subtotalCents',
                    label: t.adminMetricRevenue,
                    render: (r) => formatEuro(r.subtotalCents / 100),
                  },
                  {
                    key: 'lastActivityAt',
                    label: t.cgLastActivity,
                    render: (r) => formatDate(r.lastActivityAt),
                  },
                  {
                    key: 'isDemo',
                    label: t.miDemoBadge,
                    render: (r) => (r.isDemo ? 'Demo' : 'Live'),
                  },
                ]}
                rows={cartStats.carts || []}
              />
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}

export default AdminCustomerGrowthPage
