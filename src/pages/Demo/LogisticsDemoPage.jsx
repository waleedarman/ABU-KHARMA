/** Existing B2C fulfillment demo. B2B shipments are updated manually by Abu Kharma Admin. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogisticsAuth, ORDER_STATUS_LABELS, OrderService } from '../../services'
import { LOGISTICS_SUPPLIER } from '../../services/wholesaleConfig'
import '../B2B/B2BTheme.css'
import './LogisticsDemo.css'

function LogisticsDemoPage() {
  const [session, setSession] = useState(LogisticsAuth.getSession())
  const [email, setEmail] = useState(LOGISTICS_SUPPLIER.email)
  const [password, setPassword] = useState('')
  const [retail, setRetail] = useState([])
  const [message, setMessage] = useState('')

  async function refresh() {
    setRetail(await OrderService.listAll())
  }

  useEffect(() => {
    refresh()
    const a = OrderService.subscribe(() => refresh())
    return () => a()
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
