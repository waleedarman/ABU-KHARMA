import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout, { MotifDivider } from './AuthLayout'
import PasswordField from './components/PasswordField'
import PasswordStrength from './components/PasswordStrength'
import { useLanguage } from '../../i18n/LanguageContext'
import { mockAuth, waitForAuthReady } from '../../auth/mockAuth'

function ResetPasswordPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [ready, setReady] = useState(false)
  const [hasSession, setHasSession] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await waitForAuthReady()
      // Give URL hash session detection a moment after redirect from the email link.
      await new Promise((resolve) => setTimeout(resolve, 250))
      const ok = await mockAuth.hasRecoverySession()
      if (!cancelled) {
        setHasSession(ok)
        setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    const next = {}
    if (password.length < 8) next.password = t.passwordTooShort
    if (password !== confirmPassword) next.confirmPassword = t.passwordMismatch
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    setError('')
    try {
      await mockAuth.resetPassword({ password })
      setSuccess(true)
      setTimeout(() => navigate('/anmelden'), 1600)
    } catch (err) {
      if (err.code === 'INVALID_RESET_TOKEN') {
        setError(t.resetLinkInvalid || t.genericError)
      } else {
        setError(t.genericError)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout brandTitle={t.resetTitle} brandText={t.resetSubtitle} variant="stack">
      <section className="ak-auth-card" aria-labelledby="reset-title">
        <div className="ak-auth-card__ornament">
          <MotifDivider />
        </div>
        <header className="ak-auth-card__head">
          <h1 id="reset-title" className="ak-auth-card__title">
            {success ? t.resetSuccessTitle : t.resetTitle}
          </h1>
          <p className="ak-auth-card__subtitle">
            {success ? t.resetSuccessText : t.resetSubtitle}
          </p>
        </header>

        {!ready ? (
          <p className="ak-auth-card__subtitle" style={{ marginTop: 18 }}>
            {t.loading}
          </p>
        ) : success ? (
          <div className="ak-auth-alert ak-auth-alert--success" style={{ marginTop: 18 }}>
            {t.resetSuccessText}
          </div>
        ) : !hasSession ? (
          <div className="ak-auth-alert ak-auth-alert--error" style={{ marginTop: 18 }}>
            {t.resetLinkInvalid}
            <p style={{ marginTop: 10 }}>
              <Link to="/passwort-vergessen">{t.forgotPassword}</Link>
            </p>
          </div>
        ) : (
          <form className="ak-auth-card__form" onSubmit={handleSubmit} noValidate>
            <div>
              <PasswordField
                id="reset-password"
                label={t.newPassword}
                placeholder={t.passwordPlaceholder}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
              />
              <PasswordStrength password={password} />
            </div>

            <PasswordField
              id="reset-confirm"
              label={t.confirmPassword}
              placeholder={t.confirmPasswordPlaceholder}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={errors.confirmPassword}
            />

            {error ? <div className="ak-auth-alert ak-auth-alert--error">{error}</div> : null}

            <button type="submit" className="ak-auth-card__submit" disabled={loading}>
              {loading ? t.loading : t.savePassword}
            </button>
          </form>
        )}

        <p className="ak-auth-card__footer">
          <Link to="/anmelden">{t.backToLogin}</Link>
        </p>
      </section>
    </AuthLayout>
  )
}

export default ResetPasswordPage
