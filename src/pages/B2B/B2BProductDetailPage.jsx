import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Box, Boxes, ChevronRight, CirclePlus, Home, Info, Minus, Package, Plus } from 'lucide-react'
import { siteImages } from '@ak-site/site-assets.js'
import { CommercialOrderService, ORDERING_METHOD } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import B2BRequestDrawer from './B2BRequestDrawer'
import { addRequestLine, readRequestDraft } from './requestDraft'
import './B2BProductDetail.css'

const images = {
  'qizha-paste': siteImages['/images/home-collection/qizha-paste.webp'],
  'black-seed-oil': siteImages['/images/home-collection/black-seed-oil.webp'],
  'gift-set': siteImages['/images/home-collection/gift-set.webp'],
}

const SPECS = {
  'qizha-paste': {
    details: 'b2bSpecQizhaDetails',
    ingredients: 'b2bSpecQizhaIngredients',
    storage: 'b2bSpecQizhaStorage',
    packaging: 'b2bSpecQizhaPack',
  },
  'black-seed-oil': {
    details: 'b2bSpecOilDetails',
    ingredients: 'b2bSpecOilIngredients',
    storage: 'b2bSpecOilStorage',
    packaging: 'b2bSpecOilPack',
  },
  'gift-set': {
    details: 'b2bSpecGiftDetails',
    ingredients: 'b2bSpecGiftIngredients',
    storage: 'b2bSpecGiftStorage',
    packaging: 'b2bSpecGiftPack',
  },
}

function B2BProductDetailPage() {
  const { slug } = useParams()
  const { t, isRtl } = useLanguage()
  const product = useMemo(() => CommercialOrderService.getProduct(slug), [slug])
  const [sizeId, setSizeId] = useState(product?.rule.sizes[0]?.id || '')
  const [method, setMethod] = useState(ORDERING_METHOD.UNITS)
  const [quantity, setQuantity] = useState(String(product?.rule.minUnits || 1))
  const [error, setError] = useState('')
  const [tab, setTab] = useState('details')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [draft, setDraft] = useState(() => readRequestDraft())

  useEffect(() => {
    if (!product) return
    setSizeId(product.rule.sizes[0]?.id || '')
    setMethod(ORDERING_METHOD.UNITS)
    setQuantity(String(product.rule.minUnits || 1))
    setError('')
    setTab('details')
  }, [product])

  useEffect(() => {
    const sync = () => setDraft(readRequestDraft())
    window.addEventListener('abu-kharma-b2b-request', sync)
    return () => window.removeEventListener('abu-kharma-b2b-request', sync)
  }, [])

  useEffect(() => {
    if (!drawerOpen) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  if (!product) {
    return (
      <main className="ak-pdpb" dir={isRtl ? 'rtl' : 'ltr'}>
        <p>{t.b2bErrSubmit}</p>
        <Link to="/unternehmen/produkte">{t.b2bNavProducts}</Link>
      </main>
    )
  }

  const packing = CommercialOrderService.describeQuantity(product.id, sizeId, method, quantity)
  const spec = SPECS[product.id]
  const productName = t[product.nameKey]
  const tabs = [
    { id: 'details', label: t.pdpDesc, text: t[spec.details] },
    { id: 'ingredients', label: t.pdpIngredients, text: t[spec.ingredients] },
    { id: 'packaging', label: t.b2bTabPackaging, text: t[spec.packaging] },
    { id: 'storage', label: t.pdpStorage, text: t[spec.storage] },
  ]

  function stepQuantity(delta) {
    const current = Math.floor(Number(quantity) || 0)
    setQuantity(String(Math.max(1, current + delta)))
  }

  function add() {
    if (packing.cartonCapacity < 1) {
      setError(t.b2bErrCarton)
      return
    }
    if (packing.units < product.rule.minUnits) {
      setError(t.b2bErrMoq)
      return
    }
    addRequestLine({
      productId: product.id,
      sizeId,
      sizeLabel: sizeId === 'set' ? t.b2bSizeSet : product.rule.sizes.find((size) => size.id === sizeId)?.label,
      orderingMethod: packing.orderingMethod,
      requestedQuantity: packing.requestedQuantity,
      cartonCapacity: packing.cartonCapacity,
      units: packing.units,
      fullCartons: packing.fullCartons,
      remainingUnits: packing.remainingUnits,
      handlingCartons: packing.handlingCartons,
    })
    setDraft(readRequestDraft())
    setError('')
    setDrawerOpen(true)
  }

  return (
    <main className="ak-pdpb" dir={isRtl ? 'rtl' : 'ltr'}>
      <nav className="ak-pdpb__crumb" aria-label={t.b2bCrumbAria}>
        <Link to="/unternehmen" aria-label={t.b2bNavHome}><Home size={14} strokeWidth={1.7} /></Link>
        <ChevronRight size={13} strokeWidth={1.7} aria-hidden="true" />
        <Link to="/unternehmen/produkte">{t.b2bNavProducts}</Link>
        <ChevronRight size={13} strokeWidth={1.7} aria-hidden="true" />
        <span>{productName}</span>
      </nav>

      <div className="ak-pdpb__layout">
        <div className="ak-pdpb__media">
          <img src={images[product.id] || product.catalog?.photo} alt={productName} />
        </div>

        <section className="ak-pdpb__info">
          <h1>{productName}</h1>
          <p className="ak-pdpb__lead">{t[product.shortKey]}</p>
          <hr className="ak-pdpb__rule" />

          <div className="ak-pdpb__size-row">
            <div className="ak-pdpb__field">
              <span>{t.b2bPackageSize}</span>
              <div className="ak-pdpb__sizes" role="group" aria-label={t.b2bPackageSize}>
                {product.rule.sizes.map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    className={sizeId === size.id ? 'is-active' : undefined}
                    aria-pressed={sizeId === size.id}
                    onClick={() => setSizeId(size.id)}
                  >
                    <span dir="ltr">{size.id === 'set' ? t.b2bSizeSet : size.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="ak-pdpb__facts">
              <div>
                <Package size={22} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <small>{t.b2bMinOrder}</small>
                  <strong>{product.rule.minUnits} {t.b2bUnitWord}</strong>
                </span>
              </div>
              <div>
                <Boxes size={22} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <small>{t.b2bCartonCapacity}</small>
                  <strong>{packing.cartonCapacity} {t.b2bUnitWord}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="ak-pdpb__order">
            <div className="ak-pdpb__field">
              <span>{t.b2bOrderBy}</span>
              <div className="ak-pdpb__segment" role="group" aria-label={t.b2bOrderBy}>
                <button type="button" className={method === ORDERING_METHOD.UNITS ? 'is-active' : undefined} aria-pressed={method === ORDERING_METHOD.UNITS} onClick={() => setMethod(ORDERING_METHOD.UNITS)}>
                  {t.b2bMethodUnits}
                </button>
                <button type="button" className={method === ORDERING_METHOD.CARTONS ? 'is-active' : undefined} aria-pressed={method === ORDERING_METHOD.CARTONS} onClick={() => setMethod(ORDERING_METHOD.CARTONS)}>
                  {t.b2bMethodCartons}
                </button>
              </div>
            </div>
            <label className="ak-pdpb__qty">
              <span>{t.b2bQtyShort}</span>
              <span className="ak-pdpb__stepper" dir="ltr">
                <button type="button" onClick={() => stepQuantity(-1)} aria-label={t.b2bQtyDecrease}>
                  <Minus size={14} strokeWidth={1.8} />
                </button>
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                />
                <button type="button" onClick={() => stepQuantity(1)} aria-label={t.b2bQtyIncrease}>
                  <Plus size={14} strokeWidth={1.8} />
                </button>
              </span>
            </label>
          </div>

          <div className="ak-pdpb__summary">
            <p><Box size={18} strokeWidth={1.5} aria-hidden="true" /><strong>{packing.units} {t.b2bUnitWord}</strong></p>
            <p><Boxes size={18} strokeWidth={1.5} aria-hidden="true" /><strong>{packing.fullCartons} {t.b2bFullCartons}</strong></p>
            <p><Package size={18} strokeWidth={1.5} aria-hidden="true" /><strong>{packing.remainingUnits} {t.b2bLooseUnits}</strong></p>
          </div>

          {error ? <p className="ak-pdpb__error">{error}</p> : null}

          <div className="ak-pdpb__action">
            <button type="button" className="ak-pdpb__add" onClick={add}>
              <CirclePlus size={18} strokeWidth={1.7} aria-hidden="true" />
              {t.b2bAddToCommercial}
            </button>
            <p className="ak-pdpb__note">
              <Info size={16} strokeWidth={1.7} aria-hidden="true" />
              <span>{t.b2bPriceAfterReview}</span>
            </p>
          </div>
        </section>
      </div>

      <section className="ak-pdpb__tabs">
        <div className="ak-pdpb__tablist" role="tablist" aria-label={t.pdpDesc}>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? 'is-active' : undefined}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="ak-pdpb__tabpanel" role="tabpanel">
          <p>{tabs.find((item) => item.id === tab)?.text}</p>
        </div>
      </section>

      <B2BRequestDrawer open={drawerOpen} lines={draft} onClose={() => setDrawerOpen(false)} />
    </main>
  )
}

export default B2BProductDetailPage
