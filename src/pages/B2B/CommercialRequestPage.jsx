import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Building2, Boxes, CalendarDays, Check, ChevronRight, ClipboardList, Copy, FileText, Handshake, Info, MapPin, Package, Pencil, Plus, SquareArrowOutUpRight, Tag, Trash2, Truck, UserRound } from 'lucide-react'
import { AddressService, AuthService, CommercialOrderService, ORDERING_METHOD } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  clearRequestDraft,
  clearSubmittedRequest,
  readRequestState,
  readSubmittedRequest,
  writeRequestState,
  writeSubmittedRequest,
} from './requestDraft'
import './CommercialRequest.css'
import emptyRequestImage from '../../assets/business/empty-commercial-request.png'

const images = {
  'qizha-paste': '/images/collection-redesign/qizha.webp',
  'black-seed-oil': '/images/collection-redesign/black-seed-oil.webp',
  'gift-set': '/images/collection-redesign/qizha-gift-set.webp',
}

function withPacking(line) {
  const method = line.orderingMethod === ORDERING_METHOD.CARTONS ? ORDERING_METHOD.CARTONS : ORDERING_METHOD.UNITS
  const quantity = line.requestedQuantity ?? (method === ORDERING_METHOD.CARTONS ? line.fullCartons || line.cartons : line.units)
  return { ...line, ...CommercialOrderService.describeQuantity(line.productId, line.sizeId, method, quantity) }
}

function splitStreet(value) {
  const text = String(value || '').trim()
  const match = text.match(/^(.*\S)\s+(\d+\s*\w*)$/)
  if (!match) return { street: text, houseNumber: '' }
  return { street: match[1], houseNumber: match[2] }
}

function westernDigits(value) {
  return String(value || '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776))
}

function normalizeAddress(source) {
  return {
    street: String(source?.street || '').trim(),
    houseNumber: String(source?.houseNumber || '').trim(),
    postalCode: westernDigits(source?.postalCode).replace(/\D/g, ''),
    city: String(source?.city || '').trim(),
    country: 'DE',
  }
}

function makeRequestToken() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function accountAddress(user) {
  const rawStreet = user?.address || user?.billingStreet || ''
  const split = splitStreet(rawStreet)
  return normalizeAddress({
    street: split.street,
    houseNumber: split.houseNumber,
    postalCode: user?.postalCode || user?.billingPostalCode,
    city: user?.city || user?.billingCity,
    country: 'DE',
  })
}

function CommercialRequestPage() {
  const { t, isRtl } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState(() => AuthService.getCurrentUser())
  const products = useMemo(() => CommercialOrderService.getProducts(), [])
  const saved = readRequestState()
  const [requestToken, setRequestToken] = useState(() => saved.requestToken || makeRequestToken())
  const reorder = location.state?.reorder
  const [step, setStep] = useState(saved.step || 1)
  const [lines, setLines] = useState(() => (reorder?.items || saved.items || []).map(withPacking))
  const [addressMode, setAddressMode] = useState(saved.addressMode || 'account')
  const [addressId, setAddressId] = useState(saved.addressId || 'account')
  const [address, setAddress] = useState(() => {
    if (reorder?.deliveryAddress) return { ...accountAddress(user), ...reorder.deliveryAddress, country: 'DE' }
    if ((saved.addressMode || 'account') === 'account') return accountAddress(user)
    if (saved.address?.street || saved.address?.city) return normalizeAddress(saved.address)
    return accountAddress(user)
  })
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState(saved.preferredDeliveryDate || '')
  const [notes, setNotes] = useState(reorder?.notes || saved.notes || '')
  const [packagingNotes, setPackagingNotes] = useState(saved.packagingNotes || reorder?.packagingNotes || '')
  const [addresses, setAddresses] = useState([])
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(() => readSubmittedRequest())

  useEffect(() => {
    let active = true
    async function hydrateFromAccount() {
      await AuthService.waitForAuthReady?.()
      const nextUser = (await AuthService.refreshProfile?.()) || AuthService.getCurrentUser()
      if (!active || !nextUser) return
      setUser(nextUser)
      const fromAccount = accountAddress(nextUser)
      const hasAccountAddress = Boolean(fromAccount.street && fromAccount.city && fromAccount.postalCode)
      if (!hasAccountAddress) return
      // Prefer account profile over empty draft / stale sessionStorage.
      if (addressMode === 'account' || !(address.street && address.city && address.postalCode)) {
        setAddressMode('account')
        setAddressId('account')
        setAddress(fromAccount)
      }
    }
    hydrateFromAccount()
    const onAuth = () => {
      const nextUser = AuthService.getCurrentUser()
      setUser(nextUser)
      if (addressMode === 'account') setAddress(accountAddress(nextUser))
    }
    window.addEventListener('abu-kharma-auth-change', onAuth)
    return () => {
      active = false
      window.removeEventListener('abu-kharma-auth-change', onAuth)
    }
  }, [])

  useEffect(() => {
    if (addressMode !== 'account') return
    setAddress(accountAddress(AuthService.getCurrentUser()))
  }, [addressMode])

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    let active = true
    AddressService.list().then((list) => {
      if (active) setAddresses(list)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (submitted) return
    writeRequestState({
      items: lines,
      step,
      addressMode,
      addressId,
      address,
      preferredDeliveryDate,
      notes,
      packagingNotes,
      requestToken,
    })
  }, [lines, step, addressMode, addressId, address, preferredDeliveryDate, notes, packagingNotes, requestToken, submitted])

  const totals = lines.reduce(
    (sum, line) => ({
      units: sum.units + (Number(line.units) || 0),
      cartons: sum.cartons + (Number(line.handlingCartons) || 0),
    }),
    { units: 0, cartons: 0 },
  )

  function productOf(line) {
    return products.find((item) => item.id === line.productId)
  }

  function sizeLabel(line) {
    const size = productOf(line)?.rule?.sizes?.find((item) => item.id === line.sizeId)
    if (line.sizeId === 'set') return t.b2bSizeSet
    return size?.label || line.sizeLabel || line.sizeId
  }

  function packLine(line) {
    return t.b2bPackLine
      .replace('{capacity}', line.cartonCapacity || '—')
      .replace('{full}', line.fullCartons ?? '—')
      .replace('{rest}', line.remainingUnits ?? '—')
  }

  function updateLine(productId, sizeId, patch) {
    setLines((current) => current.map((line) => {
      if (line.productId !== productId || line.sizeId !== sizeId) return line
      return withPacking({ ...line, ...patch })
    }))
  }

  function validateProducts() {
    if (!lines.length) return t.b2bErrProducts
    const invalid = lines.find((line) => {
      const product = productOf(line)
      return !product || line.cartonCapacity < 1 || line.units < product.rule.minUnits
    })
    if (invalid?.cartonCapacity < 1) return t.b2bErrCarton
    if (invalid) return t.b2bErrMoq
    return ''
  }

  function validateDelivery() {
    if (!AuthService.isB2BLoggedIn()) return 'login'
    const delivery = addressMode === 'account' ? accountAddress(AuthService.getCurrentUser()) : normalizeAddress(address)
    if (!delivery.street || !delivery.city || !/^\d{5}$/.test(delivery.postalCode) || delivery.country !== 'DE') {
      return t.b2bErrAddress
    }
    return ''
  }

  function goNext() {
    if (step === 1) {
      const message = validateProducts()
      if (message) {
        setError(message)
        return
      }
      if (!AuthService.isB2BLoggedIn()) {
        writeRequestState({
          items: lines,
          step: 2,
          addressMode,
          addressId,
          address,
          preferredDeliveryDate,
          notes,
          packagingNotes,
          requestToken,
        })
        navigate('/konto-auswaehlen', { state: { accountHint: 'b2b', next: '/unternehmen/anfrage' } })
        return
      }
      setError('')
      setStep(2)
      return
    }
    if (step === 2) {
      const message = validateDelivery()
      if (message === 'login') {
        navigate('/konto-auswaehlen', { state: { accountHint: 'b2b', next: '/unternehmen/anfrage' } })
        return
      }
      if (message) {
        setError(message)
        return
      }
      setError('')
      setStep(3)
    }
  }

  function chooseAddress(mode, id, nextAddress) {
    setAddressMode(mode)
    setAddressId(id)
    if (nextAddress) setAddress({ ...nextAddress, country: 'DE' })
  }

  async function submit() {
    if (submitting || submitted) return
    const productError = validateProducts()
    const deliveryError = validateDelivery()
    if (productError || deliveryError) {
      setError(productError || (deliveryError === 'login' ? t.b2bErrSubmit : deliveryError))
      setStep(productError ? 1 : 2)
      return
    }
    const liveUser = AuthService.getCurrentUser() || user
    const delivery = addressMode === 'account' ? accountAddress(liveUser) : normalizeAddress(address)
    setAddress(delivery)
    setSubmitting(true)
    const key = `req-${liveUser.email}-${requestToken}`
    let result
    try {
      result = await CommercialOrderService.create(
        {
          items: lines,
          deliveryAddress: delivery,
          preferredDeliveryDate,
          notes,
          packagingNotes,
          companyName: liveUser.companyName,
          contactName: liveUser.contactName,
          businessEmail: liveUser.email,
          phone: liveUser.phone,
          vatId: liveUser.vatId,
        },
        { idempotencyKey: key },
      )
    } catch (err) {
      console.warn('[CommercialRequestPage] submit failed', err)
      setSubmitting(false)
      setError(t.b2bErrSubmit)
      return
    }
    setSubmitting(false)
    if (!result?.ok) {
      setError(result?.reason === 'moq' ? t.b2bErrMoq : t.b2bErrSubmit)
      return
    }
    clearRequestDraft()
    writeSubmittedRequest(result.order)
    setSubmitted({ id: result.order.id, reference: result.order.reference })
    setError('')
  }

  function startAgain() {
    clearSubmittedRequest()
    clearRequestDraft()
    setSubmitted(null)
    setLines([])
    setStep(1)
    setRequestToken(makeRequestToken())
    setError('')
  }

  const steps = [
    { id: 1, label: t.b2bWizardProducts },
    { id: 2, label: t.b2bWizardDelivery },
    { id: 3, label: t.b2bWizardReview },
  ]

  if (submitted?.reference) {
    return (
      <main className="ak-wizard ak-wizard--sent" dir={isRtl ? 'rtl' : 'ltr'}>
        <section className="ak-sent">
          <span className="ak-sent__mark" aria-hidden="true">
            <Check size={28} strokeWidth={2.2} />
          </span>
          <h1>{t.b2bRequestSent}</h1>
          <p>{t.b2bRequestSentLead}</p>
          <div className="ak-sent__ref">
            <span>{t.b2bReferenceLabel}</span>
            <strong>{submitted.reference}</strong>
            <button
              type="button"
              aria-label={t.b2bCopyReference}
              onClick={() => navigator.clipboard?.writeText(submitted.reference)}
            >
              <Copy size={15} strokeWidth={1.8} />
            </button>
          </div>
          <div className="ak-sent__actions">
            <Link className="ak-wizard__btn" to={`/unternehmen/auftraege/${submitted.id}`}>
              <SquareArrowOutUpRight size={15} strokeWidth={1.8} />
              {t.b2bOpenOrder}
            </Link>
            <button type="button" className="ak-wizard__btn ak-wizard__btn--ghost" onClick={startAgain}>
              <Plus size={15} strokeWidth={1.8} />
              {t.b2bNewRequest}
            </button>
          </div>
          <div className="ak-sent__next">
            <h2>{t.b2bWhatNext}</h2>
            <ol>
              <li>
                <span><FileText size={16} strokeWidth={1.7} /></span>
                <div>
                  <strong>{t.b2bNextReview}</strong>
                  <p>{t.b2bNextReviewText}</p>
                </div>
              </li>
              <li className="ak-sent__arrow" aria-hidden="true"><ChevronRight size={16} /></li>
              <li>
                <span><Tag size={16} strokeWidth={1.7} /></span>
                <div>
                  <strong>{t.b2bNextOffer}</strong>
                  <p>{t.b2bNextOfferText}</p>
                </div>
              </li>
              <li className="ak-sent__arrow" aria-hidden="true"><ChevronRight size={16} /></li>
              <li>
                <span><Handshake size={16} strokeWidth={1.7} /></span>
                <div>
                  <strong>{t.b2bNextAgreement}</strong>
                  <p>{t.b2bNextAgreementText}</p>
                </div>
              </li>
            </ol>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className={`ak-wizard${step === 3 ? ' ak-wizard--review' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      <header className="ak-wizard__head">
        <div className="ak-wizard__heading">
          <h1>{t.b2bReqTitle}</h1>
          <p>{t.b2bRequestBuilderLead}</p>
        </div>
        <Link className="ak-wizard__offers" to="/unternehmen/angebote"><Tag size={17} />{t.b2bGroupOffers}<ChevronRight size={17} /></Link>
      </header>

      <ol className="ak-wizard__steps" aria-label={t.b2bReqTitle}>
        {steps.map((item, index) => {
          const state = item.id < step ? 'done' : item.id === step ? 'current' : 'todo'
          return (
            <li key={item.id} className={`is-${state}`}>
              {index > 0 ? <span className="ak-wizard__line" aria-hidden="true" /> : null}
              <button
                type="button"
                disabled={item.id > step}
                aria-current={item.id === step ? 'step' : undefined}
                onClick={() => {
                  if (item.id < step) {
                    setError('')
                    setStep(item.id)
                  }
                }}
              >
                <span className="ak-wizard__num">{item.id}</span>
                <span>{item.label}</span>
              </button>
            </li>
          )
        })}
      </ol>

      <div className="ak-wizard__layout">
        <div className="ak-wizard__content">
      {step === 1 ? (
        <section className={`ak-wizard__panel${lines.length ? ' ak-wizard__panel--products' : ' ak-wizard__panel--empty'}`}>
          {lines.length ? (
            <>
              <div className="ak-wizard__cols" aria-hidden="true">
                <span>{t.b2bColProduct}</span>
                <span>{t.b2bOrderMethod}</span>
                <span>{t.b2bQtyShort}</span>
                <span>{t.b2bLineTotal}</span>
                <span />
              </div>
              <ul className="ak-wizard__lines">
                {lines.map((line) => {
                  const product = productOf(line)
                  return (
                    <li key={`${line.productId}-${line.sizeId}`}>
                      <img src={images[line.productId] || product?.catalog?.photo} alt="" />
                      <div className="ak-wizard__identity">
                        <strong>{t[product?.nameKey] || line.productId}</strong>
                        <span>{sizeLabel(line)}</span>
                      </div>
                      <select
                        value={line.orderingMethod === ORDERING_METHOD.CARTONS ? ORDERING_METHOD.CARTONS : ORDERING_METHOD.UNITS}
                        aria-label={t.b2bOrderMethod}
                        onChange={(event) => {
                          const method = event.target.value
                          updateLine(line.productId, line.sizeId, {
                            orderingMethod: method,
                            requestedQuantity: method === ORDERING_METHOD.CARTONS ? Math.max(1, line.fullCartons || 1) : line.units,
                          })
                        }}
                      >
                        <option value={ORDERING_METHOD.UNITS}>{t.b2bMethodUnits}</option>
                        <option value={ORDERING_METHOD.CARTONS}>{t.b2bMethodCartons}</option>
                      </select>
                      <input
                        type="number"
                        min="1"
                        value={line.requestedQuantity}
                        aria-label={line.orderingMethod === 'cartons' ? t.b2bRequestedCartons : t.b2bRequestedUnits}
                        onChange={(event) => updateLine(line.productId, line.sizeId, { requestedQuantity: event.target.value })}
                      />
                      <strong className="ak-wizard__sum">{line.units}</strong>
                      <button
                        type="button"
                        className="ak-wizard__trash"
                        aria-label={t.b2bCatalogRemove}
                        onClick={() => setLines((current) => current.filter((item) => !(item.productId === line.productId && item.sizeId === line.sizeId)))}
                      >
                        <Trash2 size={16} strokeWidth={1.8} />
                      </button>
                      <p className="ak-wizard__pack">{packLine(line)}</p>
                    </li>
                  )
                })}
              </ul>
              <div className="ak-wizard__foot">
                <Link className="ak-wizard__add" to="/unternehmen/produkte"><Plus size={15} />{t.b2bAddProductsAction}</Link>
              </div>
            </>
          ) : (
            <div className="ak-wizard__empty-state">
              <img src={emptyRequestImage} alt="" />
              <h2>{t.b2bEmptyRequestTitle}</h2>
              <p>{t.b2bEmptyRequestText}</p>
              <Link className="ak-wizard__btn ak-wizard__btn--add" to="/unternehmen/produkte"><Plus size={19} />{t.b2bAddProductsAction}</Link>
              <Link className="ak-wizard__browse" to="/unternehmen/produkte">{t.b2bBrowseProducts}<ChevronRight size={16} /></Link>
            </div>
          )}
        </section>
      ) : null}

      {step === 2 ? (
        <section className="ak-wizard__panel">
          <dl className="ak-wizard__company">
            <div><dt>{t.b2bFieldCompany}</dt><dd>{user?.companyName || '—'}</dd></div>
            <div><dt>{t.b2bFieldContact}</dt><dd>{user?.contactName || '—'}</dd></div>
            <div><dt>E-Mail</dt><dd>{user?.email || '—'}</dd></div>
            <div><dt>{t.b2bFieldPhone}</dt><dd>{user?.phone || '—'}</dd></div>
          </dl>

          <fieldset className="ak-wizard__addresses">
            <legend>{t.b2bDeliveryAddress}</legend>
            <label className={addressId === 'account' ? 'is-active' : undefined}>
              <input
                type="radio"
                name="address"
                checked={addressId === 'account'}
                onChange={() => chooseAddress('account', 'account', accountAddress(user))}
              />
              <span>{t.b2bAccountAddress}</span>
              <small>{[accountAddress(user).street, accountAddress(user).houseNumber].filter(Boolean).join(' ')}, {accountAddress(user).postalCode} {accountAddress(user).city}, DE</small>
            </label>
            {addresses.map((item) => (
              <label key={item.id} className={addressId === item.id ? 'is-active' : undefined}>
                <input
                  type="radio"
                  name="address"
                  checked={addressId === item.id}
                  onChange={() => chooseAddress('saved', item.id, {
                    street: item.street,
                    houseNumber: item.houseNumber,
                    postalCode: item.postalCode,
                    city: item.city,
                    country: 'DE',
                  })}
                />
                <span>{item.street} {item.houseNumber}</span>
                <small>{item.postalCode} {item.city}, DE</small>
              </label>
            ))}
            <label className={addressMode === 'new' ? 'is-active' : undefined}>
              <input
                type="radio"
                name="address"
                checked={addressMode === 'new'}
                onChange={() => chooseAddress('new', 'new', { street: '', houseNumber: '', postalCode: '', city: '', country: 'DE' })}
              />
              <span>{t.b2bNewAddress}</span>
            </label>
          </fieldset>

          {addressMode === 'new' ? (
            <div className="ak-wizard__form ak-wizard__form--address">
              <label className="ak-wizard__street">{t.b2bFieldStreet}<input value={address.street} onChange={(event) => setAddress({ ...address, street: event.target.value, country: 'DE' })} /></label>
              <label>{t.b2bFieldHouse}<input value={address.houseNumber} onChange={(event) => setAddress({ ...address, houseNumber: event.target.value, country: 'DE' })} /></label>
              <label>{t.b2bFieldPostal}<input value={address.postalCode} onChange={(event) => setAddress({ ...address, postalCode: event.target.value, country: 'DE' })} /></label>
              <label>{t.b2bFieldCity}<input value={address.city} onChange={(event) => setAddress({ ...address, city: event.target.value, country: 'DE' })} /></label>
              <label>{t.b2bCountry}<input value="Deutschland / Germany" readOnly /></label>
            </div>
          ) : null}

          <div className="ak-wizard__form ak-wizard__form--prefs">
            <label className="ak-wizard__date">{t.b2bFieldDate}<input type="date" value={preferredDeliveryDate} onChange={(event) => setPreferredDeliveryDate(event.target.value)} /></label>
            <label className="ak-wizard__wide">{t.b2bFieldPackNotes}<textarea rows={2} value={packagingNotes} onChange={(event) => setPackagingNotes(event.target.value)} /></label>
            <label className="ak-wizard__wide">{t.b2bDeliveryInstructions}<textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section className="ak-review">
          <article className="ak-review__card">
            <div className="ak-review__card-head">
              <h2><Package size={18} strokeWidth={1.7} /> {t.b2bWizardProducts}</h2>
              <button type="button" onClick={() => setStep(1)}><Pencil size={14} strokeWidth={1.8} /> {t.b2bEdit}</button>
            </div>
            <ul className="ak-review__lines">
              {lines.map((line) => {
                const product = productOf(line)
                return (
                  <li key={`${line.productId}-${line.sizeId}`}>
                    <img src={images[line.productId] || product?.catalog?.photo} alt="" />
                    <div>
                      <strong>{t[product?.nameKey] || line.productId}</strong>
                      <span>{sizeLabel(line)} · {line.orderingMethod === 'cartons' ? t.b2bMethodCartons : t.b2bMethodUnits} · {line.requestedQuantity}</span>
                      <span>{packLine(line)}</span>
                    </div>
                    <strong className="ak-review__qty">{line.units}</strong>
                  </li>
                )
              })}
            </ul>
            <p className="ak-review__totals"><Package size={16} strokeWidth={1.7} /> {t.b2bTotalUnits} {totals.units} · {t.b2bTotalCartons} {totals.cartons}</p>
          </article>

          <article className="ak-review__card">
            <div className="ak-review__card-head">
              <h2><Truck size={18} strokeWidth={1.7} /> {t.b2bWizardDelivery}</h2>
              <button type="button" onClick={() => setStep(2)}><Pencil size={14} strokeWidth={1.8} /> {t.b2bEdit}</button>
            </div>
            <dl className="ak-review__facts">
              <div>
                <dt><Building2 size={15} strokeWidth={1.7} /> {t.b2bFieldCompany}</dt>
                <dd>{user?.companyName || '—'}</dd>
              </div>
              <div>
                <dt><UserRound size={15} strokeWidth={1.7} /> {t.b2bFieldContact}</dt>
                <dd>{user?.contactName || '—'}</dd>
              </div>
              <div>
                <dt><MapPin size={15} strokeWidth={1.7} /> {t.b2bDeliveryAddress}</dt>
                <dd>{address.street} {address.houseNumber}, {address.postalCode} {address.city}, DE</dd>
              </div>
              <div>
                <dt><CalendarDays size={15} strokeWidth={1.7} /> {t.b2bFieldDate}</dt>
                <dd>{preferredDeliveryDate || '—'}</dd>
              </div>
              <div>
                <dt><Package size={15} strokeWidth={1.7} /> {t.b2bFieldPackNotes}</dt>
                <dd>{packagingNotes || '—'}</dd>
              </div>
              <div>
                <dt><ClipboardList size={15} strokeWidth={1.7} /> {t.b2bDeliveryInstructions}</dt>
                <dd>{notes || '—'}</dd>
              </div>
            </dl>
          </article>

          <p className="ak-review__note"><span aria-hidden="true">i</span>{t.b2bOfferAfterReview}</p>
        </section>
      ) : null}

      {error ? <p className="ak-wizard__error">{error}</p> : null}

      <div className="ak-wizard__nav">
        {step > 1 ? (
          <button type="button" className="ak-wizard__btn ak-wizard__btn--ghost" onClick={() => { setError(''); setStep(step - 1) }}>{t.b2bBack}</button>
        ) : <span />}
        {step < 3 && (step !== 1 || lines.length > 0) ? (
          <button type="button" className="ak-wizard__btn" onClick={goNext}>{t.b2bNext}</button>
        ) : step === 3 ? (
          <button type="button" className="ak-wizard__btn ak-wizard__btn--send" disabled={submitting} onClick={submit}>
            {submitting ? t.b2bSubmitting : t.b2bSendCommercial}
            {!submitting ? <span aria-hidden="true">{isRtl ? '←' : '→'}</span> : null}
          </button>
        ) : null}
      </div>
        </div>
        <aside className="ak-wizard__sidebar" aria-label={t.b2bRequestSummary}>
          <section className="ak-wizard__side-panel">
            <h2>{t.b2bRequestSummary}</h2>
            <div className="ak-wizard__metric"><Package size={20} /><span>{t.b2bTotalUnits}</span><strong>{totals.units}</strong></div>
            <div className="ak-wizard__metric"><Boxes size={20} /><span>{t.b2bTotalCartons}</span><strong>{totals.cartons}</strong></div>
          </section>
          <section className="ak-wizard__side-panel ak-wizard__how">
            <h2>{t.b2bHowItWorks}<Info size={17} /></h2>
            <ol>
              <li><span>1</span>{t.b2bHowStepProducts}</li>
              <li><span>2</span>{t.b2bHowStepDelivery}</li>
              <li><span>3</span>{t.b2bHowStepReview}</li>
            </ol>
          </section>
        </aside>
      </div>
    </main>
  )
}

export default CommercialRequestPage
