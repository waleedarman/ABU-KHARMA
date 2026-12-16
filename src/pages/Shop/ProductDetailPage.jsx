import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { getSizeById, getSizesForProduct } from '../../data/products'
import { CartService, InventoryService, ProductService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './ProductDetail.css'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'

function AccordionItem({ id, title, openId, setOpenId, children }) {
  const open = openId === id
  return (
    <div className={`ak-pdp__acc${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="ak-pdp__acc-btn"
        aria-expanded={open}
        onClick={() => setOpenId(open ? null : id)}
      >
        <span>{title}</span>
        <span className="ak-pdp__acc-icon" aria-hidden="true">
          {open ? '−' : '+'}
        </span>
      </button>
      {open ? <div className="ak-pdp__acc-panel">{children}</div> : null}
    </div>
  )
}

function ProductDetailPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { t, tf, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const [product, setProduct] = useState(() => ProductService.getBySlug(slug))
  const [stockBySize, setStockBySize] = useState({})

  const [qty, setQty] = useState(1)
  const [sizeId, setSizeId] = useState('250')
  const [imageIndex, setImageIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [openAcc, setOpenAcc] = useState(null)
  const [cartNote, setCartNote] = useState('')

  const gallery = useMemo(() => product?.gallery?.filter(Boolean) || (product ? [product.photo] : []), [product])
  const sizes = useMemo(() => getSizesForProduct(product), [product])
  const size = getSizeById(product, sizeId)
  const stock = Number(stockBySize[sizeId] ?? 0)
  const inStock = stock > 0 && product?.active !== false
  const showSizePicker = sizes.length > 1
  const displayName = (product?.nameKey && t[product.nameKey]) || product?.name
  const displayBlurb = product?.blurb

  useEffect(() => {
    let alive = true
    async function load() {
      const next = ProductService.getBySlug(slug)
      if (!alive) return
      setProduct(next)
      if (!next) return
      const stocked = await ProductService.withStock(next.id)
      if (alive && stocked?.stock) setStockBySize(stocked.stock)
    }
    load()
    return InventoryService.subscribe(() => load())
  }, [slug])

  useEffect(() => {
    setImageIndex(0)
    setQty(1)
    setSizeId(product?.defaultSizeId || getSizesForProduct(product)[0]?.id || '250')
    setOpenAcc(null)
    setCartNote('')
  }, [product?.id])

  useEffect(() => {
    if (!zoomOpen) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setZoomOpen(false)
      if (event.key === 'ArrowLeft') {
        setImageIndex((i) => (i - 1 + gallery.length) % gallery.length)
      }
      if (event.key === 'ArrowRight') {
        setImageIndex((i) => (i + 1) % gallery.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomOpen, gallery.length])

  if (!product) return <Navigate to="/shop" replace />

  function changeQty(delta) {
    setQty((value) => Math.max(1, Math.min(stock || 99, Math.min(99, value + delta))))
  }

  function handleAddToCart() {
    if (!inStock) return
    const capped = Math.min(qty, stock)
    CartService.add(product.id, capped, size.id)
    setCartNote(tf('pdpCartAdded', { qty: String(capped) }))
    window.setTimeout(() => setCartNote(''), 2200)
  }

  function goCheckout() {
    if (!inStock) return
    const checkout = {
      productId: product.id,
      slug: product.slug,
      qty: Math.min(qty, stock),
      sizeId: size.id,
      sizeLabel: size.label,
      price: size.price,
    }
    navigate('/bestellung', { state: checkout })
  }

  return (
    <main className="ak-pdp" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-pdp__wrap">
        <nav className="ak-pdp__crumbs" aria-label="Brotkrumen">
          <Link to="/shop">{t.pdpShop}</Link>
          <span aria-hidden="true">/</span>
          <span>{displayName}</span>
        </nav>

        <div className="ak-pdp__grid">
          <section className="ak-pdp__media" aria-label="Produktgalerie">
            <div className="ak-pdp__stage">
              <button
                type="button"
                className="ak-pdp__main-btn"
                onClick={() => setZoomOpen(true)}
                aria-label={t.pdpZoom}
              >
                <img
                  src={gallery[imageIndex]}
                  alt={product.sceneAlt}
                  className="ak-pdp__main-img"
                  style={{ objectPosition: product.objectPosition || '50% 50%' }}
                />
              </button>
              <span className="ak-pdp__zoom-hint" aria-hidden="true">
                {t.pdpZoom}
              </span>
            </div>

            {gallery.length > 1 ? (
              <div className="ak-pdp__thumbs" role="list">
                {gallery.map((src, index) => (
                  <button
                    key={`${product.id}-thumb-${index}`}
                    type="button"
                    role="listitem"
                    className={`ak-pdp__thumb${index === imageIndex ? ' is-active' : ''}`}
                    onClick={() => setImageIndex(index)}
                    aria-label={`${t.pdpShop} ${index + 1}`}
                    aria-current={index === imageIndex}
                  >
                    <img src={src} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <section className="ak-pdp__buy">
            <p className="ak-pdp__badge">{product.badge}</p>
            {isChristmas && <p className="ak-seasonal-product-badge ak-seasonal-product-badge--detail">{t.seasonalProductBadge}</p>}
            <h1 className="ak-pdp__title">{displayName}</h1>
            <p className="ak-pdp__price">{size.price}</p>
            <p className="ak-pdp__stock">
              {inStock
                ? tf('pdpStockLeft', { n: String(stock) }) || `${t.pdpInStock} (${stock})`
                : t.pdpOutOfStock || t.pdpInStock}
            </p>
            <p className="ak-pdp__lead">{displayBlurb}</p>

            {showSizePicker ? (
              <div className="ak-pdp__field">
                <span className="ak-pdp__label">{t.pdpSize}</span>
                <div className="ak-pdp__sizes" role="group" aria-label={t.pdpSize}>
                  {sizes.map((option) => {
                    const optionStock = Number(stockBySize[option.id] ?? 0)
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`ak-pdp__size${sizeId === option.id ? ' is-active' : ''}`}
                        onClick={() => setSizeId(option.id)}
                        aria-pressed={sizeId === option.id}
                        disabled={optionStock <= 0}
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <p className="ak-pdp__variant">{size.label}</p>
            )}

            <div className="ak-pdp__field">
              <span className="ak-pdp__label">{t.pdpQty}</span>
              <div className="ak-pdp__qty" aria-label={t.pdpQty}>
                <button type="button" onClick={() => changeQty(-1)} aria-label="−">
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={qty}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    if (Number.isFinite(next)) setQty(Math.max(1, Math.min(99, next)))
                  }}
                  aria-label={t.pdpQty}
                />
                <button type="button" onClick={() => changeQty(1)} aria-label="+">
                  +
                </button>
              </div>
            </div>

            <div className="ak-pdp__actions">
              <button type="button" className="ak-pdp__primary" onClick={handleAddToCart} disabled={!inStock}>
                {t.pdpAddToCart}
              </button>
              <button type="button" className="ak-pdp__secondary" onClick={goCheckout} disabled={!inStock}>
                {t.pdpBuyNow}
              </button>
            </div>
            {cartNote ? (
              <p className="ak-pdp__cart-note">
                {cartNote} · <Link to="/warenkorb">{t.pdpOpenCart}</Link>
              </p>
            ) : null}

            <ul className="ak-pdp__highlights">
              {(product.highlights || []).slice(0, 3).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>

            {product.bundleComponents?.length ? (
              <ul className="ak-pdp__bundle">
                {product.bundleComponents.map((item) => (
                  <li key={item.productId}>{item.label}</li>
                ))}
              </ul>
            ) : null}

            <div className="ak-pdp__accordion">
              <AccordionItem id="desc" title={t.pdpDesc} openId={openAcc} setOpenId={setOpenAcc}>
                <p>{product.details}</p>
              </AccordionItem>
              <AccordionItem id="ingredients" title={t.pdpIngredients} openId={openAcc} setOpenId={setOpenAcc}>
                <p>{product.ingredients}</p>
              </AccordionItem>
              <AccordionItem id="usage" title={t.pdpUsage} openId={openAcc} setOpenId={setOpenAcc}>
                <p>{product.usage}</p>
              </AccordionItem>
              <AccordionItem id="storage" title={t.pdpStorage} openId={openAcc} setOpenId={setOpenAcc}>
                <p>{product.storage}</p>
                <p>{product.delivery}</p>
              </AccordionItem>
            </div>
          </section>
        </div>
      </div>

      {zoomOpen ? (
        <div
          className="ak-pdp__lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={t.pdpZoom}
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            className="ak-pdp__lightbox-close"
            aria-label={t.pdpCloseZoom}
            onClick={() => setZoomOpen(false)}
          >
            ×
          </button>
          <button
            type="button"
            className="ak-pdp__lightbox-nav ak-pdp__lightbox-nav--prev"
            aria-label={t.pdpPrevImage}
            onClick={(event) => {
              event.stopPropagation()
              setImageIndex((i) => (i - 1 + gallery.length) % gallery.length)
            }}
          >
            ‹
          </button>
          <img
            src={gallery[imageIndex]}
            alt={product.sceneAlt}
            onClick={(event) => event.stopPropagation()}
          />
          <button
            type="button"
            className="ak-pdp__lightbox-nav ak-pdp__lightbox-nav--next"
            aria-label={t.pdpNextImage}
            onClick={(event) => {
              event.stopPropagation()
              setImageIndex((i) => (i + 1) % gallery.length)
            }}
          >
            ›
          </button>
        </div>
      ) : null}
    </main>
  )
}

export default ProductDetailPage
