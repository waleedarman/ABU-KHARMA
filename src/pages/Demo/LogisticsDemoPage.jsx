/**
 * Demo logistics console — advances shared OrderService statuses.
 * Not a production carrier integration.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ORDER_STATUS_LABELS, OrderService } from '../../services'
import '../Shop/ShopTheme.css'
import '../Shop/CartAccount.css'

function LogisticsDemoPage() {
  const [orders, setOrders] = useState([])
  const [message, setMessage] = useState('')

  async function refresh() {
    setOrders(await OrderService.listAll())
  }

  useEffect(() => {
    refresh()
    return OrderService.subscribe(() => refresh())
  }, [])

  async function advance(orderId) {
    const result = await OrderService.advanceFulfillment(orderId, { actor: 'logistics-demo' })
    if (!result.ok) setMessage(result.reason || 'Aktion nicht möglich')
    else {
      setMessage(
        result.order.status === 'zugestellt'
          ? `Zugestellt — Treuestempel-Prüfung für ${result.order.id}`
          : `Status: ${ORDER_STATUS_LABELS[result.order.status]}`,
      )
    }
    refresh()
  }

  return (
    <main className="ak-bag">
      <div className="ak-bag__wrap">
        <header className="ak-bag__head">
          <p className="ak-bag__eyebrow">Demo · Logistik</p>
          <h1 className="ak-bag__title">Fulfillment-Konsole</h1>
          <p className="ak-bag__lead">
            Gemeinsame Aufträge mit Kundenkonto und Admin — Statuswechsel nur hier (Demo).
          </p>
        </header>
        {message ? <p className="ak-account__order-status">{message}</p> : null}
        <ul className="ak-account__orders">
          {orders.map((order) => (
            <li key={order.id} className="ak-account__order">
              <div className="ak-account__order-top">
                <div>
                  <p className="ak-account__order-id">{order.id}</p>
                  <p className="ak-account__order-date">
                    {ORDER_STATUS_LABELS[order.status]} · Stempel:{' '}
                    {order.loyaltyStampIssued ? 'ja' : 'nein'}
                  </p>
                </div>
                <button type="button" className="ak-bag__btn ak-bag__btn--primary" onClick={() => advance(order.id)}>
                  Nächster Status
                </button>
              </div>
              <p className="ak-account__order-date">
                <Link to={`/bestellung/verfolgen/${order.id}`}>Kundentracking öffnen</Link>
              </p>
            </li>
          ))}
        </ul>
        {!orders.length ? <p className="ak-bag__lead">Noch keine Bestellungen.</p> : null}
      </div>
    </main>
  )
}

export default LogisticsDemoPage
