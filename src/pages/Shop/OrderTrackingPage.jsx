import { Link, Navigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import {
  AuthService,
  FULFILLMENT_FLOW,
  ORDER_STATUS,
  OrderService,
  formatEuro,
} from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './ShopTheme.css'
import './CartAccount.css'
import './CheckoutFlow.css'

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

function OrderTrackingPage() {
  const { orderId } = useParams()
  const { t, tf, isRtl, formatDateTime } = useLanguage()
  const [order, setOrder] = useState(null)
  const statusLabel = (status) => t[STATUS_I18N[status]] || status

  useEffect(() => {
    let alive = true
    async function load() {
      const found = await OrderService.getById(orderId)
      if (alive) setOrder(found)
    }
    load()
    return OrderService.subscribe(() => load())
  }, [orderId])

  const session = AuthService.getSession()
  const customerKey = session?.email
    ? `${session.accountType === 'b2b' ? 'b2b' : 'b2c'}:${String(session.email).toLowerCase()}`
    : null

  if (!AuthService.isB2CLoggedIn()) {
    return <Navigate to="/anmelden" replace state={{ next: `/bestellung/verfolgen/${orderId}` }} />
  }

  if (!order) {
    return (
      <main className="ak-bag" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="ak-bag__wrap">
          <p>{t.shopShipmentLoading}</p>
        </div>
      </main>
    )
  }

  if (customerKey && order.customerKey && order.customerKey !== customerKey) {
    return (
      <main className="ak-bag" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="ak-bag__wrap">
          <p>{t.shopCheckoutErrGeneric}</p>
          <Link to="/konto?tab=orders">{t.accountTabOrders}</Link>
        </div>
      </main>
    )
  }

  const flow =
    order.status === ORDER_STATUS.CANCELLED || order.status === ORDER_STATUS.RETURNED
      ? [order.status]
      : FULFILLMENT_FLOW
  const currentIdx = flow.indexOf(order.status)
  const eta = OrderService.estimateDeliveryDate(order)

  return (
    <main className="ak-bag" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-bag__wrap">
        <header className="ak-bag__head">
          <p className="ak-bag__eyebrow">{t.shopTrackEyebrow}</p>
          <h1 className="ak-bag__title">
            {tf('shopTrackTitle', { id: order.id.slice(-8).toUpperCase() })}
          </h1>
          <p className="ak-bag__lead">
            {t.shopTrackLead}{' '}
            <strong>{statusLabel(order.status)}</strong>
          </p>
        </header>

        <ol className="ak-track">
          {flow.map((status, index) => {
            const done = currentIdx >= index || order.status === status
            const history = (order.statusHistory || []).find((item) => item.status === status)
            return (
              <li key={status} className={done ? 'is-done' : ''}>
                <span className="ak-track__dot" aria-hidden="true" />
                <div>
                  <strong>{statusLabel(status)}</strong>
                  {history ? <p>{formatDateTime(history.at)}</p> : <p>{t.shopTrackPending}</p>}
                </div>
              </li>
            )
          })}
        </ol>

        <div className="ak-account__grid" style={{ marginTop: 28 }}>
          <section className="ak-account__card">
            <h2>{t.shopTrackItems}</h2>
            <ul className="ak-account__order-items">
              {(order.items || []).map((item, index) => (
                <li key={`${order.id}-t-${index}`}>
                  {item.qty}× {item.name} · {item.sizeLabel} — {formatEuro(item.lineTotal)}
                </li>
              ))}
            </ul>
            <p className="ak-account__order-date" style={{ marginTop: 14 }}>
              {t.shopTrackEta} {formatDateTime(eta)}
            </p>
            <p className="ak-account__order-date">
              {tf('shopTrackDemoNote', { method: order.deliveryMethodName })}
            </p>
          </section>
          <aside className="ak-account__side">
            <section className="ak-account__card">
              <h2>{t.shopOrderShipAddress}</h2>
              <p className="ak-account__order-date">
                {order.shippingAddress?.firstName} {order.shippingAddress?.lastName}
                <br />
                {order.shippingAddress?.street} {order.shippingAddress?.houseNumber}
                <br />
                {order.shippingAddress?.postalCode} {order.shippingAddress?.city}
              </p>
              <nav className="ak-account__links" style={{ marginTop: 16 }}>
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

export default OrderTrackingPage