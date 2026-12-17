import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { subscribeLoad } from '../../lib/async'
import { DataTable, EmptyState, Modal, NoticeModal, PageSkeleton, Status, statusTone } from './AdminUi'

function companyName(row) {
  return row.companyName || row.email || '—'
}

function companyInitials(row) {
  const name = companyName(row)
  const parts = String(name)
    .replace(/@.*$/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function statusLabel(t, status) {
  const raw = String(status || '').toLowerCase()
  if (/aktiv|active|approved|نشط|مفعّل/.test(raw)) return t.adminActive
  return status || t.adminActive
}

function addressLine(row) {
  const line = [row.address, [row.postalCode, row.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
  return line || ''
}

function AdminCompaniesPage() {
  const { t, formatDate, formatDateTime } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState(params.get('q') || '')
  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState('')
  const [tab, setTab] = useState('profile')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    try {
      const list = await AdminService.listCompanies({ query: '' })
      setRows(list)
      if (selected) {
        setSelected(list.find((r) => r.businessKey === selected.businessKey) || null)
      } else {
        const q = params.get('q')
        if (q) {
          const found = list.find(
            (r) => r.email === q || r.email?.includes(q) || r.companyName?.includes(q),
          )
          if (found) setSelected(found)
        }
      }
    } finally {
      setReady(true)
    }
  }

  useEffect(() => subscribeLoad((cb) => AdminService.subscribe(cb), load), [])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) => {
      const hay = `${row.companyName || ''} ${row.email || ''} ${row.contactName || ''} ${row.businessType || ''} ${row.city || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [rows, query])

  function openCompany(row) {
    setNotice(null)
    setSelected(row)
    setTab('profile')
    setNote('')
  }

  async function saveNote() {
    if (!selected || busy) return
    if (!note.trim()) {
      setNotice({
        title: t.adminNoticeError,
        text: t.adminNoteRequired || t.adminError,
        error: true,
      })
      return
    }
    setBusy(true)
    try {
      const result = await AdminService.addCompanyNote(selected.businessKey, note.trim())
      if (!result.ok) {
        setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
        return
      }
      setNote('')
      await load()
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    {
      key: 'companyName',
      label: t.adminColCompany,
      sortable: true,
      width: '34%',
      sortValue: (row) => companyName(row),
      render: (row) => <span className="ak-admin-linkish">{companyName(row)}</span>,
    },
    {
      key: 'businessType',
      label: t.adminColIndustry,
      sortable: true,
      width: '18%',
      render: (row) => row.businessType || '—',
    },
    {
      key: 'orders',
      label: t.adminColOrders,
      sortable: true,
      width: '14%',
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '16%',
      render: (row) => <Status tone={statusTone(row.status)}>{statusLabel(t, row.status)}</Status>,
    },
  ]

  const notes = selected?.notes || []
  const addr = selected ? addressLine(selected) : ''
  const ordersLink = selected
    ? `/admin/b2b-bestellungen?q=${encodeURIComponent(selected.companyName || selected.email || '')}`
    : ''

  if (!ready) {
    return <PageSkeleton variant="table" rows={7} columns={5} tabs={2} />
  }

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={t.adminCompaniesTitle}>
        <div className="ak-admin-filterdeck__bar">
          <label className="ak-admin-filterdeck__field ak-admin-filterdeck__field--search">
            <span className="ak-admin-filterdeck__label">{t.adminFilterSearch}</span>
            <div className="ak-admin-filterdeck__search">
              <span className="ak-admin-filterdeck__search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                value={query}
                onChange={(e) => {
                  const next = e.target.value
                  setQuery(next)
                  setParams(next ? { q: next } : {})
                }}
                placeholder={t.adminSearchCompany || t.adminSearchCompanyEmail}
                aria-label={t.adminSearchCompany || t.adminSearchCompanyEmail}
              />
            </div>
          </label>
        </div>
      </section>

      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => row.businessKey || row.email}
        selectedKey={selected?.businessKey || selected?.email}
        onRowClick={openCompany}
        pageSize={10}
        emptyTitle={t.adminEmptyCompanies}
        emptyDescription={t.adminEmptyCompaniesHint}
        getActions={(row) => [{ label: t.adminOpen, onClick: () => openCompany(row) }]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected ? companyName(selected) : t.adminColCompany}
        subtitle={selected?.email && companyName(selected) !== selected.email ? selected.email : ''}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <Link
                className="ak-admin-btn ak-admin-btn--primary"
                to={ordersLink}
                onClick={() => setSelected(null)}
              >
                {t.adminOpenInB2B}
              </Link>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-customer-modal">
            <div className="ak-admin-customer-modal__hero">
              <div className="ak-admin-customer-modal__avatar" aria-hidden="true">
                {companyInitials(selected)}
              </div>
              <div className="ak-admin-customer-modal__hero-text">
                <strong>{companyName(selected)}</strong>
                <span>{selected.contactName || selected.email}</span>
              </div>
              <Status tone={statusTone(selected.status)}>{statusLabel(t, selected.status)}</Status>
            </div>

            <div className="ak-admin-customer-modal__metrics">
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColOrders}</span>
                <strong>{selected.orders}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminColIndustry}</span>
                <strong>{selected.businessType || '—'}</strong>
              </div>
              <div className="ak-admin-customer-modal__metric">
                <span>{t.adminNotes}</span>
                <strong>{notes.length}</strong>
              </div>
            </div>

            <div className="ak-admin-order-detail__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'profile'}
                className={tab === 'profile' ? 'is-active' : undefined}
                onClick={() => setTab('profile')}
              >
                {t.adminProfile}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'notes'}
                className={tab === 'notes' ? 'is-active' : undefined}
                onClick={() => setTab('notes')}
              >
                {t.adminNotes}
                {notes.length ? ` (${notes.length})` : ''}
              </button>
            </div>

            {tab === 'profile' ? (
              <section className="ak-admin-customer-modal__panel">
                <h3 className="ak-admin-customer-modal__panel-head">{t.adminContactInfo}</h3>
                <dl className="ak-admin-customer-modal__rows">
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminContactPerson}</dt>
                    <dd className={selected.contactName ? undefined : 'is-empty'}>
                      {selected.contactName || t.adminUnavailable}
                    </dd>
                  </div>
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminEmail}</dt>
                    <dd>{selected.email || '—'}</dd>
                  </div>
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminPhone}</dt>
                    <dd className={selected.phone ? undefined : 'is-empty'}>
                      {selected.phone || t.adminUnavailable}
                    </dd>
                  </div>
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminAddress}</dt>
                    <dd className={addr ? undefined : 'is-empty'}>{addr || t.adminUnavailable}</dd>
                  </div>
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminVat}</dt>
                    <dd className={selected.vatId ? undefined : 'is-empty'}>
                      {selected.vatId || t.adminUnavailable}
                    </dd>
                  </div>
                  <div className="ak-admin-customer-modal__row">
                    <dt>{t.adminRegistered}</dt>
                    <dd className={selected.createdAt ? undefined : 'is-empty'}>
                      {selected.createdAt ? formatDate(selected.createdAt) : t.adminUnavailable}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : (
              <section className="ak-admin-customer-modal__panel">
                <h3 className="ak-admin-customer-modal__panel-head">{t.adminNotes}</h3>
                <div className="ak-admin-customer-modal__note-box">
                  <div className="ak-admin-field">
                    <label htmlFor="company-note">{t.adminInternalNote}</label>
                    <textarea
                      id="company-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={t.adminNoteHintCompany}
                      rows={3}
                    />
                  </div>
                  <button
                    type="button"
                    className="ak-admin-btn ak-admin-btn--primary"
                    onClick={saveNote}
                    disabled={busy || !note.trim()}
                  >
                    {t.adminSaveNote}
                  </button>
                </div>
                {!notes.length ? (
                  <div className="ak-admin-customer-modal__notes-list">
                    <EmptyState title={t.adminNoNotes} description={t.adminNoNotesHint} />
                  </div>
                ) : (
                  <ul className="ak-admin-order-detail__items ak-admin-customer-modal__notes-list">
                    {notes.map((n) => (
                      <li key={n.id}>
                        <div>
                          <strong>{n.text}</strong>
                          <span>
                            {n.actor ? `${n.actor} · ` : ''}
                            {n.at ? formatDateTime(n.at) : ''}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminCompaniesPage
