import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, Drawer, PageHeader, Status, statusTone } from './AdminUi'

function AdminCustomersPage() {
  const { t, tf, formatEuro, formatDate } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [query, setQuery] = useState(params.get('q') || '')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    let alive = true
    async function load() {
      const list = await AdminService.listCustomers({ query })
      if (alive) {
        setRows(list)
        const q = params.get('q')
        if (q) {
          const found = list.find((r) => r.email === q || r.email?.includes(q))
          if (found) setSelected(found)
        }
      }
    }
    load()
    return AdminService.subscribe(() => load())
  }, [query])

  return (
    <div>
      <PageHeader
        title={t.adminCustomersTitle}
        description={t.adminCustomersLead}
      />

      <div className="ak-admin__toolbar">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setParams(e.target.value ? { q: e.target.value } : {})
          }}
          placeholder={t.adminSearchNameEmail}
        />
      </div>

      <DataTable
        columns={[
          {
            key: 'name',
            label: t.adminColCustomer,
            sortable: true,
            sortValue: (row) => `${row.firstName || ''} ${row.lastName || ''}`,
            render: (row) => (
              <>
                <span className="ak-admin-linkish">
                  {row.firstName} {row.lastName}
                </span>
                <span className="ak-admin-table__meta">{row.email}</span>
              </>
            ),
          },
          { key: 'orders', label: t.adminColOrders, sortable: true },
          {
            key: 'spent',
            label: t.adminColSpent,
            sortable: true,
            align: 'right',
            render: (row) => formatEuro(row.spent),
          },
          {
            key: 'stamps',
            label: t.adminColStamps,
            sortable: true,
            sortValue: (row) => row.loyalty?.stamps || 0,
            render: (row) => row.loyalty?.stamps || 0,
          },
          {
            key: 'status',
            label: t.adminColStatus,
            sortable: true,
            render: (row) => <Status tone={statusTone(row.status)}>{row.status}</Status>,
          },
        ]}
        rows={rows}
        rowKey={(row) => row.email}
        selectedKey={selected?.email}
        onRowClick={setSelected}
        pageSize={10}
        emptyTitle={t.adminEmptyCustomers}
        emptyDescription={t.adminEmptyCustomersHint}
        getActions={(row) => [{ label: t.adminOpenProfile, onClick: () => setSelected(row) }]}
      />

      <Drawer
        open={Boolean(selected)}
        title={selected ? `${selected.firstName || ''} ${selected.lastName || ''}`.trim() || selected.email : t.adminColCustomer}
        subtitle={selected?.email}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <dl className="ak-admin-dl">
            <dt>{t.adminPhone}</dt>
            <dd>{selected.phone || '—'}</dd>
            <dt>{t.adminRegistered}</dt>
            <dd>{selected.createdAt ? formatDate(selected.createdAt) : '—'}</dd>
            <dt>{t.adminColOrders}</dt>
            <dd>{selected.orders}</dd>
            <dt>{t.adminColSpent}</dt>
            <dd>{formatEuro(selected.spent)}</dd>
            <dt>{t.adminLoyalty}</dt>
            <dd>
              {tf('adminStampsCount', { n: selected.loyalty?.stamps || 0 })}
              <br />
              {t.adminDiscount}: {selected.loyalty?.rewards?.discountUnlocked ? t.adminOpenUsed : '—'}
              <br />
              {t.adminFreeBottle}: {selected.loyalty?.rewards?.freeBottleAvailable ? t.adminReady : '—'}
            </dd>
            <dt>{t.adminGame}</dt>
            <dd>
              {selected.game?.completed
                ? tf('adminGameScore', { score: selected.game.score, percent: selected.game.discountPercent })
                : t.adminNotPlayed}
            </dd>
          </dl>
        ) : null}
      </Drawer>
    </div>
  )
}

export default AdminCustomersPage