import { Link, Navigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AuthService,
  COMMERCIAL_STATUS,
  CommercialOrderService,
  commercialStageIndex,
} from '../../services'
import { statusLabel } from './b2bFormat'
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
    return <Navigate to="/konto-auswaehlen" replace state={{ next: `/unternehmen/verfolgen/${orderId}` }} />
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
  const flow = terminal.includes(order.status)
    ? [order.status]
    : [t.b2bStageReview, t.b2bStageOffer, t.b2bStageAgreement, t.b2bStagePrep, t.b2bStageShip]
  const currentIdx = terminal.includes(order.status) ? 0 : commercialStageIndex(order.status)

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <p className="ak-b2b__eyebrow">{t.b2bTrackTitle}</p>
        <h1 className="ak-b2b__title">{order.id}</h1>
        <p className="ak-b2b__lead">
          {t.b2bTrackLead} · <strong>{statusLabel(order.status, lang)}</strong>
        </p>

        <ol className="ak-b2b-track">
          {flow.map((status, index) => {
            const done = currentIdx >= index
            const history = terminal.includes(order.status)
              ? (order.statusHistory || []).find((item) => item.status === status)
              : (order.statusHistory || []).find((item) => commercialStageIndex(item.status) === index)
            return (
              <li key={status} className={done ? 'is-done' : ''}>
                <span className="ak-b2b-track__dot" aria-hidden="true" />
                <div>
                  <strong>{terminal.includes(order.status) ? statusLabel(status, lang) : status}</strong>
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

        <p className="ak-b2b-note">
          <a href={`/unternehmen/auftraege/${order.id}`}>{t.b2bOpenOrder}</a>
        </p>
      </div>
    </main>
  )
}

export default BusinessTrackingPage
