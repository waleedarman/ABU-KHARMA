import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ORDER_STATUS_LABELS, OrderService, formatEuro } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './ShopTheme.css'
import './CartAccount.css'
import './CheckoutFlow.css'

function OrderConfirmationPage() {
  const { orderId } = useParams()
  const location = useLocation()
  const { t, isRtl, formatDateTime } = useLanguage()
  const [order, setOrder] = useState(location.state?.order || null)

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

  if (!order) {
    return (
      <main className="ak-bag" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="ak-bag__wrap">
          <p>{t.shopOrderLoading}</p>
        </div>
      </main>
    )
  }

  if (order.id !== orderId) return <Navigate to="/konto" replace />

  const eta = OrderService.estimateDeliveryDate(order)

  return (
    <main className="ak-bag" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-bag__wrap">
        <header className="ak-bag__head">
          <p className="ak-bag__eyebrow">{t.shopOrderConfirmEyebrow}</p>
          <h1 className="ak-bag__title">{t.shopOrderConfirmThanks}</h1>
          <p className="ak-bag__lead">{t.shopOrderConfirmLead}</p>
        </header>

        <div className="ak-account__grid">
          <section className="ak-account__card">
            <p className="ak-account__order-id">
              {t.shopOrderNo} {order.id}
            </p>
            <p className="ak-account__order-date">{formatDateTime(order.createdAt)}</p>
            <p className="ak-account__order-status">
              {t.shopOrderStatusLabel} {ORDER_STATUS_LABELS[order.status] || order.status}
            </p>

            <ul className="ak-account__order-items" style={{ marginTop: 18 }}>
              {(order.items || []).map((item, index) => (
                <li key={`${order.id}-${index}`}>
                  {item.qty}× {item.name} · {item.sizeLabel}
                  {item.loyaltyReward ? t.shopOrderFreeItem : ''} — {formatEuro(item.lineTotal)}
                </li>
              ))}
            </ul>

            <dl className="ak-co__review" style={{ marginTop: 20 }}>
              <div>
                <dt>{t.shopOrderShipAddress}</dt>
                <dd>
                  {order.shippingAddress?.firstName} {order.shippingAddress?.lastName}
                  <br />
                  {order.shippingAddress?.street} {order.shippingAddress?.houseNumber}
                  <br />
                  {order.shippingAddress?.postalCode} {order.shippingAddress?.city}
                </dd>
              </div>
              <div>
                <dt>{t.shopShipping}</dt>
                <dd>
                  {order.deliveryMethodName} · {order.deliveryEtaLabel}
                  <br />
                  {t.shopOrderEta} {formatDateTime(eta)}
                </dd>
              </div>
              <div>
                <dt>{t.shopCheckoutReviewPayment}</dt>
                <dd>
                  {order.paymentStatus || 'demo-bezahlt'} ({t.shopCheckoutReviewPaymentValue})
                </dd>
              </div>
              <div>
                <dt>{t.shopCheckoutGrandTotal}</dt>
                <dd>{order.totalLabel || formatEuro(order.totalValue)}</dd>
              </div>
            </dl>
          </section>

          <aside className="ak-account__side">
            <section className="ak-account__card">
              <h2>{t.shopOrderNextSteps}</h2>
              <nav className="ak-account__links">
                <Link to={`/bestellung/verfolgen/${order.id}`}>{t.shopOrderTrack}</Link>
                <Link to="/konto">{t.navMyOrders}</Link>
                <Link to="/shop">{t.navContinueShopping}</Link>
              </nav>
            </section>
          </aside>
        </div>
      </div>
    </main>
  )
}

export default OrderConfirmationPage