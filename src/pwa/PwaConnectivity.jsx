import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import './PwaChrome.css'

export default function PwaConnectivity() {
  const { t, isRtl } = useLanguage()
  const [banner, setBanner] = useState(null)

  useEffect(() => {
    let hideTimer = null
    function show(kind) {
      clearTimeout(hideTimer)
      setBanner(kind)
      if (kind === 'online') {
        hideTimer = window.setTimeout(() => setBanner(null), 3200)
      }
    }
    function onOffline() {
      show('offline')
    }
    function onOnline() {
      show('online')
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      show('offline')
    }
    return () => {
      clearTimeout(hideTimer)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  if (!banner) return null

  const offline = banner === 'offline'
  return (
    <div className="ak-pwa-toast" dir={isRtl ? 'rtl' : 'ltr'} role="status" aria-live="polite">
      <div
        className={`ak-pwa-toast__inner ak-pwa-toast__inner--connectivity ${
          offline ? 'ak-pwa-toast__inner--offline' : 'ak-pwa-toast__inner--online'
        }`}
      >
        <div className="ak-pwa-toast__copy">
          <strong>{offline ? t.pwaOfflineTitle : t.pwaOnlineTitle}</strong>
          <p>{offline ? t.pwaOfflineLead : t.pwaOnlineLead}</p>
        </div>
        {offline ? null : (
          <button type="button" className="ak-pwa-toast__close" aria-label={t.pwaDismiss} onClick={() => setBanner(null)}>
            ×
          </button>
        )}
      </div>
    </div>
  )
}
