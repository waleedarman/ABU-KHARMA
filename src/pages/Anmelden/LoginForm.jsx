import { useState } from 'react'
import { Link } from 'react-router-dom'
import formDivider from '@ak-login/form-divider.png'
import iconEmail from '@ak-login/icon-email.png'
import iconPassword from '@ak-login/icon-password.png'
import iconEye from '@ak-login/icon-eye.png'
import iconGoogle from '@ak-login/icon-google.png'
import iconArrow from '@ak-login/icon-arrow.png'

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function handleSubmit(event) {
    event.preventDefault()
    // Auth backend is not connected; keep the form interactive without claiming success.
  }

  function handleGoogleClick(event) {
    event.preventDefault()
    // Google sign-in provider is not connected.
  }

  return (
    <section className="ak-login-card" aria-labelledby="ak-login-title">
      <h1 id="ak-login-title" className="ak-login-card__title">
        Anmelden
      </h1>

      <img
        src={formDivider}
        alt=""
        className="ak-login-card__divider"
        aria-hidden="true"
      />

      <p className="ak-login-card__subtitle">
        Greifen Sie auf Ihr Privat- oder Unternehmenskonto zu.
      </p>

      <form className="ak-login-card__form" onSubmit={handleSubmit} noValidate>
        <div className="ak-login-field">
          <label htmlFor="login-email" className="ak-login-field__label">
            <img src={iconEmail} alt="" className="ak-login-field__icon" aria-hidden="true" />
            <span>
              E-Mail-Adresse <span className="ak-login-field__required">*</span>
            </span>
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            className="ak-login-field__input"
            placeholder="Ihre E-Mail-Adresse eingeben"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>

        <div className="ak-login-field">
          <label htmlFor="login-password" className="ak-login-field__label">
            <img src={iconPassword} alt="" className="ak-login-field__icon" aria-hidden="true" />
            <span>
              Passwort <span className="ak-login-field__required">*</span>
            </span>
          </label>
          <div className="ak-login-field__password">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="ak-login-field__input"
              placeholder="Ihr Passwort eingeben"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              type="button"
              className="ak-login-field__toggle"
              aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
              onClick={() => setShowPassword((value) => !value)}
            >
              <img src={iconEye} alt="" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="ak-login-card__options">
          <label className="ak-login-card__remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            <span>Angemeldet bleiben</span>
          </label>
          <Link to="/passwort-vergessen" className="ak-login-card__forgot">
            Passwort vergessen?
          </Link>
        </div>

        <button type="submit" className="ak-login-card__submit">
          Anmelden
          <img src={iconArrow} alt="" aria-hidden="true" />
        </button>
      </form>

      <div className="ak-login-card__or" role="separator" aria-label="Oder fortfahren mit">
        <span>Oder fortfahren mit</span>
      </div>

      <button type="button" className="ak-login-card__google" onClick={handleGoogleClick}>
        <img src={iconGoogle} alt="" aria-hidden="true" />
        Mit Google anmelden
      </button>

      <p className="ak-login-card__register">
        Sie haben noch kein Konto?{' '}
        <Link to="/registrieren">Jetzt registrieren</Link>
      </p>
    </section>
  )
}

export default LoginForm
