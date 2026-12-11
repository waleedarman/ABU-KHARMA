import { useEffect, useMemo, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { DataTable, Drawer, EmptyState, Flash, PageHeader, Status, Tabs } from './AdminUi'

function AdminInventoryPage() {
  const { t, tf } = useAdminI18n()
  const [data, setData] = useState({ rows: [], movements: [], threshold: 15 })
  const [delta, setDelta] = useState('5')
  const [note, setNote] = useState('')
  const [target, setTarget] = useState(null)
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState('all')
  const [drawerTab, setDrawerTab] = useState('adjust')
  const [settingsOpen, setSettingsOpen] = useState(false)

  async function load() {
    setData(await AdminService.getInventory())
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [])

  const rows = useMemo(() => {
    if (filter === 'low') return data.rows.filter((r) => r.low)
    return data.rows
  }, [data.rows, filter])

  async function adjust(sign) {
    if (!target) return
    const result = await AdminService.adjustInventory(
      target.productId,
      target.sizeId,
      sign * Math.abs(Number(delta) || 0),
      note,
    )
    setMessage(result.ok ? tf('adminStockNow', { n: result.stock }) : t.adminAdjustFailed)
    load()
  }

  async function saveThreshold() {
    await AdminService.updateSettings({ lowStockThreshold: Number(data.threshold) || 15 })
    setMessage(t.adminThresholdSaved)
    setSettingsOpen(false)
    load()
  }

  function openRow(row) {
    setTarget(row)
    setDrawerTab('adjust')
  }

  return (
    <div>
      <PageHeader
        title={t.adminInventoryTitle}
        description={t.adminInventoryLead}
        actions={
          <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSettingsOpen(true)}>
            {tf('adminThreshold', { n: data.threshold })}
          </button>
        }
      />

      <Tabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { id: 'all', label: t.adminAllSkus, count: data.rows.length },
          { id: 'low', label: t.adminLowStock, count: data.rows.filter((r) => r.low).length },
        ]}
      />

      <Flash>{message}</Flash>

      <DataTable
        columns={[
          { key: 'name', label: t.adminColProduct, sortable: true },
          { key: 'sizeLabel', label: t.adminColSize, sortable: true },
          {
            key: 'available',
            label: t.adminColAvailable,
            sortable: true,
            render: (row) => <Status tone={row.low ? 'warn' : 'ok'}>{row.available}</Status>,
          },
          { key: 'reserved', label: t.adminColReserved, sortable: true },
        ]}
        rows={rows}
        searchable
        searchKeys={['name', 'sizeLabel']}
        searchPlaceholder={t.search}
        rowKey={(row) => `${row.productId}-${row.sizeId}`}
        selectedKey={target ? `${target.productId}-${target.sizeId}` : null}
        onRowClick={openRow}
        pageSize={10}
        emptyTitle={filter === 'low' ? t.adminNoLowStock : t.adminNoInventory}
        emptyDescription={filter === 'low' ? t.adminNoLowStockHint : t.adminNoInventoryHint}
        getActions={(row) => [{ label: t.adminAdjust, onClick: () => openRow(row) }]}
      />

      <Drawer
        open={Boolean(target)}
        title={target ? `${target.name}` : t.adminInventoryTitle}
        subtitle={target ? `${target.sizeLabel} · ${target.available}` : ''}
        onClose={() => setTarget(null)}
        footer={
          target && drawerTab === 'adjust' ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={() => adjust(1)}>
                {t.adminStockIn}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--danger" onClick={() => adjust(-1)}>
                {t.adminStockOut}
              </button>
            </>
          ) : null
        }
      >
        {target ? (
          <>
            <Tabs
              value={drawerTab}
              onChange={setDrawerTab}
              tabs={[
                { id: 'adjust', label: t.adminAdjust },
                { id: 'history', label: t.adminHistory },
              ]}
            />
            {drawerTab === 'adjust' ? (
              <div className="ak-admin-form">
                <div className="ak-admin-field">
                  <label>{t.adminQty}</label>
                  <input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} />
                </div>
                <div className="ak-admin-field">
                  <label>{t.adminNote}</label>
                  <input value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
            ) : (
              (() => {
                const history = data.movements
                  .filter((m) => m.productId === target.productId && String(m.sizeId) === String(target.sizeId))
                  .slice(0, 20)
                if (!history.length) {
                  return <EmptyState title={t.adminNoMovements} description={t.adminNoMovementsHint} />
                }
                return (
                  <ul className="ak-admin-list">
                    {history.map((m) => (
                      <li key={m.id}>
                        <span>
                          {m.delta > 0 ? '+' : ''}
                          {m.delta}
                          {m.note ? ` · ${m.note}` : ''}
                        </span>
                        <span className="ak-admin-list__meta">→ {m.resultingStock}</span>
                      </li>
                    ))}
                  </ul>
                )
              })()
            )}
          </>
        ) : null}
      </Drawer>

      <Drawer
        open={settingsOpen}
        title={t.adminThresholdTitle}
        subtitle={t.adminThresholdHint}
        onClose={() => setSettingsOpen(false)}
        footer={
          <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={saveThreshold}>
            {t.save}
          </button>
        }
      >
        <div className="ak-admin-field">
          <label>{t.adminUnits}</label>
          <input
            type="number"
            value={data.threshold}
            onChange={(e) => setData((prev) => ({ ...prev, threshold: e.target.value }))}
          />
        </div>
      </Drawer>
    </div>
  )
}

export default AdminInventoryPage