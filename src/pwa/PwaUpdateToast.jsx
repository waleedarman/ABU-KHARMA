import { useRegisterSW } from 'virtual:pwa-register/react'
import { useLanguage } from '../i18n/LanguageContext'
import './PwaChrome.css'

export default function PwaUpdateToast() {
  const { t, isRtl } = useLanguage()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      // Periodic update checks — safe for Vercel deploys
      window.setInterval(() => {
        registration.update().catch(() => {})
      }, 60 * 60 * 1000)
    },
  })

  if (!needRefresh) return null

  return (
    <div className="ak-pwa-toast" dir={isRtl ? 'rtl' : 'ltr'} role="status" aria-live="polite">
      <div className="ak-pwa-toast__inner">
        <div className="ak-pwa-toast__copy">
          <strong>{t.pwaUpdateTitle}</strong>
          <p>{t.pwaUpdateLead}</p>
        </div>
        <div className="ak-pwa-toast__actions">
          <button
            type="button"
            className="ak-pwa-toast__btn ak-pwa-toast__btn--primary"
            onClick={() => updateServiceWorker(true)}
          >
            {t.pwaUpdateAction}
          </button>
          <button
            type="button"
            className="ak-pwa-toast__btn ak-pwa-toast__btn--ghost"
            onClick={() => setNeedRefresh(false)}
          >
            {t.pwaDismiss}
          </button>
        </div>
      </div>
    </div>
  )
}
