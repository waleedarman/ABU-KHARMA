import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, EmptyState, Flash, PageHeader, Tabs } from './AdminUi'

function AdminLoyaltyPage() {
  const { t } = useAdminI18n()
  const [data, setData] = useState(null)
  const [form, setForm] = useState({})
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState('members')

  async function load() {
    const next = await AdminService.getLoyaltyAdmin()
    setData(next)
    setForm({ ...next.config })
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [])

  async function save() {
    await AdminService.updateLoyaltyConfig({
      freeBottleMilestone: Number(form.freeBottleMilestone) || 8,
      discountMilestone: Number(form.discountMilestone) || 5,
      discountRewardPercent: Number(form.discountRewardPercent) || 10,
      minQualifyingValue: Number(form.minQualifyingValue) || 7.9,
      freeBottleSizeId: form.freeBottleSizeId || '250',
    })
    setMessage(t.adminLoyaltySaved)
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
        title={t.adminLoyaltyTitle}
        description={t.adminLoyaltyLead}
        actions={
          tab === 'rules' ? (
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
          { id: 'members', label: t.adminMembers, count: data.customers.length },
          { id: 'rules', label: t.adminRules },
        ]}
      />
      <Flash>{message}</Flash>

      {tab === 'members' ? (
        <DataTable
          columns={[
            { key: 'email', label: t.adminColCustomer, sortable: true },
            {
              key: 'stamps',
              label: t.adminColStamps,
              sortable: true,
              sortValue: (c) => c.loyalty?.stamps || 0,
              render: (c) => c.loyalty?.stamps || 0,
            },
            {
              key: 'rewards',
              label: t.adminColRewards,
              render: (c) =>
                [
                  c.loyalty?.rewards?.discountUnlocked ? t.adminRewardDiscount : null,
                  c.loyalty?.rewards?.freeBottleAvailable ? t.adminRewardBottle : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—',
            },
          ]}
          rows={data.customers}
          searchable
          searchKeys={['email']}
          searchPlaceholder={t.search}
          rowKey={(c) => c.email}
          pageSize={10}
          emptyTitle={t.adminEmptyLoyalty}
          emptyDescription={t.adminEmptyLoyaltyHint}
        />
      ) : (
        <section className="ak-admin-surface" style={{ maxWidth: 480 }}>
          <div className="ak-admin-surface__body">
            <div className="ak-admin-form">
              <div className="ak-admin-field">
                <label>{t.adminFreeBottleMilestone}</label>
                <input
                  type="number"
                  value={form.freeBottleMilestone}
                  onChange={(e) => setForm({ ...form, freeBottleMilestone: e.target.value })}
                />
              </div>
              <div className="ak-admin-field">
                <label>{t.adminDiscountMilestone}</label>
                <input
                  type="number"
                  value={form.discountMilestone}
                  onChange={(e) => setForm({ ...form, discountMilestone: e.target.value })}
                />
              </div>
              <div className="ak-admin-field">
                <label>{t.adminDiscountPercent}</label>
                <input
                  type="number"
                  value={form.discountRewardPercent}
                  onChange={(e) => setForm({ ...form, discountRewardPercent: e.target.value })}
                />
              </div>
              <div className="ak-admin-field">
                <label>{t.adminMinOrder}</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.minQualifyingValue}
                  onChange={(e) => setForm({ ...form, minQualifyingValue: e.target.value })}
                />
              </div>
              <div className="ak-admin-field">
                <label>{t.adminFreeBottleSize}</label>
                <select
                  value={form.freeBottleSizeId}
                  onChange={(e) => setForm({ ...form, freeBottleSizeId: e.target.value })}
                >
                  <option value="100">100</option>
                  <option value="250">250</option>
                  <option value="500">500</option>
                </select>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

export default AdminLoyaltyPage