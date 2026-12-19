import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Globe2,
  Handshake,
  Languages,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  ReceiptText,
  Search,
  Settings2,
  UserRound,
  X,
} from 'lucide-react'
import { AuthService, CommercialLeadService, CommercialOrderService, WHOLESALE_PRODUCTS, isValidGermanPostalCode } from '../../services'
import { businessKeyFromSession } from '../../services/mockDb'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatDay, money, statusLabel } from './b2bFormat'
import { agreementStatusLabel } from './AgreementPreview'
import { downloadAgreementPdf } from './agreementPdf'
import './B2BTheme.css'
import './BusinessAccount.css'

const accountCopy = {
  de: {
    editProfile: 'Profil bearbeiten', profileLead: 'Unternehmensdaten und Ansprechpartner verwalten.',
    addressLead: 'Rechnungs- und Lieferadressen Ihres Unternehmens.', deliveryDefault: 'Standard-Lieferadresse', billingDefault: 'Standard-Rechnungsadresse',
    editAddress: 'Adressen bearbeiten', addressSame: 'Rechnungsadresse entspricht der Lieferadresse',
    requestLead: 'Ihre Handelsanfragen und Geschäftsanfragen an einem Ort.', search: 'Nach Referenz suchen…', allStatus: 'Alle Status',
    noMatches: 'Keine Anfragen für diese Auswahl gefunden.', otherRequests: 'Weitere Geschäftsanfragen',
    recordsLead: 'Vereinbarungen und Rechnungen Ihres Unternehmens.', agreement: 'Vereinbarungen', invoice: 'Rechnungen',
    relatedOrder: 'Zugehöriger Auftrag', noResults: 'Keine Dokumente für diese Auswahl gefunden.', viewPdf: 'PDF ansehen',
    downloadPdf: 'PDF herunterladen', accountInfo: 'Kontoinformationen', password: 'Passwort', passwordLead: 'Über den Passwort-Reset können Sie ein neues Passwort festlegen.', changePassword: 'Passwort zurücksetzen',
    language: 'Bevorzugte Sprache', accountEmail: 'E-Mail-Adresse', accountType: 'Kontotyp', business: 'Geschäftskunde',
    default: 'Standard', saved: 'Änderungen gespeichert.', cancel: 'Abbrechen', save: 'Änderungen speichern', close: 'Schließen',
    title: 'Unternehmensprofil', empty: '—', requestsEmpty: 'Noch keine Handelsanfragen vorhanden.', noAgreement: 'Noch keine Vereinbarungen vorhanden.', noInvoice: 'Noch keine Rechnungen vorhanden.',
    websiteInvalid: 'Bitte geben Sie eine gültige Website-Adresse ein.', vatInvalid: 'Bitte geben Sie eine gültige deutsche USt-IdNr. ein (DE gefolgt von 9 Ziffern).',
    openAll: 'Alle Anfragen ansehen', action: 'Aktionen', reference: 'Referenz', date: 'Datum', status: 'Status', total: 'Gesamtbetrag', titleCol: 'Bezeichnung',
    logout: 'Abmelden', mailNote: 'Die E-Mail-Adresse kann hier nicht geändert werden.',
  },
  en: {
    editProfile: 'Edit profile', profileLead: 'Manage your company details and primary contact.',
    addressLead: 'Billing and delivery addresses for your business.', deliveryDefault: 'Default delivery address', billingDefault: 'Default billing address',
    editAddress: 'Edit addresses', addressSame: 'Billing address is the same as the delivery address',
    requestLead: 'Your commercial and business requests in one place.', search: 'Search by reference…', allStatus: 'All statuses',
    noMatches: 'No requests match this selection.', otherRequests: 'Other business enquiries',
    recordsLead: 'Your company agreements and invoices.', agreement: 'Agreements', invoice: 'Invoices',
    relatedOrder: 'Related order', noResults: 'No documents match this selection.', viewPdf: 'View PDF',
    downloadPdf: 'Download PDF', accountInfo: 'Account information', password: 'Password', passwordLead: 'Use the password reset flow to choose a new password.', changePassword: 'Reset password',
    language: 'Preferred language', accountEmail: 'Email address', accountType: 'Account type', business: 'Business customer',
    default: 'Default', saved: 'Your changes have been saved.', cancel: 'Cancel', save: 'Save changes', close: 'Close',
    title: 'Company profile', empty: '—', requestsEmpty: 'There are no commercial requests yet.', noAgreement: 'There are no agreements yet.', noInvoice: 'There are no invoices yet.',
    websiteInvalid: 'Enter a valid website address.', vatInvalid: 'Enter a valid German VAT ID (DE followed by 9 digits).',
    openAll: 'View all requests', action: 'Actions', reference: 'Reference', date: 'Date', status: 'Status', total: 'Total amount', titleCol: 'Title',
    logout: 'Sign out', mailNote: 'Your email address cannot be changed here.',
  },
  ar: {
    editProfile: 'تعديل الملف الشخصي', profileLead: 'إدارة بيانات الشركة وجهة الاتصال الرئيسية.',
    addressLead: 'عناوين الفواتير والتوصيل الخاصة بشركتك.', deliveryDefault: 'عنوان التوصيل الافتراضي', billingDefault: 'عنوان الفواتير الافتراضي',
    editAddress: 'تعديل العناوين', addressSame: 'عنوان الفواتير هو نفسه عنوان التوصيل',
    requestLead: 'طلباتك التجارية واستفساراتك في مكان واحد.', search: 'ابحث بالمرجع…', allStatus: 'كل الحالات',
    noMatches: 'لا توجد طلبات تطابق هذا الاختيار.', otherRequests: 'استفسارات تجارية أخرى',
    recordsLead: 'اتفاقيات وفواتير شركتك.', agreement: 'الاتفاقيات', invoice: 'الفواتير',
    relatedOrder: 'الطلب المرتبط', noResults: 'لا توجد مستندات تطابق هذا الاختيار.', viewPdf: 'عرض PDF',
    downloadPdf: 'تنزيل PDF', accountInfo: 'معلومات الحساب', password: 'كلمة المرور', passwordLead: 'استخدم مسار إعادة التعيين لاختيار كلمة مرور جديدة.', changePassword: 'إعادة تعيين كلمة المرور',
    language: 'اللغة المفضلة', accountEmail: 'البريد الإلكتروني', accountType: 'نوع الحساب', business: 'عميل تجاري',
    default: 'افتراضي', saved: 'تم حفظ التغييرات.', cancel: 'إلغاء', save: 'حفظ التغييرات', close: 'إغلاق',
    title: 'ملف الشركة', empty: '—', requestsEmpty: 'لا توجد طلبات تجارية بعد.', noAgreement: 'لا توجد اتفاقيات بعد.', noInvoice: 'لا توجد فواتير بعد.',
    websiteInvalid: 'أدخل عنوان موقع إلكتروني صالحًا.', vatInvalid: 'أدخل رقم ضريبة ألمانيًا صالحًا (DE متبوعًا بتسعة أرقام).',
    openAll: 'عرض كل الطلبات', action: 'الإجراءات', reference: 'المرجع', date: 'التاريخ', status: 'الحالة', total: 'الإجمالي', titleCol: 'العنوان',
    logout: 'تسجيل الخروج', mailNote: 'لا يمكن تغيير البريد الإلكتروني هنا.',
  },
}

function sectionFromTab(tab) {
  if (tab === 'orders' || tab === 'requests' || tab === 'samples' || tab === 'rfqs') return 'requests'
  if (tab === 'addresses') return 'addresses'
  if (tab === 'agreements' || tab === 'invoices' || tab === 'records') return 'records'
  if (tab === 'settings') return 'settings'
  return 'profile'
}

function invoiceStatus(status, t) {
  if (status === 'paid-demo' || status === 'bezahlt') return t.b2bPaidDemo
  if (status === 'due-demo') return t.b2bDueOnTerms
  if (status === 'issued-demo') return t.b2bInvoiceIssued
  return status || '—'
}

function businessTypeLabel(value, t) {
  if (!value) return '—'
  if (value === 'food') return t.b2bIndustryFood || t.b2bBusinessFood
  if (value === 'cosmetics') return t.b2bIndustryCosmetics
  if (value === 'haircare') return t.b2bIndustryHair
  if (value === 'personalcare') return t.b2bIndustryPersonal
  if (value === 'other') return t.b2bIndustryOther
  return value
}

function leadStatusLabel(status, t) {
  if (status === 'eingegangen') return t.b2bLeadReceived
  if (status === 'in_pruefung') return t.b2bLeadReview
  if (status === 'freigegeben') return t.b2bLeadApproved
  if (status === 'erledigt') return t.b2bLeadFulfilled
  if (status === 'abgelehnt') return t.b2bLeadDeclined
  return status || '—'
}

function varietyLabel(slug, t) {
  const product = WHOLESALE_PRODUCTS.find((item) => item.slug === slug)
  return (product && t[product.nameKey]) || slug || '—'
}

function countryLabel(value, t) {
  return !value || value === 'DE' ? t.b2bGermany : value
}

function emptyForm(user) {
  return {
    companyName: user?.companyName || '', businessType: user?.businessType || '', vatId: user?.vatId || '',
    website: user?.website || '', contactName: user?.contactName || '', phone: user?.phone || '',
    address: user?.address || '', postalCode: user?.postalCode || '', city: user?.city || '', country: user?.country || 'DE',
    billingStreet: user?.billingStreet || '', billingPostalCode: user?.billingPostalCode || '', billingCity: user?.billingCity || '',
    billingCountry: user?.billingCountry || user?.country || 'DE',
  }
}

function validateProfile(form, t, copy) {
  if (!form.companyName.trim() || !form.contactName.trim()) return t.b2bRequiredField
  if (form.phone.trim() && !/^[+\d][\d\s/()-]{5,}$/.test(form.phone.trim())) return t.b2bInvalidPhone
  if (form.vatId.trim() && !/^DE\d{9}$/i.test(form.vatId.trim())) return copy.vatInvalid
  if (form.website.trim()) {
    try { new URL(/^https?:\/\//i.test(form.website) ? form.website : `https://${form.website}`) } catch { return copy.websiteInvalid }
  }
  return ''
}

function validateAddresses(form, sameAsDelivery, t) {
  if (!form.address.trim() || !form.city.trim()) return t.b2bRequiredField
  if (!isValidGermanPostalCode(form.postalCode)) return t.b2bInvalidPostal
  if (sameAsDelivery) return ''
  if (!form.billingStreet.trim() || !form.billingCity.trim()) return t.b2bRequiredField
  if (!isValidGermanPostalCode(form.billingPostalCode)) return t.b2bInvalidPostal
  return ''
}

function initials(value) {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0]?.[0] || 'A').toLocaleUpperCase()
}

function invoicePdfText(invoice, order, lang, t) {
  const safe = (value) => String(value || '').normalize('NFKD').replace(/[^\x20-\x7E]/g, '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  const lines = [
    'ABU KHARMA COMMERCIAL INVOICE',
    `Invoice reference: ${invoice.reference || invoice.id}`,
    `Related order: ${order?.reference || invoice.commercialOrderId || ''}`,
    `Company: ${invoice.companyName || order?.companyName || ''}`,
    `Issue date: ${invoice.createdAt ? formatDay(invoice.createdAt, lang) : ''}`,
    `Payment status: ${invoiceStatus(invoice.status, t)}`,
    `Total amount: ${invoice.totalLabel || money(invoice.totalCents, lang)}`,
    'ABU KHARMA, Nablus, Palestine',
  ]
  const content = lines.map((line, index) => `BT /F1 ${index === 0 ? 15 : 10} Tf 42 ${780 - index * 30} Td (${safe(line)}) Tj ET`).join('\n')
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object) => { offsets.push(pdf.length); pdf += `${object}\n` })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n` })
  return `${pdf}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
}

function downloadInvoice(invoice, order, lang, t) {
  const blob = new Blob([invoicePdfText(invoice, order, lang, t)], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${invoice.reference || invoice.id}-invoice.pdf`
  link.click()
  URL.revokeObjectURL(url)
}

function openInvoice(invoice, order, lang, t) {
  const blob = new Blob([invoicePdfText(invoice, order, lang, t)], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener,noreferrer')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const navIcons = { profile: Building2, addresses: MapPin, requests: ClipboardList, records: FileText, settings: Settings2 }

function BusinessAccountPage() {
  const { t, lang, setLang, isRtl } = useLanguage()
  const copy = accountCopy[lang] || accountCopy.en
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [user, setUser] = useState(() => AuthService.getCurrentUser())
  const section = sectionFromTab(params.get('tab'))
  const [editTarget, setEditTarget] = useState('')
  const [form, setForm] = useState(() => emptyForm(AuthService.getCurrentUser()))
  const [sameAsDelivery, setSameAsDelivery] = useState(() => !AuthService.getCurrentUser()?.billingStreet)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [orders, setOrders] = useState([])
  const [samples, setSamples] = useState([])
  const [quotations, setQuotations] = useState([])
  const [invoices, setInvoices] = useState([])
  const [requestQuery, setRequestQuery] = useState('')
  const [requestStatus, setRequestStatus] = useState('all')
  const recordTab = params.get('tab') === 'invoices' ? 'invoices' : 'agreements'
  const businessKey = businessKeyFromSession()

  const nav = useMemo(() => ([
    ['profile', t.b2bAccountProfile], ['addresses', t.b2bAccountAddresses], ['requests', t.b2bAccountRequests],
    ['records', t.b2bAccountRecords], ['settings', t.b2bAccountSettings],
  ]), [t])

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    let active = true
    async function hydrateProfile() {
      await AuthService.waitForAuthReady?.()
      const freshUser = (await AuthService.refreshProfile?.()) || AuthService.getCurrentUser()
      if (!active || !freshUser) return
      setUser(freshUser)
      setForm(emptyForm(freshUser))
      setSameAsDelivery(!freshUser.billingStreet || (
        freshUser.billingStreet === freshUser.address
        && freshUser.billingPostalCode === freshUser.postalCode
        && freshUser.billingCity === freshUser.city
      ))
    }
    async function load() {
      const [nextOrders, nextSamples, nextQuotes] = await Promise.all([
        CommercialOrderService.listForBusiness(), CommercialLeadService.listSamples(), CommercialLeadService.listQuotations(),
      ])
      if (!active) return
      setOrders(nextOrders)
      setSamples(nextSamples)
      setQuotations(nextQuotes)
      setInvoices(await CommercialOrderService.listInvoicesForBusiness(businessKey))
      setUser(AuthService.getCurrentUser())
    }
    hydrateProfile()
    load()
    const stopOrders = CommercialOrderService.subscribe(load)
    const stopLeads = CommercialLeadService.subscribe(load)
    const onAuth = () => setUser(AuthService.getCurrentUser())
    window.addEventListener('abu-kharma-auth-change', onAuth)
    return () => {
      active = false
      stopOrders?.()
      stopLeads?.()
      window.removeEventListener('abu-kharma-auth-change', onAuth)
    }
  }, [businessKey])

  useEffect(() => {
    if (!editTarget) return undefined
    function onKeyDown(event) { if (event.key === 'Escape') setEditTarget('') }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editTarget])

  if (!AuthService.isB2BLoggedIn()) return <Navigate to="/konto-auswaehlen" replace state={{ next: '/unternehmen/konto' }} />

  const agreements = orders.filter((order) => order.agreement)
  const requestStatuses = [...new Set(orders.map((order) => order.status).filter(Boolean))]
  const filteredOrders = orders.filter((order) => {
    const query = requestQuery.trim().toLocaleLowerCase()
    return (!query || String(order.reference || '').toLocaleLowerCase().includes(query)) && (requestStatus === 'all' || order.status === requestStatus)
  })
  const orderById = new Map(orders.map((order) => [order.id, order]))
  const accountName = user?.companyName || t.b2bAccountFallback
  const profileIconFields = [
    { label: t.b2bCompanyInfo, value: accountName, Icon: Briefcase },
    { label: t.b2bBusinessType, value: businessTypeLabel(user?.businessType, t), Icon: Handshake },
    { label: t.b2bVatNumber, value: user?.vatId || copy.empty, Icon: FileText, dir: 'ltr' },
    { label: t.b2bWebsite, value: user?.website || copy.empty, Icon: Globe2, dir: 'ltr' },
    { label: t.b2bFieldContact, value: user?.contactName || copy.empty, Icon: UserRound },
    { label: t.b2bAccountEmail, value: user?.email || copy.empty, Icon: Mail, dir: 'ltr' },
    { label: t.b2bFieldPhone, value: user?.phone || copy.empty, Icon: Phone, dir: 'ltr' },
  ]

  function openSection(next) {
    setEditTarget('')
    setError('')
    setNotice('')
    setParams(next === 'profile' ? {} : { tab: next === 'requests' ? 'orders' : next })
  }

  function openEditor(target) {
    if (target === 'profile' && section !== 'profile') openSection('profile')
    setForm(emptyForm(user))
    setSameAsDelivery(!user?.billingStreet || (user?.billingStreet === user?.address && user?.billingPostalCode === user?.postalCode && user?.billingCity === user?.city))
    setEditTarget(target)
    setError('')
    setNotice('')
  }

  async function saveProfile() {
    const message = validateProfile(form, t, copy)
    if (message) { setError(message); return }
    const result = await AuthService.updateBusinessProfile({
      companyName: form.companyName, businessType: form.businessType, vatId: form.vatId.toUpperCase(),
      website: form.website, contactName: form.contactName, phone: form.phone,
    })
    if (!result.ok) { setError(t.b2bErrSubmit); return }
    setUser(result.user)
    setEditTarget('')
    setError('')
    setNotice(copy.saved)
  }

  async function saveAddresses() {
    const message = validateAddresses(form, sameAsDelivery, t)
    if (message) { setError(message); return }
    const billing = sameAsDelivery
      ? { billingStreet: form.address, billingPostalCode: form.postalCode, billingCity: form.city, billingCountry: form.country || 'DE' }
      : { billingStreet: form.billingStreet, billingPostalCode: form.billingPostalCode, billingCity: form.billingCity, billingCountry: form.billingCountry || 'DE' }
    const result = await AuthService.updateBusinessProfile({ address: form.address, postalCode: form.postalCode, city: form.city, country: form.country || 'DE', ...billing })
    if (!result.ok) { setError(t.b2bErrSubmit); return }
    setUser(result.user)
    setEditTarget('')
    setError('')
    setNotice(copy.saved)
  }

  function field(name, label, options = {}) {
    return (
      <label className="ak-account__field" key={name}>
        <span>{label}{options.required ? <i aria-hidden="true"> *</i> : null}</span>
        <input
          type={options.type || 'text'}
          value={form[name]}
          required={Boolean(options.required)}
          autoComplete={options.autoComplete}
          onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))}
          dir={options.ltr ? 'ltr' : undefined}
        />
      </label>
    )
  }

  function renderProfile() {
    return (
      <>
        <div className="ak-account__section-title"><div><h2>{copy.title}</h2><p>{copy.profileLead}</p></div><button className="ak-account__btn ak-account__btn--outline" type="button" onClick={() => openEditor('profile')}><Pencil size={16} />{copy.editProfile}</button></div>
        <div className="ak-account__panel ak-account__profile-card">
          <dl className="ak-account__facts">
            {profileIconFields.map(({ label, value, Icon, dir }) => (
              <div className="ak-account__fact" key={label}>
                <span className="ak-account__fact-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span>
                <span className="ak-account__fact-copy"><dt>{label}</dt><dd dir={dir}>{value}</dd></span>
              </div>
            ))}
          </dl>
        </div>
      </>
    )
  }

  function addressCard(title, defaultLabel, street, postalCode, city, country, Icon) {
    return (
      <article className="ak-account__address-card" key={title}>
        <div className="ak-account__address-head"><span className="ak-account__address-icon"><Icon size={21} /></span><div><h3>{title}</h3><span className="ak-account__default"><Check size={13} />{defaultLabel}</span></div></div>
        <address>{street || copy.empty}<br />{[postalCode, city].filter(Boolean).join(' ') || copy.empty}<br />{countryLabel(country, t)}</address>
      </article>
    )
  }

  function renderAddresses() {
    const billingStreet = user?.billingStreet || user?.address
    const billingPostal = user?.billingPostalCode || user?.postalCode
    const billingCity = user?.billingCity || user?.city
    const same = billingStreet === user?.address && billingPostal === user?.postalCode && billingCity === user?.city
    return (
      <>
        <div className="ak-account__section-title"><div><h2>{t.b2bAccountAddresses}</h2><p>{copy.addressLead}</p></div><button className="ak-account__btn ak-account__btn--outline" type="button" onClick={() => openEditor('addresses')}><Pencil size={16} />{copy.editAddress}</button></div>
        {notice ? <p className="ak-account__notice" role="status">{notice}</p> : null}
        <div className="ak-account__address-grid">
          {addressCard(t.b2bDeliveryAddress, copy.deliveryDefault, user?.address, user?.postalCode, user?.city, user?.country, MapPin)}
          {addressCard(t.b2bBillingAddress, copy.billingDefault, billingStreet, billingPostal, billingCity, user?.billingCountry || user?.country, Building2)}
        </div>
        {same ? <p className="ak-account__same-address"><Check size={15} />{copy.addressSame}</p> : null}
      </>
    )
  }

  function renderRequests() {
    return (
      <>
        <div className="ak-account__section-title"><div><h2>{t.b2bAccountRequests}</h2><p>{copy.requestLead}</p></div><Link className="ak-account__text-link" to="/unternehmen/auftraege">{copy.openAll}<ArrowUpRight size={15} /></Link></div>
        <section className="ak-account__panel">
          <div className="ak-account__tools">
            <label className="ak-account__search"><Search size={18} /><input value={requestQuery} onChange={(event) => setRequestQuery(event.target.value)} placeholder={copy.search} aria-label={copy.search} /></label>
            <label className="ak-account__filter"><Settings2 size={16} /><select value={requestStatus} onChange={(event) => setRequestStatus(event.target.value)} aria-label={copy.allStatus}><option value="all">{copy.allStatus}</option>{requestStatuses.map((status) => <option key={status} value={status}>{statusLabel(status, lang)}</option>)}</select><ChevronDown size={15} /></label>
          </div>
          <div className="ak-account__table-scroll">
            <table className="ak-account__table"><thead><tr><th><Package size={16} />{copy.reference}</th><th>{copy.status}</th><th><CalendarDays size={16} />{copy.date}</th><th>{copy.action}</th></tr></thead>
              <tbody>{filteredOrders.map((order) => {
                const needsOfferAction = order.status === 'offer_sent'
                return (
                <tr key={order.id}>
                <td className="ak-account__reference"><Package size={18} />{order.reference}</td>
                <td><span className={`ak-account__badge ak-account__badge--${order.status === 'confirmed' || order.status === 'completed' || order.status === 'delivered' ? 'success' : order.status === 'rejected' || order.status === 'cancelled' ? 'danger' : order.status === 'preparing_commercial_offer' || order.status === 'offer_sent' ? 'info' : 'pending'}`}>{statusLabel(order.status, lang)}</span></td>
                <td>{formatDay(order.createdAt, lang)}</td>
                <td><Link className="ak-account__row-link" to={`/unternehmen/auftraege/${order.id}`}>{needsOfferAction ? t.b2bAcceptOffer : t.b2bOpenOrder}<ArrowUpRight size={14} /></Link></td>
              </tr>
              )})}
              {!filteredOrders.length ? <tr><td colSpan="4" className="ak-account__empty">{orders.length ? copy.noMatches : copy.requestsEmpty}</td></tr> : null}</tbody>
            </table>
          </div>
        </section>
        {(samples.length || quotations.length) ? <details className="ak-account__other-requests"><summary>{copy.otherRequests}<ChevronDown size={16} /></summary>
          {samples.length ? <div><h3>{t.b2bShellSamples}</h3><div className="ak-account__table-scroll"><table className="ak-account__table"><thead><tr><th>{t.b2bColVariety}</th><th>{t.b2bColQty}</th><th>{copy.status}</th><th>{copy.date}</th></tr></thead><tbody>{samples.map((item) => <tr key={item.id}><td>{varietyLabel(item.variety, t)}</td><td>{item.volumeMl} ml</td><td>{leadStatusLabel(item.status, t)}</td><td>{formatDay(item.createdAt, lang)}</td></tr>)}</tbody></table></div></div> : null}
          {quotations.length ? <div><h3>{t.b2bShellRfqs}</h3><div className="ak-account__table-scroll"><table className="ak-account__table"><thead><tr><th>{t.b2bColVariety}</th><th>{t.b2bColQty}</th><th>{copy.status}</th><th>{copy.date}</th></tr></thead><tbody>{quotations.map((item) => <tr key={item.id}><td>{varietyLabel(item.variety, t)}</td><td>{item.liters} l</td><td>{leadStatusLabel(item.status, t)}</td><td>{formatDay(item.createdAt, lang)}</td></tr>)}</tbody></table></div></div> : null}
        </details> : null}
      </>
    )
  }

  function renderRecords() {
    const rows = recordTab === 'agreements'
      ? agreements.map((order) => ({ id: order.id, reference: order.agreement.reference || order.reference, title: order.agreement.title || order.agreement.name || t.b2bAgreement, date: order.agreement.createdAt || order.agreement.acceptedAt || order.createdAt, amount: money(order.agreement.totalCents, lang), status: order.agreement.status || order.status, order }))
      : invoices.map((invoice) => ({ id: invoice.id, reference: invoice.reference || invoice.id, date: invoice.createdAt, amount: invoice.totalLabel || money(invoice.totalCents, lang), status: invoice.status, invoice, order: orderById.get(invoice.commercialOrderId) }))
    return (
      <>
        <div className="ak-account__section-title"><div><h2>{t.b2bAccountRecords}</h2><p>{copy.recordsLead}</p></div><Link className="ak-account__text-link" to="/unternehmen/dokumente">{t.b2bNavDocuments}<ArrowUpRight size={15} /></Link></div>
        <section className="ak-account__panel ak-account__records">
          <div className="ak-account__tabs" role="tablist" aria-label={t.b2bAccountRecords}>
            <button type="button" role="tab" aria-selected={recordTab === 'agreements'} className={recordTab === 'agreements' ? 'is-active' : ''} onClick={() => setParams({ tab: 'agreements' })}><FileCheck2 size={16} />{copy.agreement}<span>{agreements.length}</span></button>
            <button type="button" role="tab" aria-selected={recordTab === 'invoices'} className={recordTab === 'invoices' ? 'is-active' : ''} onClick={() => setParams({ tab: 'invoices' })}><ReceiptText size={16} />{copy.invoice}<span>{invoices.length}</span></button>
          </div>
          <div className="ak-account__table-scroll"><table className="ak-account__table"><thead><tr><th><FileText size={16} />{copy.reference}</th>{recordTab === 'agreements' ? <th>{copy.titleCol}</th> : <th>{copy.relatedOrder}</th>}<th><CalendarDays size={16} />{copy.date}</th><th>{copy.total}</th><th>{copy.status}</th><th>{copy.action}</th></tr></thead>
            <tbody>{rows.map((record) => {
              const href = record.order ? `/unternehmen/auftraege/${record.order.id}` : '/unternehmen/dokumente?tab=invoices'
              const approved = ['approved', 'accepted', 'active', 'approved-demo'].includes(record.status)
              const tone = recordTab === 'agreements' ? (approved ? 'success' : 'pending') : (record.status === 'paid-demo' || record.status === 'bezahlt' ? 'success' : 'pending')
              return <tr key={record.id}>
                <td className="ak-account__reference"><FileText size={18} />{record.reference}</td>
                <td>{recordTab === 'agreements' ? record.title : record.order?.reference || record.invoice?.commercialOrderId || copy.empty}</td>
                <td>{formatDay(record.date, lang)}</td><td dir="ltr">{record.amount}</td>
                <td><span className={`ak-account__badge ak-account__badge--${tone}`}>{recordTab === 'agreements' ? agreementStatusLabel(record.status, t) : invoiceStatus(record.status, t)}</span></td>
                <td className="ak-account__row-actions">
                  {recordTab === 'agreements' ? <><Link className="ak-account__icon-action" to={href} aria-label={`${t.b2bOpenOrder}: ${record.reference}`} title={t.b2bOpenOrder}><Eye size={16} /></Link><button className="ak-account__icon-action" type="button" onClick={() => downloadAgreementPdf(record.order, record.order.agreement)} aria-label={`${copy.downloadPdf}: ${record.reference}`} title={copy.downloadPdf}><Download size={16} /></button></> : <><button className="ak-account__icon-action" type="button" onClick={() => openInvoice(record.invoice, record.order, lang, t)} aria-label={`${copy.viewPdf}: ${record.reference}`} title={copy.viewPdf}><Eye size={16} /></button><button className="ak-account__icon-action" type="button" onClick={() => downloadInvoice(record.invoice, record.order, lang, t)} aria-label={`${copy.downloadPdf}: ${record.reference}`} title={copy.downloadPdf}><Download size={16} /></button></>}
                </td>
              </tr>
            })}{!rows.length ? <tr><td colSpan="6" className="ak-account__empty">{recordTab === 'agreements' ? copy.noAgreement : copy.noInvoice}</td></tr> : null}</tbody>
          </table></div>
        </section>
      </>
    )
  }

  function renderSettings() {
    return (
      <>
        <div className="ak-account__section-title"><div><h2>{t.b2bAccountSettings}</h2><p>{copy.accountInfo}</p></div></div>
        <section className="ak-account__panel ak-account__settings-card">
          <div className="ak-account__setting-row"><span className="ak-account__setting-icon"><UserRound size={20} /></span><div><h3>{copy.accountType}</h3><p>{copy.business}</p></div></div>
          <div className="ak-account__setting-row"><span className="ak-account__setting-icon"><Mail size={20} /></span><div><h3>{copy.accountEmail}</h3><p dir="ltr">{user?.email || copy.empty}</p></div></div>
          <div className="ak-account__setting-row"><span className="ak-account__setting-icon"><Languages size={20} /></span><div><h3>{copy.language}</h3><div className="ak-account__langs">{[['de', 'Deutsch'], ['en', 'English'], ['ar', 'العربية']].map(([code, label]) => <button key={code} type="button" className={lang === code ? 'is-active' : ''} aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>)}</div></div></div>
          <div className="ak-account__setting-row"><span className="ak-account__setting-icon"><LockKeyhole size={20} /></span><div><h3>{copy.password}</h3><p>{copy.passwordLead}</p></div><Link className="ak-account__btn ak-account__btn--outline" to="/passwort-vergessen">{copy.changePassword}<ArrowUpRight size={15} /></Link></div>
        </section>
        <div className="ak-account__logout-wrap"><button type="button" className="ak-account__btn ak-account__btn--ghost" onClick={() => { AuthService.signOut(); navigate('/konto-auswaehlen') }}><LogOut size={16} />{copy.logout}</button></div>
      </>
    )
  }

  const isProfileEditor = editTarget === 'profile'
  const editorTitle = isProfileEditor ? copy.editProfile : copy.editAddress

  return (
    <main className="ak-account" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-account__inner">
        <header className="ak-account__head">
          <div className="ak-account__identity">
            <span className="ak-account__mark" aria-hidden="true">{initials(accountName)}</span>
            <div><h1>{accountName}</h1><span className="ak-account__identity-meta">{copy.business}</span></div>
          </div>
          <button type="button" className="ak-account__btn" onClick={() => openEditor('profile')}><Pencil size={17} />{copy.editProfile}</button>
        </header>

        {notice && section !== 'addresses' ? <p className="ak-account__notice" role="status">{notice}</p> : null}
        <div className="ak-account__layout">
          <nav className="ak-account__side" aria-label={t.b2bNavAccount}>
            {nav.map(([id, label]) => { const Icon = navIcons[id]; return <button key={id} type="button" aria-current={section === id ? 'page' : undefined} className={section === id ? 'is-active' : undefined} onClick={() => openSection(id)}><Icon size={20} strokeWidth={1.8} /><span>{label}</span></button> })}
          </nav>
          <section className="ak-account__main" aria-live="polite">
            {error && !editTarget ? <p className="ak-account__error" role="alert">{error}</p> : null}
            {section === 'profile' ? renderProfile() : null}
            {section === 'addresses' ? renderAddresses() : null}
            {section === 'requests' ? renderRequests() : null}
            {section === 'records' ? renderRecords() : null}
            {section === 'settings' ? renderSettings() : null}
          </section>
        </div>
      </div>

      {editTarget ? <div className="ak-account__modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditTarget('') }}>
        <section className="ak-account__modal" role="dialog" aria-modal="true" aria-labelledby="ak-account-dialog-title">
          <header className="ak-account__modal-head"><div><p>{copy.business}</p><h2 id="ak-account-dialog-title">{editorTitle}</h2></div><button type="button" className="ak-account__icon-action" aria-label={copy.close} onClick={() => { setEditTarget(''); setError('') }}><X size={18} /></button></header>
          {error ? <p className="ak-account__error" role="alert">{error}</p> : null}
          {isProfileEditor ? <form className="ak-account__form" onSubmit={(event) => { event.preventDefault(); saveProfile() }}>
            <div className="ak-account__form-grid">
              {field('companyName', t.b2bCompanyInfo, { required: true, autoComplete: 'organization' })}
              {field('businessType', t.b2bBusinessType)}
              {field('vatId', t.b2bVatNumber, { ltr: true, autoComplete: 'off' })}
              {field('website', t.b2bWebsite, { ltr: true })}
              {field('contactName', t.b2bFieldContact, { required: true, autoComplete: 'name' })}
              {field('phone', t.b2bFieldPhone, { ltr: true, type: 'tel', autoComplete: 'tel' })}
            </div>
            <p className="ak-account__form-note"><Mail size={15} />{copy.mailNote} <span dir="ltr">{user?.email}</span></p>
            <footer className="ak-account__modal-actions"><button type="button" className="ak-account__btn ak-account__btn--outline" onClick={() => { setEditTarget(''); setError('') }}>{copy.cancel}</button><button type="submit" className="ak-account__btn"><Check size={16} />{copy.save}</button></footer>
          </form> : <form className="ak-account__form" onSubmit={(event) => { event.preventDefault(); saveAddresses() }}>
            <h3>{t.b2bDeliveryAddress}</h3>
            <div className="ak-account__form-grid">{field('address', t.b2bFieldStreet, { required: true, autoComplete: 'street-address' })}{field('postalCode', t.b2bFieldPostal, { required: true, ltr: true, autoComplete: 'postal-code' })}{field('city', t.b2bFieldCity, { required: true, autoComplete: 'address-level2' })}{field('country', t.b2bFieldCountry)}</div>
            <label className="ak-account__check"><input type="checkbox" checked={sameAsDelivery} onChange={(event) => setSameAsDelivery(event.target.checked)} />{copy.addressSame}</label>
            {!sameAsDelivery ? <><h3>{t.b2bBillingAddress}</h3><div className="ak-account__form-grid">{field('billingStreet', t.b2bFieldStreet, { required: true })}{field('billingPostalCode', t.b2bFieldPostal, { required: true, ltr: true })}{field('billingCity', t.b2bFieldCity, { required: true })}{field('billingCountry', t.b2bFieldCountry)}</div></> : null}
            <footer className="ak-account__modal-actions"><button type="button" className="ak-account__btn ak-account__btn--outline" onClick={() => { setEditTarget(''); setError('') }}>{copy.cancel}</button><button type="submit" className="ak-account__btn"><Check size={16} />{copy.save}</button></footer>
          </form>}
        </section>
      </div> : null}
    </main>
  )
}

export default BusinessAccountPage
