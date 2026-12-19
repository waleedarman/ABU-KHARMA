import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleX,
  ClipboardList,
  Clock3,
  Eye,
  Filter,
  LoaderCircle,
  Package,
  Plus,
  Search,
  Truck,
} from 'lucide-react'
import { AuthService, CommercialOrderService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatDay, statusLabel } from './b2bFormat'
import leafDecoration from '../../assets/shared/account/left-leaf-decoration.png'
import './B2BTheme.css'
import './CommercialOrders.css'

const copy = {
  de: {
    eyebrow: 'Aufträge', lead: 'Verfolgen und verwalten Sie Ihre Handelsaufträge und deren aktuellen Status.',
    all: 'Alle Aufträge', progress: 'In Bearbeitung', completed: 'Abgeschlossen', cancelled: 'Storniert',
    search: 'Nach Referenz suchen…', allStatuses: 'Alle Status', view: 'Details ansehen', empty: 'Keine Aufträge für diese Auswahl gefunden.',
    reference: 'Referenz', date: 'Datum', status: 'Status', actions: 'Aktionen',
  },
  en: {
    eyebrow: 'Orders', lead: 'Track and manage all your commercial orders and their current status.',
    all: 'All orders', progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled',
    search: 'Search by reference…', allStatuses: 'All status', view: 'View details', empty: 'No orders found for this selection.',
    reference: 'Reference', date: 'Date', status: 'Status', actions: 'Actions',
  },
  ar: {
    eyebrow: 'الطلبات', lead: 'تابعوا طلباتكم التجارية وأديروا حالتها الحالية.',
    all: 'كل الطلبات', progress: 'قيد التنفيذ', completed: 'مكتملة', cancelled: 'ملغاة',
    search: 'ابحثوا بالمرجع…', allStatuses: 'كل الحالات', view: 'عرض التفاصيل', empty: 'لا توجد طلبات تطابق هذا الاختيار.',
    reference: 'المرجع', date: 'التاريخ', status: 'الحالة', actions: 'الإجراءات',
  },
}

const completedStatuses = new Set(['completed', 'delivered'])
const cancelledStatuses = new Set(['cancelled', 'rejected'])

function orderGroup(status) {
  if (completedStatuses.has(status)) return 'completed'
  if (cancelledStatuses.has(status)) return 'cancelled'
  return 'progress'
}

function statusIcon(status) {
  if (status === 'awaiting_supplier_confirmation') return LoaderCircle
  if (status === 'preparing_commercial_offer' || status === 'offer_sent') return ClipboardList
  if (completedStatuses.has(status)) return CheckCircle2
  if (cancelledStatuses.has(status)) return CircleX
  return Clock3
}

function statusTone(status) {
  if (completedStatuses.has(status)) return 'completed'
  if (cancelledStatuses.has(status)) return 'cancelled'
  if (status === 'preparing_commercial_offer' || status === 'offer_sent') return 'offer'
  return 'progress'
}

function CommercialOrdersPage() {
  const { t, lang, isRtl } = useLanguage()
  const [orders, setOrders] = useState([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [groupFilter, setGroupFilter] = useState('all')
  const text = copy[lang] || copy.en

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    async function load() {
      setOrders(await CommercialOrderService.listForBusiness())
    }
    load()
    return CommercialOrderService.subscribe(() => load())
  }, [])

  const counts = useMemo(() => orders.reduce((result, order) => {
    result.all += 1
    result[orderGroup(order.status)] += 1
    return result
  }, { all: 0, progress: 0, completed: 0, cancelled: 0 }), [orders])

  const statuses = useMemo(() => [...new Set(orders.map((order) => order.status).filter(Boolean))], [orders])
  const filteredOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return orders.filter((order) => {
      const matchesQuery = !normalizedQuery || String(order.reference || '').toLocaleLowerCase().includes(normalizedQuery)
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter
      const matchesGroup = groupFilter === 'all' || orderGroup(order.status) === groupFilter
      return matchesQuery && matchesStatus && matchesGroup
    })
  }, [orders, query, statusFilter, groupFilter])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/konto-auswaehlen" replace state={{ next: '/unternehmen/auftraege' }} />
  }

  const cards = [
    { id: 'all', label: text.all, value: counts.all, Icon: Package },
    { id: 'progress', label: text.progress, value: counts.progress, Icon: Clock3 },
    { id: 'completed', label: text.completed, value: counts.completed, Icon: CheckCircle2 },
    { id: 'cancelled', label: text.cancelled, value: counts.cancelled, Icon: CircleX },
  ]

  function selectGroup(id) {
    setGroupFilter((current) => current === id ? 'all' : id)
    setStatusFilter('all')
  }

  return (
    <main className="ak-orders" dir={isRtl ? 'rtl' : 'ltr'}>
      <img className="ak-orders__botanical" src={leafDecoration} alt="" />
      <div className="ak-orders__inner">
        <header className="ak-orders__head">
          <div className="ak-orders__title">
            <p className="ak-orders__eyebrow">{text.eyebrow}</p>
            <h1>{t.b2bOrdersTitle}</h1>
            <p className="ak-orders__lead">{text.lead}</p>
          </div>
          <div className="ak-orders__actions">
            <Link className="ak-orders__button ak-orders__button--outline" to="/unternehmen/sendungen"><Truck size={20} />{t.b2bGroupShipments}</Link>
            <Link className="ak-orders__button ak-orders__button--primary" to="/unternehmen/anfrage"><Plus size={20} />{t.b2bNavRequest}</Link>
          </div>
        </header>

        <section className="ak-orders__stats" aria-label={text.all}>
          {cards.map(({ id, label, value, Icon }) => (
            <button
              key={id}
              type="button"
              className={`ak-orders__stat ak-orders__stat--${id}${groupFilter === id ? ' is-selected' : ''}`}
              aria-pressed={groupFilter === id}
              onClick={() => selectGroup(id)}
            >
              <Icon size={38} strokeWidth={1.7} aria-hidden="true" />
              <span className="ak-orders__stat-copy"><span>{label}</span><strong>{value}</strong></span>
            </button>
          ))}
        </section>

        <section className="ak-orders__tools" aria-label={text.status}>
          <label className="ak-orders__search">
            <Search size={20} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.search} aria-label={text.search} />
          </label>
          <label className="ak-orders__filter">
            <Filter size={19} aria-hidden="true" />
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setGroupFilter('all') }} aria-label={text.allStatuses}>
              <option value="all">{text.allStatuses}</option>
              {statuses.map((status) => <option key={status} value={status}>{statusLabel(status, lang)}</option>)}
            </select>
            <ChevronDown size={17} aria-hidden="true" />
          </label>
        </section>

        <section className="ak-orders__table-wrap" aria-label={t.b2bOrdersTitle}>
          <div className="ak-orders__table-scroll">
            <table className="ak-orders__table">
              <thead>
                <tr>
                  <th><Package size={20} />{text.reference}</th>
                  <th><CalendarDays size={20} />{text.date}</th>
                  <th><Activity size={20} />{text.status}</th>
                  <th>{text.actions}</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => {
                  const Icon = statusIcon(order.status)
                  const route = `/unternehmen/auftraege/${order.id}`
                  return (
                    <tr key={order.id}>
                      <td className="ak-orders__reference"><Package size={23} /><span>{order.reference}</span></td>
                      <td className="ak-orders__date"><CalendarDays size={21} /><span>{formatDay(order.createdAt, lang)}</span></td>
                      <td><span className={`ak-orders__badge ak-orders__badge--${statusTone(order.status)}`}><Icon size={20} className={order.status === 'awaiting_supplier_confirmation' ? 'is-spinning' : ''} />{statusLabel(order.status, lang)}</span></td>
                      <td className="ak-orders__row-actions">
                        <Link className="ak-orders__details" to={route}><Eye size={17} />{text.view}</Link>
                        <Link className="ak-orders__arrow" to={route} aria-label={`${text.view}: ${order.reference}`}><ArrowRight size={21} /></Link>
                      </td>
                    </tr>
                  )
                })}
                {!filteredOrders.length ? <tr><td className="ak-orders__empty" colSpan="4">{orders.length ? text.empty : t.b2bDashEmpty}</td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  )
}

export default CommercialOrdersPage
