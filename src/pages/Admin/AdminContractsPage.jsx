import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, Drawer, EmptyState, Flash, PageHeader, Status, statusTone } from './AdminUi'

function AdminContractsPage() {
  const { t, tf } = useAdminI18n()
  const [contracts, setContracts] = useState([])
  const [orders, setOrders] = useState([])
  const [orderId, setOrderId] = useState('')
  const [message, setMessage] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [selected, setSelected] = useState(null)

  async function load() {
    setContracts(await AdminService.listContracts())
    const list = await AdminService.listB2BOrders({})
    setOrders(list.filter((o) => o.confirmedByAdmin))
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [])

  async function create() {
    if (!orderId) return
    const result = await AdminService.createContractFromOrder(orderId)
    setMessage(result.ok ? tf('adminContractCreated', { id: result.contract.id }) : result.reason || t.adminError)
    if (result.ok) {
      setCreateOpen(false)
      setOrderId('')
      setSelected(result.contract)
    }
    load()
  }

  async function setStatus(id, status) {
    const result = await AdminService.setContractStatus(id, status)
    setMessage(result.ok ? tf('adminStatusTo', { status }) : t.adminError)
    load()
    if (selected?.id === id) {
      const list = await AdminService.listContracts()
      setSelected(list.find((c) => c.id === id) || null)
    }
  }

  function download(contract) {
    const blob = new Blob(
      [
        `Abu Kharma Demo-Liefervertrag\n${contract.id}\nFirma: ${contract.companyName}\nMenge: ${contract.liters} L\nWert: ${contract.totalLabel}\nStatus: ${contract.status}\n${contract.terms}\n`,
      ],
      { type: 'text/plain' },
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${contract.id}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader
        title={t.adminContractsTitle}
        description={t.adminContractsLead}
        actions={
          <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={() => setCreateOpen(true)}>
            {t.adminCreateContractBtn}
          </button>
        }
      />
      <Flash>{message}</Flash>

      <DataTable
        columns={[
          {
            key: 'id',
            label: t.adminColContract,
            sortable: true,
            render: (c) => <span className="ak-admin-linkish">{c.id}</span>,
          },
          { key: 'companyName', label: t.adminColCompany, sortable: true },
          {
            key: 'liters',
            label: t.adminColQtyValue,
            sortable: true,
            render: (c) => (
              <>
                {c.liters} L · {c.totalLabel}
              </>
            ),
          },
          {
            key: 'status',
            label: t.adminColStatus,
            sortable: true,
            render: (c) => <Status tone={statusTone(c.status)}>{c.status}</Status>,
          },
        ]}
        rows={contracts}
        searchable
        searchKeys={['id', 'companyName', 'status']}
        searchPlaceholder={t.search}
        rowKey={(c) => c.id}
        selectedKey={selected?.id}
        onRowClick={setSelected}
        pageSize={8}
        emptyTitle={t.adminEmptyContracts}
        emptyDescription={t.adminEmptyContractsHint}
        getActions={(c) => [
          { label: t.adminOpen, onClick: () => setSelected(c) },
          { label: t.adminMarkSent, onClick: () => setStatus(c.id, 'gesendet') },
          { label: t.adminAccepted, onClick: () => setStatus(c.id, 'akzeptiert') },
          { label: t.adminDownload, onClick: () => download(c) },
        ]}
      />

      <Drawer
        open={Boolean(selected)}
        title={selected?.id || t.adminColContract}
        subtitle={selected?.companyName}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setStatus(selected.id, 'gesendet')}>
                {t.adminMarkSent}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--primary"
                onClick={() => setStatus(selected.id, 'akzeptiert')}
              >
                {t.adminAccepted}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => download(selected)}>
                {t.adminDownload}
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <dl className="ak-admin-dl">
            <dt>{t.adminColStatus}</dt>
            <dd>
              <Status tone={statusTone(selected.status)}>{selected.status}</Status>
            </dd>
            <dt>{t.adminColQty}</dt>
            <dd>{selected.liters} L</dd>
            <dt>{t.adminColValue}</dt>
            <dd>{selected.totalLabel}</dd>
            <dt>{t.adminTerms}</dt>
            <dd>{selected.terms || '—'}</dd>
          </dl>
        ) : null}
      </Drawer>

      <Drawer
        open={createOpen}
        title={t.adminCreateContractTitle}
        subtitle={t.adminCreateContractHint}
        onClose={() => setCreateOpen(false)}
        footer={
          <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={create} disabled={!orderId}>
            {t.adminCreate}
          </button>
        }
      >
        <div className="ak-admin-field">
          <label>{t.adminConfirmedOrder}</label>
          <select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
            <option value="">{t.adminChooseOrder}</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.id} · {o.companyName}
              </option>
            ))}
          </select>
        </div>
        {!orders.length ? (
          <EmptyState title={t.adminNoSource} description={t.adminNoSourceHint} />
        ) : null}
      </Drawer>
    </div>
  )
}

export default AdminContractsPage