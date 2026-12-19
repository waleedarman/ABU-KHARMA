import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Handshake,
  ReceiptText,
  Search,
  Activity,
} from 'lucide-react'
import { AuthService, CommercialOrderService } from '../../services'
import { businessKeyFromSession } from '../../services/mockDb'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatDay, money } from './b2bFormat'
import { agreementStatusLabel } from './AgreementPreview'
import './B2BTheme.css'
import './BusinessDocuments.css'

const copy = {
  de: {
    eyebrow: 'Dokumente', lead: 'Öffnen Sie Ihre Unternehmensvereinbarungen und Rechnungen.',
    agreements: 'Vereinbarungen', invoices: 'Rechnungen', search: 'Nach Referenz oder Titel suchen…', all: 'Alle Status',
    reference: 'Referenz', title: 'Titel', date: 'Datum', status: 'Status', actions: 'Aktionen', view: 'Ansehen',
    relatedOrder: 'Auftrag', total: 'Gesamtbetrag', payment: 'Zahlungsstatus', pdf: 'PDF herunterladen',
    emptyAgreements: 'Für Ihr Unternehmen liegen noch keine Vereinbarungen vor.', emptyInvoices: 'Für Ihr Unternehmen liegen noch keine Rechnungen vor.', noResults: 'Keine Dokumente für diese Auswahl gefunden.',
  },
  en: {
    eyebrow: 'Documents', lead: 'Open your company agreements and invoices.',
    agreements: 'Agreements', invoices: 'Invoices', search: 'Search by reference or title…', all: 'All status',
    reference: 'Reference', title: 'Title', date: 'Date', status: 'Status', actions: 'Actions', view: 'View',
    relatedOrder: 'Related order', total: 'Total amount', payment: 'Payment status', pdf: 'Download PDF',
    emptyAgreements: 'There are no agreements for your company yet.', emptyInvoices: 'There are no invoices for your company yet.', noResults: 'No documents found for this selection.',
  },
  ar: {
    eyebrow: 'المستندات', lead: 'افتحوا اتفاقيات الشركة وفواتيرها.',
    agreements: 'الاتفاقيات', invoices: 'الفواتير', search: 'ابحثوا بالمرجع أو العنوان…', all: 'كل الحالات',
    reference: 'المرجع', title: 'العنوان', date: 'التاريخ', status: 'الحالة', actions: 'الإجراءات', view: 'عرض',
    relatedOrder: 'الطلب المرتبط', total: 'الإجمالي', payment: 'حالة الدفع', pdf: 'تنزيل PDF',
    emptyAgreements: 'لا توجد اتفاقيات لشركتكم بعد.', emptyInvoices: 'لا توجد فواتير لشركتكم بعد.', noResults: 'لا توجد مستندات تطابق هذا الاختيار.',
  },
}

function paymentStatus(status, t) {
  if (status === 'paid-demo' || status === 'bezahlt') return t.b2bPaidDemo
  if (status === 'due-demo') return t.b2bDueOnTerms
  if (status === 'issued-demo') return t.b2bInvoiceIssued
  if (status === 'offen' || status === 'open') return t.b2bDueOnTerms
  return status || '—'
}

function paymentTone(status) {
  return status === 'paid-demo' || status === 'bezahlt' ? 'paid' : 'due'
}

function pdfEscape(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function buildInvoicePdf(invoice, order, lang, t) {
  const amount = ((Number(invoice.totalCents) || 0) / 100).toFixed(2)
  const issued = invoice.createdAt ? formatDay(invoice.createdAt, lang) : '—'
  const lines = [
    'ABU KHARMA COMMERCIAL INVOICE',
    `Invoice reference: ${invoice.reference || invoice.id}`,
    `Related order: ${order?.reference || invoice.commercialOrderId || '—'}`,
    `Company: ${invoice.companyName || order?.companyName || ''}`,
    `Issue date: ${issued}`,
    `Payment status: ${paymentStatus(invoice.status, t)}`,
    `Payment terms: ${invoice.paymentTerms || order?.agreement?.paymentTerms || '—'}`,
    `Total amount: EUR ${amount}`,
    'ABU KHARMA, Nablus, Palestine',
  ]
  const content = lines.map((line, index) => `BT /F1 ${index === 0 ? 15 : 10} Tf 42 ${780 - index * 28} Td (${pdfEscape(line)}) Tj ET`).join('\n')
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object) => {
    offsets.push(pdf.length)
    pdf += `${object}\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n` })
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return pdf
}

function downloadInvoicePdf(invoice, order, lang, t) {
  const blob = new Blob([buildInvoicePdf(invoice, order, lang, t)], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${invoice.reference || invoice.id}-invoice.pdf`
  link.click()
  URL.revokeObjectURL(url)
}

function openInvoicePdf(invoice, order, lang, t) {
  const blob = new Blob([buildInvoicePdf(invoice, order, lang, t)], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener,noreferrer')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function BusinessDocumentsPage() {
  const { t, lang, isRtl } = useLanguage()
  const text = copy[lang] || copy.en
  const [orders, setOrders] = useState([])
  const [invoices, setInvoices] = useState([])
  const [tab, setTab] = useState('agreements')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const businessKey = businessKeyFromSession()

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    let active = true
    async function load() {
      const [nextOrders] = await Promise.all([CommercialOrderService.listForBusiness()])
      if (!active) return
      setOrders(nextOrders)
      setInvoices(await CommercialOrderService.listInvoicesForBusiness(businessKey))
    }
    load()
    const unsubscribe = CommercialOrderService.subscribe(load)
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [businessKey])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/konto-auswaehlen" replace state={{ next: '/unternehmen/dokumente' }} />
  }

  const agreements = orders.filter((order) => order.agreement)
  const orderById = new Map(orders.map((order) => [order.id, order]))
  const records = tab === 'agreements'
    ? agreements.map((order) => ({
        id: order.id,
        reference: order.agreement.reference || order.reference,
        title: order.agreement.title || order.agreement.name || t.b2bAgreement,
        date: order.agreement.createdAt || order.agreement.acceptedAt || order.createdAt,
        status: order.agreement.status || 'awaiting_approval',
        order,
      }))
    : invoices.map((invoice) => ({
        id: invoice.id,
        reference: invoice.reference || invoice.id,
        order: orderById.get(invoice.commercialOrderId),
        invoice,
        date: invoice.createdAt,
        status: invoice.status,
      }))
  const availableStatuses = [...new Set(records.map((record) => record.status).filter(Boolean))]
  const filteredRecords = records.filter((record) => {
    const search = query.trim().toLocaleLowerCase()
    const searchText = tab === 'agreements'
      ? `${record.reference} ${record.title}`
      : `${record.reference} ${record.invoice?.commercialOrderId || ''} ${record.order?.reference || ''}`
    return (!search || searchText.toLocaleLowerCase().includes(search)) && (statusFilter === 'all' || record.status === statusFilter)
  })

  return (
    <main className="ak-documents" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-documents__inner">
        <header className="ak-documents__head">
          <p className="ak-documents__eyebrow">{text.eyebrow}</p>
          <h1>{t.b2bDocumentsTitle}</h1>
          <p className="ak-documents__lead">{t.b2bDocumentsLead}</p>
        </header>

        <section className="ak-documents__summary" aria-label={t.b2bDocumentsTitle}>
          <article className="ak-documents__summary-card ak-documents__summary-card--agreements">
            <span className="ak-documents__summary-icon"><FileText size={40} strokeWidth={1.6} /></span>
            <div><h2>{text.agreements}</h2><strong>{agreements.length}</strong></div>
            <HandshakeOrnament />
          </article>
          <article className="ak-documents__summary-card ak-documents__summary-card--invoices">
            <span className="ak-documents__summary-icon"><ReceiptText size={40} strokeWidth={1.6} /></span>
            <div><h2>{text.invoices}</h2><strong>{invoices.length}</strong></div>
            <ReceiptText className="ak-documents__decor-icon" size={54} strokeWidth={1.35} aria-hidden="true" />
          </article>
        </section>

        <section className="ak-documents__container" aria-label={t.b2bDocumentsTitle}>
          <div className="ak-documents__tabs" role="tablist" aria-label={t.b2bDocumentsTitle}>
            <button type="button" role="tab" aria-selected={tab === 'agreements'} className={tab === 'agreements' ? 'is-active' : ''} onClick={() => { setTab('agreements'); setQuery(''); setStatusFilter('all') }}>{text.agreements}</button>
            <button type="button" role="tab" aria-selected={tab === 'invoices'} className={tab === 'invoices' ? 'is-active' : ''} onClick={() => { setTab('invoices'); setQuery(''); setStatusFilter('all') }}>{text.invoices}</button>
          </div>

          <div className="ak-documents__tools">
            <label className="ak-documents__search">
              <Search size={19} aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.search} aria-label={text.search} />
            </label>
            <label className="ak-documents__filter">
              <Filter size={18} aria-hidden="true" />
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label={text.all}>
                <option value="all">{text.all}</option>
                {availableStatuses.map((status) => <option key={status} value={status}>{tab === 'agreements' ? agreementStatusLabel(status, t) : paymentStatus(status, t)}</option>)}
              </select>
              <ChevronDown size={17} aria-hidden="true" />
            </label>
          </div>

          <div className="ak-documents__table-scroll">
            <table className={`ak-documents__table ak-documents__table--${tab}`}>
              <thead>
                {tab === 'agreements' ? (
                  <tr>
                    <th><FileCheck2 size={19} />{text.reference}</th>
                    <th><FileText size={19} />{text.title}</th>
                    <th><CalendarDays size={19} />{text.date}</th>
                    <th><Activity size={19} />{text.status}</th>
                    <th>{text.actions}</th>
                  </tr>
                ) : (
                  <tr>
                    <th><ReceiptText size={19} />{text.reference}</th>
                    <th><ClipboardList size={19} />{text.relatedOrder}</th>
                    <th><CalendarDays size={19} />{text.date}</th>
                    <th>{text.total}</th>
                    <th><Activity size={19} />{text.payment}</th>
                    <th>{text.actions}</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {filteredRecords.map((record) => {
                  if (tab === 'agreements') {
                    const route = `/unternehmen/auftraege/${record.order.id}`
                    const approved = ['approved', 'accepted'].includes(record.status)
                    return (
                      <tr key={record.id}>
                        <td className="ak-documents__reference"><FileText size={21} /><span>{record.reference}</span></td>
                        <td>{record.title}</td>
                        <td className="ak-documents__date"><CalendarDays size={20} /><span>{formatDay(record.date, lang)}</span></td>
                        <td><span className={`ak-documents__badge ak-documents__badge--${approved ? 'active' : 'review'}`}>{approved ? <FileCheck2 size={18} /> : <Clock3 size={18} />}{agreementStatusLabel(record.status, t)}</span></td>
                        <td className="ak-documents__actions">
                          <Link className="ak-documents__view" to={route}><Eye size={17} />{text.view}</Link>
                          <Link className="ak-documents__arrow" to={route} aria-label={`${text.view}: ${record.reference}`}><ArrowRight size={21} /></Link>
                        </td>
                      </tr>
                    )
                  }

                  const relatedOrder = record.order
                  const route = relatedOrder ? `/unternehmen/auftraege/${relatedOrder.id}` : '/unternehmen/rechnungen'
                  return (
                    <tr key={record.id}>
                      <td className="ak-documents__reference"><ReceiptText size={21} /><span>{record.reference}</span></td>
                      <td>{relatedOrder?.reference || record.invoice?.commercialOrderId || '—'}</td>
                      <td className="ak-documents__date"><CalendarDays size={20} /><span>{formatDay(record.date, lang)}</span></td>
                      <td dir="ltr">{record.invoice?.totalLabel || money(record.invoice?.totalCents, lang)}</td>
                      <td><span className={`ak-documents__badge ak-documents__badge--${paymentTone(record.status)}`}>{record.status === 'paid-demo' || record.status === 'bezahlt' ? <FileCheck2 size={18} /> : <Clock3 size={18} />}{paymentStatus(record.status, t)}</span></td>
                      <td className="ak-documents__actions">
                        <button className="ak-documents__view" type="button" onClick={() => openInvoicePdf(record.invoice, relatedOrder, lang, t)}><Eye size={17} />{text.view}</button>
                        <button className="ak-documents__download" type="button" aria-label={`${text.pdf}: ${record.reference}`} title={text.pdf} onClick={() => downloadInvoicePdf(record.invoice, relatedOrder, lang, t)}><Download size={17} /><span>PDF</span></button>
                        <Link className="ak-documents__arrow" to={route} aria-label={`${text.view}: ${record.reference}`}><ArrowRight size={21} /></Link>
                      </td>
                    </tr>
                  )
                })}
                {!filteredRecords.length ? <tr><td className="ak-documents__empty" colSpan={tab === 'agreements' ? 5 : 6}>{records.length ? text.noResults : tab === 'agreements' ? text.emptyAgreements : text.emptyInvoices}</td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  )
}

function HandshakeOrnament() {
  return <Handshake className="ak-documents__ornament" size={57} strokeWidth={1.6} aria-hidden="true" />
}

export default BusinessDocumentsPage
