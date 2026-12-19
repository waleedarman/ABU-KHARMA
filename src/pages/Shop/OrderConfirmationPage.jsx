import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { Check, Info } from 'lucide-react'
import { AddressService, AuthService, OrderService, ProductService, formatEuro } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './ShopTheme.css'
import './OrderConfirmation.css'

const STATUS_I18N = {
  eingegangen: 'shopOrderStatusReceived',
  bestaetigt: 'shopOrderStatusConfirmed',
  vorbereitung: 'shopOrderStatusPreparing',
  versendet: 'shopOrderStatusShipped',
  zustellung: 'shopOrderStatusDelivering',
  zugestellt: 'shopOrderStatusDelivered',
  storniert: 'shopOrderStatusCancelled',
  retoure: 'shopOrderStatusReturned',
}

function itemPhoto(item) {
  if (item?.photo) return item.photo
  const product =
    ProductService.getTrustedById?.(item?.productId || item?.id) ||
    ProductService.getById?.(item?.productId || item?.id)
  return product?.photo || ''
}

function OrderConfirmationPage() {
  const { orderId } = useParams()
  const location = useLocation()
  const { t, isRtl, formatDateTime, formatDate } = useLanguage()
  const [order, setOrder] = useState(location.state?.order || null)
  const [savePrompt, setSavePrompt] = useState(() =>
    Boolean(location.state?.offerSaveAddress && location.state?.pendingAddress && AuthService.isB2CLoggedIn()),
  )
  const [pendingAddress] = useState(() => location.state?.pendingAddress || null)
  const [saveBusy, setSaveBusy] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')

  useEffect(() => {
    let alive = true
    if (!order || order.id !== orderId) {
      OrderService.getById(orderId).then((found) => {
        if (alive) setOrder(found)
      })
    }
    return () => {
      alive = false
    }
  }, [orderId, order])

  const eta = useMemo(() => (order ? OrderService.estimateDeliveryDate(order) : null), [order])

  async function handleSaveAddress(shouldSave) {
    if (!shouldSave) {
      setSavePrompt(false)
      return
    }
    if (!pendingAddress || saveBusy) return
    setSaveBusy(true)
    const result = await AddressService.save({ ...pendingAddress, country: 'DE', isDefault: true }).catch(() => ({
      ok: false,
    }))
    setSaveBusy(false)
    setSavePrompt(false)
    setSaveNotice(result?.ok ? t.checkoutSaveAddressSaved : t.checkoutSaveAddressFailed)
  }

  if (!order) {
    return (
      <main className="ak-oc" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="ak-oc__wrap">
          <p className="ak-oc__lead">{t.shopOrderLoading}</p>
        </div>
      </main>
    )
  }

  if (order.id !== orderId) return <Navigate to="/konto" replace />

  const statusKey = STATUS_I18N[order.status]
  const statusLabel = (statusKey && t[statusKey]) || order.status
  const subtotal = Number(order.subtotalValue ?? order.subtotal ?? 0)
  const shipping = Number(order.shippingCost ?? 0)
  const discount = Number(order.discountAmount ?? order.discountValue ?? 0)
  const total = Number(order.totalValue ?? 0)
  const address = order.shippingAddress || order.address || {}

  return (
    <main className="ak-oc" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-oc__wrap">
        <header className="ak-oc__hero">
          <div className="ak-oc__success" aria-hidden="true">
            <Check />
          </div>
          <h1 className="ak-oc__title">{t.orderConfirmTitle}</h1>
          <p className="ak-oc__lead">{t.shopOrderConfirmThanks}</p>
        </header>

        <div className="ak-oc__layout">
          <section className="ak-oc__panel" aria-label={t.shopOrderConfirmEyebrow}>
            {savePrompt ? (
              <div className="ak-oc__save-address" role="region" aria-label={t.checkoutSaveAddressPrompt}>
                <p>{t.checkoutSaveAddressPrompt}</p>
                <div className="ak-oc__save-address-actions">
                  <button
                    type="button"
                    className="ak-oc__btn ak-oc__btn--primary"
                    disabled={saveBusy}
                    onClick={() => handleSaveAddress(true)}
                  >
                    {t.checkoutSaveAddressYes}
                  </button>
                  <button
                    type="button"
                    className="ak-oc__btn ak-oc__btn--ghost"
                    disabled={saveBusy}
                    onClick={() => handleSaveAddress(false)}
                  >
                    {t.checkoutSaveAddressNo}
                  </button>
                </div>
              </div>
            ) : null}
            {saveNotice ? (
              <p className="ak-oc__save-address-note" role="status">
                {saveNotice}
              </p>
            ) : null}

            <div className="ak-oc__meta">
              <div className="ak-oc__meta-block">
                <span className="ak-oc__meta-label">{t.shopOrderNo}</span>
                <span className="ak-oc__meta-value">{order.id}</span>
              </div>
              <div className="ak-oc__meta-block">
                <span className="ak-oc__meta-label">{t.shopOrderDateLabel}</span>
                <span className="ak-oc__meta-value">{formatDateTime(order.createdAt)}</span>
              </div>
              <span className="ak-oc__badge">{statusLabel}</span>
            </div>

            <ul className="ak-oc__items">
              {(order.items || []).map((item, index) => {
                const photo = itemPhoto(item)
                return (
                  <li key={`${order.id}-${item.productId || index}-${item.sizeId || index}`} className="ak-oc__item">
                    <div className="ak-oc__thumb">
                      {photo ? <img src={photo} alt="" /> : null}
                    </div>
                    <div className="ak-oc__item-body">
                      <p className="ak-oc__item-name">{item.name}</p>
                      <p className="ak-oc__item-meta">
                        {item.sizeLabel}
                        {item.loyaltyReward ? t.shopOrderFreeItem : ''}
                        {' · '}
                        {item.qty}×
                      </p>
                    </div>
                    <span className="ak-oc__item-price">{formatEuro(item.lineTotal)}</span>
                  </li>
                )
              })}
            </ul>

            <div className="ak-oc__details">
              <div className="ak-oc__detail">
                <h3>{t.shopOrderShipAddress}</h3>
                <p>
                  {[address.firstName, address.lastName].filter(Boolean).join(' ')}
                  <br />
                  {[address.street, address.houseNumber].filter(Boolean).join(' ')}
                  {address.apartment ? (
                    <>
                      <br />
                      {address.apartment}
                    </>
                  ) : null}
                  <br />
                  {[address.postalCode, address.city].filter(Boolean).join(' ')}
                  <br />
                  {t.shopFieldCountryDe}
                </p>
              </div>
              <div className="ak-oc__detail">
                <h3>{t.shopCheckoutReviewPayment}</h3>
                <p>
                  {order.paymentStatus || 'demo-bezahlt'}
                  <br />
                  {t.shopCheckoutReviewPaymentValue}
                </p>
              </div>
            </div>

            <div className="ak-oc__loyalty">
              <Info aria-hidden="true" />
              <p>{t.shopCheckoutLoyaltyHint}</p>
            </div>
          </section>

          <aside className="ak-oc__summary" aria-label={t.shopOrderSummaryTitle}>
            <h2 className="ak-oc__summary-title">{t.shopOrderSummaryTitle}</h2>
            <dl className="ak-oc__totals">
              <div>
                <dt>{t.shopSubtotal}</dt>
                <dd>{formatEuro(subtotal)}</dd>
              </div>
              {discount > 0 ? (
                <div>
                  <dt>{t.shopCartDiscount}</dt>
                  <dd>−{formatEuro(discount)}</dd>
                </div>
              ) : null}
              <div>
                <dt>{t.shopShipping}</dt>
                <dd>{formatEuro(shipping)}</dd>
              </div>
              <div className="ak-oc__total">
                <dt>{t.shopCheckoutGrandTotal}</dt>
                <dd>{order.totalLabel || formatEuro(total)}</dd>
              </div>
            </dl>

            {eta ? (
              <div className="ak-oc__eta">
                <span>{t.shopOrderEta}</span>
                <strong>
                  {formatDate(eta)}
                  {order.deliveryMethodName || order.deliveryEtaLabel
                    ? ` · ${[order.deliveryMethodName, order.deliveryEtaLabel].filter(Boolean).join(' · ')}`
                    : ''}
                </strong>
              </div>
            ) : null}

            <div className="ak-oc__actions">
              <Link className="ak-oc__btn ak-oc__btn--primary" to={`/bestellung/verfolgen/${order.id}`}>
                {t.shopOrderTrack}
              </Link>
              <Link className="ak-oc__btn ak-oc__btn--ghost" to="/konto?tab=orders">
                {t.navMyOrders}
              </Link>
              <Link className="ak-oc__link" to="/shop">
                {t.navContinueShopping}
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}

export default OrderConfirmationPage
