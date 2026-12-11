import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, EmptyState, Flash, Metrics, PageHeader, Tabs } from './AdminUi'

function AdminGamePage() {
  const { t, tf } = useAdminI18n()
  const [data, setData] = useState(null)
  const [form, setForm] = useState({})
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState('overview')

  async function load() {
    const next = await AdminService.getGameAdmin()
    setData(next)
    setForm({
      enabled: next.config.enabled !== false,
      maxDiscountPercent: next.config.maxDiscountPercent,
      oneAttemptPerAccount: next.config.oneAttemptPerAccount !== false,
      firstPurchaseOnly: next.config.firstPurchaseOnly !== false,
      tiersText: (next.config.discountTiers || [])
        .map((tier) => `${tier.minScore}:${tier.percent}`)
        .join(', '),
    })
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [])

  async function save() {
    const discountTiers = String(form.tiersText || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [minScore, percent] = part.split(':').map((v) => Number(v))
        return { minScore: minScore || 0, percent: percent || 0 }
      })
    await AdminService.updateGameConfig({
      enabled: Boolean(form.enabled),
      maxDiscountPercent: Number(form.maxDiscountPercent) || 15,
      oneAttemptPerAccount: Boolean(form.oneAttemptPerAccount),
      firstPurchaseOnly: Boolean(form.firstPurchaseOnly),
      discountTiers: discountTiers.length
        ? discountTiers
        : [
            { minScore: 0, percent: 0 },
            { minScore: 30, percent: 5 },
            { minScore: 60, percent: 10 },
            { minScore: 90, percent: 15 },
          ],
    })
    setMessage(t.adminGameSaved)
    load()
  }

  if (!data) {
    return (
      <div className="ak-admin-surface">
        <EmptyState title={t.loading} description="" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t.adminGameTitle}
        description={t.adminGameLead}
        actions={
          tab === 'settings' ? (
            <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={save}>
              {t.save}
            </button>
          ) : null
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: t.adminOverview },
          { id: 'players', label: t.adminPlayers, count: data.participations.length },
          { id: 'settings', label: t.adminGameSettings },
        ]}
      />
      <Flash>{message}</Flash>

      {tab === 'overview' ? (
        <Metrics
          items={[
            { label: t.adminAttempts, value: data.stats.attempts, hint: t.adminAttemptsHint },
            { label: t.adminRedeemed, value: data.stats.redeemed, hint: t.adminRedeemedHint },
            {
              label: t.adminConversion,
              value: `${Math.round(data.stats.conversion * 100)}%`,
              hint: t.adminConversionHint,
            },
            {
              label: t.adminAvgDiscount,
              value: `${data.stats.avgDiscount.toFixed(1)}%`,
              hint: t.adminAvgHint,
            },
          ]}
        />
      ) : null}

      {tab === 'players' ? (
        <DataTable
          columns={[
            { key: 'customerKey', label: t.adminColAccount, sortable: true },
            { key: 'score', label: t.adminColScore, sortable: true },
            {
              key: 'discountPercent',
              label: t.adminColDiscount,
              sortable: true,
              render: (p) => `${p.discountPercent}%`,
            },
            {
              key: 'appliedToOrderId',
              label: t.adminRedeemed,
              sortable: true,
              render: (p) => p.appliedToOrderId || '—',
            },
          ]}
          rows={data.participations}
          searchable
          searchKeys={['customerKey', 'appliedToOrderId']}
          searchPlaceholder={t.adminColAccount}
          rowKey={(p) => p.customerKey}
          pageSize={10}
          emptyTitle={t.adminEmptyGame}
          emptyDescription={t.adminEmptyGameHint}
        />
      ) : null}

      {tab === 'settings' ? (
        <section className="ak-admin-surface" style={{ maxWidth: 480 }}>
          <div className="ak-admin-surface__body">
            <div className="ak-admin-form">
              <label className="ak-admin-check">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                {t.adminGameEnabled}
              </label>
              <label className="ak-admin-check">
                <input
                  type="checkbox"
                  checked={form.oneAttemptPerAccount}
                  onChange={(e) => setForm({ ...form, oneAttemptPerAccount: e.target.checked })}
                />
                {t.adminOneAttempt}
              </label>
              <label className="ak-admin-check">
                <input
                  type="checkbox"
                  checked={form.firstPurchaseOnly}
                  onChange={(e) => setForm({ ...form, firstPurchaseOnly: e.target.checked })}
                />
                {t.adminFirstPurchaseOnly}
              </label>
              <div className="ak-admin-field">
                <label>{t.adminMaxDiscount}</label>
                <input
                  type="number"
                  value={form.maxDiscountPercent}
                  onChange={(e) => setForm({ ...form, maxDiscountPercent: e.target.value })}
                />
              </div>
              <div className="ak-admin-field">
                <label>{t.adminTiers}</label>
                <input value={form.tiersText} onChange={(e) => setForm({ ...form, tiersText: e.target.value })} />
              </div>
              <p className="ak-admin-note">{t.adminTiersExample}</p>
            </div>
          </div>
        </section>
      ) : null}

      {tab === 'overview' ? (
        <p className="ak-admin-note">
          {tf('adminGameStatusLine', {
            status: form.enabled ? t.adminActive : t.adminPaused,
            max: form.maxDiscountPercent,
            n: data.participations.length,
          })}
        </p>
      ) : null}
    </div>
  )
}

export default AdminGamePage
