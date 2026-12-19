import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout, { MotifDivider } from './AuthLayout'
import PasswordField from './components/PasswordField'
import PasswordStrength from './components/PasswordStrength'
import { useLanguage } from '../../i18n/LanguageContext'
import { mockAuth, setAccountType } from '../../auth/mockAuth'
import { isValidEmail, isValidPhone, isValidPostalCode } from '../../auth/validation'

const STEPS = ['company', 'address', 'access']

function RegisterB2BPage() {
  const { t, isRtl } = useLanguage()
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({
    companyName: '',
    businessType: '',
    contactName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    country: 'DE',
    vatId: '',
    website: '',
    password: '',
    confirmPassword: '',
    agree: false,
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function update(key) {
    return (event) =>
      setForm((prev) => ({
        ...prev,
        [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
      }))
  }

  function validateStep(current) {
    const next = {}
    if (current === 1) {
      if (!form.companyName.trim()) next.companyName = t.required
      if (!form.businessType.trim()) next.businessType = t.required
      if (!form.contactName.trim()) next.contactName = t.required
    }
    if (current === 2) {
      if (!isValidEmail(form.email)) next.email = t.invalidEmail
      if (!isValidPhone(form.phone)) next.phone = t.invalidPhone
      if (!form.address.trim()) next.address = t.required
      if (!form.city.trim()) next.city = t.required
      if (!isValidPostalCode(form.postalCode, form.country)) next.postalCode = t.invalidPostal
    }
    if (current === 3) {
      if (form.password.length < 8) next.password = t.passwordTooShort
      if (form.password !== form.confirmPassword) next.confirmPassword = t.passwordMismatch
      if (!form.agree) next.agree = t.acceptTermsRequired
    }
    return next
  }

  function goNext() {
    const next = validateStep(step)
    setErrors(next)
    if (Object.keys(next).length) return
    setError('')
    setStep((current) => Math.min(3, current + 1))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (step < 3) {
      goNext()
      return
    }
    const next = validateStep(3)
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    setError('')
    try {
      setAccountType('b2b')
      const result = await mockAuth.signUpB2B(form)
      if (result?.needsEmailConfirmation) {
        navigate('/anmelden', {
          replace: true,
          state: { notice: t.emailConfirmSent, accountHint: 'b2b', next: '/unternehmen' },
        })
        return
      }
      navigate(result.next || '/unternehmen', { replace: true })
    } catch (err) {
      setError(err.code === 'EMAIL_EXISTS' ? t.emailExists : t.genericError)
    } finally {
      setLoading(false)
    }
  }

  const stepLabels = [t.registerStepCompany, t.registerStepAddress, t.registerStepAccess]

  return (
    <AuthLayout variant="split">
      <section className={`ak-auth-card ak-auth-card--steps${step === 2 ? ' ak-auth-card--compact' : ''}`} aria-labelledby="b2b-title">
        <div className="ak-auth-card__ornament">
          <MotifDivider />
        </div>
        <header className="ak-auth-card__head">
          <h1 id="b2b-title" className="ak-auth-card__title">
            {t.registerB2BTitle}
          </h1>
          <p className="ak-auth-card__subtitle">{stepLabels[step - 1]}</p>
        </header>

        <ol className="ak-auth-steps" aria-label={t.registerB2BTitle} style={{ '--step-progress': `${((step - 1) / 2) * 100}%` }}>
          {STEPS.map((id, index) => {
            const number = index + 1
            const state = number === step ? ' is-current' : number < step ? ' is-done' : ''
            return (
              <li key={id} className={`ak-auth-steps__item${state}`}>
                <span>{number}</span>
                <em>{stepLabels[index]}</em>
              </li>
            )
          })}
        </ol>

        <form className="ak-auth-card__form" onSubmit={handleSubmit} noValidate>
          {step === 1 ? (
            <>
              <div className={`ak-auth-field${errors.companyName ? ' has-error' : ''}`}>
                <label htmlFor="b2b-company" className="ak-auth-field__label">
                  <span>
                    {t.companyName}
                    <span className="ak-auth-field__required"> *</span>
                  </span>
                </label>
                <input id="b2b-company" className="ak-auth-field__input" value={form.companyName} onChange={update('companyName')} />
                {errors.companyName ? <p className="ak-auth-field__error">{errors.companyName}</p> : null}
              </div>

              <div className={`ak-auth-field${errors.businessType ? ' has-error' : ''}`}>
                <label htmlFor="b2b-type" className="ak-auth-field__label">
                  <span>
                    {t.businessType}
                    <span className="ak-auth-field__required"> *</span>
                  </span>
                </label>
                <input
                  id="b2b-type"
                  className="ak-auth-field__input"
                  placeholder={t.businessTypePlaceholder}
                  value={form.businessType}
                  onChange={update('businessType')}
                />
                {errors.businessType ? <p className="ak-auth-field__error">{errors.businessType}</p> : null}
              </div>

              <div className={`ak-auth-field${errors.contactName ? ' has-error' : ''}`}>
                <label htmlFor="b2b-contact" className="ak-auth-field__label">
                  <span>
                    {t.contactName}
                    <span className="ak-auth-field__required"> *</span>
                  </span>
                </label>
                <input id="b2b-contact" className="ak-auth-field__input" value={form.contactName} onChange={update('contactName')} />
                {errors.contactName ? <p className="ak-auth-field__error">{errors.contactName}</p> : null}
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <div className="ak-auth-card__pair ak-auth-card__pair--even">
                <div className={`ak-auth-field${errors.email ? ' has-error' : ''}`}>
                  <label htmlFor="b2b-email" className="ak-auth-field__label">
                    <span>
                      {t.businessEmail}
                      <span className="ak-auth-field__required"> *</span>
                    </span>
                  </label>
                  <input id="b2b-email" type="email" className="ak-auth-field__input" value={form.email} onChange={update('email')} />
                  {errors.email ? <p className="ak-auth-field__error">{errors.email}</p> : null}
                </div>

                <div className={`ak-auth-field${errors.phone ? ' has-error' : ''}`}>
                  <label htmlFor="b2b-phone" className="ak-auth-field__label">
                    <span>
                      {t.businessPhone}
                      <span className="ak-auth-field__required"> *</span>
                    </span>
                  </label>
                  <input id="b2b-phone" className="ak-auth-field__input" placeholder={t.phonePlaceholder} value={form.phone} onChange={update('phone')} />
                  {errors.phone ? <p className="ak-auth-field__error">{errors.phone}</p> : null}
                </div>
              </div>

              <div className={`ak-auth-field${errors.address ? ' has-error' : ''}`}>
                <label htmlFor="b2b-address" className="ak-auth-field__label">
                  <span>
                    {t.address}
                    <span className="ak-auth-field__required"> *</span>
                  </span>
                </label>
                <input id="b2b-address" className="ak-auth-field__input" value={form.address} onChange={update('address')} />
                {errors.address ? <p className="ak-auth-field__error">{errors.address}</p> : null}
              </div>

              <div className="ak-auth-card__pair">
                <div className={`ak-auth-field${errors.postalCode ? ' has-error' : ''}`}>
                  <label htmlFor="b2b-zip" className="ak-auth-field__label">
                    <span>
                      {t.postalCode}
                      <span className="ak-auth-field__required"> *</span>
                    </span>
                  </label>
                  <input id="b2b-zip" className="ak-auth-field__input" value={form.postalCode} onChange={update('postalCode')} />
                  {errors.postalCode ? <p className="ak-auth-field__error">{errors.postalCode}</p> : null}
                </div>
                <div className={`ak-auth-field${errors.city ? ' has-error' : ''}`}>
                  <label htmlFor="b2b-city" className="ak-auth-field__label">
                    <span>
                      {t.city}
                      <span className="ak-auth-field__required"> *</span>
                    </span>
                  </label>
                  <input id="b2b-city" className="ak-auth-field__input" value={form.city} onChange={update('city')} />
                  {errors.city ? <p className="ak-auth-field__error">{errors.city}</p> : null}
                </div>
              </div>

              <div className="ak-auth-field">
                <label htmlFor="b2b-country" className="ak-auth-field__label">
                  <span>
                    {t.country}
                    <span className="ak-auth-field__required"> *</span>
                  </span>
                </label>
                <select id="b2b-country" className="ak-auth-field__select" value={form.country} onChange={update('country')}>
                  <option value="DE">{t.germany}</option>
                </select>
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <div className="ak-auth-card__pair">
                <div className="ak-auth-field">
                  <label htmlFor="b2b-vat" className="ak-auth-field__label">
                    <span>{t.vatId}</span>
                  </label>
                  <input id="b2b-vat" className="ak-auth-field__input" value={form.vatId} onChange={update('vatId')} />
                </div>
                <div className="ak-auth-field">
                  <label htmlFor="b2b-web" className="ak-auth-field__label">
                    <span>{t.website}</span>
                  </label>
                  <input id="b2b-web" className="ak-auth-field__input" value={form.website} onChange={update('website')} />
                </div>
              </div>

              <PasswordField
                id="b2b-password"
                label={t.password}
                placeholder={t.passwordPlaceholder}
                autoComplete="new-password"
                value={form.password}
                onChange={update('password')}
                error={errors.password}
              />
              <PasswordStrength password={form.password} />

              <PasswordField
                id="b2b-confirm"
                label={t.confirmPassword}
                placeholder={t.confirmPasswordPlaceholder}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                error={errors.confirmPassword}
              />

              <label className="ak-auth-check">
                <input type="checkbox" checked={form.agree} onChange={update('agree')} />
                <span>
                  {t.agreeTerms} <a href="#agb">{t.terms}</a> {t.and} <a href="#datenschutz">{t.privacy}</a>.
                </span>
              </label>
              {errors.agree ? <p className="ak-auth-field__error">{errors.agree}</p> : null}
            </>
          ) : null}

          {error ? <div className="ak-auth-alert ak-auth-alert--error">{error}</div> : null}

          <div className="ak-auth-card__step-actions">
            {step > 1 ? (
              <button type="button" className="ak-auth-card__back" onClick={() => { setErrors({}); setStep((current) => current - 1) }}>
                {t.registerBack}
              </button>
            ) : null}
            <button type="submit" className="ak-auth-card__submit" disabled={loading}>
              {loading ? t.loading : step < 3 ? t.registerNext : t.createB2B}
              {!loading && step < 3 ? <span aria-hidden="true">{isRtl ? '←' : '→'}</span> : null}
            </button>
          </div>
        </form>

        <p className="ak-auth-card__footer">
          {t.haveAccount} <Link to="/anmelden" state={{ accountHint: 'b2b' }}>{t.signIn}</Link>
          <br />
          <Link to="/konto-auswaehlen">{t.chooseAccountType}</Link>
        </p>
      </section>
    </AuthLayout>
  )
}

export default RegisterB2BPage
