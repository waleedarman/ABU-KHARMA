import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LogisticsService } from '../../services'
import { DataTable, PageSkeleton, Status } from '../Admin/AdminUi'
import ShipmentDetailModal from './ShipmentDetailModal'
import {
  LOGISTICS_LANE,
  destinationOf,
  etaOf,
  laneTone,
  logisticsStatusLabel,
  qtyOf,
  toShipmentRow,
} from './logisticsHelpers'
import { useLogisticsI18n } from './useLogisticsI18n'

/**
 * Shared B2C / B2B shipments list — same Admin DataTable + filter deck pattern.
 * @param {'b2c' | 'b2b'} kind
 */
function LogisticsShipmentsPage({ kind }) {
  const { t, lang } = useLogisticsI18n()
  const [params, setParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState(params.get('q') || '')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(null)

  const refresh = useCallback(async () => {
    const stats = await LogisticsService.stats({ bypassCache: true })
    const list = (kind === 'b2c' ? stats.b2c : stats.b2b).map((order) => toShipmentRow(kind, order))
    setRows(list)
    setReady(true)
    return list
  }, [kind])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const list = await refresh()
      if (!alive) return
      const q = params.get('q')
      if (q) {
        const found = list.find((row) => row.id === q || row.order.id === q)
        if (found) setSelected(found)
      }
    })()
    const timer = window.setInterval(() => {
      refresh()
    }, 12000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [refresh, params])

  const laneTabs = useMemo(() => {
    if (kind === 'b2c') {
      return [
        { id: 'all', label: t.logisticsFilterAll, count: rows.length },
        {
          id: LOGISTICS_LANE.NEW,
          label: t.logisticsFilterNew || t.logisticsMetricWaiting,
          count: rows.filter((r) => r.lane === LOGISTICS_LANE.NEW).length,
        },
        {
          id: LOGISTICS_LANE.PREPARING,
          label: t.logisticsFilterPreparing || t.logisticsStartPreparing,
          count: rows.filter((r) => r.lane === LOGISTICS_LANE.PREPARING).length,
        },
        {
          id: LOGISTICS_LANE.TRANSIT,
          label: t.logisticsFilterTransit,
          count: rows.filter((r) => r.lane === LOGISTICS_LANE.TRANSIT).length,
        },
        {
          id: LOGISTICS_LANE.DELIVERED,
          label: t.logisticsFilterDelivered,
          count: rows.filter((r) => r.lane === LOGISTICS_LANE.DELIVERED).length,
        },
        {
          id: LOGISTICS_LANE.ISSUE,
          label: t.logisticsFilterIssue,
          count: rows.filter((r) => r.lane === LOGISTICS_LANE.ISSUE).length,
        },
      ]
    }
    return [
      { id: 'all', label: t.logisticsFilterAll, count: rows.length },
      {
        id: LOGISTICS_LANE.WAITING,
        label: t.logisticsFilterWaiting,
        count: rows.filter((r) => r.lane === LOGISTICS_LANE.WAITING).length,
      },
      {
        id: LOGISTICS_LANE.TRANSIT,
        label: t.logisticsFilterTransit,
        count: rows.filter((r) => r.lane === LOGISTICS_LANE.TRANSIT).length,
      },
      {
        id: LOGISTICS_LANE.DELIVERED,
        label: t.logisticsFilterDelivered,
        count: rows.filter((r) => r.lane === LOGISTICS_LANE.DELIVERED).length,
      },
      {
        id: LOGISTICS_LANE.ISSUE,
        label: t.logisticsFilterIssue,
        count: rows.filter((r) => r.lane === LOGISTICS_LANE.ISSUE).length,
      },
    ]
  }, [rows, t, kind])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter !== 'all' && row.lane !== filter) return false
      if (!term) return true
      const hay = `${row.id} ${row.order.id} ${destinationOf(row.kind, row.order)}`.toLowerCase()
      return hay.includes(term)
    })
  }, [rows, filter, query])

  function updateQuery(value) {
    setQuery(value)
    setParams(value ? { q: value } : {})
  }

  const columns = [
    {
      key: 'id',
      label: t.logisticsColShipment,
      sortable: true,
      width: '22%',
      render: (row) => <span className="ak-admin-linkish">{row.id}</span>,
    },
    {
      key: 'dest',
      label: t.logisticsColDest,
      sortable: true,
      width: '28%',
      sortValue: (row) => destinationOf(row.kind, row.order),
      render: (row) => destinationOf(row.kind, row.order),
    },
    {
      key: 'qty',
      label: t.logisticsColQty,
      sortable: true,
      width: '12%',
      sortValue: (row) => qtyOf(row.kind, row.order),
      render: (row) => qtyOf(row.kind, row.order),
    },
    {
      key: 'eta',
      label: t.logisticsColEta,
      sortable: true,
      width: '14%',
      sortValue: (row) => etaOf(row.order),
      render: (row) => etaOf(row.order),
    },
    {
      key: 'lane',
      label: t.logisticsColStatus,
      sortable: true,
      width: '18%',
      sortValue: (row) => logisticsStatusLabel(row.kind, row.order, lang),
      render: (row) => (
        <Status tone={laneTone(row.lane)}>{logisticsStatusLabel(row.kind, row.order, lang)}</Status>
      ),
    },
  ]

  const title = kind === 'b2c' ? t.logisticsB2CTitle : t.logisticsB2BTitle

  if (!ready) {
    return <PageSkeleton variant="table" rows={8} columns={5} tabs={5} />
  }

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={title}>
        <div className="ak-admin-filterdeck__bar">
          <label className="ak-admin-filterdeck__field ak-admin-filterdeck__field--search">
            <span className="ak-admin-filterdeck__label">{t.adminFilterSearch}</span>
            <div className="ak-admin-filterdeck__search">
              <span className="ak-admin-filterdeck__search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                value={query}
                onChange={(e) => updateQuery(e.target.value)}
                placeholder={t.logisticsSearchPlaceholder}
                aria-label={t.logisticsSearchPlaceholder}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterStatus}</span>
              <div className="ak-admin-filterdeck__select">
                <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t.adminFilterStatus}>
                  {laneTabs.map((tab) => (
                    <option key={tab.id} value={tab.id}>
                      {tab.label} ({tab.count})
                    </option>
                  ))}
                </select>
              </div>
            </label>
          </div>
        </div>
      </section>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => `${row.kind}-${row.order.id}`}
        selectedKey={selected ? `${selected.kind}-${selected.order.id}` : null}
        onRowClick={(row) => setSelected(row)}
        pageSize={10}
        emptyTitle={t.logisticsEmpty}
        emptyDescription={t.logisticsEmptyHint}
        getActions={(row) => [{ label: t.logisticsDetails, onClick: () => setSelected(row) }]}
      />

      <ShipmentDetailModal
        open={Boolean(selected)}
        row={selected}
        lang={lang}
        t={t}
        onClose={() => setSelected(null)}
        onChanged={async () => {
          const list = await refresh()
          if (selected) {
            const next = list.find((r) => r.order.id === selected.order.id)
            setSelected(next || null)
          }
        }}
      />
    </div>
  )
}

export function LogisticsB2CShipmentsPage() {
  return <LogisticsShipmentsPage kind="b2c" />
}

export function LogisticsB2BShipmentsPage() {
  return <LogisticsShipmentsPage kind="b2b" />
}

export default LogisticsShipmentsPage
