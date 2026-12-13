import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  Package,
  Plus,
  Tag,
  Truck,
} from 'lucide-react'
import { AuthService, CommercialOrderService, NotificationService } from '../../services'
import { businessKeyFromSession } from '../../services/mockDb'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatDay, statusLabel } from './b2bFormat'
import './B2BTheme.css'
import './BusinessDashboard.css'

const OPEN = new Set([
  'pending_review',
  'awaiting_clarification',
  'awaiting_logistics_quotation',
  'preparing_commercial_offer',
  'revision_requested',
])
const OFFER = new Set(['offer_sent'])
const CONFIRMED = new Set([
  'offer_accepted',
  'awaiting_confirmation',
  'confirmed',
  'in_production',
  'packaging',
  'ready_for_pickup',
  'awaiting_supplier_confirmation',
  'awaiting_logistics_change_approval',
])
const SHIPPING = new Set(['collected', 'export_preparation', 'in_transit', 'customs_clearance', 'arrived_in_germany', 'out_for_delivery', 'delivered'])

const noticeCopy = {
  de: {
    clarification: 'Rückfrage zu Ihrer Handelsanfrage',
    'offer-received': 'Handelsangebot erhalten',
    'offer-revised': 'Handelsangebot aktualisiert',
    'order-confirmed': 'Auftrag bestätigt',
    'production-completed': 'Produktion abgeschlossen',
    'logistics-change': 'Änderung der Versandbedingungen',
    'logistics-confirmed': 'Versand bestätigt',
    'shipment-deliver': 'Lieferung abgeschlossen',
    shipment: 'Sendungsstatus aktualisiert',
    fallback: 'Aktualisierung zu Ihrem Auftrag',
  },
  en: {
    clarification: 'Clarification requested',
    'offer-received': 'Commercial offer received',
    'offer-revised': 'Commercial offer updated',
    'order-confirmed': 'Order confirmed',
    'production-completed': 'Production completed',
    'logistics-change': 'Shipping terms need review',
    'logistics-confirmed': 'Shipment confirmed',
    'shipment-deliver': 'Delivery completed',
    shipment: 'Shipment status updated',
    fallback: 'Update to your order',
  },
  ar: {
    clarification: 'مطلوب توضيح بشأن طلبكم التجاري',
    'offer-received': 'تم استلام العرض التجاري',
    'offer-revised': 'تم تحديث العرض التجاري',
    'order-confirmed': 'تم تأكيد الطلب',
    'production-completed': 'اكتمل الإنتاج',
    'logistics-change': 'تحتاج شروط الشحن إلى المراجعة',
    'logistics-confirmed': 'تم تأكيد الشحنة',
    'shipment-deliver': 'اكتمل التسليم',
    shipment: 'تم تحديث حالة الشحنة',
    fallback: 'تحديث بشأن طلبكم',
  },
}

const STATUS_TONE = {
  preparing_commercial_offer: 'offer',
  offer_sent: 'offer',
  revision_requested: 'offer',
  offer_accepted: 'active',
  confirmed: 'active',
  completed: 'complete',
  delivered: 'complete',
  cancelled: 'cancelled',
  rejected: 'cancelled',
}

function statusTone(status) {
  return STATUS_TONE[status] || 'waiting'
}

function notificationTitle(note, lang, t) {
  const labels = noticeCopy[lang] || noticeCopy.en
  if (labels[note.type]) return labels[note.type]
  if (String(note.type || '').startsWith('shipment-')) {
    if (note.type === 'shipment-deliver') return labels['shipment-deliver']
    return labels.shipment
  }
  return labels.fallback || t.b2bShellNotifications
}

function notificationIcon(type) {
  if (type === 'clarification') return CircleHelp
  if (String(type || '').startsWith('offer-')) return Tag
  if (type === 'logistics-change' || type === 'logistics-confirmed' || String(type || '').startsWith('shipment-')) return Truck
  if (type === 'production-completed' || type === 'order-confirmed') return CheckCircle2
  return ClipboardList
}

function formatTimestamp(value, lang) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const locale = lang === 'ar' ? 'ar' : lang === 'en' ? 'en-GB' : 'de-DE'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date)
}

function timestampIso(value) {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function orderForNotification(note, orders) {
  const reference = typeof note.text === 'string' && /^AK-/i.test(note.text.trim()) ? note.text.trim() : ''
  const id = String(note.refId || '').split(':')[0]
  return orders.find((order) => order.id === id || order.reference === id || (reference && order.reference === reference))
}

function BusinessDashboardPage() {
  const { t, lang, isRtl } = useLanguage()
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [notes, setNotes] = useState([])
  const businessKey = businessKeyFromSession()

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    let current = true
    async function load() {
      const nextOrders = await CommercialOrderService.listForBusiness()
      if (!current) return
      setOrders(nextOrders)
      setNotes(NotificationService.listForBusiness(businessKey).sort((a, b) => Number(b.at || 0) - Number(a.at || 0)).slice(0, 4))
    }
    load()
    const unsubscribe = CommercialOrderService.subscribe(load)
    return () => {
      current = false
      unsubscribe?.()
    }
  }, [businessKey])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/konto-auswaehlen" replace state={{ next: '/unternehmen/dashboard' }} />
  }

  const active = orders.filter((order) => OPEN.has(order.status))
  const offers = orders.filter((order) => OFFER.has(order.status))
  const confirmed = orders.filter((order) => CONFIRMED.has(order.status))
  const shipping = orders.filter((order) => SHIPPING.has(order.status) || Boolean(order.shipment))
  const recentOrders = orders.slice(0, 4)
  const cards = [
    { label: t.b2bDashRequests, value: active.length, Icon: Package, tone: 'requests', href: '/unternehmen/auftraege' },
    { label: t.b2bDashOffers, value: offers.length, Icon: Tag, tone: 'offers', href: '/unternehmen/angebote' },
    { label: t.b2bDashConfirmed, value: confirmed.length, Icon: CheckCircle2, tone: 'confirmed', href: '/unternehmen/auftraege' },
    { label: t.b2bDashShipments, value: shipping.length, Icon: Truck, tone: 'shipments', href: '/unternehmen/sendungen' },
  ]

  function markNotificationRead(note) {
    if (note.read) return
    NotificationService.markRead(note.id, businessKey)
    setNotes((current) => current.map((item) => item.id === note.id ? { ...item, read: true } : item))
  }

  return (
    <main className="ak-dashboard" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-dashboard__inner">
        <header className="ak-dashboard__head">
          <div className="ak-dashboard__title">
            <p>{t.b2bNavDashboard}</p>
            <h1>{t.b2bDashTitle}</h1>
            <span>{t.b2bDashLead}</span>
          </div>
          <Link className="ak-dashboard__new" to="/unternehmen/anfrage"><Plus size={21} />{t.b2bNavRequest}</Link>
        </header>

        <section className="ak-dashboard__stats" aria-label={t.b2bDashTitle}>
          {cards.map(({ label, value, Icon, tone, href }) => (
            <Link className={`ak-dashboard__stat ak-dashboard__stat--${tone}`} key={tone} to={href}>
              <Icon size={43} strokeWidth={1.8} aria-hidden="true" />
              <span><span>{label}</span><strong>{value}</strong></span>
            </Link>
          ))}
        </section>

        <div className="ak-dashboard__columns">
          <section className="ak-dashboard__panel ak-dashboard__activity">
            <h2><CalendarDays size={25} />{t.b2bDashRecent}</h2>
            {recentOrders.length ? (
              <div className="ak-dashboard__table-scroll">
                <table>
                  <thead><tr><th>{t.b2bColRef}</th><th>{t.b2bColStatus}</th><th>{t.b2bColDate}</th></tr></thead>
                  <tbody>
                    {recentOrders.map((order) => (
                      <tr
                        key={order.id}
                        role="link"
                        tabIndex="0"
                        aria-label={`${order.reference}, ${statusLabel(order.status, lang)}`}
                        onClick={() => navigate(`/unternehmen/auftraege/${order.id}`)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            navigate(`/unternehmen/auftraege/${order.id}`)
                          }
                        }}
                      >
                        <td><Package size={24} /><span>{order.reference}</span></td>
                        <td><span className={`ak-dashboard__badge ak-dashboard__badge--${statusTone(order.status)}`}>{statusLabel(order.status, lang)}</span></td>
                        <td>{formatDay(order.createdAt, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="ak-dashboard__empty">{t.b2bDashEmpty}</p>}
          </section>

          <section className="ak-dashboard__panel ak-dashboard__notifications">
            <h2><Bell size={25} />{t.b2bShellNotifications}</h2>
            {notes.length ? (
              <ul>
                {notes.map((note) => {
                  const order = orderForNotification(note, orders)
                  const href = order ? `/unternehmen/auftraege/${order.id}` : note.href || '/unternehmen/auftraege'
                  const Icon = notificationIcon(note.type)
                  return (
                    <li key={note.id}>
                      <Link to={href} onClick={() => markNotificationRead(note)}>
                        <Icon className="ak-dashboard__note-icon" size={22} aria-hidden="true" />
                        <span className="ak-dashboard__note-content">
                          <strong>{notificationTitle(note, lang, t)}</strong>
                          {(order?.reference || (typeof note.text === 'string' && /^AK-/i.test(note.text.trim()))) ? <span className="ak-dashboard__note-ref">{order?.reference || note.text.trim()}</span> : null}
                      <time dateTime={timestampIso(note.at)}>{formatTimestamp(note.at, lang)}</time>
                        </span>
                        {!note.read ? <span className="ak-dashboard__unread" aria-label={lang === 'ar' ? 'غير مقروء' : lang === 'de' ? 'Ungelesen' : 'Unread'} /> : null}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="ak-dashboard__empty">{t.b2bShellNotifyEmpty}</p>}
          </section>
        </div>
      </div>
    </main>
  )
}

export default BusinessDashboardPage
