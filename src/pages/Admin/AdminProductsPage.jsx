import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminService, CommercialOrderService, WHOLESALE_PRODUCTS } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { getSizesForProduct } from '../../data/products'
import { adminProductLabel, adminSizeLabel } from './adminLabels'
import { DataTable, Modal, NoticeModal, PageHeader, PageSkeleton, Status } from './AdminUi'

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

function emptyCreateForm() {
  return {
    id: '',
    name: '',
    shortDesc: '',
    details: '',
    active: true,
    sizes: [{ id: '250', label: '250 ml', priceValue: '12.90' }],
  }
}

function AdminProductsPage() {
  const { t, formatEuro } = useAdminI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({})
  const [creating, setCreating] = useState(false)
  const [createForm, setCreateForm] = useState(() => emptyCreateForm())
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState(null)
  const [saving, setSaving] = useState(false)

  function openCreate() {
    setSelected(null)
    setCreateForm(emptyCreateForm())
    setCreating(true)
  }

  async function reloadProducts() {
    const list = await AdminService.listProducts()
    setProducts(list)
    if (selected) {
      const next = list.find((p) => p.id === selected.id)
      if (next) {
        setSelected(next)
        setForm(buildForm(next))
      }
    }
  }

  const ready = useAdminPageLoad(reloadProducts)

  useEffect(() => {
    if (!ready || searchParams.get('new') !== '1') return
    openCreate()
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [ready, searchParams, setSearchParams])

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
      await reloadProducts()
    } finally {
      setSaving(false)
    }
  }

  async function createProduct() {
    if (saving) return
    setSaving(true)
    try {
      const result = await AdminService.createProduct({
        id: createForm.id,
        name: createForm.name,
        shortDesc: createForm.shortDesc,
        details: createForm.details,
        active: createForm.active,
        sizes: (createForm.sizes || []).map((size) => ({
          id: size.id,
          label: size.label,
          priceValue: Number(String(size.priceValue).replace(',', '.')),
        })),
      })
      if (!result.ok) {
        setNotice({
          title: t.adminNoticeError,
          text: result.message || t.adminProductCreateFailed,
          error: true,
        })
        return
      }
      setCreating(false)
      setCreateForm(emptyCreateForm())
      setNotice({ title: t.adminNoticeSuccess, text: t.adminProductCreated })
      await reloadProducts()
      if (result.product) pick(result.product)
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
      <PageHeader
        eyebrow={t.adminCatalogEyebrow || t.adminGroupCatalog}
        title={t.adminProductsTitle}
        description={t.adminProductsLead}
        actions={
          <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={openCreate}>
            {t.adminAddProduct}
          </button>
        }
      />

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
        open={creating}
        title={t.adminAddProductTitle}
        subtitle={t.adminAddProductHint}
        size="md"
        onClose={() => {
          if (!saving) setCreating(false)
        }}
        footer={
          <>
            <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={() => setCreating(false)} disabled={saving}>
              {t.adminClose}
            </button>
            <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={createProduct} disabled={saving}>
              {saving ? '…' : t.adminCreate}
            </button>
          </>
        }
      >
        <div className="ak-admin-form">
          <div className="ak-admin-field">
            <label htmlFor="create-product-name">{t.adminFieldName}</label>
            <input
              id="create-product-name"
              value={createForm.name}
              onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
            />
          </div>
          <div className="ak-admin-field">
            <label htmlFor="create-product-id">{t.adminFieldProductId}</label>
            <input
              id="create-product-id"
              value={createForm.id}
              onChange={(e) => setCreateForm({ ...createForm, id: e.target.value })}
              placeholder="qizha-special"
              dir="ltr"
            />
          </div>
          <div className="ak-admin-field">
            <label htmlFor="create-product-short">{t.adminFieldShort}</label>
            <input
              id="create-product-short"
              value={createForm.shortDesc}
              onChange={(e) => setCreateForm({ ...createForm, shortDesc: e.target.value })}
            />
          </div>
          <div className="ak-admin-field">
            <label htmlFor="create-product-details">{t.adminFieldDesc}</label>
            <textarea
              id="create-product-details"
              rows={3}
              value={createForm.details}
              onChange={(e) => setCreateForm({ ...createForm, details: e.target.value })}
            />
          </div>
          <label className="ak-admin-switch">
            <span>{t.adminActiveInShop}</span>
            <input
              type="checkbox"
              checked={createForm.active}
              onChange={(e) => setCreateForm({ ...createForm, active: e.target.checked })}
            />
            <i className="ak-admin-switch__track" aria-hidden="true" />
          </label>
          <div className="ak-admin-field">
            <span>{t.adminSizePrices}</span>
            {(createForm.sizes || []).map((size, index) => (
              <div key={`size-${index}`} className="ak-admin-form" style={{ gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, display: 'grid', marginTop: 8 }}>
                <input
                  aria-label={t.adminFieldSizeId}
                  placeholder={t.adminFieldSizeId}
                  value={size.id}
                  onChange={(e) => {
                    const next = [...createForm.sizes]
                    next[index] = { ...next[index], id: e.target.value }
                    setCreateForm({ ...createForm, sizes: next })
                  }}
                  dir="ltr"
                />
                <input
                  aria-label={t.adminFieldSizeLabel}
                  placeholder={t.adminFieldSizeLabel}
                  value={size.label}
                  onChange={(e) => {
                    const next = [...createForm.sizes]
                    next[index] = { ...next[index], label: e.target.value }
                    setCreateForm({ ...createForm, sizes: next })
                  }}
                />
                <input
                  aria-label={t.adminFieldSizePrice}
                  placeholder={t.adminFieldSizePrice}
                  value={size.priceValue}
                  onChange={(e) => {
                    const next = [...createForm.sizes]
                    next[index] = { ...next[index], priceValue: e.target.value }
                    setCreateForm({ ...createForm, sizes: next })
                  }}
                  dir="ltr"
                />
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost"
                  onClick={() => {
                    if ((createForm.sizes || []).length <= 1) return
                    setCreateForm({
                      ...createForm,
                      sizes: createForm.sizes.filter((_, i) => i !== index),
                    })
                  }}
                >
                  {t.adminRemoveSizeRow}
                </button>
              </div>
            ))}
            <button
              type="button"
              className="ak-admin-btn ak-admin-btn--ghost"
              style={{ marginTop: 10 }}
              onClick={() =>
                setCreateForm({
                  ...createForm,
                  sizes: [...(createForm.sizes || []), { id: '', label: '', priceValue: '' }],
                })
              }
            >
              {t.adminAddSizeRow}
            </button>
          </div>
        </div>
      </Modal>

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
                <div className="ak-admin-field">
                  <label htmlFor="product-image">{t.adminFieldImage || 'Product image'}</label>
                  {(selected.photo || selected.photoPath) && (
                    <img
                      src={selected.photo || selected.photoPath}
                      alt=""
                      style={{ maxWidth: 160, maxHeight: 120, objectFit: 'cover', marginBottom: 8 }}
                    />
                  )}
                  <input
                    id="product-image"
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file || !selected) return
                      setSaving(true)
                      try {
                        const result = await AdminService.uploadProductImage(selected.id, file)
                        if (!result.ok) {
                          setNotice({
                            title: t.adminNoticeError,
                            text: result.message || t.adminError,
                            error: true,
                          })
                          return
                        }
                        setNotice({ title: t.adminNoticeSaved || 'Saved', text: result.photoPath })
                        await reloadProducts()
                      } finally {
                        setSaving(false)
                        e.target.value = ''
                      }
                    }}
                  />
                </div>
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
