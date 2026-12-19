import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import iconGoogle from '@ak-login/icon-google.png'
import AuthLayout, { MotifDivider } from './AuthLayout'
import PasswordField from './components/PasswordField'
import { useLanguage } from '../../i18n/LanguageContext'
import { mockAuth, setAccountType } from '../../auth/mockAuth'
import { isValidEmail } from '../../auth/validation'
import { AuthService, ReferralService } from '../../services'

function splitFullName(value) {
  const parts = String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] }
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') }
}

function RegisterB2CPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const nextPath = typeof location.state?.next === 'string' ? location.state.next : null
  const openReferShare = Boolean(location.state?.openReferShare) || String(nextPath || '').includes('share=1')

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    agree: false,
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    ReferralService.captureFromSearch(searchParams.toString() ? `?${searchParams.toString()}` : '')
    const ref = searchParams.get('ref') || searchParams.get('referral')
    if (ref) ReferralService.rememberPendingCode(ref)
    if (openReferShare) ReferralService.markOpenShareAfterAuth()
  }, [searchParams, openReferShare])

  function update(key) {
    return (event) =>
      setForm((prev) => ({
        ...prev,
        [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
      }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const next = {}
    const { firstName, lastName } = splitFullName(form.fullName)
    if (!form.fullName.trim()) next.fullName = t.required
    if (!isValidEmail(form.email)) next.email = t.invalidEmail
    if (form.password.length < 8) next.password = t.passwordTooShort
    if (!form.agree) next.agree = t.acceptTermsRequired
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    setError('')
    try {
      setAccountType('b2c')
      const pendingBeforeRegistration = AuthService.peekPendingIntent()
      if (location.state?.intent || nextPath || pendingBeforeRegistration?.checkout) {
        AuthService.setPendingIntent({
          next: nextPath || pendingBeforeRegistration?.next || '/bestellung',
          ...(location.state?.intent || pendingBeforeRegistration || {}),
          welcomeGameEligible: true,
        })
      }
      const result = await AuthService.signUpB2C({
        firstName,
        lastName,
        email: form.email,
        password: form.password,
        phone: '',
      })
      await ReferralService.applyPendingCode().catch(() => {})
      if (result?.needsEmailConfirmation) {
        navigate('/anmelden', {
          replace: true,
          state: {
            notice: t.emailConfirmSent,
            accountHint: 'b2c',
            next: openReferShare ? ReferralService.inviteLoginNext() : nextPath || '/unsere-geschichte',
            openReferShare,
          },
        })
        return
      }
      const pending = AuthService.peekPendingIntent()
      const checkoutIntent = location.state?.intent?.checkout || pending?.checkout
      if (openReferShare) {
        AuthService.consumePendingIntent()
        navigate(ReferralService.inviteLoginNext(), { replace: true })
        return
      }
      if (checkoutIntent || nextPath === '/bestellung') {
        AuthService.consumePendingIntent()
        navigate('/bestellung', {
          replace: true,
          state: checkoutIntent || { fromCart: true },
        })
        return
      }
      if (nextPath) {
        AuthService.consumePendingIntent()
        navigate(nextPath, { replace: true })
        return
      }
      AuthService.consumePendingIntent()
      try {
        sessionStorage.removeItem('abu-kharma-game-invite-dismissed')
      } catch {
        // ignore
      }
      navigate('/unsere-geschichte', { replace: true, state: { welcomeGameInvite: true } })
    } catch (err) {
      setError(err.code === 'EMAIL_EXISTS' ? t.emailExists : t.genericError)
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogle() {
    setLoading(true)
    setError('')
    try {
      await mockAuth.signInWithGoogle()
    } catch {
      setError(t.googleNotConfigured)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout variant="split">
      <section className="ak-auth-card ak-auth-card--register" aria-labelledby="b2c-title">
        <div className="ak-auth-card__ornament">
          <MotifDivider />
        </div>
        <header className="ak-auth-card__head">
          <h1 id="b2c-title" className="ak-auth-card__title">
            {t.registerB2CTitle}
          </h1>
          <p className="ak-auth-card__subtitle">{t.registerB2CSubtitle}</p>
        </header>

        <form className="ak-auth-card__form" onSubmit={handleSubmit} noValidate>
          <div className={`ak-auth-field${errors.fullName ? ' has-error' : ''}`}>
            <label htmlFor="b2c-name" className="ak-auth-field__label">
              {t.fullName || 'Vollständiger Name'}
            </label>
            <input
              id="b2c-name"
              className="ak-auth-field__input"
              autoComplete="name"
              value={form.fullName}
              onChange={update('fullName')}
            />
            {errors.fullName ? <p className="ak-auth-field__error">{errors.fullName}</p> : null}
          </div>

          <div className={`ak-auth-field${errors.email ? ' has-error' : ''}`}>
            <label htmlFor="b2c-email" className="ak-auth-field__label">
              {t.email}
            </label>
            <input
              id="b2c-email"
              type="email"
              className="ak-auth-field__input"
              autoComplete="email"
              value={form.email}
              onChange={update('email')}
            />
            {errors.email ? <p className="ak-auth-field__error">{errors.email}</p> : null}
          </div>

          <PasswordField
            id="b2c-password"
            label={t.password}
            placeholder={t.passwordPlaceholder}
            autoComplete="new-password"
            value={form.password}
            onChange={update('password')}
            error={errors.password}
            required={false}
            showIcon={false}
          />

          <label className="ak-auth-check">
            <input type="checkbox" checked={form.agree} onChange={update('agree')} />
            <span>
              {t.agreeTerms} <a href="#agb">{t.terms}</a> {t.and} <a href="#datenschutz">{t.privacy}</a>.
            </span>
          </label>
          {errors.agree ? <p className="ak-auth-field__error">{errors.agree}</p> : null}

          {error ? <div className="ak-auth-alert ak-auth-alert--error">{error}</div> : null}

          <button type="submit" className="ak-auth-card__submit" disabled={loading}>
            {loading ? t.loading : t.createB2C}
          </button>
        </form>

        <div className="ak-auth-card__or">
          <span>{t.orContinueWith}</span>
        </div>
        <button type="button" className="ak-auth-card__google" onClick={handleGoogle} disabled={loading}>
          <img src={iconGoogle} alt="" aria-hidden="true" />
          {t.googleSignUp}
        </button>

        <p className="ak-auth-card__footer">
          {t.haveAccount} <Link to="/anmelden" state={{ accountHint: 'b2c' }}>{t.signIn}</Link>
        </p>
      </section>
    </AuthLayout>
  )
}

export default RegisterB2CPage
