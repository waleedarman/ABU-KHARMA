import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { CartService, CheckoutService, InventoryService, ProductService, ReferralService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './ShopTheme.css'
import './CartAccount.css'

function productCopy(product, t) {
  return (product.nameKey && t[product.nameKey]) || product.name
}

function CartPage() {
  const navigate = useNavigate()
  const { t, tf, isRtl, formatEuro } = useLanguage()
  const [summary, setSummary] = useState(null)
  const [coupon, setCoupon] = useState('')
  const [couponMessage, setCouponMessage] = useState('')
  const [stockWarn, setStockWarn] = useState('')
  const [products, setProducts] = useState(() => ProductService.listTrusted())
  const delivery = CheckoutService.getDeliveryOptions().find((item) => item.id === 'standard')

  async function refresh() {
    setSummary(await CartService.getSummary({ deliveryOptionId: 'standard' }))
  }

  useEffect(() => {
    refresh()
    ProductService.listAsync().then((list) => setProducts(list))
    return CartService.subscribe(() => refresh())
  }, [])

  function goCheckout() {
    navigate('/bestellung', { state: { fromCart: true } })
  }

  async function increase(line) {
    const availability = await InventoryService.getAvailability(line.productId, line.sizeId, line.qty + 1)
    if (availability.ok) {
      setStockWarn('')
      CartService.setQty(line.productId, line.qty + 1, line.sizeId)
      return
    }
    const left = Number(availability.stock) || 0
    setStockWarn(
      left > 0
        ? tf('shopStockShort', { n: String(left) })
        : t.shopSold || 'Sold',
    )
  }

  async function applyCoupon(event) {
    event.preventDefault()
    const code = coupon.trim()
    if (!code) return
    const result = await ReferralService.validateCoupon(code)
    if (!result?.ok) {
      setCouponMessage(t.shopCartCouponUnavailable)
      return
    }
    try {
      sessionStorage.setItem('abu-kharma-checkout-coupon', result.code)
    } catch {
      // ignore
    }
    setCouponMessage(
      result.kind === 'percent'
        ? `${result.code} · ${result.percent}%`
        : `${result.code} · gift`,
    )
  }

  const lines = summary?.lines || []

  return (
    <main className="ak-bag" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-bag__wrap">
        <header className="ak-bag__head">
          <h1 className="ak-bag__title">{t.shopCartTitle}</h1>
          {lines.length ? (
            <p className="ak-bag__count">
              {tf('shopCartCount', { count: String(lines.reduce((count, line) => count + line.qty, 0)) })}
            </p>
          ) : null}
        </header>

        {summary && !lines.length ? (
          <>
            <section className="ak-bag__empty" aria-labelledby="ak-bag-empty-title">
              <ShoppingBag className="ak-bag__empty-icon" aria-hidden="true" strokeWidth={1.4} />
              <h2 id="ak-bag-empty-title">{t.shopCartEmpty}</h2>
              <p>{t.shopCartEmptyDescription}</p>
              <Link to="/shop" className="ak-bag__shop-now">
                {t.shopCartShopNow}
              </Link>
            </section>

            <section className="ak-bag__recommendations" aria-labelledby="ak-bag-recommendations-title">
              <h2 id="ak-bag-recommendations-title">{t.shopCartRecommendations}</h2>
              <div className="ak-bag__recommendation-grid">
                {products.map((product) => {
                  const sizes = ProductService.sizesFor(product)
                  const size = sizes.find((item) => item.id === product.defaultSizeId) || sizes[0]
                  return (
                    <Link key={product.id} to={`/shop/${product.slug}`} className="ak-bag__recommendation">
                      <span className="ak-bag__recommendation-image">
                        <img src={product.photo} alt="" loading="lazy" />
                      </span>
                      <span className="ak-bag__recommendation-name">{productCopy(product, t)}</span>
                      <span className="ak-bag__recommendation-price">
                        {t.shopFrom} {formatEuro(size?.priceValue)}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </section>
          </>
        ) : null}

        {lines.length ? (
          <div className="ak-bag__layout">
            <section className="ak-bag__products" aria-label={t.shopCartTitle}>
              <ul className="ak-bag__list">
                {lines.map((line) => (
                  <li key={`${line.productId}-${line.sizeId}`} className="ak-bag__row">
                    <Link to={`/shop/${line.slug}`} className="ak-bag__thumb" aria-label={line.name}>
                      <img src={line.photo} alt="" />
                    </Link>
                    <div className="ak-bag__meta">
                      <Link to={`/shop/${line.slug}`} className="ak-bag__name">
                        {line.name}
                      </Link>
                      <p className="ak-bag__size">
                        {line.variety} <span aria-hidden="true">·</span> {line.sizeLabel}
                      </p>
                      <p className="ak-bag__unit">{line.unitPriceLabel} / {line.sizeLabel}</p>
                      {!line.stockOk ? (
                        <p className="ak-bag__stock" role="alert">
                          {Number(line.stock) > 0
                            ? tf('shopStockShort', { n: String(line.stock) })
                            : t.shopSold || 'Sold'}
                        </p>
                      ) : null}
                      <div className="ak-bag__qty" aria-label={t.shopQty}>
                        <button
                          type="button"
                          aria-label={`${t.shopLess}: ${line.name}`}
                          onClick={() => CartService.setQty(line.productId, line.qty - 1, line.sizeId)}
                        >
                          <Minus aria-hidden="true" size={15} />
                        </button>
                        <span aria-live="polite">{line.qty}</span>
                        <button
                          type="button"
                          aria-label={`${t.shopMore}: ${line.name}`}
                          onClick={() => increase(line)}
                        >
                          <Plus aria-hidden="true" size={15} />
                        </button>
                      </div>
                    </div>
                    <div className="ak-bag__side">
                      <p className="ak-bag__price">{formatEuro(line.lineTotal)}</p>
                      <button
                        type="button"
                        className="ak-bag__remove"
                        aria-label={`${t.shopRemove}: ${line.name}`}
                        onClick={() => CartService.remove(line.productId, line.sizeId)}
                      >
                        <Trash2 aria-hidden="true" size={14} />
                        {t.shopRemove}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <Link to="/shop" className="ak-bag__continue">
                <ArrowRight aria-hidden="true" size={16} />
                {t.shopCartContinue}
              </Link>
            </section>

            <aside className="ak-bag__summary" aria-labelledby="ak-bag-summary-title">
              <h2 id="ak-bag-summary-title">{t.shopSummary}</h2>
              <dl>
                <div>
                  <dt>{t.shopSubtotal}</dt>
                  <dd>{summary.subtotalLabel}</dd>
                </div>
                {(summary.discounts || []).map((item) => (
                  <div className="ak-bag__discount" key={item.type}>
                    <dt>{t.shopCartDiscount}</dt>
                    <dd>−{formatEuro(item.amount)}</dd>
                  </div>
                ))}
                <div>
                  <dt>{t.shopShipping}</dt>
                  <dd>{summary.shippingCostLabel}</dd>
                </div>
                <div className="ak-bag__grand-total">
                  <dt>{t.shopCartGrandTotal}</dt>
                  <dd>{summary.totalLabel}</dd>
                </div>
              </dl>
              {delivery ? (
                <p className="ak-bag__shipping-note">
                  {tf('shopCartShippingNote', {
                    method: t.shopCartStandardDelivery,
                    min: String(Math.max(1, delivery.etaDays - 1)),
                    max: String(delivery.etaDays + 1),
                  })}
                </p>
              ) : null}

              <form className="ak-bag__coupon" onSubmit={applyCoupon}>
                <label htmlFor="ak-bag-coupon">{t.shopCartCoupon}</label>
                <div className="ak-bag__coupon-entry">
                  <input
                    id="ak-bag-coupon"
                    type="text"
                    value={coupon}
                    placeholder={t.shopCartCouponPlaceholder}
                    onChange={(event) => {
                      setCoupon(event.target.value)
                      setCouponMessage('')
                    }}
                    autoComplete="off"
                  />
                  <button type="submit" disabled={!coupon.trim()}>
                    {t.shopCartCouponApply}
                  </button>
                </div>
                {couponMessage ? <p role="status">{couponMessage}</p> : null}
              </form>

              {stockWarn ? (
                <p className="ak-bag__stock ak-bag__stock--banner" role="alert">
                  {stockWarn}
                </p>
              ) : null}
              {!summary.stockOk ? (
                <p className="ak-bag__stock ak-bag__stock--banner" role="alert">
                  {t.shopSold || 'Sold'}
                </p>
              ) : null}
              <button
                type="button"
                className="ak-bag__checkout"
                onClick={goCheckout}
                disabled={!summary.stockOk}
              >
                {t.shopCheckout}
              </button>
              <button type="button" className="ak-bag__clear" onClick={() => CartService.clear()}>
                {t.shopClearCart}
              </button>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  )
}

export default CartPage
