import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService, COMMERCIAL_STATUS } from '../../services'
import { adminCommercialStatusLabel } from './adminLabels'
import { DataTable, Drawer, Flash, PageHeader, Status, Tabs, statusTone } from './AdminUi'

const STATUS_TAB_IDS = [
  '',
  COMMERCIAL_STATUS.RECEIVED,
  COMMERCIAL_STATUS.REVIEW,
  COMMERCIAL_STATUS.CONFIRMED,
  COMMERCIAL_STATUS.PRODUCTION,
  COMMERCIAL_STATUS.DELIVERED,
  COMMERCIAL_STATUS.REJECTED,
]

function AdminB2BOrdersPage() {
  const { t, tf } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [allOrders, setAllOrders] = useState([])
  const [selected, setSelected] = useState(null)
  const [query, setQuery] = useState(params.get('q') || '')
  const [status, setStatus] = useState('')
  const [unitCents, setUnitCents] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState('review')

  async function load() {
    const list = await AdminService.listB2BOrders({ query, status: '' })
    setAllOrders(list)
    const q = params.get('q')
    if (q) {
      const found = list.find((o) => o.id === q)
      if (found) {
        setSelected(found)
        setUnitCents(String(found.unitCents || ''))
      }
    }
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [query])

  const orders = useMemo(
    () => (status ? allOrders.filter((o) => o.status === status) : allOrders),
    [allOrders, status],
  )

  const statusTabs = useMemo(
    () =>
      STATUS_TAB_IDS.map((id) => ({
        id: id || 'all',
        label: id ? adminCommercialStatusLabel(id) : t.adminAll,
        count: id ? allOrders.filter((o) => o.status === id).length : allOrders.length,
      })),
    [allOrders, t.adminAll],
  )

  async function refreshSelected(id) {
    const order = await AdminService.getB2BOrder(id)
    setSelected(order)
    if (order) setUnitCents(String(order.unitCents || ''))
    load()
  }

  function openOrder(order) {
    setSelected(order)
    setUnitCents(String(order.unitCents || ''))
    setTab('review')
  }

  async function confirm() {
    if (!selected) return
    const result = await AdminService.confirmB2BOrder(selected.id, {
      finalUnitCents: Number(unitCents) || selected.unitCents,
      agreedDeliveryDate: selected.preferredDeliveryDate || null,
    })
    setMessage(result.ok ? t.adminOrderConfirmed : result.reason)
    if (result.ok) refreshSelected(selected.id)
  }

  async function reject() {
    if (!selected) return
    const result = await AdminService.rejectB2BOrder(selected.id, note || 'Abgelehnt')
    setMessage(result.ok ? t.adminRejected : result.reason)
    if (result.ok) refreshSelected(selected.id)
  }

  async function modify() {
    if (!selected) return
    const result = await AdminService.requestB2BModification(selected.id, note)
    setMessage(result.ok ? t.adminChangeRequested : result.reason)
    if (result.ok) refreshSelected(selected.id)
  }

  async function adjustPrice() {
    if (!selected) return
    const result = await AdminService.adjustB2BPricing(selected.id, Number(unitCents))
    setMessage(result.ok ? t.adminPriceAdjusted : result.reason)
    if (result.ok) refreshSelected(selected.id)
  }

  async function sendOffer() {
    if (!selected) return
    const result = await AdminService.sendB2BOffer(selected.id)
    setMessage(result.ok ? t.adminOfferSent : result.reason)
    if (result.ok) refreshSelected(selected.id)
  }

  const columns = [
    {
      key: 'id',
      label: t.adminColOrder,
      sortable: true,
      render: (order) => <span className="ak-admin-linkish">{order.id}</span>,
    },
    {
      key: 'companyName',
      label: t.adminColCompany,
      sortable: true,
      render: (order) => (
        <>
          {order.companyName}
          <span className="ak-admin-table__meta">{order.contactName}</span>
        </>
      ),
    },
    {
      key: 'liters',
      label: t.adminColQty,
      sortable: true,
      render: (order) => `${order.liters} L`,
    },
    { key: 'totalLabel', label: t.adminColEstimate, sortable: true },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      sortValue: (order) => adminCommercialStatusLabel(order.status),
      render: (order) => (
        <Status tone={statusTone(order.status)}>{adminCommercialStatusLabel(order.status)}</Status>
      ),
    },
  ]

  return (
    <div>
      <PageHeader title={t.adminB2BTitle} description={t.adminB2BLead} />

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
          placeholder={t.adminSearchOrderCompany}
        />
      </div>

      <Flash>{message}</Flash>

      <DataTable
        columns={columns}
        rows={orders}
        rowKey={(o) => o.id}
        selectedKey={selected?.id}
        onRowClick={openOrder}
        pageSize={8}
        emptyTitle={t.adminEmptyB2B}
        emptyDescription={t.adminEmptyB2BHint}
        getActions={(order) => [
          { label: t.adminReviewAction, onClick: () => openOrder(order) },
          {
            label: t.adminSendOffer,
            onClick: async () => {
              openOrder(order)
              const result = await AdminService.sendB2BOffer(order.id)
              setMessage(result.ok ? t.adminOfferSent : result.reason)
              if (result.ok) refreshSelected(order.id)
            },
          },
        ]}
      />

      <Drawer
        open={Boolean(selected)}
        title={selected?.id || t.adminB2BTitle}
        subtitle={selected ? `${selected.companyName} · ${selected.liters} L` : ''}
        onClose={() => setSelected(null)}
        wide
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={confirm}>
                {t.adminConfirm}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={sendOffer}>
                {t.adminSendOffer}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--danger" onClick={reject}>
                {t.adminReject}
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
                { id: 'review', label: t.adminTabReview },
                { id: 'pricing', label: t.adminTabPricing },
                { id: 'fulfill', label: t.adminTabFulfill },
              ]}
            />

            {tab === 'review' ? (
              <>
                <dl className="ak-admin-dl">
                  <dt>{t.adminContact}</dt>
                  <dd>
                    {selected.contactName}
                    <br />
                    {selected.businessEmail}
                  </dd>
                  <dt>{t.adminVat}</dt>
                  <dd>{selected.vatId || '—'}</dd>
                  <dt>{t.adminVariety}</dt>
                  <dd>
                    {selected.variety} · {selected.packagingId}
                  </dd>
                  <dt>{t.adminDate}</dt>
                  <dd>{selected.preferredDeliveryDate || '—'}</dd>
                  <dt>{t.adminColStatus}</dt>
                  <dd>
                    <Status tone={statusTone(selected.status)}>{adminCommercialStatusLabel(selected.status)}</Status>
                  </dd>
                </dl>
                <p className="ak-admin-note">
                  {tf('adminMetaOffer', {
                    offer: selected.offerStatus || '—',
                    confirmed: selected.confirmedByAdmin ? t.adminYes : t.adminNo,
                    estimate: selected.estimateOnly ? t.adminYes : t.adminNo,
                  })}
                </p>
                <div className="ak-admin-field" style={{ marginTop: 14 }}>
                  <label>{t.adminNoteReject}</label>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <div className="ak-admin-actions" style={{ marginTop: 10 }}>
                  <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={modify}>
                    {t.adminRequestChange}
                  </button>
                </div>
              </>
            ) : null}

            {tab === 'pricing' ? (
              <div className="ak-admin-form">
                <div className="ak-admin-field">
                  <label>{t.adminPricePerLiter}</label>
                  <input value={unitCents} onChange={(e) => setUnitCents(e.target.value)} type="number" min="1" />
                </div>
                <p className="ak-admin-note">{tf('adminCurrentEstimate', { label: selected.totalLabel })}</p>
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={adjustPrice}>
                  {t.adminAdjustPrice}
                </button>
              </div>
            ) : null}

            {tab === 'fulfill' ? (
              <div className="ak-admin-actions ak-admin-actions--stack">
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost"
                  onClick={() => AdminService.advanceB2BOrder(selected.id).then(() => refreshSelected(selected.id))}
                >
                  {t.adminAdvanceDelivery}
                </button>
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost"
                  onClick={async () => {
                    const result = await AdminService.issueB2BInvoice(selected.id)
                    setMessage(result.ok ? tf('adminInvoiceCreated', { id: result.invoice.id }) : result.reason)
                  }}
                >
                  {t.adminIssueInvoice}
                </button>
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost"
                  onClick={async () => {
                    const result = await AdminService.createContractFromOrder(selected.id)
                    setMessage(result.ok ? tf('adminContractCreated', { id: result.contract.id }) : result.reason)
                  }}
                >
                  {t.adminCreateContract}
                </button>
                <Link to={`/unternehmen/verfolgen/${selected.id}`} className="ak-admin-btn ak-admin-btn--ghost">
                  {t.adminCustomerViewShort}
                </Link>
              </div>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </div>
  )
}

export default AdminB2BOrdersPage