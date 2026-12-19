import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { LogisticsAuth } from '../../services'
import { useLogisticsI18n } from './useLogisticsI18n'
import '../Admin/AdminTheme.css'

function LogisticsLoginPage() {
  const { t, tf } = useLogisticsI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState(LogisticsAuth.DEMO.email)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (LogisticsAuth.isLoggedIn()) {
    return <Navigate to="/logistics" replace />
  }

  async function onSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const result = await LogisticsAuth.signIn(email, password)
    setBusy(false)
    if (!result.ok) {
      setError(result.reason === 'not-logistics' ? t.logisticsLoginNotPartner : t.logisticsLoginFailed)
      return
    }
    navigate(location.state?.next || '/logistics', { replace: true })
  }

  return (
    <main className="ak-admin-login" dir="rtl" lang="ar">
      <div className="ak-admin-login__card">
        <p className="ak-admin__eyebrow" style={{ marginBottom: 8 }}>
          {t.adminBrand} · {t.logisticsBrandSub}
        </p>
        <h1>{t.logisticsLoginTitle}</h1>
        <p>{t.logisticsLoginLead}</p>
        <form className="ak-admin-form" style={{ marginTop: 20 }} onSubmit={onSubmit}>
          <div className="ak-admin-field">
            <label htmlFor="logistics-email">{t.email}</label>
            <input
              id="logistics-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          </div>
          <div className="ak-admin-field">
            <label htmlFor="logistics-pass">{t.password}</label>
            <input
              id="logistics-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
          {error ? <p className="ak-admin-error">{error}</p> : null}
          <button type="submit" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} style={{ width: '100%' }}>
            {busy ? t.logisticsLoggingIn : t.logisticsLoginSubmit}
          </button>
        </form>
        <p className="ak-admin-note">{tf('logisticsLoginDemo', { email: LogisticsAuth.DEMO.email })}</p>
      </div>
    </main>
  )
}

export default LogisticsLoginPage
