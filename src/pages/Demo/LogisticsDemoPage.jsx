/**
 * Existing logistics console, extended for B2B export.
 * B2C retail advancement stays available. Supplier auth is a frontend demo gate.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CommercialOrderService, LogisticsAuth, NotificationService, ORDER_STATUS_LABELS, OrderService } from '../../services'
import { LOGISTICS_SUPPLIER, commercialStatusLabel } from '../../services/wholesaleConfig'
import '../B2B/B2BTheme.css'
import './LogisticsDemo.css'

const PRODUCT_DE = {
  'qizha-paste': 'Qizha-Paste',
  'black-seed-oil': 'Schwarzkümmelöl',
  'gift-set': 'Geschenkset',
}

function productLabel(productId) {
  return PRODUCT_DE[productId] || productId
}

function supplierError(reason) {
  return {
    'quote-fields': 'Abholung, Versandkosten und Lieferzeitraum sind erforderlich.',
    'invalid-status': 'Diese Aktion ist im aktuellen Schritt nicht möglich.',
    'proof-required': 'Für die Zustellung ist ein Nachweis erforderlich.',
    'logistics-not-confirmed': 'Die Logistikbestätigung fehlt noch.',
    'not-assigned': 'Die Sendung ist noch nicht zugewiesen.',
    action: 'Diese Versandaktion ist nicht verfügbar.',
  }[reason] || 'Die Aktion konnte nicht ausgeführt werden.'
}

function nextShipAction(order) {
  if (order.status === 'ready_for_pickup') return 'collect'
  if (order.status === 'collected') return 'transit'
  if (order.status === 'in_transit') return 'customs'
  if (order.status === 'customs_clearance') return 'out_for_delivery'
  if (order.status === 'out_for_delivery') return 'deliver'
  return ''
}

function LogisticsDemoPage() {
  const [session, setSession] = useState(LogisticsAuth.getSession())
  const [email, setEmail] = useState(LOGISTICS_SUPPLIER.email)
  const [password, setPassword] = useState('')
  const [retail, setRetail] = useState([])
  const [queue, setQueue] = useState({ requests: [], shipments: [], quotations: [] })
  const [notes, setNotes] = useState([])
  const [message, setMessage] = useState('')
  const [quote, setQuote] = useState({ shippingCostCents: '', durationDays: '', deliveryFrom: '', deliveryTo: '', pickupAvailable: true })
  const [tracking, setTracking] = useState('')
  const [proof, setProof] = useState('')
  const [pickupDate, setPickupDate] = useState('')

  async function refresh() {
    setRetail(await OrderService.listAll())
    if (LogisticsAuth.isLoggedIn()) {
      setQueue(CommercialOrderService.listLogisticsQueue())
      setNotes(NotificationService.listForSupplier(LogisticsAuth.getSession()?.supplierId))
    }
  }

  useEffect(() => {
    refresh()
    const a = OrderService.subscribe(() => refresh())
    const b = CommercialOrderService.subscribe(() => refresh())
    return () => {
      a()
      b()
    }
  }, [session])

  function login(event) {
    event.preventDefault()
    const result = LogisticsAuth.signIn(email, password)
    if (!result.ok) setMessage('Anmeldung fehlgeschlagen.')
    else {
      setSession(result.session)
      setMessage('')
    }
  }

  async function advanceRetail(orderId) {
    const result = await OrderService.advanceFulfillment(orderId, { actor: 'logistics-demo' })
    setMessage(result.ok ? ORDER_STATUS_LABELS[result.order.status] : result.reason)
    refresh()
  }

  async function submitQuote(orderId) {
    const result = await CommercialOrderService.supplierConfirmLogistics(orderId, {
      ...quote,
      pickupDate: pickupDate || quote.pickupDate,
      shippingCostCents: Math.round(Number(quote.shippingCostCents) * 100),
    })
    setMessage(result.ok ? 'Versandangebot gespeichert.' : supplierError(result.reason))
    refresh()
  }

  async function ship(orderId, action, extra = {}) {
    const result = await CommercialOrderService.supplierUpdateShipment(orderId, action, extra)
    setMessage(result.ok ? 'Sendung aktualisiert.' : supplierError(result.reason))
    refresh()
  }

  if (!session) {
    return (
      <main className="ak-ops ak-logistics">
        <header className="ak-ops__head">
          <div>
            <p className="ak-ops__kicker">Logistikpartner</p>
            <h1>Anmeldung Export & Lieferung</h1>
            <p>Bestehende Logistikkonsole. Demonstrationszugang, keine echte Carrier-Anbindung.</p>
          </div>
        </header>
        <form className="ak-ops__panel ak-ops__fields" onSubmit={login}>
          <label>E-Mail<input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Passwort<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button className="ak-ops__btn" type="submit">Anmelden</button>
          <button className="ak-ops__btn ak-ops__btn--ghost" type="button" onClick={() => { LogisticsAuth.signInDemo(); setSession(LogisticsAuth.getSession()) }}>
            Demo-Zugang
          </button>
          {message ? <p className="ak-ops__error">{message}</p> : null}
          <p className="ak-ops__hint">Demo: {LOGISTICS_SUPPLIER.email}</p>
        </form>
      </main>
    )
  }

  return (
    <main className="ak-ops ak-logistics">
      <header className="ak-ops__head">
        <div>
          <p className="ak-ops__kicker">{session.name}</p>
          <h1>Export und Zustellung</h1>
          <p>Nur zugewiesene Anfragen und Sendungen. Keine Produktpreise, keine internen Margen.</p>
        </div>
        <button type="button" className="ak-ops__btn ak-ops__btn--ghost" onClick={() => { LogisticsAuth.signOut(); setSession(null) }}>Abmelden</button>
      </header>
      {message ? <p className="ak-ops__hint">{message}</p> : null}

      <details className="ak-ops__panel">
        <summary>Benachrichtigungen</summary>
        {notes.length ? notes.slice(0, 6).map((note) => <p key={note.id}>{note.title} · {note.text}</p>) : <p className="ak-ops__empty">Keine Hinweise.</p>}
      </details>

      <section className="ak-ops__panel">
        <h2>Logistikbestätigung</h2>
        {queue.requests.length ? queue.requests.map((request) => (
          <article key={request.id} className="ak-ops__stack">
            <p><strong>{request.reference}</strong> · {request.origin} → {request.destination}</p>
            <p>Kartons {request.cartons} · {request.weightKg} kg · {request.dimensions}</p>
            <table className="ak-ops__table">
              <thead><tr><th>Produkt</th><th>Größe</th><th>Menge</th><th>Kartons</th></tr></thead>
              <tbody>
                {(request.items || []).map((item) => (
                  <tr key={`${item.productId}-${item.sizeId}`}>
                    <td>{productLabel(item.productId)}</td>
                    <td>{item.sizeId === 'set' ? 'Geschenkset' : item.sizeId}</td>
                    <td>{item.units}</td>
                    <td>{item.handlingCartons ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>Bereit {request.readyDate || 'offen'} · Abholung {request.pickupDate || 'offen'} · Lieferung {request.deliveryFrom || '—'} bis {request.deliveryTo || '—'}</p>
            <div className="ak-ops__fields">
              <label>Abholung möglich
                <select value={quote.pickupAvailable ? 'yes' : 'no'} onChange={(event) => setQuote({ ...quote, pickupAvailable: event.target.value === 'yes' })}>
                  <option value="yes">Ja</option>
                  <option value="no">Nein</option>
                </select>
              </label>
              <label>Abholdatum<input type="date" value={pickupDate} onChange={(event) => setPickupDate(event.target.value)} /></label>
              <label>Versandkosten EUR<input value={quote.shippingCostCents} onChange={(event) => setQuote({ ...quote, shippingCostCents: event.target.value })} /></label>
              <label>Dauer Tage<input value={quote.durationDays} onChange={(event) => setQuote({ ...quote, durationDays: event.target.value })} /></label>
              <label>Lieferung von<input type="date" value={quote.deliveryFrom} onChange={(event) => setQuote({ ...quote, deliveryFrom: event.target.value })} /></label>
              <label>Lieferung bis<input type="date" value={quote.deliveryTo} onChange={(event) => setQuote({ ...quote, deliveryTo: event.target.value })} /></label>
              <button type="button" className="ak-ops__btn" onClick={() => submitQuote(request.orderId)}>Bestätigung senden</button>
            </div>
          </article>
        )) : <p className="ak-ops__empty">Keine offenen Bestätigungen.</p>}
      </section>

      <section className="ak-ops__panel">
        <h2>Zugewiesene Sendungen</h2>
        {queue.shipments.length ? queue.shipments.map((order) => (
          <article key={order.id} className="ak-ops__stack">
            <p><strong>{order.reference}</strong> · {commercialStatusLabel(order.status, 'de')} · {order.shipment?.destination}</p>
            <p>Sendungsnummer: {order.shipment?.trackingNumber || '—'}</p>
            <table className="ak-ops__table">
              <thead><tr><th>Produkt</th><th>Größe</th><th>Menge</th><th>Kartons</th></tr></thead>
              <tbody>
                {(order.items || []).map((item) => (
                  <tr key={`${item.productId}-${item.sizeId}`}>
                    <td>{productLabel(item.productId)}</td>
                    <td>{item.sizeId === 'set' ? 'Geschenkset' : item.sizeLabel || item.sizeId}</td>
                    <td>{item.units}</td>
                    <td>{item.handlingCartons ?? item.fullCartons ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ak-ops__fields">
              {nextShipAction(order) === 'collect' ? <label>Abholdatum<input type="date" value={pickupDate} onChange={(event) => setPickupDate(event.target.value)} /></label> : null}
              {nextShipAction(order) === 'transit' ? <label>Tracking<input value={tracking} onChange={(event) => setTracking(event.target.value)} /></label> : null}
              {nextShipAction(order) === 'deliver' ? <label>Zustellnachweis<textarea value={proof} onChange={(event) => setProof(event.target.value)} /></label> : null}
            </div>
            <div className="ak-ops__actions">
              {nextShipAction(order) === 'collect' ? <button type="button" className="ak-ops__btn ak-ops__btn--ghost" onClick={() => ship(order.id, 'pickup_date', { pickupDate })}>Abholung planen</button> : null}
              {nextShipAction(order) === 'collect' ? <button type="button" className="ak-ops__btn" onClick={() => ship(order.id, 'collect')}>Abgeholt bei ABU KHARMA</button> : null}
              {nextShipAction(order) === 'transit' ? <button type="button" className="ak-ops__btn" onClick={() => ship(order.id, 'transit', { trackingNumber: tracking })}>Im Transport</button> : null}
              {nextShipAction(order) === 'customs' ? <button type="button" className="ak-ops__btn" onClick={() => ship(order.id, 'customs')}>Zoll</button> : null}
              {nextShipAction(order) === 'out_for_delivery' ? <button type="button" className="ak-ops__btn" onClick={() => ship(order.id, 'out_for_delivery')}>Zustellung</button> : null}
              {nextShipAction(order) === 'deliver' ? <button type="button" className="ak-ops__btn" onClick={() => ship(order.id, 'deliver', { proof, trackingNumber: tracking })}>Zugestellt</button> : null}
            </div>
            <p className="ak-ops__hint">Vereinbarte Logistikkosten: {order.logisticsQuote ? `${order.logisticsQuote.shippingCostCents / 100} €` : '—'}</p>
          </article>
        )) : <p className="ak-ops__empty">Keine zugewiesenen Sendungen.</p>}
      </section>

      <section className="ak-ops__panel">
        <h2>Privatkunden-Fulfillment (bestehende Demo)</h2>
        {retail.map((order) => (
          <p key={order.id}>
            {order.id} · {ORDER_STATUS_LABELS[order.status]}{' '}
            <button type="button" className="ak-ops__btn ak-ops__btn--ghost" onClick={() => advanceRetail(order.id)}>Nächster Status</button>
            {' '}
            <Link to={`/bestellung/verfolgen/${order.id}`}>Tracking</Link>
          </p>
        ))}
        {!retail.length ? <p className="ak-ops__empty">Keine Privatkundenbestellungen.</p> : null}
      </section>
    </main>
  )
}

export default LogisticsDemoPage
