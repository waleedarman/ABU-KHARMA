import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogisticsService } from '../../services'
import { DataTable, Metrics, PageHeader, PageSkeleton, Status } from '../Admin/AdminUi'
import ShipmentDetailModal from './ShipmentDetailModal'
import {
  destinationOf,
  etaOf,
  laneTone,
  logisticsStatusLabel,
  toShipmentRow,
} from './logisticsHelpers'
import { useLogisticsI18n } from './useLogisticsI18n'

function LogisticsDashboardPage() {
  const { t, lang } = useLogisticsI18n()
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [selected, setSelected] = useState(null)

  const refresh = useCallback(async () => {
    const next = await LogisticsService.stats({ bypassCache: true })
    setStats(next)
    return next
  }, [])

  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, 12000)
    return () => window.clearInterval(timer)
  }, [refresh])

  const recent = useMemo(() => {
    if (!stats) return []
    return [
      ...stats.b2c.map((order) => toShipmentRow('b2c', order)),
      ...stats.b2b.map((order) => toShipmentRow('b2b', order)),
    ].slice(0, 12)
  }, [stats])

  const columns = [
    {
      key: 'id',
      label: t.logisticsColShipment,
      sortable: true,
      width: '22%',
      render: (row) => <span className="ak-admin-linkish">{row.id}</span>,
    },
    {
      key: 'kind',
      label: t.logisticsColKind,
      sortable: true,
      width: '10%',
      render: (row) => (row.kind === 'b2c' ? 'B2C' : 'B2B'),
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

  if (!stats) {
    return <PageSkeleton variant="dashboard" metrics={4} rows={6} columns={5} />
  }

  return (
    <div>
      <PageHeader
        eyebrow={t.adminOpsEyebrow}
        title={t.logisticsDashboardTitle}
        description={t.logisticsDashboardLead}
        actions={
          <>
            <Link className="ak-admin-btn ak-admin-btn--ghost" to="/logistics/b2c">
              {t.logisticsNavB2C}
            </Link>
            <Link className="ak-admin-btn ak-admin-btn--primary" to="/logistics/b2b">
              {t.logisticsNavB2B}
            </Link>
          </>
        }
      />

      <Metrics
        items={[
          { label: t.logisticsMetricTotal, value: String(stats.total) },
          {
            label: t.logisticsFilterNew || t.logisticsMetricWaiting,
            value: String(stats.newOrders ?? stats.waiting),
            accent: 'warn',
          },
          {
            label: t.logisticsFilterPreparing || t.logisticsMetricTransit,
            value: String(stats.preparing ?? 0),
          },
          { label: t.logisticsMetricTransit, value: String(stats.transit) },
          { label: t.logisticsMetricDelivered, value: String(stats.delivered), accent: 'green' },
        ]}
      />

      <div className="ak-admin__section-head" style={{ marginTop: 28, marginBottom: 12 }}>
        <h2 className="ak-admin__title" style={{ fontSize: 18, margin: 0 }}>
          {t.logisticsRecent}
        </h2>
      </div>

      <DataTable
        columns={columns}
        rows={recent}
        rowKey={(row) => `${row.kind}-${row.order.id}`}
        selectedKey={selected ? `${selected.kind}-${selected.order.id}` : null}
        onRowClick={(row) => setSelected(row)}
        pageSize={8}
        emptyTitle={t.logisticsEmpty}
        emptyDescription={t.logisticsEmptyHint}
        getActions={(row) => [
          { label: t.logisticsDetails, onClick: () => setSelected(row) },
          {
            label: row.kind === 'b2c' ? t.logisticsNavB2C : t.logisticsNavB2B,
            onClick: () =>
              navigate(
                row.kind === 'b2c'
                  ? `/logistics/b2c?q=${encodeURIComponent(row.order.id)}`
                  : `/logistics/b2b?q=${encodeURIComponent(row.order.id)}`,
              ),
          },
        ]}
      />

      <ShipmentDetailModal
        open={Boolean(selected)}
        row={selected}
        lang={lang}
        t={t}
        onClose={() => setSelected(null)}
        onChanged={async () => {
          const next = await refresh()
          if (selected) {
            const list = [
              ...next.b2c.map((o) => toShipmentRow('b2c', o)),
              ...next.b2b.map((o) => toShipmentRow('b2b', o)),
            ]
            setSelected(list.find((r) => r.order.id === selected.order.id) || null)
          }
        }}
      />
    </div>
  )
}

export default LogisticsDashboardPage
