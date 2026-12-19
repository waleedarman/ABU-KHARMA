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

/** Trusted stock only: last server cache, or offline seed. Never PLATFORM when remote is on. */
function trustedStockForProduct(product) {
  if (!product?.id) return { map: {}, ready: false }
  const cached = InventoryService.getCachedStockMap(product.id)
  if (cached) return { map: cached, ready: true }
  if (InventoryService.usesRemote()) return { map: {}, ready: false }
  const sizes = getSizesForProduct(product)
  return {
    map: InventoryService.getStockMapSync(
      product.id,
      sizes.map((s) => s.id),
    ),
    ready: true,
  }
}

function bootProduct(slug) {
  const product = ProductService.getTrustedBySlug(slug)
  if (!product) {
    return {
      product: null,
      stockBySize: {},
      stockReady: false,
      waiting: ProductService.usesRemote(),
    }
  }
  const stock = trustedStockForProduct(product)
  return {
    product,
    stockBySize: stock.map,
    stockReady: stock.ready,
    waiting: false,
  }
}

function ProductDetailPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { t, tf, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const [boot] = useState(() => bootProduct(slug))
  const [product, setProduct] = useState(() => boot.product)
  const [stockBySize, setStockBySize] = useState(() => boot.stockBySize)
  const [stockReady, setStockReady] = useState(() => boot.stockReady)
  const [waiting, setWaiting] = useState(() => boot.waiting)
  const [notFound, setNotFound] = useState(false)

  const [qty, setQty] = useState(1)
  const [qtyWarn, setQtyWarn] = useState('')
  const [sizeId, setSizeId] = useState('250')
  const [imageIndex, setImageIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [openAcc, setOpenAcc] = useState(null)
  const [cartNote, setCartNote] = useState('')

  const gallery = useMemo(() => product?.gallery?.filter(Boolean) || (product ? [product.photo] : []), [product])
  const sizes = useMemo(() => getSizesForProduct(product), [product])
  const size = getSizeById(product, sizeId)
  const stock = Number(stockBySize[sizeId] ?? 0)
  const maxQty = stockReady ? Math.max(0, stock) : 99
  const inStock = stockReady && stock > 0 && product?.active !== false
  const showSizePicker = sizes.length > 1
  const displayName = (product?.nameKey && t[product.nameKey]) || product?.name
  const displayBlurb =
    (product?.shortDescKey && t[product.shortDescKey]) || product?.blurb || product?.shortDesc || ''

  useEffect(() => {
    let alive = true
    const trusted = ProductService.getTrustedBySlug(slug)
    if (trusted) {
      setProduct(trusted)
      const stock = trustedStockForProduct(trusted)
      setStockBySize(stock.map)
      setStockReady(stock.ready)
      setWaiting(false)
      setNotFound(false)
    } else if (ProductService.usesRemote()) {
      setProduct(null)
      setStockBySize({})
      setStockReady(false)
      setWaiting(true)
      setNotFound(false)
    }

    async function load() {
      const next = await ProductService.getBySlugAsync(slug)
      if (!alive) return

      if (!next) {
        setProduct(null)
        setStockBySize({})
        setStockReady(true)
        setWaiting(false)
        setNotFound(true)
        return
      }

      setProduct((prev) => ({
        ...next,
        // Keep local media / i18n keys stable; commercial fields come from `next`
        photo: prev?.photo || next.photo,
        gallery: prev?.gallery?.length ? prev.gallery : next.gallery,
        nameKey: prev?.nameKey || next.nameKey,
        shortDescKey: prev?.shortDescKey || next.shortDescKey,
      }))
      setWaiting(false)
      setNotFound(false)

      const stocked = await ProductService.withStock(next.id)
      if (!alive) return
      const freshStock = stocked?.stock
      if (freshStock) {
        setStockBySize((prev) => {
          const keys = new Set([...Object.keys(prev), ...Object.keys(freshStock)])
          const same = [...keys].every((k) => Number(prev[k] ?? 0) === Number(freshStock[k] ?? 0))
          return same ? prev : freshStock
        })
        setStockReady(true)
      } else if (!InventoryService.usesRemote()) {
        const offline = trustedStockForProduct(next)
        setStockBySize(offline.map)
        setStockReady(true)
      }
    }

    load()
    return InventoryService.subscribe(() => {
      if (!alive) return
      load()
    })
  }, [slug])

  useEffect(() => {
    setImageIndex(0)
    setQty(1)
    setQtyWarn('')
    setSizeId(product?.defaultSizeId || getSizesForProduct(product)[0]?.id || '250')
    setOpenAcc(null)
    setCartNote('')
  }, [product?.id])

  useEffect(() => {
    if (!stockReady) return
    setQty((current) => {
      if (stock <= 0) return 1
      return Math.min(Math.max(1, current), stock)
    })
    setQtyWarn('')
  }, [sizeId, stock, stockReady])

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

  if (waiting) {
    return (
      <main className="ak-pdp" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="ak-pdp__wrap">
          <p className="ak-pdp__stock" aria-live="polite">
            {t.pdpCheckingStock || '…'}
          </p>
        </div>
      </main>
    )
  }

  if (notFound || !product) return <Navigate to="/shop" replace />

  function applyQty(raw) {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed)) {
      setQty(1)
      setQtyWarn(t.pdpQtyMinWarn)
      return
    }
    const next = Math.floor(parsed)
    if (next < 1) {
      setQty(1)
      setQtyWarn(t.pdpQtyMinWarn)
      return
    }
    if (stockReady && next > maxQty) {
      setQty(Math.max(1, maxQty || 1))
      setQtyWarn(maxQty > 0 ? tf('pdpQtyMaxWarn', { n: String(maxQty) }) : t.pdpOutOfStock || t.shopSold || 'Sold')
      return
    }
    setQtyWarn('')
    setQty(next)
  }

  function changeQty(delta) {
    applyQty(qty + delta)
  }

  function handleAddToCart() {
    if (!inStock) return
    if (qty < 1) {
      setQty(1)
      setQtyWarn(t.pdpQtyMinWarn)
      return
    }
    if (qty > stock) {
      setQty(Math.max(1, stock))
      setQtyWarn(stock > 0 ? tf('pdpQtyMaxWarn', { n: String(stock) }) : t.pdpOutOfStock || t.shopSold || 'Sold')
      return
    }
    CartService.add(product.id, qty, size.id)
    setCartNote(tf('pdpCartAdded', { qty: String(qty) }))
    setQtyWarn('')
    window.setTimeout(() => setCartNote(''), 2200)
  }

  function goCheckout() {
    if (!inStock) return
    if (qty < 1) {
      setQty(1)
      setQtyWarn(t.pdpQtyMinWarn)
      return
    }
    if (qty > stock) {
      setQty(Math.max(1, stock))
      setQtyWarn(stock > 0 ? tf('pdpQtyMaxWarn', { n: String(stock) }) : t.pdpOutOfStock || t.shopSold || 'Sold')
      return
    }
    const checkout = {
      productId: product.id,
      slug: product.slug,
      qty,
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
            <p className="ak-pdp__price">{size?.price || '…'}</p>
            <p className="ak-pdp__stock" aria-live="polite">
              {!stockReady
                ? t.pdpCheckingStock || '…'
                : inStock
                  ? tf('pdpStockLeft', { n: String(stock) }) || `${t.pdpInStock} (${stock})`
                  : t.pdpOutOfStock || t.pdpInStock}
            </p>
            {displayBlurb ? <p className="ak-pdp__lead">{displayBlurb}</p> : null}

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
                        disabled={stockReady && optionStock <= 0}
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
              <div className={`ak-pdp__qty${qtyWarn ? ' has-warn' : ''}`} aria-label={t.pdpQty}>
                <button
                  type="button"
                  onClick={() => changeQty(-1)}
                  aria-label="−"
                  disabled={!inStock || qty <= 1}
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxQty)}
                  value={qty}
                  disabled={!inStock}
                  onChange={(event) => applyQty(event.target.value)}
                  onBlur={(event) => applyQty(event.target.value || 1)}
                  aria-label={t.pdpQty}
                  aria-invalid={Boolean(qtyWarn)}
                  aria-describedby={qtyWarn ? 'ak-pdp-qty-warn' : undefined}
                />
                <button
                  type="button"
                  onClick={() => changeQty(1)}
                  aria-label="+"
                  disabled={!inStock || (stockReady && qty >= maxQty)}
                >
                  +
                </button>
              </div>
              {qtyWarn ? (
                <p id="ak-pdp-qty-warn" className="ak-pdp__qty-warn" role="alert">
                  {qtyWarn}
                </p>
              ) : null}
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
