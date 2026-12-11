import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import packagingPhoto from '@ak-home/business-packaging.png'
import seedsPhoto from '@ak-account/b2b-black-seeds.png'
import journeyPack from '@ak-home/journey-packaging.png'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AuthService,
  CommercialLeadService,
  CommercialOrderService,
  PACKAGING_OPTIONS,
  QUANTITY_PRESETS_L,
  QUANTITY_RULES,
} from '../../services'
import './B2BTheme.css'

const APPS = [
  { id: 'Lebensmittel', key: 'b2bIndustryFood' },
  { id: 'Kosmetik', key: 'b2bIndustryCosmetics' },
  { id: 'Haarpflege', key: 'b2bIndustryHair' },
  { id: 'Körperpflege', key: 'b2bIndustryPersonal' },
  { id: 'Handel / Distribution', key: 'b2bWhAppRetail' },
  { id: 'Sonstiges', key: 'b2bIndustryOther' },
]

const OILS = [
  {
    slug: 'gefiltert',
    photo: packagingPhoto,
    accent: journeyPack,
    nameKey: 'b2bProductFilteredName',
    shortKey: 'b2bProductFilteredShort',
    badgeKey: 'b2bVarietyFiltered',
  },
  {
    slug: 'ungefiltert',
    photo: seedsPhoto,
    accent: packagingPhoto,
    nameKey: 'b2bProductUnfilteredName',
    shortKey: 'b2bProductUnfilteredShort',
    badgeKey: 'b2bVarietyUnfiltered',
  },
]

const SERVICES = [
  {
    id: 'order',
    titleKey: 'b2bWhSvcOrder',
    textKey: 'b2bWhSvcOrderText',
    steps: ['quantity', 'packaging', 'delivery', 'review'],
  },
  {
    id: 'rfq',
    titleKey: 'b2bWhSvcRfq',
    textKey: 'b2bWhSvcRfqText',
    steps: ['quantity', 'packaging', 'delivery', 'review'],
  },
  {
    id: 'sample',
    titleKey: 'b2bWhSvcSample',
    textKey: 'b2bWhSvcSampleText',
    steps: ['details', 'review'],
  },
]

function splitStreet(address = '') {
  const trimmed = String(address).trim()
  const match = trimmed.match(/^(.*\D)\s+(\d+\s*[a-zA-ZÄÖÜäöüß/-]*)$/)
  if (match) return { street: match[1].trim(), houseNumber: match[2].trim() }
  return { street: trimmed || '—', houseNumber: '1' }
}

function packLabel(pack, t) {
  return t[pack.labelKey] || pack.id
}

function WholesalePage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  const intentParam = params.get('intent')
  const slugParam = params.get('slug')
  const litersParam = Number(params.get('liters'))
  const packParam = params.get('packaging')

  const initialService =
    intentParam === 'sample' || intentParam === 'rfq' || intentParam === 'order' ? intentParam : null
  const initialSlug = slugParam === 'ungefiltert' || slugParam === 'gefiltert' ? slugParam : null
  const initialLiters = Number.isFinite(litersParam) && litersParam > 0 ? litersParam : 100

  const [serviceId, setServiceId] = useState(initialService)
  const [slug, setSlug] = useState(initialSlug)
  const [open, setOpen] = useState(Boolean(initialService && initialSlug))
  const [stepIndex, setStepIndex] = useState(0)

  const [liters, setLiters] = useState(initialLiters)
  const [custom, setCustom] = useState(String(initialLiters))
  const [packagingId, setPackagingId] = useState(packParam || 'container-20l')
  const [application, setApplication] = useState('Lebensmittel')
  const [preferredDate, setPreferredDate] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const service = SERVICES.find((item) => item.id === serviceId) || null
  const oil = OILS.find((item) => item.slug === slug) || null
  const steps = service?.steps || []
  const step = steps[stepIndex] || null
  const user = AuthService.getCurrentUser()
  const loggedIn = AuthService.isB2BLoggedIn()

  const quote = useMemo(
    () => CommercialOrderService.quote({ liters, packagingId }),
    [liters, packagingId],
  )

  function requireBusiness(nextPath) {
    if (AuthService.isB2BLoggedIn()) return true
    AuthService.setAccountType('b2b')
    AuthService.setPendingIntent({ next: nextPath })
    navigate('/anmelden', { state: { next: nextPath, accountHint: 'b2b' } })
    return false
  }

  function selectService(id) {
    setServiceId(id)
    setError('')
    if (slug) {
      setOpen(true)
      setStepIndex(0)
    }
  }

  function selectProduct(nextSlug) {
    if (!serviceId) {
      setError(t.b2bWhPickServiceFirst)
      return
    }
    setSlug(nextSlug)
    setOpen(true)
    setStepIndex(0)
    setError('')
  }

  function closeFlow() {
    setOpen(false)
    setStepIndex(0)
    setError('')
  }

  function resetAll() {
    setServiceId(null)
    setSlug(null)
    setOpen(false)
    setStepIndex(0)
    setError('')
  }

  function goNext() {
    setError('')
    if (step === 'quantity') {
      if (!quote.quantityOk) {
        setError(t.b2bErrQuantity)
        return
      }
    }
    if (step === 'packaging') {
      if (!quote.packagingOk) {
        setError(t.b2bErrPackaging)
        return
      }
    }
    if (stepIndex < steps.length - 1) setStepIndex((value) => value + 1)
  }

  function goBack() {
    setError('')
    if (stepIndex === 0) {
      closeFlow()
      return
    }
    setStepIndex((value) => value - 1)
  }

  async function submit() {
    setError('')
    const returnPath = `/unternehmen/grosshandel?intent=${serviceId}${slug ? `&slug=${slug}` : ''}`
    if (!requireBusiness(returnPath)) return
    const profile = AuthService.getCurrentUser()
    if (!profile?.companyName || !profile?.contactName || !profile?.email) {
      setError(t.b2bWhProfileIncomplete)
      return
    }

    setBusy(true)
    try {
      if (serviceId === 'sample') {
        const result = await CommercialLeadService.createSample({
          variety: slug,
          volumeMl: 250,
          application,
          notes,
          companyName: profile.companyName,
          contactName: profile.contactName,
          email: profile.email,
          phone: profile.phone || '',
          address: {
            street: profile.address || '',
            postalCode: profile.postalCode || '',
            city: profile.city || '',
            country: profile.country || 'DE',
          },
        })
        if (!result.ok) {
          setError(t.b2bWhSubmitFail)
          return
        }
        navigate('/unternehmen/konto?tab=samples')
        return
      }

      if (serviceId === 'rfq') {
        if (!quote.ok) {
          setError(t.b2bErrQuantity)
          return
        }
        const result = await CommercialLeadService.createQuotation({
          variety: slug,
          liters,
          packagingId,
          application,
          preferredDeliveryDate: preferredDate || null,
          notes,
          companyName: profile.companyName,
          contactName: profile.contactName,
          email: profile.email,
          phone: profile.phone || '',
          estimatedTotalLabel: quote.totalLabel,
        })
        if (!result.ok) {
          setError(t.b2bWhSubmitFail)
          return
        }
        navigate('/unternehmen/konto?tab=rfqs')
        return
      }

      if (!quote.ok) {
        setError(t.b2bErrQuantity)
        return
      }
      if (!profile.postalCode || !profile.city || !profile.address) {
        setError(t.b2bWhProfileIncomplete)
        return
      }
      const { street, houseNumber } = splitStreet(profile.address)
      const result = await CommercialOrderService.create({
        productId: `${slug}-bulk`,
        slug,
        liters,
        packagingId,
        companyName: profile.companyName,
        contactName: profile.contactName,
        businessEmail: profile.email,
        phone: profile.phone || '',
        vatId: profile.vatId || '',
        deliveryAddress: {
          street,
          houseNumber,
          postalCode: profile.postalCode,
          city: profile.city,
          country: profile.country || 'DE',
        },
        preferredDeliveryDate: preferredDate || null,
        notes: [application && `Anwendung: ${application}`, notes].filter(Boolean).join('\n'),
      })
      if (!result.ok) {
        setError(t.b2bWhSubmitFail)
        return
      }
      navigate(`/unternehmen/bestaetigung/${result.order.id}`, {
        replace: true,
        state: { order: result.order },
      })
    } finally {
      setBusy(false)
    }
  }

  const stepLabels = {
    quantity: t.b2bWhStepQty,
    packaging: t.b2bWhStepPack,
    delivery: t.b2bWhStepDelivery,
    details: t.b2bWhStepDetails,
    review: t.b2bWhStepReview,
  }

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell ak-b2b-whx">
        {!open ? (
          <>
            <header className="ak-b2b-whx__intro">
              <p className="ak-b2b__eyebrow">{t.b2bShopEyebrow}</p>
              <h1 className="ak-b2b__title">{t.b2bWhTitle}</h1>
              <p className="ak-b2b__lead">{t.b2bWhLead}</p>
            </header>

            <section className="ak-b2b-whx__services" aria-label={t.b2bWhServicesLabel}>
              {SERVICES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ak-b2b-whx__svc${serviceId === item.id ? ' is-active' : ''}`}
                  onClick={() => selectService(item.id)}
                >
                  <span className="ak-b2b-whx__svc-kicker">{t.b2bWhChoose}</span>
                  <strong>{t[item.titleKey]}</strong>
                  <span>{t[item.textKey]}</span>
                </button>
              ))}
            </section>

            <section className="ak-b2b-whx__oils" aria-label={t.b2bFieldVariety}>
              <div className="ak-b2b-whx__oils-head">
                <h2>{t.b2bWhOilsTitle}</h2>
                <p>{serviceId ? t.b2bWhOilsHintActive : t.b2bWhOilsHintIdle}</p>
              </div>
              <div className="ak-b2b-whx__oil-grid">
                {OILS.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    className={`ak-b2b-whx__oil${slug === item.slug ? ' is-active' : ''}`}
                    onClick={() => selectProduct(item.slug)}
                  >
                    <div className="ak-b2b-whx__oil-media">
                      <img src={item.photo} alt="" className="ak-b2b-whx__oil-main" />
                      <img src={item.accent} alt="" className="ak-b2b-whx__oil-accent" />
                    </div>
                    <div className="ak-b2b-whx__oil-copy">
                      <span className="ak-b2b-whx__badge">{t[item.badgeKey]}</span>
                      <strong>{t[item.nameKey]}</strong>
                      <span>{t[item.shortKey]}</span>
                      <span className="ak-b2b-whx__oil-cta">
                        {serviceId ? t.b2bWhContinueConfig : t.b2bWhPickServiceFirst}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {error ? <p className="ak-b2b-error">{error}</p> : null}

            <p className="ak-b2b-note" style={{ marginTop: 28 }}>
              {t.b2bShopSupplyNote}
            </p>
          </>
        ) : (
          <div className="ak-b2b-whx__flow">
            <div className="ak-b2b-whx__flow-main">
              <button type="button" className="ak-b2b-whx__back" onClick={goBack}>
                ← {stepIndex === 0 ? t.b2bWhBackProducts : t.b2bWhBackStep}
              </button>

              <p className="ak-b2b__eyebrow">
                {service ? t[service.titleKey] : t.b2bShopEyebrow}
                {oil ? ` · ${t[oil.nameKey]}` : ''}
              </p>
              <h1 className="ak-b2b-whx__flow-title">{stepLabels[step]}</h1>

              <ol className="ak-b2b-whx__steps" aria-label={t.b2bWhStepsLabel}>
                {steps.map((id, index) => (
                  <li key={id} className={index === stepIndex ? 'is-current' : index < stepIndex ? 'is-done' : ''}>
                    <span>{index + 1}</span>
                    {stepLabels[id]}
                  </li>
                ))}
              </ol>

              {step === 'quantity' ? (
                <div className="ak-b2b-whx__panel">
                  <p className="ak-b2b-note">{t.b2bWhQtyHint}</p>
                  <div className="ak-b2b-chips">
                    {QUANTITY_PRESETS_L.map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={liters === value ? 'is-active' : ''}
                        onClick={() => {
                          setLiters(value)
                          setCustom(String(value))
                        }}
                      >
                        {value} L
                      </button>
                    ))}
                  </div>
                  <label className="ak-b2b-field">
                    <span>{t.b2bFieldCustomQty}</span>
                    <input
                      type="number"
                      min={QUANTITY_RULES.minLiters}
                      max={QUANTITY_RULES.maxLiters}
                      value={custom}
                      onChange={(event) => {
                        setCustom(event.target.value)
                        const next = Number(event.target.value)
                        if (Number.isFinite(next)) setLiters(next)
                      }}
                    />
                  </label>
                </div>
              ) : null}

              {step === 'packaging' ? (
                <div className="ak-b2b-whx__panel">
                  <p className="ak-b2b-note">{t.b2bPackDemoNote}</p>
                  <div className="ak-b2b-whx__pack-list">
                    {PACKAGING_OPTIONS.map((pack) => (
                      <button
                        key={pack.id}
                        type="button"
                        className={`ak-b2b-whx__pack${packagingId === pack.id ? ' is-active' : ''}`}
                        onClick={() => setPackagingId(pack.id)}
                      >
                        <strong>{packLabel(pack, t)}</strong>
                        <span>
                          {pack.litersPerUnit
                            ? `${pack.litersPerUnit} L / ${t.b2bWhUnit}`
                            : t[pack.noteKey]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {step === 'delivery' || step === 'details' ? (
                <div className="ak-b2b-whx__panel">
                  {step === 'details' ? (
                    <p className="ak-b2b-note">{t.b2bWhSampleHint}</p>
                  ) : null}
                  <label className="ak-b2b-field">
                    <span>{t.b2bWhApplication}</span>
                    <select value={application} onChange={(event) => setApplication(event.target.value)}>
                      {APPS.map((item) => (
                        <option key={item.id} value={item.id}>
                          {t[item.key] || item.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  {step === 'delivery' ? (
                    <label className="ak-b2b-field">
                      <span>{t.b2bPreferredDate}</span>
                      <input
                        type="date"
                        value={preferredDate}
                        onChange={(event) => setPreferredDate(event.target.value)}
                      />
                    </label>
                  ) : null}
                  <label className="ak-b2b-field">
                    <span>{t.b2bNotes}</span>
                    <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
                  </label>
                  {loggedIn && user ? (
                    <div className="ak-b2b-whx__company">
                      <h3>{t.b2bCompanyInfo}</h3>
                      <p>
                        {user.companyName}
                        <br />
                        {user.contactName} · {user.email}
                        <br />
                        {[user.address, user.postalCode, user.city].filter(Boolean).join(', ') || t.b2bWhNoAddress}
                      </p>
                      <Link to="/unternehmen/konto?tab=profile">{t.b2bWhEditProfile}</Link>
                    </div>
                  ) : (
                    <p className="ak-b2b-note">{t.b2bLoginHint}</p>
                  )}
                </div>
              ) : null}

              {step === 'review' ? (
                <div className="ak-b2b-whx__panel">
                  <dl className="ak-b2b-whx__review">
                    <div>
                      <dt>{t.b2bWhSvcLabel}</dt>
                      <dd>{service ? t[service.titleKey] : '—'}</dd>
                    </div>
                    <div>
                      <dt>{t.b2bFieldVariety}</dt>
                      <dd>{oil ? t[oil.nameKey] : '—'}</dd>
                    </div>
                    {serviceId === 'sample' ? (
                      <div>
                        <dt>{t.b2bWhSampleVolume}</dt>
                        <dd>250 ml</dd>
                      </div>
                    ) : (
                      <>
                        <div>
                          <dt>{t.b2bFieldQuantity}</dt>
                          <dd>{liters} L</dd>
                        </div>
                        <div>
                          <dt>{t.b2bFieldPackaging}</dt>
                          <dd>
                            {packLabel(
                              PACKAGING_OPTIONS.find((item) => item.id === packagingId) || PACKAGING_OPTIONS[0],
                              t,
                            )}
                          </dd>
                        </div>
                      </>
                    )}
                    <div>
                      <dt>{t.b2bWhApplication}</dt>
                      <dd>{application}</dd>
                    </div>
                    {preferredDate ? (
                      <div>
                        <dt>{t.b2bPreferredDate}</dt>
                        <dd>{preferredDate}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{t.b2bCompanyInfo}</dt>
                      <dd>
                        {user?.companyName || '—'}
                        <br />
                        {user?.contactName} · {user?.email}
                      </dd>
                    </div>
                  </dl>
                  <p className="ak-b2b-note">{t.b2bWhReviewNote}</p>
                </div>
              ) : null}

              {error ? <p className="ak-b2b-error">{error}</p> : null}

              <div className="ak-b2b-whx__nav">
                <button type="button" className="ak-b2b__btn ak-b2b__btn--ghost" onClick={goBack}>
                  {stepIndex === 0 ? t.b2bWhBackProducts : t.b2bWhBackStep}
                </button>
                {step !== 'review' ? (
                  <button type="button" className="ak-b2b__btn ak-b2b__btn--primary" onClick={goNext}>
                    {t.b2bWhNext}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ak-b2b__btn ak-b2b__btn--primary"
                    disabled={busy}
                    onClick={submit}
                  >
                    {busy ? t.b2bSubmitting : t.b2bWhSubmitReview}
                  </button>
                )}
              </div>
            </div>

            <aside className="ak-b2b-whx__summary" aria-live="polite">
              <div className="ak-b2b-whx__summary-media">
                {oil ? <img src={oil.photo} alt="" /> : null}
              </div>
              <h2>{t.b2bSummaryTitle}</h2>
              <p className="ak-b2b-whx__summary-oil">{oil ? t[oil.nameKey] : '—'}</p>
              <dl>
                <div>
                  <dt>{t.b2bWhSvcLabel}</dt>
                  <dd>{service ? t[service.titleKey] : '—'}</dd>
                </div>
                {serviceId === 'sample' ? (
                  <div>
                    <dt>{t.b2bWhSampleVolume}</dt>
                    <dd>250 ml</dd>
                  </div>
                ) : (
                  <>
                    <div>
                      <dt>{t.b2bFieldQuantity}</dt>
                      <dd>{liters} L</dd>
                    </div>
                    <div>
                      <dt>{t.b2bSummaryUnit}</dt>
                      <dd>{quote.unitLabel || '—'}</dd>
                    </div>
                    <div>
                      <dt>{t.b2bSummaryMerch}</dt>
                      <dd>{quote.merchandiseLabel || '—'}</dd>
                    </div>
                    <div>
                      <dt>{t.b2bSummaryShip}</dt>
                      <dd>{quote.shippingLabel || '—'}</dd>
                    </div>
                    <div className="ak-b2b-whx__total">
                      <dt>{t.b2bSummaryTotal}</dt>
                      <dd>{quote.totalLabel || '—'}</dd>
                    </div>
                  </>
                )}
              </dl>
              <p className="ak-b2b-note">{t.b2bSummaryEstimateNote}</p>
              <button type="button" className="ak-b2b-linkish" onClick={resetAll}>
                {t.b2bWhChangeService}
              </button>
            </aside>
          </div>
        )}
      </div>
    </main>
  )
}

export default WholesalePage
