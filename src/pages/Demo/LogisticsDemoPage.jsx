/**
 * Single logistics partner dashboard — B2C + B2B assigned shipments only.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { LogisticsAuth, LogisticsService, formatEuro, LOGISTICS_SUPPLIER } from '../../services'
import {
  b2cLane,
  b2bLane,
  logisticsStatusLabel,
  LOGISTICS_LANE,
} from '../../services/LogisticsService'
import { useLanguage } from '../../i18n/LanguageContext'
import '../B2B/B2BTheme.css'
import './LogisticsDemo.css'

const copy = {
  de: {
    kicker: 'Logistikpartner',
    title: 'Versand-Dashboard',
    lead: 'Nur zugewiesene Sendungen. Keine Preise oder Margen.',
    email: 'E-Mail',
    password: 'Passwort',
    signIn: 'Anmelden',
    demo: 'Demo-Zugang',
    signOut: 'Abmelden',
    total: 'Sendungen gesamt',
    waiting: 'Warten auf Abholung',
    transit: 'Unterwegs',
    delivered: 'Zugestellt',
    tabB2c: 'Privatkunden (B2C)',
    tabB2b: 'Unternehmen (B2B)',
    search: 'Suche nach Sendung oder Ziel…',
    filterAll: 'Alle Status',
    filterWaiting: 'Abholbereit',
    filterTransit: 'In Transport',
    filterDelivered: 'Zugestellt',
    filterIssue: 'Probleme',
    colId: 'Sendung',
    colDest: 'Ziel',
    colQty: 'Menge',
    colEta: 'ETA',
    colStatus: 'Status',
    colAction: 'Aktion',
    empty: 'Keine zugewiesenen Sendungen.',
    pickup: 'Abholung bestätigen',
    deliver: 'Zustellung bestätigen',
    issue: 'Problem melden',
    details: 'Details',
    close: 'Schließen',
    products: 'Produkte',
    pickupAddr: 'Abholadresse',
    deliverAddr: 'Lieferadresse',
    contact: 'Kontakt',
    note: 'Notiz / Nachweis',
    saveIssue: 'Problem senden',
    loginFail: 'Anmeldung fehlgeschlagen.',
    notLogistics: 'Dieses Konto ist kein Logistikpartner.',
  },
  en: {
    kicker: 'Logistics partner',
    title: 'Shipping dashboard',
    lead: 'Assigned shipments only. No prices or margins.',
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    demo: 'Demo access',
    signOut: 'Sign out',
    total: 'Total shipments',
    waiting: 'Awaiting pickup',
    transit: 'In transit',
    delivered: 'Delivered',
    tabB2c: 'Retail (B2C)',
    tabB2b: 'Business (B2B)',
    search: 'Search shipment or destination…',
    filterAll: 'All statuses',
    filterWaiting: 'Ready for pickup',
    filterTransit: 'In transit',
    filterDelivered: 'Delivered',
    filterIssue: 'Issues',
    colId: 'Shipment',
    colDest: 'Destination',
    colQty: 'Qty',
    colEta: 'ETA',
    colStatus: 'Status',
    colAction: 'Action',
    empty: 'No assigned shipments.',
    pickup: 'Confirm pickup',
    deliver: 'Confirm delivery',
    issue: 'Report issue',
    details: 'Details',
    close: 'Close',
    products: 'Products',
    pickupAddr: 'Pickup address',
    deliverAddr: 'Delivery address',
    contact: 'Contact',
    note: 'Note / proof',
    saveIssue: 'Submit issue',
    loginFail: 'Sign-in failed.',
    notLogistics: 'This account is not a logistics partner.',
  },
  ar: {
    kicker: 'شريك الشحن',
    title: 'لوحة الشحنات',
    lead: 'الشحنات المسندة فقط. بدون أسعار أو هوامش.',
    email: 'البريد',
    password: 'كلمة السر',
    signIn: 'تسجيل الدخول',
    demo: 'دخول تجريبي',
    signOut: 'خروج',
    total: 'إجمالي الشحنات',
    waiting: 'بانتظار الاستلام',
    transit: 'قيد النقل',
    delivered: 'مُسلَّمة',
    tabB2c: 'الأفراد B2C',
    tabB2b: 'الشركات B2B',
    search: 'بحث برقم الشحنة أو الوجهة…',
    filterAll: 'كل الحالات',
    filterWaiting: 'جاهز للاستلام',
    filterTransit: 'قيد النقل',
    filterDelivered: 'تم التسليم',
    filterIssue: 'مشكلات',
    colId: 'الشحنة',
    colDest: 'الوجهة',
    colQty: 'الكمية',
    colEta: 'الموعد',
    colStatus: 'الحالة',
    colAction: 'إجراء',
    empty: 'لا شحنات مسندة.',
    pickup: 'تأكيد استلام البضاعة',
    deliver: 'تأكيد التسليم',
    issue: 'الإبلاغ عن مشكلة',
    details: 'التفاصيل',
    close: 'إغلاق',
    products: 'المنتجات',
    pickupAddr: 'عنوان الاستلام',
    deliverAddr: 'عنوان التسليم',
    contact: 'التواصل',
    note: 'ملاحظة / إثبات',
    saveIssue: 'إرسال المشكلة',
    loginFail: 'فشل تسجيل الدخول.',
    notLogistics: 'هذا الحساب ليس لمزود لوجستيات.',
  },
}

function destinationOf(kind, order) {
  if (kind === 'b2b') return order.shipment?.destination || order.companyName || '—'
  const a = order.shippingAddress || order.address || {}
  return [a.postalCode, a.city, a.street, a.houseNumber].filter(Boolean).join(' ') || '—'
}

function qtyOf(kind, order) {
  if (kind === 'b2b') {
    const units = (order.items || []).reduce((n, i) => n + (Number(i.units) || 0), 0)
    const cartons = order.shipment?.cartons
    return cartons ? `${units} u · ${cartons} ct` : `${units}`
  }
  return (order.items || []).reduce((n, i) => n + (Number(i.qty) || 0), 0)
}

function etaOf(order) {
  if (order.shipment?.pickupDate) return order.shipment.pickupDate
  if (order.deliveryEtaLabel) return order.deliveryEtaLabel
  return '—'
}

function LogisticsDemoPage() {
  const { lang, isRtl, formatDateTime } = useLanguage()
  const t = copy[lang] || copy.de
  const [session, setSession] = useState(() => LogisticsAuth.getSession())
  const [email, setEmail] = useState(LOGISTICS_SUPPLIER.email)
  const [password, setPassword] = useState('')
  const [tab, setTab] = useState('b2c')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [stats, setStats] = useState({ total: 0, waiting: 0, transit: 0, delivered: 0, b2c: [], b2b: [] })
  const [message, setMessage] = useState('')
  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const next = await LogisticsService.stats()
    setStats(next)
  }, [])

  useEffect(() => {
    if (!session) return undefined
    refresh()
    const timer = window.setInterval(refresh, 12000)
    return () => window.clearInterval(timer)
  }, [session, refresh])

  async function login(event) {
    event.preventDefault()
    setBusy(true)
    const result = await LogisticsAuth.signIn(email, password)
    setBusy(false)
    if (!result.ok) {
      setMessage(result.reason === 'not-logistics' ? t.notLogistics : t.loginFail)
      return
    }
    setSession(result.session)
    setMessage('')
  }

  async function runAction(action) {
    if (!selected) return
    setBusy(true)
    let result
    if (action === 'pickup') result = await LogisticsService.confirmPickup(selected.kind, selected.order.id, note)
    else if (action === 'deliver') result = await LogisticsService.confirmDelivery(selected.kind, selected.order.id, { note, proof: note })
    else result = await LogisticsService.reportIssue(selected.kind, selected.order.id, note || 'issue')
    setBusy(false)
    setMessage(result.ok ? 'OK' : result.reason || 'error')
    setNote('')
    await refresh()
    if (result.ok) setSelected(null)
  }

  const rows = useMemo(() => {
    const list = (tab === 'b2c' ? stats.b2c : stats.b2b).map((order) => ({
      kind: tab,
      order,
      lane: tab === 'b2c' ? b2cLane(order) : b2bLane(order),
    }))
    const term = query.trim().toLowerCase()
    return list.filter((row) => {
      if (filter !== 'all' && row.lane !== filter) return false
      if (!term) return true
      const hay = `${row.order.id} ${destinationOf(row.kind, row.order)}`.toLowerCase()
      return hay.includes(term)
    })
  }, [stats, tab, filter, query])

  if (!session) {
    return (
      <main className="ak-ops ak-logistics" dir={isRtl ? 'rtl' : 'ltr'}>
        <header className="ak-ops__head">
          <div>
            <p className="ak-ops__kicker">{t.kicker}</p>
            <h1>{t.title}</h1>
            <p>{t.lead}</p>
          </div>
        </header>
        <form className="ak-ops__panel ak-ops__fields" onSubmit={login}>
          <label>
            {t.email}
            <input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          </label>
          <label>
            {t.password}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button className="ak-ops__btn" type="submit" disabled={busy}>{t.signIn}</button>
          <button
            className="ak-ops__btn ak-ops__btn--ghost"
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const result = await LogisticsAuth.signInDemo()
              setBusy(false)
              if (result.ok) setSession(result.session)
              else setMessage(t.loginFail)
            }}
          >
            {t.demo}
          </button>
          {message ? <p className="ak-ops__error">{message}</p> : null}
          <p className="ak-ops__hint">Demo: {LOGISTICS_SUPPLIER.email}</p>
        </form>
      </main>
    )
  }

  return (
    <main className="ak-ops ak-logistics" dir={isRtl ? 'rtl' : 'ltr'}>
      <header className="ak-ops__head">
        <div>
          <p className="ak-ops__kicker">{session.name || t.kicker}</p>
          <h1>{t.title}</h1>
          <p>{t.lead}</p>
        </div>
        <button
          type="button"
          className="ak-ops__btn ak-ops__btn--ghost"
          onClick={async () => {
            await LogisticsAuth.signOut()
            setSession(null)
          }}
        >
          {t.signOut}
        </button>
      </header>

      <section className="ak-logistics__stats" aria-label={t.title}>
        <article><span>{t.total}</span><strong>{stats.total}</strong></article>
        <article><span>{t.waiting}</span><strong>{stats.waiting}</strong></article>
        <article><span>{t.transit}</span><strong>{stats.transit}</strong></article>
        <article><span>{t.delivered}</span><strong>{stats.delivered}</strong></article>
      </section>

      <div className="ak-logistics__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'b2c'} className={tab === 'b2c' ? 'is-active' : ''} onClick={() => setTab('b2c')}>{t.tabB2c}</button>
        <button type="button" role="tab" aria-selected={tab === 'b2b'} className={tab === 'b2b' ? 'is-active' : ''} onClick={() => setTab('b2b')}>{t.tabB2b}</button>
      </div>

      <div className="ak-logistics__toolbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t.filterAll}>
          <option value="all">{t.filterAll}</option>
          <option value={LOGISTICS_LANE.WAITING}>{t.filterWaiting}</option>
          <option value={LOGISTICS_LANE.TRANSIT}>{t.filterTransit}</option>
          <option value={LOGISTICS_LANE.DELIVERED}>{t.filterDelivered}</option>
          <option value={LOGISTICS_LANE.ISSUE}>{t.filterIssue}</option>
        </select>
      </div>

      {message ? <p className="ak-ops__hint">{message}</p> : null}

      <section className="ak-ops__panel ak-logistics__table-wrap">
        <table className="ak-logistics__table">
          <thead>
            <tr>
              <th>{t.colId}</th>
              <th>{t.colDest}</th>
              <th>{t.colQty}</th>
              <th>{t.colEta}</th>
              <th>{t.colStatus}</th>
              <th>{t.colAction}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.kind}-${row.order.id}`}>
                <td>{row.order.shipment?.id || row.order.id}</td>
                <td>{destinationOf(row.kind, row.order)}</td>
                <td>{qtyOf(row.kind, row.order)}</td>
                <td>{etaOf(row.order)}</td>
                <td>{logisticsStatusLabel(row.kind, row.order, lang)}</td>
                <td>
                  <button type="button" className="ak-ops__btn ak-ops__btn--ghost" onClick={() => { setSelected(row); setNote('') }}>{t.details}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? <p className="ak-ops__empty">{t.empty}</p> : null}
      </section>

      {selected ? (
        <div className="ak-logistics__modal" role="dialog" aria-modal="true" onClick={() => setSelected(null)}>
          <section className="ak-logistics__modal-card" onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{selected.order.shipment?.id || selected.order.id}</h2>
              <button type="button" className="ak-ops__btn ak-ops__btn--ghost" onClick={() => setSelected(null)}>{t.close}</button>
            </header>
            <p><strong>{logisticsStatusLabel(selected.kind, selected.order, lang)}</strong></p>
            <div className="ak-logistics__detail-grid">
              <div>
                <h3>{t.products}</h3>
                <ul>
                  {(selected.order.items || []).map((item, index) => (
                    <li key={`${item.productId || index}-${item.sizeId || index}`}>
                      {(item.qty || item.units || 0)}× {item.name || item.productId} · {item.sizeLabel || item.sizeId}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>{t.pickupAddr}</h3>
                <p>{selected.kind === 'b2b' ? (selected.order.shipment?.origin || LOGISTICS_SUPPLIER.pickupAddress) : 'DE / Abu Kharma Lager'}</p>
                <h3>{t.deliverAddr}</h3>
                <p>{destinationOf(selected.kind, selected.order)}</p>
                <h3>{t.contact}</h3>
                <p>{selected.order.contactName || selected.order.businessEmail || selected.order.shippingAddress?.phone || '—'}</p>
              </div>
            </div>
            <label className="ak-logistics__note">
              {t.note}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
            </label>
            <div className="ak-logistics__actions">
              {selected.lane === LOGISTICS_LANE.WAITING ? (
                <button type="button" className="ak-ops__btn" disabled={busy} onClick={() => runAction('pickup')}>{t.pickup}</button>
              ) : null}
              {selected.lane === LOGISTICS_LANE.TRANSIT ? (
                <button type="button" className="ak-ops__btn" disabled={busy} onClick={() => runAction('deliver')}>{t.deliver}</button>
              ) : null}
              {selected.lane !== LOGISTICS_LANE.DELIVERED ? (
                <button type="button" className="ak-ops__btn ak-ops__btn--ghost" disabled={busy} onClick={() => runAction('issue')}>{t.issue}</button>
              ) : null}
            </div>
            {selected.kind === 'b2c' && selected.order.totalLabel ? (
              <p className="ak-ops__hint">{formatEuro(selected.order.totalValue)} · {formatDateTime(selected.order.createdAt)}</p>
            ) : null}
          </section>
        </div>
      ) : null}
    </main>
  )
}

export default LogisticsDemoPage
