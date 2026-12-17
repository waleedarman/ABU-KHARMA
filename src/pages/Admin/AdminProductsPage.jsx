import { useEffect, useMemo, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService, CommercialOrderService, WHOLESALE_PRODUCTS } from '../../services'
import { subscribeLoad } from '../../lib/async'
import { getSizesForProduct } from '../../data/products'
import { adminProductLabel, adminSizeLabel } from './adminLabels'
import { DataTable, Modal, NoticeModal, PageSkeleton, Status } from './AdminUi'

function buildForm(product) {
  const sizes = getSizesForProduct(product)
  const sizePrices = {}
  sizes.forEach((size) => {
    sizePrices[size.id] = size.priceValue ?? ''
  })
  const wholesale = WHOLESALE_PRODUCTS.some((item) => item.id === product.id)
  const cartonCapacities = {}
  if (wholesale) {
    const current = CommercialOrderService.getCartonCapacities().find((item) => item.productId === product.id)
    sizes.forEach((size) => {
      cartonCapacities[size.id] = current?.capacities?.[size.id] ?? ''
    })
  }
  return {
    name: product.name || '',
    shortDesc: product.shortDesc || '',
    details: product.details || '',
    active: product.active !== false,
    sizePrices,
    cartonCapacities,
  }
}

function minPriceFromForm(sizePrices) {
  const values = Object.values(sizePrices || {})
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n >= 0)
  return values.length ? Math.min(...values) : 0
}

function AdminProductsPage() {
  const { t, formatEuro } = useAdminI18n()
  const [products, setProducts] = useState([])
  const [ready, setReady] = useState(false)
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({})
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState(null)
  const [saving, setSaving] = useState(false)

  async function load() {
    try {
      const list = await AdminService.listProducts()
      setProducts(list)
      if (selected) {
        const next = list.find((p) => p.id === selected.id)
        if (next) {
          setSelected(next)
          setForm(buildForm(next))
        }
      }
    } finally {
      setReady(true)
    }
  }

  useEffect(() => subscribeLoad((cb) => AdminService.subscribe(cb), load), [])

  const statusTabs = useMemo(() => {
    const activeCount = products.filter((p) => p.active !== false).length
    const inactiveCount = products.length - activeCount
    return [
      { id: 'all', label: t.adminAll, count: products.length },
      { id: 'active', label: t.adminActive, count: activeCount },
      { id: 'inactive', label: t.adminInactive, count: inactiveCount },
    ]
  }, [products, t.adminAll, t.adminActive, t.adminInactive])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return products.filter((p) => {
      if (status === 'active' && p.active === false) return false
      if (status === 'inactive' && p.active !== false) return false
      if (!term) return true
      const label = adminProductLabel(p.id)
      const hay = `${p.name || ''} ${p.id || ''} ${label} ${p.shortDesc || ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [products, query, status])

  function pick(product) {
    setNotice(null)
    setSelected(product)
    setForm(buildForm(product))
  }

  function setSizePrice(sizeId, value) {
    setForm((prev) => ({
      ...prev,
      sizePrices: {
        ...(prev.sizePrices || {}),
        [sizeId]: value,
      },
    }))
  }

  async function save() {
    if (!selected || saving) return
    setSaving(true)
    try {
      const sizes = {}
      Object.entries(form.sizePrices || {}).forEach(([sizeId, raw]) => {
        const priceValue = Number(raw)
        if (!Number.isFinite(priceValue) || priceValue < 0) return
        sizes[sizeId] = { priceValue }
      })
      const minPrice = minPriceFromForm(form.sizePrices)
      const result = await AdminService.updateProduct(selected.id, {
        name: form.name,
        shortDesc: form.shortDesc,
        details: form.details,
        active: form.active,
        inStock: form.active,
        sizes,
        priceValue: minPrice,
        priceFrom: `${minPrice.toFixed(2).replace('.', ',')} €`,
      })
      if (!result.ok) {
        setNotice({
          title: t.adminNoticeError,
          text: t.adminError,
          error: true,
        })
        return
      }
      if (WHOLESALE_PRODUCTS.some((item) => item.id === selected.id)) {
        const cartonResult = await CommercialOrderService.adminSaveCartonCapacities(selected.id, form.cartonCapacities)
        if (!cartonResult.ok) {
          setNotice({
            title: t.adminNoticeError,
            text: t.adminB2bCartonError,
            error: true,
          })
          return
        }
      }
      load()
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    {
      key: 'name',
      label: t.adminColProduct,
      sortable: true,
      width: '42%',
      sortValue: (p) => adminProductLabel(p.id) || p.name,
      render: (p) => (
        <>
          <span className="ak-admin-linkish">{adminProductLabel(p.id) || p.name}</span>
          <span className="ak-admin-table__meta">{p.name}</span>
        </>
      ),
    },
    {
      key: 'priceValue',
      label: t.adminColPriceFrom,
      sortable: true,
      width: '22%',
      render: (p) => formatEuro(p.priceValue ?? 0),
    },
    {
      key: 'active',
      label: t.adminColStatus,
      sortable: true,
      width: '22%',
      sortValue: (p) => (p.active === false ? 0 : 1),
      render: (p) => (
        <Status tone={p.active === false ? 'danger' : 'ok'}>
          {p.active === false ? t.adminInactive : t.adminActive}
        </Status>
      ),
    },
  ]

  const selectedSizes = selected ? getSizesForProduct(selected) : []

  if (!ready) {
    return <PageSkeleton variant="table" rows={6} columns={4} tabs={3} />
  }

  return (
    <div className="ak-admin-orders">
      <section className="ak-admin-filterdeck" aria-label={t.adminProductsTitle}>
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
                placeholder={t.adminSearchProduct || t.search}
                aria-label={t.adminSearchProduct || t.search}
              />
            </div>
          </label>

          <div className="ak-admin-filterdeck__filters">
            <label className="ak-admin-filterdeck__field">
              <span className="ak-admin-filterdeck__label">{t.adminFilterStatus}</span>
              <div className="ak-admin-filterdeck__select">
                <select
                  value={status || 'all'}
                  onChange={(e) => setStatus(e.target.value === 'all' ? '' : e.target.value)}
                  aria-label={t.adminFilterStatus}
                >
                  {statusTabs.map((tab) => (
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
        rowKey={(p) => p.id}
        selectedKey={selected?.id}
        onRowClick={pick}
        pageSize={10}
        emptyTitle={t.adminEmptyProducts}
        emptyDescription={t.adminEmptyProductsHint}
        getActions={(p) => [{ label: t.adminEdit, onClick: () => pick(p) }]}
      />

      <Modal
        open={Boolean(selected)}
        title={selected ? adminProductLabel(selected.id) || selected.name : t.adminColProduct}
        subtitle={selected?.id}
        size="md"
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setSelected(null)}>
                {t.adminClose}
              </button>
              <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={save} disabled={saving}>
                {saving ? '…' : t.save}
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-order-detail ak-admin-product-edit">
            <div className="ak-admin-order-detail__stats">
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColStatus}</span>
                <Status tone={form.active === false ? 'danger' : 'ok'}>
                  {form.active === false ? t.adminInactive : t.adminActive}
                </Status>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.adminColPriceFrom}</span>
                <strong>{formatEuro(minPriceFromForm(form.sizePrices))}</strong>
              </div>
            </div>

            <section className="ak-admin-order-detail__block">
              <h3>{t.adminEditOverrides || t.adminEdit}</h3>
              <div className="ak-admin-form">
                <div className="ak-admin-field">
                  <label htmlFor="product-name">{t.adminFieldName}</label>
                  <input
                    id="product-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="ak-admin-field">
                  <label htmlFor="product-short">{t.adminFieldShort}</label>
                  <input
                    id="product-short"
                    value={form.shortDesc}
                    onChange={(e) => setForm({ ...form, shortDesc: e.target.value })}
                  />
                </div>
                <div className="ak-admin-field">
                  <label htmlFor="product-details">{t.adminFieldDesc}</label>
                  <textarea
                    id="product-details"
                    value={form.details}
                    onChange={(e) => setForm({ ...form, details: e.target.value })}
                    rows={4}
                  />
                </div>
                <label className="ak-admin-switch">
                  <span>{t.adminActiveInShop}</span>
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  <i className="ak-admin-switch__track" aria-hidden="true" />
                </label>
              </div>
            </section>

            <section className="ak-admin-order-detail__block">
              <h3>{t.adminSizePrices}</h3>
              <div className="ak-admin-size-prices">
                {selectedSizes.map((size) => {
                  const label = adminSizeLabel(size.id) !== '—' ? adminSizeLabel(size.id) : size.label
                  return (
                    <label key={size.id} className="ak-admin-size-prices__row" htmlFor={`size-price-${size.id}`}>
                      <div>
                        <strong>{label}</strong>
                        <span>{size.label}</span>
                      </div>
                      <input
                        id={`size-price-${size.id}`}
                        type="number"
                        step="0.1"
                        min="0"
                        value={form.sizePrices?.[size.id] ?? ''}
                        onChange={(e) => setSizePrice(size.id, e.target.value)}
                        aria-label={`${label} ${t.adminSizePriceLabel}`}
                      />
                    </label>
                  )
                })}
              </div>
            </section>

            {WHOLESALE_PRODUCTS.some((item) => item.id === selected.id) ? (
              <section className="ak-admin-order-detail__block">
                <h3>{t.adminB2bCartonTitle}</h3>
                <p>{t.adminB2bCartonLead}</p>
                <div className="ak-admin-size-prices">
                  {selectedSizes.map((size) => {
                    const label = adminSizeLabel(size.id) !== '—' ? adminSizeLabel(size.id) : size.label
                    return (
                      <label key={`carton-${size.id}`} className="ak-admin-size-prices__row" htmlFor={`carton-${size.id}`}>
                        <div>
                          <strong>{label}</strong>
                          <span>{size.label}</span>
                        </div>
                        <input
                          id={`carton-${size.id}`}
                          type="number"
                          min="1"
                          value={form.cartonCapacities?.[size.id] ?? ''}
                          onChange={(e) => setForm((prev) => ({
                            ...prev,
                            cartonCapacities: { ...(prev.cartonCapacities || {}), [size.id]: e.target.value },
                          }))}
                          aria-label={`${label} ${t.adminB2bCartonTitle}`}
                        />
                      </label>
                    )
                  })}
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default AdminProductsPage
