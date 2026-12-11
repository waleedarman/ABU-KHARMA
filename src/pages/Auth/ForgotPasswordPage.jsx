import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthLayout, { MotifDivider } from './AuthLayout'
import { useLanguage } from '../../i18n/LanguageContext'
import { mockAuth } from '../../auth/mockAuth'
import { isValidEmail } from '../../auth/validation'

function ForgotPasswordPage() {
  const { t } = useLanguage()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!isValidEmail(email)) {
      setFieldError(t.invalidEmail)
      return
    }
    setFieldError('')
    setLoading(true)
    setError('')
    try {
      await mockAuth.requestPasswordReset(email)
      setSent(true)
    } catch {
      setError(t.genericError)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout brandTitle={t.forgotTitle} brandText={t.forgotSubtitle} variant="stack">
      <section className="ak-auth-card" aria-labelledby="forgot-title">
        <div className="ak-auth-card__ornament">
          <MotifDivider />
        </div>
        <header className="ak-auth-card__head">
          <h1 id="forgot-title" className="ak-auth-card__title">
            {sent ? t.resetSentTitle : t.forgotTitle}
          </h1>
          <p className="ak-auth-card__subtitle">{sent ? t.resetSentText : t.forgotSubtitle}</p>
        </header>

        {sent ? (
          <div className="ak-auth-alert ak-auth-alert--success">{t.resetSentText}</div>
        ) : (
          <form className="ak-auth-card__form" onSubmit={handleSubmit} noValidate>
            <div className={`ak-auth-field${fieldError ? ' has-error' : ''}`}>
              <label htmlFor="forgot-email" className="ak-auth-field__label">
                {t.email}
              </label>
              <input
                id="forgot-email"
                type="email"
                className="ak-auth-field__input"
                placeholder={t.emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {fieldError ? <p className="ak-auth-field__error">{fieldError}</p> : null}
            </div>

            {error ? <div className="ak-auth-alert ak-auth-alert--error">{error}</div> : null}

            <button type="submit" className="ak-auth-card__submit" disabled={loading}>
              {loading ? t.loading : t.sendResetLink}
            </button>
          </form>
        )}

        <p className="ak-auth-card__footer">
          <Link to="/anmelden">{t.backToLogin}</Link>
          {sent ? (
            <>
              {' · '}
              <Link to="/passwort-zuruecksetzen">{t.resetTitle}</Link>
            </>
          ) : null}
        </p>
      </section>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
