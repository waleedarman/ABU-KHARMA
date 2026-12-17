import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAdminI18n } from './useAdminI18n'
import { AdminAuth } from '../../services'
import './AdminTheme.css'

function AdminLoginPage() {
  const { t, tf } = useAdminI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState(AdminAuth.DEMO.email)
  const [password, setPassword] = useState(AdminAuth.DEMO.password)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (AdminAuth.isLoggedIn()) {
    return <Navigate to="/admin" replace />
  }

  async function onSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const result = await AdminAuth.signIn({ email, password })
    setBusy(false)
    if (!result.ok) {
      setError(result.reason === 'not_admin' ? t.adminLoginNotAdmin || t.adminLoginFailed : t.adminLoginFailed)
      return
    }
    navigate(location.state?.next || '/admin', { replace: true })
  }

  return (
    <main className="ak-admin-login" dir="rtl" lang="ar">
      <div className="ak-admin-login__card">
        <p className="ak-admin__eyebrow" style={{ marginBottom: 8 }}>
          {t.adminBrand} · {t.adminBrandSub}
        </p>
        <h1>{t.adminLoginTitle}</h1>
        <p>{t.adminLoginLead}</p>
        <form className="ak-admin-form" style={{ marginTop: 20 }} onSubmit={onSubmit}>
          <div className="ak-admin-field">
            <label htmlFor="admin-email">{t.email}</label>
            <input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="ak-admin-field">
            <label htmlFor="admin-pass">{t.password}</label>
            <input
              id="admin-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error ? <p className="ak-admin-error">{error}</p> : null}
          <button type="submit" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} style={{ width: '100%' }}>
            {busy ? t.adminLoggingIn : t.adminLoginSubmit}
          </button>
        </form>
        <p className="ak-admin-note">{tf('adminLoginDemo', { email: AdminAuth.DEMO.email })}</p>
      </div>
    </main>
  )
}

export default AdminLoginPage
