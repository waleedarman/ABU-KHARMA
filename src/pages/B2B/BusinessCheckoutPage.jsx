import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useMemo, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AuthService,
  CommercialOrderService,
  PACKAGING_OPTIONS,
  isValidGermanPostalCode,
} from '../../services'
import './B2BTheme.css'

function BusinessCheckoutPage() {
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const user = AuthService.getCurrentUser()
  const pending = AuthService.peekPendingIntent()?.commercialCheckout
  const config = location.state?.slug ? location.state : pending

  const product = CommercialOrderService.getProduct(config?.slug || config?.productId)
  const quote = useMemo(
    () =>
      config
        ? CommercialOrderService.quote({ liters: config.liters, packagingId: config.packagingId })
        : null,
    [config],
  )

  const [form, setForm] = useState(() => ({
    companyName: user?.companyName || '',
    contactName: user?.contactName || '',
    businessEmail: user?.email || '',
    phone: user?.phone || '',
    vatId: user?.vatId || '',
    street: user?.address || '',
    houseNumber: '',
    postalCode: user?.postalCode || '',
    city: user?.city || '',
    preferredDeliveryDate: '',
    notes: '',
  }))
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const idempotencyRef = useRef(`co-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)

  if (!AuthService.isB2BLoggedIn()) {
    return (
      <Navigate
        to="/anmelden"
        replace
        state={{ next: '/unternehmen/kasse', intent: { commercialCheckout: config }, accountHint: 'b2b' }}
      />
    )
  }

  if (!config || !product || !quote?.ok) {
    return <Navigate to="/unternehmen/grosshandel" replace />
  }

  const packaging = PACKAGING_OPTIONS.find((item) => item.id === config.packagingId)

  function update(key) {
    return (event) => {
      setForm((prev) => ({ ...prev, [key]: event.target.value }))
      setError('')
    }
  }

  async function onSubmit(event) {
    event.preventDefault()
    if (submitting) return
    if (
      !form.companyName.trim() ||
      !form.contactName.trim() ||
      !form.businessEmail.trim() ||
      !form.street.trim() ||
      !form.houseNumber.trim() ||
      !form.city.trim() ||
      !isValidGermanPostalCode(form.postalCode)
    ) {
      setError('Bitte Pflichtfelder und deutsche PLZ (5 Ziffern) prüfen.')
      return
    }
    setSubmitting(true)
    const result = await CommercialOrderService.create(
      {
        productId: product.id,
        slug: product.slug,
        liters: config.liters,
        packagingId: config.packagingId,
        companyName: form.companyName.trim(),
        contactName: form.contactName.trim(),
        businessEmail: form.businessEmail.trim(),
        phone: form.phone.trim(),
        vatId: form.vatId.trim(),
        deliveryAddress: {
          street: form.street.trim(),
          houseNumber: form.houseNumber.trim(),
          postalCode: form.postalCode.trim(),
          city: form.city.trim(),
          country: 'DE',
        },
        preferredDeliveryDate: form.preferredDeliveryDate || null,
        notes: form.notes.trim(),
      },
      { idempotencyKey: idempotencyRef.current },
    )
    setSubmitting(false)
    if (!result.ok) {
      setError(result.reason || 'error')
      return
    }
    AuthService.consumePendingIntent()
    navigate(`/unternehmen/bestaetigung/${result.order.id}`, { replace: true, state: { order: result.order } })
  }

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <Link
          to={`/unternehmen/grosshandel?slug=${product.slug}&liters=${config.liters}&packaging=${config.packagingId}`}
          className="ak-b2b-nav__switch"
        >
          ← {t.b2bConfigEyebrow}
        </Link>
        <h1 className="ak-b2b__title">{t.b2bCheckoutTitle}</h1>
        <p className="ak-b2b__lead">{t.b2bCheckoutLead}</p>
        <p className="ak-b2b-note">{t.b2bLoginHint}</p>

        <form className="ak-b2b-config" onSubmit={onSubmit} noValidate>
          <div>
            <section className="ak-b2b-panel">
              <h2>{t.b2bCompanyInfo}</h2>
              <label className="ak-b2b-field">
                <span>{t.companyName || 'Firma'} *</span>
                <input value={form.companyName} onChange={update('companyName')} />
              </label>
              <label className="ak-b2b-field">
                <span>{t.contactName || 'Kontakt'} *</span>
                <input value={form.contactName} onChange={update('contactName')} />
              </label>
              <label className="ak-b2b-field">
                <span>{t.businessEmail || 'E-Mail'} *</span>
                <input type="email" value={form.businessEmail} onChange={update('businessEmail')} />
              </label>
              <label className="ak-b2b-field">
                <span>{t.businessPhone || 'Telefon'}</span>
                <input value={form.phone} onChange={update('phone')} />
              </label>
              <label className="ak-b2b-field">
                <span>{t.vatId || 'USt-IdNr.'}</span>
                <input value={form.vatId} onChange={update('vatId')} />
              </label>
            </section>

            <section className="ak-b2b-panel" style={{ marginTop: 28 }}>
              <h2>{t.b2bDeliveryReq}</h2>
              <label className="ak-b2b-field">
                <span>Straße *</span>
                <input value={form.street} onChange={update('street')} />
              </label>
              <label className="ak-b2b-field">
                <span>Hausnr. *</span>
                <input value={form.houseNumber} onChange={update('houseNumber')} />
              </label>
              <label className="ak-b2b-field">
                <span>PLZ *</span>
                <input value={form.postalCode} onChange={update('postalCode')} />
              </label>
              <label className="ak-b2b-field">
                <span>Ort *</span>
                <input value={form.city} onChange={update('city')} />
              </label>
              <label className="ak-b2b-field">
                <span>{t.b2bPreferredDate}</span>
                <input type="date" value={form.preferredDeliveryDate} onChange={update('preferredDeliveryDate')} />
              </label>
              <label className="ak-b2b-field">
                <span>{t.b2bNotes}</span>
                <textarea value={form.notes} onChange={update('notes')} />
              </label>
            </section>
          </div>

          <aside className="ak-b2b-summary">
            <h2>{t.b2bOrderReview}</h2>
            <dl>
              <div>
                <dt>{t.b2bFieldVariety}</dt>
                <dd>{t[product.nameKey]}</dd>
              </div>
              <div>
                <dt>{t.b2bFieldQuantity}</dt>
                <dd>{config.liters} L</dd>
              </div>
              <div>
                <dt>{t.b2bFieldPackaging}</dt>
                <dd>{t[packaging?.labelKey]}</dd>
              </div>
              <div>
                <dt>{t.b2bSummaryUnit}</dt>
                <dd>{quote.unitLabel}</dd>
              </div>
              <div>
                <dt>{t.b2bSummaryTotal}</dt>
                <dd>{quote.totalLabel}</dd>
              </div>
            </dl>
            <p className="ak-b2b-note">{t.b2bSummaryEstimateNote}</p>
            <div className="ak-b2b-panel" style={{ marginTop: 18 }}>
              <h2>{t.b2bPaymentSummary}</h2>
              <p className="ak-b2b-note">{t.b2bPaymentTermsDemo}</p>
            </div>
            {error ? <p className="ak-b2b-error">{error}</p> : null}
            <button type="submit" className="ak-b2b__btn ak-b2b__btn--primary" style={{ width: '100%', marginTop: 16 }} disabled={submitting}>
              {submitting ? t.b2bSubmitting : t.b2bSubmitOrder}
            </button>
          </aside>
        </form>
      </div>
    </main>
  )
}

export default BusinessCheckoutPage
