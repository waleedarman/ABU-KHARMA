import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, LogIn, ShoppingBag, UserRoundPlus, X } from 'lucide-react'
import { AddressService, AuthService, CheckoutService, GameService, ReferralService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import CartPage from './CartPage'
import './ShopTheme.css'
import './Shop.css'
import './CheckoutFlow.css'

const STAGES = ['address', 'payment', 'review']

function splitFullName(value) {
  const parts = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

function emptyAddress(user) {
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ')
  return {
    fullName: fullName || '',
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    street: '',
    houseNumber: '',
    apartment: '',
    postalCode: '',
    city: '',
    country: 'DE',
    phone: user?.phone || '',
  }
}

function mapFieldError(code, t) {
  if (code === 'postal') return t.validationPostal
  if (code === 'country') return t.validationCountryDe
  if (code === 'phone') return t.invalidPhone || t.validationRequired
  if (code === 'required') return t.validationRequired
  return code
}

function toServiceAddress(address) {
  const names = splitFullName(address.fullName)
  const street = address.street.trim()
  const house =
    address.houseNumber?.trim() ||
    (street.match(/\s+(\d+\s*[a-zA-Z]?)$/) || [])[1] ||
    '—'
  return {
    firstName: names.firstName || address.firstName,
    lastName: names.lastName || address.lastName,
    street: street.replace(/\s+\d+\s*[a-zA-Z]?$/, '').trim() || street,
    houseNumber: house,
    apartment: address.apartment || '',
    postalCode: address.postalCode,
    city: address.city,
    country: 'DE',
    phone: address.phone || '',
  }
}

function CheckoutPage() {
  const { t, tf, isRtl, formatEuro } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const gateDialogRef = useRef(null)
  const intent = useMemo(() => {
    if (location.state?.fromCart || location.state?.productId || location.state?.loyaltyReward) {
      return location.state
    }
    return AuthService.peekPendingIntent()?.checkout || { fromCart: true }
  }, [location.state])

  const stageLabels = useMemo(
    () => [
      t.shopCheckoutStageAddress,
      t.shopCheckoutStagePayment,
      t.shopCheckoutStageReview,
    ],
    [t],
  )

  const [mode, setMode] = useState(() => (AuthService.isB2CLoggedIn() ? 'checkout' : 'gate'))
  const [guestEmail, setGuestEmail] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [stage, setStage] = useState('address')
  const [address, setAddress] = useState(() => emptyAddress(AuthService.getCurrentUser()))
  const [savedAddresses, setSavedAddresses] = useState([])
  const [deliveryMethodId] = useState('standard')
  const [paymentAck, setPaymentAck] = useState(false)
  const [quote, setQuote] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [gameDiscountPercent, setGameDiscountPercent] = useState(0)
  const [applyGameDiscount, setApplyGameDiscount] = useState(false)
  const [couponCode, setCouponCode] = useState(() => {
    try {
      return sessionStorage.getItem('abu-kharma-checkout-coupon') || ''
    } catch {
      return ''
    }
  })
  const idempotencyRef = useRef(`checkout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)

  const loggedIn = AuthService.isB2CLoggedIn()
  const isGuestCheckout = mode === 'guest'
  const pendingInvite = ReferralService.peekPendingInvite()
  const pendingReferralCode = pendingInvite?.code || ''
  const guestBlocksReferral = isGuestCheckout && Boolean(pendingReferralCode)
  const [referralActive, setReferralActive] = useState(null)
  const [referrerFirstName, setReferrerFirstName] = useState(pendingInvite?.firstName || '')

  const referralActiveMessage = ReferralService.formatInviteActiveMessage(
    t.checkoutReferralActive,
    t.checkoutReferralActiveNamed,
    referrerFirstName,
  )
  const referralPendingMessage = ReferralService.formatInviteActiveMessage(
    t.checkoutReferralLoginHint,
    t.checkoutReferralPendingNamed,
    referrerFirstName || pendingInvite?.firstName || '',
  )

  useEffect(() => {
    const invite = ReferralService.peekPendingInvite()
    if (invite?.firstName) setReferrerFirstName(invite.firstName)
  }, [pendingReferralCode])

  useEffect(() => {
    if (loggedIn) {
      setMode('checkout')
      const knownName = ReferralService.peekPendingInvite()?.firstName || ''
      ReferralService.applyPendingCode()
        .then(() => ReferralService.getMyAttribution())
        .then(async (attr) => {
          setReferralActive(attr)
          if (attr?.code && !knownName) {
            const lookup = await ReferralService.lookupInvite(attr.code)
            if (lookup?.ok && lookup.firstName) setReferrerFirstName(lookup.firstName)
          } else if (knownName) {
            setReferrerFirstName(knownName)
          }
        })
        .catch(() => setReferralActive(null))
    } else {
      setReferralActive(null)
    }
  }, [loggedIn])

  useEffect(() => {
    if (mode !== 'gate') return undefined
    const dialog = gateDialogRef.current
    if (!dialog || dialog.open) return undefined
    dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [mode])

  useEffect(() => {
    if (!loggedIn && mode === 'checkout') {
      AuthService.setPendingIntent({
        next: '/bestellung',
        checkout: intent,
      })
    }
  }, [loggedIn, intent, mode])

  useEffect(() => {
    let alive = true
    if (!loggedIn) return undefined
    AddressService.list().then((list) => {
      if (!alive) return
      setSavedAddresses(list)
      const preferred = list.find((item) => item.isDefault) || list[0]
      if (preferred) {
        setAddress((prev) => ({
          ...prev,
          fullName: [preferred.firstName, preferred.lastName].filter(Boolean).join(' ') || prev.fullName,
          firstName: preferred.firstName || prev.firstName,
          lastName: preferred.lastName || prev.lastName,
          street: [preferred.street, preferred.houseNumber].filter(Boolean).join(' ') || prev.street,
          houseNumber: preferred.houseNumber || prev.houseNumber,
          apartment: preferred.apartment || prev.apartment || '',
          postalCode: preferred.postalCode || prev.postalCode,
          city: preferred.city || prev.city,
          phone: preferred.phone || prev.phone,
          country: 'DE',
        }))
      } else {
        const user = AuthService.getCurrentUser()
        if (user) setAddress((prev) => ({ ...prev, ...emptyAddress(user), street: prev.street }))
      }
    })
    return () => {
      alive = false
    }
  }, [loggedIn])

  useEffect(() => {
    if (mode === 'gate' || !loggedIn || intent?.loyaltyReward) {
      setGameDiscountPercent(0)
      setApplyGameDiscount(false)
      return undefined
    }
    let alive = true
    GameService.getApplicableDiscountPercent().then((percent) => {
      if (!alive) return
      const next = Math.max(0, Number(percent) || 0)
      setGameDiscountPercent(next)
      if (next <= 0) setApplyGameDiscount(false)
    })
    return () => {
      alive = false
    }
  }, [loggedIn, intent, mode])

  useEffect(() => {
    if (mode === 'gate') return undefined
    let alive = true
    CheckoutService.quote({
      intent,
      deliveryMethodId,
      redeemFreeBottle: Boolean(intent?.loyaltyReward),
      applyGameDiscount,
      couponCode,
    }).then((next) => {
      if (alive) setQuote(next)
    })
    return () => {
      alive = false
    }
  }, [intent, deliveryMethodId, mode, applyGameDiscount, couponCode])

  if (AuthService.isB2BLoggedIn() && !AuthService.isB2CLoggedIn()) {
    return <Navigate to="/unternehmen" replace />
  }

  if (intent?.loyaltyReward && !loggedIn) {
    return (
      <Navigate to="/anmelden" replace state={{ next: '/bestellung', intent: { checkout: intent } }} />
    )
  }

  if (mode === 'gate') {
    return (
      <>
        <div className="ak-checkout-modal__cart" aria-hidden="true" inert>
          <CartPage />
        </div>
        <dialog
          ref={gateDialogRef}
          className="ak-checkout-modal"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-labelledby="ak-checkout-modal-title"
          onCancel={(event) => {
            event.preventDefault()
            navigate('/warenkorb')
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) navigate('/warenkorb')
          }}
        >
          <section className="ak-checkout-modal__content">
            <button
              type="button"
              className="ak-checkout-modal__close"
              aria-label={t.checkoutGateClose}
              onClick={() => navigate('/warenkorb')}
            >
              <X aria-hidden="true" size={18} />
            </button>
            <p className="ak-checkout-modal__eyebrow">{t.shopCheckout}</p>
            <h1 id="ak-checkout-modal-title">{t.checkoutGateTitle}</h1>
            <div className="ak-checkout-modal__options">
              <button
                type="button"
                className="ak-checkout-modal__option"
                autoFocus
                onClick={() => {
                  AuthService.setPendingIntent({ next: '/bestellung', checkout: intent })
                  navigate('/anmelden', { state: { next: '/bestellung', intent: { checkout: intent } } })
                }}
              >
                <span className="ak-checkout-modal__icon"><LogIn aria-hidden="true" size={19} /></span>
                <span className="ak-checkout-modal__copy">
                  <strong>{t.checkoutGateLogin || t.signIn}</strong>
                  <small>{t.checkoutGateLoginDescription}</small>
                </span>
                <ArrowRight className="ak-checkout-modal__arrow" aria-hidden="true" size={17} />
              </button>
              <button
                type="button"
                className="ak-checkout-modal__option"
                onClick={() => {
                  AuthService.setPendingIntent({ next: '/bestellung', checkout: intent })
                  AuthService.setAccountType('b2c')
                  navigate('/registrieren/privat', {
                    state: { next: '/bestellung', intent: { checkout: intent } },
                  })
                }}
              >
                <span className="ak-checkout-modal__icon"><UserRoundPlus aria-hidden="true" size={19} /></span>
                <span className="ak-checkout-modal__copy">
                  <strong>{t.checkoutGateRegister || t.createAccount}</strong>
                  <small>{t.checkoutGateRegisterDescription}</small>
                </span>
                <ArrowRight className="ak-checkout-modal__arrow" aria-hidden="true" size={17} />
              </button>
              <button
                type="button"
                className="ak-checkout-modal__option ak-checkout-modal__option--guest"
                onClick={() => setMode('guest')}
              >
                <span className="ak-checkout-modal__icon"><ShoppingBag aria-hidden="true" size={19} /></span>
                <span className="ak-checkout-modal__copy">
                  <strong>{t.checkoutGateGuest || 'Als Gast fortfahren'}</strong>
                  <small>
                    {pendingReferralCode
                      ? t.checkoutGateGuestReferralHint || t.checkoutGateGuestDescription
                      : t.checkoutGateGuestDescription}
                  </small>
                </span>
                <ArrowRight className="ak-checkout-modal__arrow" aria-hidden="true" size={17} />
              </button>
            </div>
            {pendingReferralCode ? (
              <p className="ak-checkout-modal__referral-note">{referralPendingMessage}</p>
            ) : null}
          </section>
        </dialog>
      </>
    )
  }
  if (quote && !quote.lines.length) {
    return <Navigate to="/warenkorb" replace />
  }

  function updateAddress(key) {
    return (event) => {
      setAddress((prev) => ({ ...prev, [key]: event.target.value }))
      setErrors((prev) => ({ ...prev, [key]: undefined, firstName: undefined, lastName: undefined }))
      setFormError('')
    }
  }

  function goNext() {
    setFormError('')
    if (stage === 'address') {
      if (isGuestCheckout && !guestEmail.trim().includes('@')) {
        setFormError(t.checkoutGuestEmailRequired || t.required)
        return
      }
      if (!address.fullName.trim()) {
        setErrors({ firstName: t.validationRequired })
        setFormError(t.shopCheckoutErrAddress)
        return
      }
      const serviceAddress = toServiceAddress(address)
      const check = CheckoutService.validateAddress(serviceAddress)
      if (!check.ok) {
        const mapped = {}
        Object.entries(check.errors).forEach(([k, code]) => {
          mapped[k] = mapFieldError(code, t)
        })
        setErrors(mapped)
        setFormError(t.shopCheckoutErrAddress)
        return
      }
      setAddress((prev) => ({
        ...prev,
        ...serviceAddress,
        fullName: prev.fullName,
        street: prev.street,
        country: 'DE',
      }))
      setStage('payment')
      return
    }
    if (stage === 'payment') {
      if (!paymentAck) {
        setFormError(t.shopCheckoutErrPayment)
        return
      }
      if (!termsAccepted) {
        setFormError(t.checkoutErrTerms || t.shopCheckoutErrPayment)
        return
      }
      setStage('review')
    }
  }

  async function confirmOrder() {
    if (submitting) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setFormError(t.pwaCheckoutOffline || t.shopCheckoutErrGeneric)
      return
    }
    setSubmitting(true)
    setFormError('')
    const serviceAddress = toServiceAddress(address)
    const result = await CheckoutService.placeOrder({
      intent,
      address: serviceAddress,
      deliveryMethodId,
      paymentMethod: 'demo',
      redeemFreeBottle: Boolean(intent?.loyaltyReward),
      applyGameDiscount,
      couponCode,
      idempotencyKey: idempotencyRef.current,
      guestEmail: isGuestCheckout ? guestEmail : null,
      termsAccepted,
      simulateFailure: false,
    })
    setSubmitting(false)
    if (!result.ok) {
      if (result.reason === 'inventory') setFormError(t.shopCheckoutErrInventory)
      else if (result.reason === 'payment-failed') setFormError(t.shopCheckoutErrGeneric)
      else if (result.reason === 'terms') setFormError(t.checkoutErrTerms || t.shopCheckoutErrPayment)
      else if (result.reason === 'address') {
        const mapped = {}
        Object.entries(result.errors || {}).forEach(([k, code]) => {
          mapped[k] = mapFieldError(code, t)
        })
        setErrors(mapped)
        setStage('address')
        setFormError(t.shopCheckoutErrAddressIncomplete)
      } else setFormError(t.shopCheckoutErrGeneric)
      return
    }
    AuthService.consumePendingIntent()
    const offerSaveAddress =
      loggedIn && !isGuestCheckout && Array.isArray(savedAddresses) && savedAddresses.length === 0
    navigate(`/bestellung/bestaetigung/${result.order.id}`, {
      replace: true,
      state: {
        order: result.order,
        offerSaveAddress,
        pendingAddress: offerSaveAddress ? serviceAddress : null,
      },
    })
  }

  const stageIndex = STAGES.indexOf(stage)

  return (
    <main className="ak-checkout ak-shop ak-co" dir={isRtl ? 'rtl' : 'ltr'}>
      <Link
        to={intent?.loyaltyReward ? '/treueprogramm' : intent?.fromCart ? '/warenkorb' : '/shop'}
        className="ak-shop-detail__back"
      >
        ← {t.back}
      </Link>

      {loggedIn && referralActive?.status === 'active' ? (
        <p className="ak-co__referral-active" role="status">
          {referralActiveMessage}
          {referralActive.code ? ` · ${referralActive.code}` : ''}
        </p>
      ) : null}
      {loggedIn && !referralActive && pendingReferralCode ? (
        <p className="ak-co__referral-warn" role="status">
          {t.checkoutReferralApplying || referralPendingMessage}
        </p>
      ) : null}
      {!loggedIn && pendingReferralCode ? (
        <p className={`ak-co__referral-${isGuestCheckout ? 'warn' : 'active'}`} role="status">
          {isGuestCheckout ? t.checkoutReferralGuestWarn : referralPendingMessage}
        </p>
      ) : null}

      <h1 className="ak-checkout__title">{t.checkoutTitle}</h1>
      <p className="ak-checkout__lead">
        {isGuestCheckout ? t.checkoutGateGuestHint || t.shopCheckoutLead : t.shopCheckoutLead}
      </p>

      <ol className="ak-co__steps" aria-label={t.shopCheckoutStepsAria}>
        {stageLabels.map((label, index) => (
          <li key={label} className={index <= stageIndex ? 'is-active' : ''}>
            <span>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      <div className="ak-checkout__layout">
        <section className="ak-co__panel">
          {stage === 'address' ? (
            <>
              <h2>{t.shopCheckoutAddressTitle}</h2>
              <p className="ak-co__hint">{t.checkoutGermanyOnly || 'Lieferung nur innerhalb Deutschlands.'}</p>
              {isGuestCheckout ? (
                <label className="ak-co__field">
                  <span>{t.checkoutGuestEmail || t.email} *</span>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </label>
              ) : null}
              {savedAddresses.length ? (
                <div className="ak-co__saved">
                  {savedAddresses.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="ak-co__saved-btn"
                      onClick={() =>
                        setAddress({
                          fullName: [item.firstName, item.lastName].filter(Boolean).join(' '),
                          firstName: item.firstName,
                          lastName: item.lastName,
                          street: [item.street, item.houseNumber].filter(Boolean).join(' '),
                          houseNumber: item.houseNumber,
                          apartment: item.apartment || '',
                          postalCode: item.postalCode,
                          city: item.city,
                          country: 'DE',
                          phone: item.phone || '',
                        })
                      }
                    >
                      {item.street} {item.houseNumber}, {item.postalCode} {item.city}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="ak-checkout__grid ak-checkout__grid--compact">
                <label className="ak-co__span-2">
                  <span>{t.fullName || 'Vollständiger Name'} *</span>
                  <input
                    value={address.fullName}
                    onChange={updateAddress('fullName')}
                    autoComplete="name"
                  />
                  {errors.firstName || errors.lastName ? (
                    <em>{errors.firstName || errors.lastName}</em>
                  ) : null}
                </label>
                <label className="ak-co__span-2">
                  <span>{t.shopFieldStreetHouse || t.shopFieldStreet} *</span>
                  <input
                    value={address.street}
                    onChange={updateAddress('street')}
                    autoComplete="street-address"
                    placeholder="Musterstraße 12"
                  />
                  {errors.street ? <em>{errors.street}</em> : null}
                </label>
                <label className="ak-co__span-2">
                  <span>{t.shopFieldApartmentOptional || 'Adresszusatz (optional)'}</span>
                  <input
                    value={address.apartment}
                    onChange={updateAddress('apartment')}
                    autoComplete="address-line2"
                  />
                </label>
                <label>
                  <span>{t.shopFieldPostal} *</span>
                  <input
                    value={address.postalCode}
                    onChange={updateAddress('postalCode')}
                    autoComplete="postal-code"
                    inputMode="numeric"
                    maxLength={5}
                  />
                  {errors.postalCode ? <em>{errors.postalCode}</em> : null}
                </label>
                <label>
                  <span>{t.shopFieldCity} *</span>
                  <input value={address.city} onChange={updateAddress('city')} autoComplete="address-level2" />
                  {errors.city ? <em>{errors.city}</em> : null}
                </label>
                <label>
                  <span>{t.shopFieldCountry}</span>
                  <input
                    value={t.shopFieldCountryDe}
                    readOnly
                    disabled
                    aria-readonly="true"
                    autoComplete="country-name"
                  />
                </label>
                <label>
                  <span>{t.shopFieldPhone || t.phone} *</span>
                  <input
                    value={address.phone}
                    onChange={updateAddress('phone')}
                    autoComplete="tel"
                    inputMode="tel"
                    required
                    placeholder={t.phonePlaceholder || '+49 …'}
                  />
                  {errors.phone ? <em>{errors.phone}</em> : null}
                </label>
              </div>
            </>
          ) : null}

          {stage === 'payment' ? (
            <>
              <h2>{t.shopCheckoutPaymentTitle}</h2>
              <div className="ak-co__demo-pay">
                <p>{t.shopCheckoutPaymentHint}</p>
                <p className="ak-co__hint">
                  {quote?.delivery?.name} · {quote?.delivery?.etaLabel} · {quote?.shippingCostLabel}
                </p>
                <label className="ak-co__check">
                  <input
                    type="checkbox"
                    checked={paymentAck}
                    onChange={(event) => setPaymentAck(event.target.checked)}
                  />
                  {t.shopCheckoutPaymentAck}
                </label>
                <label className="ak-co__check">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                  />
                  {t.checkoutTermsAck || t.acceptTermsRequired}
                </label>
              </div>
            </>
          ) : null}

          {stage === 'review' ? (
            <>
              <h2>{t.shopCheckoutReviewTitle}</h2>
              {guestBlocksReferral ? (
                <p className="ak-co__referral-warn" role="status">
                  {t.checkoutReferralGuestWarn}
                </p>
              ) : null}
              <dl className="ak-co__review">
                <div>
                  <dt>{t.shopCheckoutReviewAddress}</dt>
                  <dd>
                    {address.fullName || `${address.firstName} ${address.lastName}`}
                    <br />
                    {address.street}
                    {address.apartment ? (
                      <>
                        <br />
                        {address.apartment}
                      </>
                    ) : null}
                    <br />
                    {address.postalCode} {address.city}
                    <br />
                    {t.shopFieldCountryDe}
                    {isGuestCheckout ? (
                      <>
                        <br />
                        {guestEmail}
                      </>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt>{t.shopCheckoutReviewShipping}</dt>
                  <dd>
                    {quote?.delivery?.name} · {quote?.delivery?.etaLabel}
                  </dd>
                </div>
                <div>
                  <dt>{t.shopCheckoutReviewPayment}</dt>
                  <dd>{t.shopCheckoutReviewPaymentValue}</dd>
                </div>
              </dl>
            </>
          ) : null}

          {formError ? <p className="ak-checkout__error">{formError}</p> : null}

          <div className="ak-co__nav">
            {stageIndex > 0 ? (
              <button
                type="button"
                className="ak-bag__btn ak-bag__btn--ghost"
                onClick={() => setStage(STAGES[stageIndex - 1])}
              >
                {t.back}
              </button>
            ) : mode === 'guest' ? (
              <button type="button" className="ak-bag__btn ak-bag__btn--ghost" onClick={() => setMode('gate')}>
                {t.back}
              </button>
            ) : (
              <span />
            )}
            {stage !== 'review' ? (
              <button type="button" className="ak-checkout__submit" onClick={goNext}>
                {t.next}
              </button>
            ) : (
              <button type="button" className="ak-checkout__submit" disabled={submitting} onClick={confirmOrder}>
                {submitting ? t.shopCheckoutSubmitting : t.shopCheckoutSubmit}
              </button>
            )}
          </div>
        </section>

        <aside className="ak-checkout__summary">
          <h2>{t.shopCheckoutItems}</h2>
          {(quote?.lines || []).map((line) => (
            <div key={`${line.productId}-${line.sizeId}`} className="ak-checkout__line">
              <img src={line.photo} alt="" />
              <div>
                <h2>{line.name}</h2>
                <p>
                  {line.qty}× · {line.sizeLabel} · {line.unitPriceLabel}
                </p>
              </div>
            </div>
          ))}
          {gameDiscountPercent > 0 && !intent?.loyaltyReward && (
            <label className="ak-co__game-discount">
              <input
                type="checkbox"
                checked={applyGameDiscount}
                onChange={(event) => setApplyGameDiscount(event.target.checked)}
              />
              <span>
                <strong>{tf('shopCheckoutGameDiscount', { percent: gameDiscountPercent })}</strong>
                <small>{t.shopCheckoutGameDiscountHint}</small>
              </span>
            </label>
          )}
          <label className="ak-co__game-discount">
            <span>
              <strong>{t.shopCartCoupon || 'Coupon'}</strong>
              <input
                dir="ltr"
                value={couponCode}
                onChange={(e) => {
                  const v = e.target.value
                  setCouponCode(v)
                  try {
                    sessionStorage.setItem('abu-kharma-checkout-coupon', v)
                  } catch {
                    // ignore
                  }
                }}
                placeholder="REF10-…"
              />
              {quote?.rewards?.couponError ? <small>{t.shopCartCouponUnavailable}</small> : null}
            </span>
          </label>
          <dl>
            <div>
              <dt>{t.shopSubtotal}</dt>
              <dd>{quote?.subtotalLabel || '—'}</dd>
            </div>
            {(quote?.rewards?.applied || []).map((item) => (
              <div key={item.type}>
                <dt>{item.label}</dt>
                <dd>−{formatEuro(item.amount)}</dd>
              </div>
            ))}
            <div>
              <dt>{t.shopShipping}</dt>
              <dd>{quote?.shippingCostLabel || '—'}</dd>
            </div>
            <div>
              <dt>{t.shopCheckoutGrandTotal}</dt>
              <dd>{quote?.totalLabel || '—'}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </main>
  )
}

export default CheckoutPage
