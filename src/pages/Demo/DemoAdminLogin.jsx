import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAdminI18n } from '../Admin/useAdminI18n'
import { AdminAuth } from '../../services'
import '../Admin/AdminTheme.css'

function DemoAdminLogin() {
  const { t } = useAdminI18n()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    AdminAuth.signIn({
      email: AdminAuth.DEMO.email,
      password: AdminAuth.DEMO.password,
    }).then((result) => {
      if (!alive) return
      if (result?.ok) {
        navigate('/admin', { replace: true })
        return
      }
      setError(result?.reason === 'not_admin' ? t.adminNotAdmin || 'ليس حساب إدارة' : t.adminLoginError || 'فشل الدخول')
    })
    return () => {
      alive = false
    }
  }, [navigate, t])

  return (
    <main className="ak-admin-login" dir="rtl" lang="ar">
      <div className="ak-admin-login__card">
        <p className="ak-admin__eyebrow" style={{ marginBottom: 8 }}>
          {t.adminBrand} · {t.adminBrandSub}
        </p>
        <h1>{error ? t.adminLoginTitle || 'تسجيل الدخول' : t.adminDemoLoading}</h1>
        <p>{error || t.adminDemoLoadingHint}</p>
        {error ? (
          <Link to="/admin/anmelden" className="ak-admin-btn ak-admin-btn--primary" style={{ marginTop: 16, display: 'inline-flex' }}>
            {t.adminLoginSubmit || 'تسجيل الدخول'}
          </Link>
        ) : null}
      </div>
    </main>
  )
}

export default DemoAdminLogin