import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { PRODUCT_SIZES } from '../../data/products'
import { DataTable, Drawer, Flash, PageHeader, Status } from './AdminUi'

function AdminProductsPage() {
  const { t, tf } = useAdminI18n()
  const [products, setProducts] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState({})
  const [message, setMessage] = useState('')

  async function load() {
    const list = await AdminService.listProducts()
    setProducts(list)
    if (selected) {
      const next = list.find((p) => p.id === selected.id)
      if (next) {
        setSelected(next)
        setForm({
          name: next.name || '',
          shortDesc: next.shortDesc || '',
          details: next.details || '',
          active: next.active !== false,
          priceValue: next.priceValue,
        })
      }
    }
  }

  useEffect(() => {
    load()
    return AdminService.subscribe(() => load())
  }, [])

  function pick(product) {
    setSelected(product)
    setForm({
      name: product.name || '',
      shortDesc: product.shortDesc || '',
      details: product.details || '',
      active: product.active !== false,
      priceValue: product.priceValue,
    })
  }

  async function save() {
    if (!selected) return
    const result = await AdminService.updateProduct(selected.id, {
      name: form.name,
      shortDesc: form.shortDesc,
      details: form.details,
      active: form.active,
      priceValue: Number(form.priceValue),
      priceFrom: `${Number(form.priceValue).toFixed(2).replace('.', ',')} €`,
      inStock: form.active,
    })
    setMessage(result.ok ? t.adminSavedShop : t.adminError)
    load()
  }

  return (
    <div>
      <PageHeader title={t.adminProductsTitle} description={t.adminProductsLead} />
      <Flash>{message}</Flash>

      <DataTable
        columns={[
          {
            key: 'name',
            label: t.adminColProduct,
            sortable: true,
            render: (p) => (
              <>
                <span className="ak-admin-linkish">{p.name}</span>
                <span className="ak-admin-table__meta">{p.id}</span>
              </>
            ),
          },
          { key: 'priceFrom', label: t.adminColPriceFrom, sortable: true },
          {
            key: 'active',
            label: t.adminColStatus,
            sortable: true,
            sortValue: (p) => (p.active === false ? 0 : 1),
            render: (p) => (
              <Status tone={p.active === false ? 'danger' : 'ok'}>
                {p.active === false ? t.adminInactive : t.adminActive}
              </Status>
            ),
          },
        ]}
        rows={products}
        rowKey={(p) => p.id}
        selectedKey={selected?.id}
        onRowClick={pick}
        pageSize={10}
        emptyTitle={t.adminEmptyProducts}
        emptyDescription={t.adminEmptyProductsHint}
        getActions={(p) => [{ label: t.adminEdit, onClick: () => pick(p) }]}
      />

      <p className="ak-admin-note">
        {tf('adminSizeRef', { sizes: PRODUCT_SIZES.map((s) => `${s.label} (${s.price})`).join(' · ') })}
      </p>

      <Drawer
        open={Boolean(selected)}
        title={selected?.name || t.adminColProduct}
        subtitle={t.adminEditOverrides}
        onClose={() => setSelected(null)}
        footer={
          selected ? (
            <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={save}>
              {t.save}
            </button>
          ) : null
        }
      >
        {selected ? (
          <div className="ak-admin-form">
            <div className="ak-admin-field">
              <label>{t.adminFieldName}</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="ak-admin-field">
              <label>{t.adminFieldShort}</label>
              <input value={form.shortDesc} onChange={(e) => setForm({ ...form, shortDesc: e.target.value })} />
            </div>
            <div className="ak-admin-field">
              <label>{t.adminFieldDesc}</label>
              <textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} />
            </div>
            <div className="ak-admin-field">
              <label>{t.adminFieldLeadPrice}</label>
              <input
                type="number"
                step="0.1"
                value={form.priceValue}
                onChange={(e) => setForm({ ...form, priceValue: e.target.value })}
              />
            </div>
            <label className="ak-admin-check">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              {t.adminActiveInShop}
            </label>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}

export default AdminProductsPage