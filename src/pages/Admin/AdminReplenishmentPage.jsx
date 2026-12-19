import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  InventoryService,
  LOGISTICS_SUPPLIER,
  StockTransferService,
  TRANSFER_STATUS,
  transferStatusLabel,
} from '../../services'
import { PRODUCTS, getSizesForProduct } from '../../data/products'
import { useAdminI18n } from './useAdminI18n'
import { useAdminPageLoad } from './useAdminPageLoad'
import { adminProductLabel, adminSizeLabel } from './adminLabels'
import {
  DataTable,
  Metrics,
  Modal,
  NoticeModal,
  PageHeader,
  PageSkeleton,
  Status,
  statusTone,
} from './AdminUi'

const LOW = 15

function AdminReplenishmentPage() {
  const { t, formatDate } = useAdminI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const prefillsApplied = useRef(false)
  const [deRows, setDeRows] = useState([])
  const [psStock, setPsStock] = useState({})
  const [transfers, setTransfers] = useState([])
  const [createOpen, setCreateOpen] = useState(false)
  const [lines, setLines] = useState([])
  const [arrival, setArrival] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [selected, setSelected] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  const ready = useAdminPageLoad(async () => {
    const nextDe = []
    const nextPs = {}
    for (const product of PRODUCTS) {
      const sizes = getSizesForProduct(product)
      const [deMap, psMap] = await Promise.all([
        InventoryService.getStockMap(product.id, sizes.map((s) => s.id), 'de'),
        InventoryService.getStockMap(product.id, sizes.map((s) => s.id), 'ps'),
      ])
      nextPs[product.id] = psMap
      for (const size of sizes) {
        const available = Number(deMap[String(size.id)] ?? 0)
        nextDe.push({
          productId: product.id,
          name: product.name,
          sizeId: size.id,
          sizeLabel: size.label,
          available,
          psAvailable: Number(psMap[String(size.id)] ?? 0),
          low: available <= LOW,
        })
      }
    }
    setDeRows(nextDe)
    setPsStock(nextPs)
    setTransfers(await StockTransferService.listAll())
  }, [reloadKey])

  useEffect(() => {
    if (!ready || !deRows.length || prefillsApplied.current) return
    const product = searchParams.get('product')
    const size = searchParams.get('size')
    const qty = Math.max(1, Math.floor(Number(searchParams.get('qty')) || 1))
    const open = searchParams.get('open') === '1'
    if (!product || !open) return
    const row = deRows.find((r) => r.productId === product && String(r.sizeId) === String(size || r.sizeId))
      || deRows.find((r) => r.productId === product)
    if (!row) return
    prefillsApplied.current = true
    const need = Math.max(qty, Math.max(10, LOW * 2 - Number(row.available || 0)))
    setLines([
      {
        productId: row.productId,
        sizeId: row.sizeId,
        qty: Math.min(need, Math.max(1, row.psAvailable || qty)),
        psAvailable: row.psAvailable,
      },
    ])
    setArrival('')
    setNotes(t.adminReplenishRetailHint || '')
    setCreateOpen(true)
    setSearchParams({}, { replace: true })
  }, [ready, deRows, searchParams, setSearchParams, t.adminReplenishRetailHint])

  function reload() {
    setReloadKey((n) => n + 1)
  }

  const lowCount = useMemo(() => deRows.filter((r) => r.low).length, [deRows])

  const stockRows = useMemo(
    () => [...deRows].sort((a, b) => Number(b.low) - Number(a.low) || a.available - b.available),
    [deRows],
  )

  function suggestedQty(row) {
    const need = Math.max(10, LOW * 2 - Number(row.available || 0))
    const ps = Math.max(0, Number(row.psAvailable || 0))
    if (!ps) return 1
    return Math.min(need, ps)
  }

  function requestForRow(row) {
    if (!row) return
    setLines([
      {
        productId: row.productId,
        sizeId: row.sizeId,
        qty: suggestedQty(row),
        psAvailable: row.psAvailable,
      },
    ])
    setArrival('')
    setNotes(t.adminReplenishRetailHint || '')
    setCreateOpen(true)
  }

  function openCreate() {
    const lowRows = deRows.filter((r) => r.low).slice(0, 6)
    if (lowRows.length) {
      setLines(
        lowRows.map((r) => ({
          productId: r.productId,
          sizeId: r.sizeId,
          qty: suggestedQty(r),
          psAvailable: r.psAvailable,
        })),
      )
    } else if (deRows[0]) {
      setLines([
        {
          productId: deRows[0].productId,
          sizeId: deRows[0].sizeId,
          qty: suggestedQty(deRows[0]),
          psAvailable: deRows[0].psAvailable || 0,
        },
      ])
    } else {
      setLines([])
    }
    setArrival('')
    setNotes(t.adminReplenishRetailHint || '')
    setCreateOpen(true)
  }

  function updateLine(index, patch) {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  function addLine() {
    const first = deRows[0]
    if (!first) return
    setLines((prev) => [
      ...prev,
      {
        productId: first.productId,
        sizeId: first.sizeId,
        qty: 1,
        psAvailable: first.psAvailable,
      },
    ])
  }

  async function submitCreate() {
    const items = lines
      .map((line) => ({
        productId: line.productId,
        sizeId: line.sizeId,
        qty: Math.floor(Number(line.qty) || 0),
      }))
      .filter((line) => line.productId && line.qty > 0)

    for (const item of items) {
      const row = deRows.find((r) => r.productId === item.productId && String(r.sizeId) === String(item.sizeId))
      const available = row?.psAvailable ?? 0
      if (item.qty > available) {
        setNotice({
          title: t.adminNoticeError,
          text: t.adminReplenishInsufficient || 'كمية فلسطين غير كافية',
          error: true,
        })
        return
      }
    }
    if (!items.length) {
      setNotice({ title: t.adminNoticeError, text: t.adminReplenishEmpty || 'أضف منتجات', error: true })
      return
    }

    setBusy(true)
    const result = await StockTransferService.create({
      items,
      partnerId: LOGISTICS_SUPPLIER.id,
      expectedArrival: arrival || null,
      notes,
    })
    setBusy(false)
    if (!result.ok) {
      setNotice({ title: t.adminNoticeError, text: result.reason || t.adminError, error: true })
      return
    }
    setCreateOpen(false)
    setNotice({ title: t.adminNoticeSuccess, text: t.adminReplenishCreated || 'تم إنشاء شحنة التوريد' })
    reload()
  }

  async function cancelTransfer(id) {
    setBusy(true)
    const result = await StockTransferService.cancel(id)
    setBusy(false)
    if (!result.ok) {
      setNotice({ title: t.adminNoticeError, text: result.reason || t.adminError, error: true })
      return
    }
    setSelected(null)
    setNotice({ title: t.adminNoticeSuccess, text: t.adminReplenishCancelled || 'تم الإلغاء وتحرير الحجز' })
    reload()
  }

  const stockColumns = [
    {
      key: 'name',
      label: t.adminColProduct,
      sortable: true,
      width: '34%',
      sortValue: (row) => adminProductLabel(row.productId) || row.name,
      render: (row) => adminProductLabel(row.productId) || row.name,
    },
    {
      key: 'sizeLabel',
      label: t.adminColSize,
      sortable: true,
      width: '14%',
      render: (row) => adminSizeLabel(row.sizeId) || row.sizeLabel,
    },
    {
      key: 'available',
      label: t.adminWarehouseDe || 'DE',
      sortable: true,
      width: '16%',
      render: (row) => <Status tone={row.low ? 'warn' : 'ok'}>{row.available}</Status>,
    },
    {
      key: 'psAvailable',
      label: t.adminWarehousePs || 'PS',
      sortable: true,
      width: '16%',
    },
  ]

  const transferColumns = [
    {
      key: 'id',
      label: t.adminReplenishColId || 'ID',
      sortable: true,
      width: '20%',
      render: (row) => <span className="ak-admin-linkish">{row.id}</span>,
    },
    {
      key: 'status',
      label: t.adminColStatus,
      sortable: true,
      width: '24%',
      render: (row) => (
        <Status tone={statusTone(row.status)}>{transferStatusLabel(row.status, 'ar')}</Status>
      ),
    },
    {
      key: 'expectedArrival',
      label: t.adminReplenishEta || 'الوصول المتوقع',
      sortable: true,
      width: '18%',
      render: (row) => (row.expectedArrival ? formatDate(row.expectedArrival) : '—'),
    },
    {
      key: 'items',
      label: t.adminReplenishLines || 'البنود',
      sortable: false,
      width: '14%',
      render: (row) => String((row.items || []).length),
    },
  ]

  if (!ready) return <PageSkeleton variant="table" metrics={3} rows={6} columns={4} />

  return (
    <div>
      <PageHeader
        eyebrow={t.adminReplenishRetailHint || t.adminOpsEyebrow}
        title={t.adminReplenishTitle}
        description={t.adminReplenishLead}
        actions={
          <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={openCreate}>
            {t.adminReplenishCreate}
          </button>
        }
      />

      <Metrics
        items={[
          { label: t.adminReplenishDeSkus || 'أصناف ألمانيا', value: String(deRows.length) },
          { label: t.adminLowStock, value: String(lowCount), accent: lowCount ? 'warn' : undefined },
          {
            label: t.adminReplenishOpen || 'شحنات مفتوحة',
            value: String(
              transfers.filter((x) => x.status === TRANSFER_STATUS.READY || x.status === TRANSFER_STATUS.TRANSIT)
                .length,
            ),
          },
        ]}
      />

      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />

      <h2 className="ak-admin__title" style={{ fontSize: 18, marginTop: 28 }}>
        {t.adminReplenishDeStock || 'مخزون ألمانيا الحالي'}
      </h2>
      <DataTable
        columns={stockColumns}
        rows={stockRows}
        rowKey={(row) => `${row.productId}-${row.sizeId}`}
        pageSize={8}
        emptyTitle={t.adminNoInventory}
        getActions={(row) => [
          {
            label: t.adminReplenishRequest || t.adminReplenishCreate,
            onClick: () => requestForRow(row),
          },
        ]}
      />

      <h2 className="ak-admin__title" style={{ fontSize: 18, marginTop: 28 }}>
        {t.adminReplenishShipments || 'شحنات التوريد'}
      </h2>
      <DataTable
        columns={transferColumns}
        rows={transfers}
        rowKey={(row) => row.id}
        selectedKey={selected?.id}
        onRowClick={setSelected}
        pageSize={8}
        emptyTitle={t.adminReplenishEmpty || 'لا شحنات توريد بعد'}
        getActions={(row) => [
          { label: t.adminOpen, onClick: () => setSelected(row) },
          ...(row.status === TRANSFER_STATUS.READY
            ? [{ label: t.adminCancel || 'إلغاء', danger: true, onClick: () => cancelTransfer(row.id) }]
            : []),
        ]}
      />

      <Modal
        open={createOpen}
        title={t.adminReplenishCreate}
        subtitle={t.adminReplenishCreateLead}
        size="lg"
        onClose={() => !busy && setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" disabled={busy} onClick={() => setCreateOpen(false)}>
              {t.adminClose}
            </button>
            <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={submitCreate}>
              {t.adminReplenishSubmit || 'اعتماد الشحنة'}
            </button>
          </>
        }
      >
        <p className="ak-admin__lead" style={{ marginBottom: 12 }}>
          {t.adminReplenishPartner}: {LOGISTICS_SUPPLIER.name}
        </p>
        <div className="ak-admin-field" style={{ marginBottom: 12 }}>
          <label htmlFor="replenish-eta">{t.adminReplenishEta}</label>
          <input id="replenish-eta" type="date" value={arrival} onChange={(e) => setArrival(e.target.value)} />
        </div>
        <div className="ak-admin-field" style={{ marginBottom: 12 }}>
          <label htmlFor="replenish-notes">{t.adminNotes || 'ملاحظات'}</label>
          <textarea id="replenish-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {lines.map((line, index) => (
            <div key={`${line.productId}-${line.sizeId}-${index}`} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: 8 }}>
              <select
                value={`${line.productId}::${line.sizeId}`}
                onChange={(e) => {
                  const [productId, sizeId] = e.target.value.split('::')
                  const row = deRows.find((r) => r.productId === productId && String(r.sizeId) === String(sizeId))
                  updateLine(index, {
                    productId,
                    sizeId,
                    psAvailable: row?.psAvailable || 0,
                    qty: Math.min(Number(line.qty) || 1, row?.psAvailable || 0),
                  })
                }}
              >
                {deRows.map((row) => (
                  <option key={`${row.productId}-${row.sizeId}`} value={`${row.productId}::${row.sizeId}`}>
                    {adminProductLabel(row.productId)} · {adminSizeLabel(row.sizeId)} (PS:{row.psAvailable})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={line.psAvailable || 9999}
                value={line.qty}
                onChange={(e) => updateLine(index, { qty: e.target.value })}
              />
              <span style={{ alignSelf: 'center', fontSize: 13 }}>
                PS: {line.psAvailable ?? psStock[line.productId]?.[String(line.sizeId)] ?? 0}
              </span>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}>
                ×
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="ak-admin-btn ak-admin-btn--ghost" style={{ marginTop: 12 }} onClick={addLine}>
          + {t.adminReplenishAddLine || 'بند'}
        </button>
      </Modal>

      <Modal
        open={Boolean(selected)}
        title={selected?.id || ''}
        subtitle={selected ? transferStatusLabel(selected.status, 'ar') : ''}
        onClose={() => setSelected(null)}
        footer={
          selected?.status === TRANSFER_STATUS.READY ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => cancelTransfer(selected.id)}>
                {t.adminCancel || 'إلغاء'}
              </button>
            </>
          ) : (
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
              {t.adminClose}
            </button>
          )
        }
      >
        {selected ? (
          <ul className="ak-admin-order-detail__list">
            {(selected.items || []).map((item, i) => (
              <li key={`${item.product_id}-${item.size_id}-${i}`}>
                {item.qty}× {adminProductLabel(item.product_id)} · {adminSizeLabel(item.size_id)}
              </li>
            ))}
          </ul>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminReplenishmentPage
