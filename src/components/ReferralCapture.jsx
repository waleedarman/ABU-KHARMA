import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Gift, X } from 'lucide-react'
import { ReferralService } from '../services'
import { useLanguage } from '../i18n/LanguageContext'
import './ReferralCapture.css'

function fill(template, vars = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''))
}

/** Persist invite ?ref= across any public route for 30 days; toast on valid invite. */
export default function ReferralCapture() {
  const location = useLocation()
  const { t, isRtl } = useLanguage()
  const [toast, setToast] = useState(null)
  const hideTimer = useRef(0)
  const requestId = useRef(0)

  useEffect(() => {
    const id = ++requestId.current
    let cancelled = false

    ;(async () => {
      const result = await ReferralService.captureInviteFromSearch(location.search)
      if (cancelled || id !== requestId.current || !result?.showToast) return

      const name = String(result.firstName || '').trim()
      const message = name
        ? fill(t.referralToastNamed || 'Invite from {name} is active.', { name })
        : t.referralToastActive || 'Invite activated. Sign in at checkout so your friend earns points.'

      window.clearTimeout(hideTimer.current)
      setToast({ message, code: result.code })
      hideTimer.current = window.setTimeout(() => setToast(null), 7200)
    })()

    return () => {
      cancelled = true
    }
  }, [location.search, t.referralToastActive, t.referralToastNamed])

  useEffect(
    () => () => {
      window.clearTimeout(hideTimer.current)
    },
    [],
  )

  if (!toast) return null

  return (
    <div className="ak-referral-toast" dir={isRtl ? 'rtl' : 'ltr'} role="status" aria-live="polite">
      <span className="ak-referral-toast__icon" aria-hidden="true">
        <Gift size={18} strokeWidth={1.75} />
      </span>
      <p className="ak-referral-toast__copy">{toast.message}</p>
      <button
        type="button"
        className="ak-referral-toast__close"
        aria-label={t.checkoutGateClose || 'Close'}
        onClick={() => {
          window.clearTimeout(hideTimer.current)
          setToast(null)
        }}
      >
        <X size={16} />
      </button>
    </div>
  )
}
