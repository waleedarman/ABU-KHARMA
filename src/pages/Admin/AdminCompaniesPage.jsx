import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, Drawer, EmptyState, Flash, PageHeader, Status, Tabs, statusTone } from './AdminUi'

function AdminCompaniesPage() {
  const { t, formatDateTime } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [query, setQuery] = useState(params.get('q') || '')
  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState('profile')

  async function load() {
    const list = await AdminService.listCompanies({ query })
    setRows(list)
    if (selected) {
      setSelected(list.find((r) => r.businessKey === selected.businessKey) || null)
    }
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [query])

  async function saveNote() {
    if (!selected || !note.trim()) return
    await AdminService.addCompanyNote(selected.businessKey, note.trim())
    setNote('')
    setMessage(t.adminNoteSaved)
    const list = await AdminService.listCompanies({ query })
    setRows(list)
    setSelected(list.find((r) => r.businessKey === selected.businessKey) || null)
  }

  function openCompany(row) {
    setSelected(row)
    setTab('profile')
    setNote('')
  }

  return (
    <div>
      <PageHeader title={t.adminCompaniesTitle} description={t.adminCompaniesLead} />

      <div className="ak-admin__toolbar">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setParams(e.target.value ? { q: e.target.value } : {})
          }}
          placeholder={t.adminSearchCompanyEmail}
        />
      </div>
      <Flash>{message}</Flash>

      <DataTable
        columns={[
          {
            key: 'companyName',
            label: t.adminColCompany,
            sortable: true,
            render: (row) => (
              <>
                <span className="ak-admin-linkish">{row.companyName || row.email}</span>
                <span className="ak-admin-table__meta">{row.email}</span>
              </>
            ),
          },
          { key: 'businessType', label: t.adminColIndustry, sortable: true, render: (row) => row.businessType || '—' },
          { key: 'orders', label: t.adminNavOrders, sortable: true },
          {
            key: 'status',
            label: t.adminColStatus,
            sortable: true,
            render: (row) => <Status tone={statusTone(row.status)}>{row.status}</Status>,
          },
        ]}
        rows={rows}
        rowKey={(row) => row.businessKey || row.email}
        selectedKey={selected?.businessKey || selected?.email}
        onRowClick={openCompany}
        pageSize={10}
        emptyTitle={t.adminEmptyCompanies}
        emptyDescription={t.adminEmptyCompaniesHint}
        getActions={(row) => [
          { label: t.adminOpen, onClick: () => openCompany(row) },
          {
            label: t.adminApprove,
            onClick: () => AdminService.setCompanyStatus(row.businessKey, 'aktiv').then(load),
          },
          {
            label: t.adminBlock,
            danger: true,
            onClick: () => AdminService.setCompanyStatus(row.businessKey, 'gesperrt').then(load),
          },
        ]}
      />

      <Drawer
        open={Boolean(selected)}
        title={selected?.companyName || selected?.email || t.adminColCompany}
        subtitle={selected?.contactName}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--ghost"
                onClick={() => AdminService.setCompanyStatus(selected.businessKey, 'aktiv').then(load)}
              >
                {t.adminApprove}
              </button>
              <button
                type="button"
                className="ak-admin-btn ak-admin-btn--danger"
                onClick={() => AdminService.setCompanyStatus(selected.businessKey, 'gesperrt').then(load)}
              >
                {t.adminBlock}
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
                { id: 'profile', label: t.adminProfile },
                { id: 'notes', label: t.adminNotes, count: (selected.notes || []).length },
              ]}
            />
            {tab === 'profile' ? (
              <dl className="ak-admin-dl">
                <dt>{t.adminEmail}</dt>
                <dd>{selected.email}</dd>
                <dt>{t.adminAddress}</dt>
                <dd>
                  {selected.address}
                  <br />
                  {selected.postalCode} {selected.city}
                </dd>
                <dt>{t.adminVat}</dt>
                <dd>{selected.vatId || '—'}</dd>
                <dt>{t.adminNavOrders}</dt>
                <dd>
                  {selected.orders}{' '}
                  <Link
                    to={`/admin/b2b-bestellungen?q=${encodeURIComponent(selected.companyName || '')}`}
                    className="ak-admin-linkish"
                  >
                    {t.adminOpenInB2B}
                  </Link>
                </dd>
              </dl>
            ) : (
              <div className="ak-admin-form">
                <div className="ak-admin-field">
                  <label>{t.adminInternalNote}</label>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={saveNote}>
                  {t.adminSaveNote}
                </button>
                <ul className="ak-admin-list">
                  {(selected.notes || []).map((n) => (
                    <li key={n.id}>
                      <span>{n.text}</span>
                      <span className="ak-admin-list__meta">{formatDateTime(n.at)}</span>
                    </li>
                  ))}
                </ul>
                {!(selected.notes || []).length ? (
                  <EmptyState title={t.adminNoNotes} description={t.adminNoNotesHint} />
                ) : null}
              </div>
            )}
          </>
        ) : null}
      </Drawer>
    </div>
  )
}

export default AdminCompaniesPage