import { Link, Navigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AuthService,
  COMMERCIAL_FULFILLMENT_FLOW,
  COMMERCIAL_STATUS,
  COMMERCIAL_STATUS_LABELS,
  CommercialOrderService,
} from '../../services'
import './B2BTheme.css'

function formatDate(ts, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : lang === 'en' ? 'en-GB' : 'de-DE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ts))
  } catch {
    return String(ts)
  }
}

function BusinessTrackingPage() {
  const { orderId } = useParams()
  const { t, lang } = useLanguage()
  const [order, setOrder] = useState(null)

  useEffect(() => {
    let alive = true
    async function load() {
      const found = await CommercialOrderService.getById(orderId)
      if (alive) setOrder(found)
    }
    load()
    return CommercialOrderService.subscribe(() => load())
  }, [orderId])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/anmelden" replace state={{ next: `/unternehmen/verfolgen/${orderId}`, accountHint: 'b2b' }} />
  }

  if (!order) {
    return (
      <main className="ak-b2b">
        <div className="ak-b2b__shell">
          <p className="ak-b2b__lead">…</p>
        </div>
      </main>
    )
  }

  const terminal = [COMMERCIAL_STATUS.CANCELLED, COMMERCIAL_STATUS.REJECTED]
  const flow = terminal.includes(order.status) ? [order.status] : COMMERCIAL_FULFILLMENT_FLOW
  const currentIdx = flow.indexOf(order.status)

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <p className="ak-b2b__eyebrow">{t.b2bTrackTitle}</p>
        <h1 className="ak-b2b__title">{order.id}</h1>
        <p className="ak-b2b__lead">
          {t.b2bTrackLead} · <strong>{COMMERCIAL_STATUS_LABELS[order.status]}</strong>
        </p>

        <ol className="ak-b2b-track">
          {flow.map((status, index) => {
            const done = currentIdx >= index
            const history = (order.statusHistory || []).find((item) => item.status === status)
            return (
              <li key={status} className={done ? 'is-done' : ''}>
                <span className="ak-b2b-track__dot" aria-hidden="true" />
                <div>
                  <strong>{COMMERCIAL_STATUS_LABELS[status]}</strong>
                  <p style={{ margin: '4px 0 0', fontSize: 12 }}>
                    {history ? formatDate(history.at, lang) : '—'}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>

        <section className="ak-b2b-panel" style={{ marginTop: 28 }}>
          <h2>{t.b2bOrderReview}</h2>
          <p className="ak-b2b-note">
            {order.companyName} · {order.liters} L · {order.variety}
            <br />
            {order.deliveryAddress?.postalCode} {order.deliveryAddress?.city}
            <br />
            {order.preferredDeliveryDate ? `${t.b2bPreferredDate}: ${order.preferredDeliveryDate}` : null}
          </p>
          <div className="ak-b2b-rec__actions">
            <Link to="/unternehmen/konto?tab=orders" className="ak-b2b__btn ak-b2b__btn--ghost">
              {t.b2bToAccount}
            </Link>
            <Link to="/unternehmen" className="ak-b2b__btn ak-b2b__btn--primary">
              {t.b2bContinueShop}
            </Link>
          </div>
        </section>

        {!terminal.includes(order.status) && order.status !== COMMERCIAL_STATUS.DELIVERED ? (
          <section className="ak-b2b-panel" style={{ marginTop: 16 }}>
            <h2>Demo: administrative Bestätigung</h2>
            <p className="ak-b2b-note">
              Simuliert Admin-Freigabe und Lieferfortschritt. Kein echtes Backend — nur für die Hackathon-Demo.
            </p>
            <div className="ak-b2b__actions">
              {order.status === COMMERCIAL_STATUS.RECEIVED || order.status === COMMERCIAL_STATUS.REVIEW ? (
                <button
                  type="button"
                  className="ak-b2b__btn ak-b2b__btn--primary"
                  onClick={async () => {
                    await CommercialOrderService.adminConfirmOrder(order.id, {
                      agreedDeliveryDate: order.preferredDeliveryDate || null,
                    })
                  }}
                >
                  Auftrag bestätigen (Demo)
                </button>
              ) : null}
              <button
                type="button"
                className="ak-b2b__btn ak-b2b__btn--ghost"
                onClick={async () => {
                  await CommercialOrderService.adminAdvanceSupply(order.id)
                }}
              >
                Nächsten Lieferstatus setzen (Demo)
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  )
}

export default BusinessTrackingPage
