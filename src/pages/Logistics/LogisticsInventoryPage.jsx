import { useCallback, useEffect, useMemo, useState } from 'react'
import { InventoryService } from '../../services'
import { PRODUCTS, getSizesForProduct } from '../../data/products'
import { DataTable, PageHeader, PageSkeleton, Status } from '../Admin/AdminUi'
import { adminProductLabel, adminSizeLabel } from '../Admin/adminLabels'
import { useLogisticsI18n } from './useLogisticsI18n'

const LOW_THRESHOLD = 15

function LogisticsInventoryPage() {
  const { t } = useLogisticsI18n()
  const [rows, setRows] = useState([])
  const [ready, setReady] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')

  const refresh = useCallback(async () => {
    const next = []
    for (const product of PRODUCTS) {
      const sizes = getSizesForProduct(product)
      const stockMap = await InventoryService.getStockMap(
        product.id,
        sizes.map((s) => s.id),
        'de',
      )
      for (const size of sizes) {
        const available = Number(stockMap[String(size.id)] ?? 0)
        next.push({
          productId: product.id,
          name: product.name,
          sizeId: size.id,
          sizeLabel: size.label,
          available,
          low: available <= LOW_THRESHOLD,
        })
      }
    }
    setRows(next)
    setReady(true)
  }, [])

  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, 20000)
    return () => window.clearInterval(timer)
  }, [refresh])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter === 'low' && !row.low) return false
      if (!term) return true
      const label = adminProductLabel(row.productId)
      const hay = `${row.name || ''} ${label} ${row.sizeLabel || ''} ${row.sizeId || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [rows, filter, query])

  const columns = [
    {
      key: 'name',
      label: t.adminColProduct,
      sortable: true,
      width: '36%',
      sortValue: (row) => adminProductLabel(row.productId) || row.name,
      render: (row) => (
        <>
          <span className="ak-admin-linkish">{adminProductLabel(row.productId) || row.name}</span>
          <span className="ak-admin-table__meta">{row.name}</span>
        </>
      ),
    },
    {
      key: 'sizeLabel',
      label: t.adminColSize,
      sortable: true,
      width: '18%',
      render: (row) => (adminSizeLabel(row.sizeId) !== '—' ? adminSizeLabel(row.sizeId) : row.sizeLabel),
    },
    {
      key: 'available',
      label: t.adminColAvailable || t.logisticsColQty,
      sortable: true,
      width: '18%',
      render: (row) => <Status tone={row.low ? 'warn' : 'ok'}>{row.available}</Status>,
    },
    {
      key: 'warehouse',
      label: t.adminColWarehouse || t.logisticsNavInventory,
      sortable: false,
      width: '18%',
      render: () => t.adminWarehouseDe || t.logisticsWarehouseDe,
    },
  ]

  if (!ready) {
    return <PageSkeleton variant="table" rows={8} columns={4} tabs={2} />
  }

  return (
    <div className="ak-admin-orders">
      <PageHeader
        eyebrow={t.adminWarehouseDe || 'DE'}
        title={t.logisticsInventoryTitle}
        description={t.logisticsInventoryLead}
      />

      <section className="ak-admin-filterdeck" aria-label={t.logisticsInventoryTitle}>
        <div className="ak-admin-filterdeck__bar">
          <label className="ak-admin-filterdeck__field ak-admin-filterdeck__field--search">
            <span className="ak-admin-filterdeck__label">{t.adminFilterSearch}</span>
            <div className="ak-admin-filterdeck__search">
              <span className="ak-admin-filterdeck__search-icon" aria-hidden="true">
                ⌕
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.logisticsInventorySearch || t.logisticsSearchPlaceholder}
                aria-label={t.logisticsInventorySearch || t.adminFilterSearch}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterStatus}</span>
              <div className="ak-admin-filterdeck__select">
                <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t.adminFilterStatus}>
                  <option value="all">
                    {t.adminAllSkus || t.logisticsFilterAll} ({rows.length})
                  </option>
                  <option value="low">
                    {t.adminLowStock || t.logisticsFilterIssue} ({rows.filter((r) => r.low).length})
                  </option>
                </select>
              </div>
            </label>
          </div>
        </div>
      </section>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(row) => `${row.productId}-${row.sizeId}`}
        pageSize={12}
        emptyTitle={t.logisticsInventoryEmpty || t.logisticsEmpty}
        emptyDescription={t.logisticsInventoryEmptyHint || t.logisticsEmptyHint}
      />
    </div>
  )
}

export default LogisticsInventoryPage
