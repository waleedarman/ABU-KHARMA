import { Link, useLocation, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { COMMERCIAL_STATUS_LABELS, CommercialOrderService } from '../../services'
import './B2BTheme.css'

function BusinessConfirmationPage() {
  const { orderId } = useParams()
  const location = useLocation()
  const { t } = useLanguage()
  const [order, setOrder] = useState(location.state?.order || null)

  useEffect(() => {
    let alive = true
    CommercialOrderService.getById(orderId).then((found) => {
      if (alive && found) setOrder(found)
    })
    return () => {
      alive = false
    }
  }, [orderId])

  if (!order) {
    return (
      <main className="ak-b2b">
        <div className="ak-b2b__shell">
          <p className="ak-b2b__lead">…</p>
        </div>
      </main>
    )
  }

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <p className="ak-b2b__eyebrow">{t.b2bStatusReceived}</p>
        <h1 className="ak-b2b__title">{t.b2bConfirmTitle}</h1>
        <p className="ak-b2b__lead">{t.b2bConfirmLead}</p>

        <section className="ak-b2b-panel" style={{ marginTop: 28 }}>
          <dl className="ak-b2b-summary" style={{ position: 'static' }}>
            <div>
              <dt>{t.b2bConfirmRef}</dt>
              <dd>{order.id}</dd>
            </div>
            <div>
              <dt>{t.companyName || 'Firma'}</dt>
              <dd>{order.companyName}</dd>
            </div>
            <div>
              <dt>{t.b2bFieldVariety}</dt>
              <dd>{order.variety}</dd>
            </div>
            <div>
              <dt>{t.b2bFieldQuantity}</dt>
              <dd>{order.liters} L</dd>
            </div>
            <div>
              <dt>{t.b2bFieldPackaging}</dt>
              <dd>{order.packagingLabelKey ? t[order.packagingLabelKey] : order.packagingId}</dd>
            </div>
            <div>
              <dt>{t.b2bSummaryTotal}</dt>
              <dd>{order.totalLabel}</dd>
            </div>
            <div>
              <dt>{t.b2bPreferredDate}</dt>
              <dd>{order.preferredDeliveryDate || '—'}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{COMMERCIAL_STATUS_LABELS[order.status] || order.status}</dd>
            </div>
          </dl>
          <p className="ak-b2b-note">{t.b2bSummaryEstimateNote}</p>
        </section>

        <div className="ak-b2b-rec__actions" style={{ marginTop: 24 }}>
          <Link to={`/unternehmen/verfolgen/${order.id}`} className="ak-b2b__btn ak-b2b__btn--primary">
            {t.b2bTrackDelivery}
          </Link>
          <Link to="/unternehmen/konto?tab=orders" className="ak-b2b__btn ak-b2b__btn--ghost">
            {t.b2bToAccount}
          </Link>
          <Link to="/unternehmen" className="ak-b2b__btn ak-b2b__btn--ghost">
            {t.b2bContinueShop}
          </Link>
        </div>
      </div>
    </main>
  )
}

export default BusinessConfirmationPage
