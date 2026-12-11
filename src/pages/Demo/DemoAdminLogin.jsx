import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAdminI18n } from '../Admin/useAdminI18n'
import { AdminAuth } from '../../services'
import '../Admin/AdminTheme.css'

function DemoAdminLogin() {
  const { t } = useAdminI18n()
  const navigate = useNavigate()

  useEffect(() => {
    AdminAuth.signIn({
      email: AdminAuth.DEMO.email,
      password: AdminAuth.DEMO.password,
    }).then(() => navigate('/admin', { replace: true }))
  }, [navigate])

  return (
    <main className="ak-admin-login" dir="rtl" lang="ar">
      <div className="ak-admin-login__card">
        <p className="ak-admin__eyebrow" style={{ marginBottom: 8 }}>
          {t.adminBrand} · {t.adminBrandSub}
        </p>
        <h1>{t.adminDemoLoading}</h1>
        <p>{t.adminDemoLoadingHint}</p>
      </div>
    </main>
  )
}

export default DemoAdminLogin