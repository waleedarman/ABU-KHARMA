import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AuthService, CommercialOrderService } from '../../services'
import { businessKeyFromSession, getDb } from '../../services/mockDb'
import { useLanguage } from '../../i18n/LanguageContext'
import { money, statusLabel } from './b2bFormat'
import AgreementPreview from './AgreementPreview'
import './B2BTheme.css'
import './ProductCatalog.css'

function useBusinessOrders() {
  const [orders, setOrders] = useState([])
  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    async function load() {
      setOrders(await CommercialOrderService.listForBusiness())
    }
    load()
    return CommercialOrderService.subscribe(() => load())
  }, [])
  return orders
}

function Gate({ next, children }) {
  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/konto-auswaehlen" replace state={{ next }} />
  }
  return children
}

export function BusinessAgreementsPage() {
  const { t, lang, isRtl } = useLanguage()
  const orders = useBusinessOrders().filter((order) => order.agreement)
  const [message, setMessage] = useState('')
  return (
    <Gate next="/unternehmen/vereinbarungen">
      <main className="ak-ops" dir={isRtl ? 'rtl' : 'ltr'}>
        <header className="ak-ops__head"><div><h1>{t.b2bNavAgreements}</h1><p>{t.b2bDemoSignature}</p><p><Link to="/unternehmen/dokumente">{t.b2bNavDocuments}</Link> · <Link to="/unternehmen/rechnungen">{t.b2bNavInvoices}</Link></p></div></header>
        {message ? <p className="ak-ops__hint">{message}</p> : null}
        {orders.length ? orders.map((order) => (
          <section key={order.id} className="ak-ops__panel">
            <Link to={`/unternehmen/auftraege/${order.id}`}>{order.reference}</Link>
            <AgreementPreview
              order={order}
              t={t}
              lang={lang}
              isRtl={isRtl}
              versions={(order.offers || []).filter((item) => item.status !== 'draft')}
              negotiation={order.negotiation || []}
              onApprove={order.status === 'awaiting_confirmation' && !order.agreement.approvals?.business?.at
                ? async () => {
                    const result = await CommercialOrderService.approveAgreement(order.id, 'business')
                    const deliveryError = {
                      'delivery-past': t.b2bDeliveryPast,
                      'delivery-range': t.b2bDeliveryRangeInvalid,
                      'offer-fields': t.b2bDeliveryMissing,
                    }[result?.reason]
                    setMessage(result?.ok ? t.b2bActionSaved : deliveryError || t.b2bErrSubmit)
                  }
                : undefined}
            />
          </section>
        )) : <p className="ak-ops__empty">{t.b2bNoAgreement}</p>}
      </main>
    </Gate>
  )
}

export function BusinessShipmentsPage() {
  const { t, lang, isRtl } = useLanguage()
  const orders = useBusinessOrders().filter((order) => order.shipment)
  return (
    <Gate next="/unternehmen/sendungen">
      <main className="ak-ops" dir={isRtl ? 'rtl' : 'ltr'}>
        <header className="ak-ops__head"><div><h1>{t.b2bNavTracking}</h1><p><Link to="/unternehmen/auftraege">{t.b2bNavOrders}</Link></p></div></header>
        <section className="ak-ops__panel">
          {orders.length ? (
            <table className="ak-ops__table">
              <thead><tr><th>{t.b2bColRef}</th><th>{t.b2bColStatus}</th><th>{t.b2bTrackingNo}</th></tr></thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td><Link to={`/unternehmen/auftraege/${order.id}`}>{order.reference}</Link></td>
                    <td>{statusLabel(order.status, lang)}</td>
                    <td>{order.shipment.trackingNumber || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="ak-ops__empty">{t.b2bEmptyShipments}</p>}
        </section>
      </main>
    </Gate>
  )
}

export function BusinessInvoicesPage() {
  const { t, lang, isRtl } = useLanguage()
  const [invoices, setInvoices] = useState([])
  useEffect(() => {
    const key = businessKeyFromSession()
    setInvoices(getDb().businessInvoices?.[key] || [])
    return CommercialOrderService.subscribe(() => setInvoices(getDb().businessInvoices?.[key] || []))
  }, [])
  return (
    <Gate next="/unternehmen/rechnungen">
      <main className="ak-ops" dir={isRtl ? 'rtl' : 'ltr'}>
        <header className="ak-ops__head"><div><h1>{t.b2bNavInvoices}</h1><p><Link to="/unternehmen/dokumente">{t.b2bNavDocuments}</Link> · <Link to="/unternehmen/vereinbarungen">{t.b2bNavAgreements}</Link></p></div></header>
        <section className="ak-ops__panel">
          {invoices.length ? (
            <table className="ak-ops__table">
              <thead><tr><th>{t.b2bColRef}</th><th>{t.b2bOfferTotal}</th><th>{t.b2bColStatus}</th></tr></thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>{invoice.reference || invoice.commercialOrderId}</td>
                    <td>{invoice.totalLabel || money(invoice.totalCents, lang)}</td>
                    <td>{invoice.status === 'paid-demo' || invoice.status === 'bezahlt' ? t.b2bPaidDemo : invoice.status === 'due-demo' ? t.b2bDueOnTerms : invoice.status === 'issued-demo' ? t.b2bInvoiceIssued : invoice.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="ak-ops__empty">{t.b2bEmptyInvoices}</p>}
        </section>
      </main>
    </Gate>
  )
}
