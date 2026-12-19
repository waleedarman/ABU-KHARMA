import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AuthService, CommercialOrderService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatDay, money, statusLabel } from './b2bFormat'
import './CommercialOrderDetail.css'

function latestOffer(order) {
  const offers = (order.offers || []).filter((offer) => offer.status !== 'draft')
  const version = Number(order.currentOfferVersion) || 0
  return offers.find((offer) => offer.version === version)
    || [...offers].reverse().find((offer) => ['sent', 'accepted'].includes(offer.status))
    || offers[offers.length - 1]
    || null
}

function CommercialOffersPage() {
  const { t, lang, isRtl } = useLanguage()
  const [orders, setOrders] = useState([])

  async function load() {
    const list = await CommercialOrderService.listForBusiness()
    setOrders(list.filter((order) => (order.offers || []).some((offer) => offer.status !== 'draft')))
  }

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    load()
    return CommercialOrderService.subscribe(() => load())
  }, [])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/konto-auswaehlen" replace state={{ next: '/unternehmen/angebote' }} />
  }

  return (
    <main className="ak-req" dir={isRtl ? 'rtl' : 'ltr'}>
      <header className="ak-req__head">
        <div>
          <h1>{t.b2bOffersTitle}</h1>
          <p>{t.b2bOffersIndexLead}</p>
          <p><Link to="/unternehmen/anfrage">{t.b2bNavRequests}</Link></p>
        </div>
      </header>
      {!orders.length ? <p className="ak-req__lead">{t.b2bOffersEmpty}</p> : (
        <table className="ak-req__card">
          <thead>
            <tr>
              <th>{t.b2bReferenceLabel}</th>
              <th>{t.b2bAgreementVersion}</th>
              <th>{t.b2bStatusLabel}</th>
              <th>{t.b2bOfferTotal}</th>
              <th>{t.b2bColDate}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const offer = latestOffer(order)
              if (!offer) return null
              return (
                <tr key={order.id}>
                  <td>{order.reference}</td>
                  <td>{offer.version}</td>
                  <td>{statusLabel(order.status, lang)}</td>
                  <td>{money(offer.totalCents, lang)}</td>
                  <td>{formatDay(offer.sentAt || offer.createdAt, lang)}</td>
                  <td><Link to={`/unternehmen/auftraege/${order.id}`}>{t.b2bOpenOrder}</Link></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </main>
  )
}

export default CommercialOffersPage
