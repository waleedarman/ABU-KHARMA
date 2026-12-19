import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import {
  dismissInstallPrompt,
  isIosDevice,
  isStandaloneDisplay,
} from './pwaStorage'
import { PWA_OPEN_INSTALL } from './pwaInstallBus'
import './PwaChrome.css'

export default function PwaInstallPrompt() {
  const { t, isRtl } = useLanguage()
  const [deferred, setDeferred] = useState(null)
  const deferredRef = useRef(null)
  const [visible, setVisible] = useState(false)
  const [iosHint, setIosHint] = useState(false)
  const [manual, setManual] = useState(false)

  useEffect(() => {
    deferredRef.current = deferred
  }, [deferred])

  useEffect(() => {
    if (isStandaloneDisplay()) return undefined

    const onBip = (event) => {
      event.preventDefault()
      setDeferred(event)
      setIosHint(false)
      setVisible(true)
      setManual(false)
    }
    window.addEventListener('beforeinstallprompt', onBip)

    const onOpen = () => {
      if (isStandaloneDisplay()) return
      setManual(true)
      setIosHint(isIosDevice() || !deferredRef.current)
      setVisible(true)
    }
    window.addEventListener(PWA_OPEN_INSTALL, onOpen)

    const timer = window.setTimeout(() => {
      if (isStandaloneDisplay()) return
      try {
        if (localStorage.getItem('abu-kharma-pwa-install-dismissed')) return
      } catch {
        // ignore
      }
      if (isIosDevice()) {
        setIosHint(true)
        setVisible(true)
      }
    }, 14000)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBip)
      window.removeEventListener(PWA_OPEN_INSTALL, onOpen)
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    function onInstalled() {
      setVisible(false)
      setDeferred(null)
      setManual(false)
    }
    window.addEventListener('appinstalled', onInstalled)
    return () => window.removeEventListener('appinstalled', onInstalled)
  }, [])

  if (!visible || isStandaloneDisplay()) return null

  async function install() {
    if (!deferred) return
    deferred.prompt()
    try {
      await deferred.userChoice
    } catch {
      // ignore
    }
    setDeferred(null)
    setVisible(false)
    setManual(false)
    dismissInstallPrompt()
  }

  function dismiss() {
    dismissInstallPrompt()
    setVisible(false)
    setManual(false)
  }

  return (
    <div className="ak-pwa-install" dir={isRtl ? 'rtl' : 'ltr'} role="dialog" aria-label={t.pwaInstallTitle}>
      <div className="ak-pwa-install__card">
        <div className="ak-pwa-install__head">
          <img className="ak-pwa-install__icon" src="/pwa/icon-192.png" alt="" width="48" height="48" />
          <div>
            <h2 className="ak-pwa-install__title">{t.pwaInstallTitle}</h2>
            <p className="ak-pwa-install__lead">{t.pwaInstallLead}</p>
          </div>
          <button type="button" className="ak-pwa-toast__close" aria-label={t.pwaDismiss} onClick={dismiss}>
            <X size={16} />
          </button>
        </div>

        {iosHint || (manual && !deferred) ? (
          <div className="ak-pwa-install__ios">
            {isIosDevice() ? (
              <>
                <strong>{t.pwaIosTitle}</strong>
                <ol>
                  <li>{t.pwaIosStep1}</li>
                  <li>{t.pwaIosStep2}</li>
                  <li>{t.pwaIosStep3}</li>
                </ol>
              </>
            ) : (
              <p style={{ margin: 0 }}>{t.pwaInstallHowDesktop}</p>
            )}
          </div>
        ) : null}

        <div className="ak-pwa-install__actions">
          {deferred ? (
            <button type="button" className="ak-pwa-toast__btn ak-pwa-toast__btn--primary" onClick={install}>
              {t.pwaInstallAction}
            </button>
          ) : null}
          <button type="button" className="ak-pwa-toast__btn ak-pwa-toast__btn--ghost" onClick={dismiss}>
            {t.pwaInstallLater}
          </button>
        </div>
      </div>
    </div>
  )
}
