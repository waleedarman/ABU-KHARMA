import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingBag, X } from 'lucide-react'
import { AbandonedCartService } from '../services'
import { useLanguage } from '../i18n/LanguageContext'
import './CartRecoveryBanner.css'

const copy = {
  de: {
    title: 'Ihr Warenkorb wartet',
    lead: 'Sie haben Artikel gespeichert. Bestellung jetzt abschließen?',
    complete: 'Bestellung abschließen',
    edit: 'Warenkorb öffnen',
    dismiss: 'Später',
  },
  en: {
    title: 'Your cart is waiting',
    lead: 'You still have items saved. Complete your order?',
    complete: 'Complete your order',
    edit: 'Open cart',
    dismiss: 'Later',
  },
  ar: {
    title: 'سلتك بانتظارك',
    lead: 'ما زالت لديك منتجات محفوظة. هل تكمل الطلب؟',
    complete: 'أكمل طلبك',
    edit: 'فتح السلة',
    dismiss: 'لاحقًا',
  },
}

export default function CartRecoveryBanner() {
  const { lang, isRtl } = useLanguage()
  const c = copy[lang] || copy.en
  const [state, setState] = useState({ show: false })

  useEffect(() => {
    const stop = AbandonedCartService.startAutoSync()
    let alive = true
    AbandonedCartService.getReminderState().then((next) => {
      if (alive) setState(next)
    })
    const t = setInterval(() => {
      AbandonedCartService.getReminderState().then((next) => {
        if (alive) setState(next)
      })
    }, 45000)
    return () => {
      alive = false
      clearInterval(t)
      stop?.()
    }
  }, [])

  if (!state.show || !state.lines?.length) return null

  return (
    <aside className="ak-cart-recovery" dir={isRtl ? 'rtl' : 'ltr'} role="status" aria-live="polite" aria-label={c.title}>
      <div className="ak-cart-recovery__inner">
        <span className="ak-cart-recovery__icon" aria-hidden="true">
          <ShoppingBag size={18} />
        </span>
        <div className="ak-cart-recovery__copy">
          <strong>{c.title}</strong>
          <p>
            {c.lead} · {state.subtotalLabel || ''} · {state.lines.length}{' '}
            {state.lines.map((l) => l.name).filter(Boolean).slice(0, 2).join(', ')}
          </p>
        </div>
        <div className="ak-cart-recovery__actions">
          <Link className="ak-cart-recovery__primary" to="/bestellung" state={{ intent: { fromCart: true } }}>
            {c.complete}
          </Link>
          <Link className="ak-cart-recovery__ghost" to="/warenkorb">
            {c.edit}
          </Link>
          <button
            type="button"
            className="ak-cart-recovery__close"
            aria-label={c.dismiss}
            onClick={() => {
              AbandonedCartService.dismissReminder()
              setState({ show: false })
            }}
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}
