import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminAuth, AdminService } from '../../services'
import { EmptyState, Flash, PageHeader } from './AdminUi'

function AdminSettingsPage() {
  const { t } = useAdminI18n()
  const admin = AdminAuth.getAdmin()
  const [settings, setSettings] = useState(null)
  const [message, setMessage] = useState('')
  const [section, setSection] = useState('store')

  useEffect(() => {
    setSettings(AdminService.getSettings())
    return AdminService.subscribe(() => setSettings(AdminService.getSettings()))
  }, [])

  async function save() {
    await AdminService.updateSettings({
      store: { ...settings.store },
      lowStockThreshold: Number(settings.lowStockThreshold) || 15,
    })
    setMessage(t.adminSettingsSaved)
  }

  if (!settings) {
    return (
      <div className="ak-admin-surface">
        <EmptyState title={t.loading} description="" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t.adminSettingsTitle}
        description={t.adminSettingsLead}
        actions={
          section === 'store' ? (
            <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={save}>
              {t.save}
            </button>
          ) : null
        }
      />
      <Flash>{message}</Flash>

      <div className="ak-admin-settings">
        <nav className="ak-admin-settings__nav" aria-label={t.adminSettings}>
          <button type="button" className={section === 'store' ? 'is-active' : undefined} onClick={() => setSection('store')}>
            {t.adminStore}
          </button>
          <button
            type="button"
            className={section === 'profile' ? 'is-active' : undefined}
            onClick={() => setSection('profile')}
          >
            {t.adminProfile}
          </button>
          <button
            type="button"
            className={section === 'security' ? 'is-active' : undefined}
            onClick={() => setSection('security')}
          >
            {t.adminSecurity}
          </button>
        </nav>

        <section className="ak-admin-surface">
          <div className="ak-admin-surface__body">
            {section === 'store' ? (
              <div className="ak-admin-form" style={{ maxWidth: 420 }}>
                <div className="ak-admin-field">
                  <label>{t.adminFieldName}</label>
                  <input
                    value={settings.store?.name || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, store: { ...settings.store, name: e.target.value } })
                    }
                  />
                </div>
                <div className="ak-admin-field">
                  <label>{t.adminSupportEmail}</label>
                  <input
                    value={settings.store?.supportEmail || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, store: { ...settings.store, supportEmail: e.target.value } })
                    }
                  />
                </div>
                <div className="ak-admin-field">
                  <label>{t.adminLowStockThreshold}</label>
                  <input
                    type="number"
                    value={settings.lowStockThreshold}
                    onChange={(e) => setSettings({ ...settings, lowStockThreshold: e.target.value })}
                  />
                </div>
              </div>
            ) : null}

            {section === 'profile' ? (
              <dl className="ak-admin-dl">
                <dt>{t.adminFieldName}</dt>
                <dd>{admin?.name || '—'}</dd>
                <dt>{t.adminEmail}</dt>
                <dd>{admin?.email || '—'}</dd>
                <dt>{t.adminRole}</dt>
                <dd>{admin?.role || '—'}</dd>
              </dl>
            ) : null}

            {section === 'security' ? (
              <div>
                <p className="ak-admin-note" style={{ marginTop: 0 }}>
                  {t.adminSecurityNote1}
                </p>
                <p className="ak-admin-note">{t.adminSecurityNote2}</p>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}

export default AdminSettingsPage