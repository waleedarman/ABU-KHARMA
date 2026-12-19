import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import iconEmail from '@ak-login/icon-email.png'
import iconGoogle from '@ak-login/icon-google.png'
import AuthLayout, { MotifDivider } from './AuthLayout'
import PasswordField from './components/PasswordField'
import { useLanguage } from '../../i18n/LanguageContext'
import { getAccountType, mockAuth, signOut } from '../../auth/mockAuth'
import { isValidEmail } from '../../auth/validation'
import { AuthService, GameService, ReferralService } from '../../services'

function mapAuthError(code, t) {
  if (code === 'INVALID_CREDENTIALS') return t.invalidCredentials
  if (code === 'EMAIL_NOT_CONFIRMED') return t.emailNotConfirmed
  if (code === 'GOOGLE_NOT_CONFIGURED') return t.googleNotConfigured
  return t.genericError
}

function resolveNextAfterLogin({ user, nextPath, pending, eligible, openReferShare }) {
  const type = user?.accountType || getAccountType()

  if (type === 'b2b') {
    if (pending?.commercialCheckout) {
      return { path: '/unternehmen/kasse', state: pending.commercialCheckout }
    }
    if (nextPath?.startsWith('/unternehmen')) return { path: nextPath }
    return { path: '/unternehmen' }
  }

  if (openReferShare) {
    return { path: ReferralService.inviteLoginNext() }
  }

  if (pending?.checkout) {
    return { path: '/bestellung', state: pending.checkout }
  }
  if (nextPath && nextPath !== '/unsere-geschichte' && !nextPath.startsWith('/unternehmen')) {
    return { path: nextPath }
  }

  if (eligible?.ok) {
    return { path: '/unsere-geschichte', state: { welcomeGameInvite: true } }
  }
  return { path: '/unsere-geschichte' }
}

function LoginPage() {
  const { t, isRtl } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const nextPath = typeof location.state?.next === 'string' ? location.state.next : null
  const openReferShare = Boolean(location.state?.openReferShare) || String(nextPath || '').includes('share=1')
  const accountHint = location.state?.accountHint === 'b2b' || location.state?.accountHint === 'b2c'
    ? location.state.accountHint
    : null
  const businessLogin = accountHint === 'b2b'

  useEffect(() => {
    ReferralService.captureFromSearch(typeof window !== 'undefined' ? window.location.search : '')
    if (openReferShare) ReferralService.markOpenShareAfterAuth()
  }, [openReferShare])

  useEffect(() => {
    if (!location.state?.intent) return
    AuthService.setPendingIntent({
      next: nextPath || '/bestellung',
      ...(location.state.intent || {}),
    })
  }, [location.state, nextPath])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(
    typeof location.state?.notice === 'string' ? location.state.notice : '',
  )
  const [fieldErrors, setFieldErrors] = useState({})

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = {}
    if (!isValidEmail(email)) nextErrors.email = t.invalidEmail
    if (!password) nextErrors.password = t.required
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setLoading(true)
    setError('')
    try {
      const { user } = await mockAuth.signIn({ email, password, remember: true })
      if (accountHint && user?.accountType !== accountHint) {
        signOut()
        setError(t.wrongAccountType)
        return
      }
      const pending = AuthService.peekPendingIntent()
      const isB2c = user?.accountType === 'b2c' || getAccountType() === 'b2c'
      if (isB2c) {
        await ReferralService.applyPendingCode().catch(() => {})
      }
      const eligible = isB2c ? await GameService.isEligibleToPlay() : { ok: false }

      if (eligible.ok && !pending?.checkout && !openReferShare && (!nextPath || nextPath === '/unsere-geschichte')) {
        try {
          sessionStorage.removeItem('abu-kharma-game-invite-dismissed')
        } catch {
          // ignore
        }
      }

      const dest = resolveNextAfterLogin({
        user,
        nextPath,
        pending,
        eligible,
        openReferShare: openReferShare && isB2c,
      })
      if (pending?.checkout || (nextPath && nextPath !== '/unsere-geschichte') || openReferShare) {
        AuthService.consumePendingIntent()
      }
      navigate(dest.path, dest.state ? { state: dest.state } : undefined)
    } catch (err) {
      setError(mapAuthError(err.code, t))
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogle() {
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await mockAuth.signInWithGoogle({ nextPath: nextPath || '' })
    } catch (err) {
      setError(mapAuthError(err.code, t))
    } finally {
      setLoading(false)
    }
  }

  if (!accountHint) {
    return <Navigate to="/konto-auswaehlen" replace state={location.state || null} />
  }

  return (
    <AuthLayout variant="split">
      <section className="ak-auth-card" aria-labelledby="auth-login-title">
        <div className="ak-auth-card__ornament">
          <MotifDivider />
        </div>

        <header className="ak-auth-card__head">
          <h1 id="auth-login-title" className="ak-auth-card__title">
            {t.loginTitle}
          </h1>
          <p className="ak-auth-card__subtitle">{businessLogin ? t.loginSubtitleB2B : t.loginSubtitle}</p>
        </header>

        {notice ? <div className="ak-auth-alert ak-auth-alert--success">{notice}</div> : null}

        <form className="ak-auth-card__form" onSubmit={handleSubmit} noValidate>
          <div className={`ak-auth-field has-leading-icon${fieldErrors.email ? ' has-error' : ''}`}>
            <label htmlFor="login-email" className="ak-auth-field__label">
              {t.email}
            </label>
            <div className="ak-auth-field__control">
              <img src={iconEmail} alt="" className="ak-auth-field__leading" aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className="ak-auth-field__input"
                placeholder={t.emailPlaceholderShort || 'name@example.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {fieldErrors.email ? <p className="ak-auth-field__error">{fieldErrors.email}</p> : null}
          </div>

          <PasswordField
            id="login-password"
            label={t.password}
            placeholder={t.passwordPlaceholderEnter || t.passwordPlaceholder}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required={false}
            showIcon={false}
            leadingIcon
          />

          <div className="ak-auth-card__options ak-auth-card__options--end">
            <Link to="/passwort-vergessen" className="ak-auth-card__link">
              {t.forgotPassword}
            </Link>
          </div>

          {error ? <div className="ak-auth-alert ak-auth-alert--error">{error}</div> : null}

          <button type="submit" className="ak-auth-card__submit" disabled={loading}>
            {loading ? t.loading : t.signIn}
            {!loading ? <span aria-hidden="true">{isRtl ? '←' : '→'}</span> : null}
          </button>
        </form>

        <div className="ak-auth-card__or">
          <span>{t.authOr || 'or'}</span>
        </div>

        <button type="button" className="ak-auth-card__google" onClick={handleGoogle} disabled={loading}>
          <img src={iconGoogle} alt="" aria-hidden="true" />
          {t.googleSignIn}
        </button>

        <p className="ak-auth-card__footer">
          {t.noAccountShort || t.noAccount}{' '}
          <Link to={businessLogin ? '/registrieren/unternehmen' : '/registrieren/privat'}>{t.createAccount}</Link>
          <br />
          <Link to="/konto-auswaehlen" state={location.state}>{t.chooseAccountType}</Link>
        </p>
      </section>
    </AuthLayout>
  )
}

export default LoginPage
