import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout, { MotifDivider } from './AuthLayout'
import PasswordField from './components/PasswordField'
import PasswordStrength from './components/PasswordStrength'
import { useLanguage } from '../../i18n/LanguageContext'
import { mockAuth } from '../../auth/mockAuth'

function ResetPasswordPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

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
      const email = mockAuth.getPasswordResetEmail()
      await mockAuth.resetPassword({ email, password })
      setSuccess(true)
      setTimeout(() => navigate('/anmelden'), 1600)
    } catch (err) {
      if (err.code === 'USER_NOT_FOUND') {
        setError(t.genericError)
      } else if (err.code === 'INVALID_RESET_TOKEN') {
        setError(t.genericError)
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
        {success ? (
          <div className="ak-auth-alert ak-auth-alert--success" style={{ marginTop: 18 }}>
            {t.resetSuccessText}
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
