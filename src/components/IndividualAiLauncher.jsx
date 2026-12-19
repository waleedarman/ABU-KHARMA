import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { useSeasonalTheme } from '../seasonal/SeasonalThemeContext.js'
import './IndividualAiLauncher.css'

const excludedPaths = [
  '/bestellung',
  '/admin',
  '/unternehmen',
  '/anmelden',
  '/registrieren',
  '/passwort-',
  '/konto-auswaehlen',
  '/willkommensspiel',
  '/ki-assistent',
]

function AssistantMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path d="M5 5.5h14a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7l-5 3v-3H5A2.5 2.5 0 0 1 2.5 15V8A2.5 2.5 0 0 1 5 5.5Z" />
      <path d="m12 8 .8 2.2L15 11l-2.2.8L12 14l-.8-2.2L9 11l2.2-.8L12 8Z" />
    </svg>
  )
}

export default function IndividualAiLauncher() {
  const { t, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => setOpen(false), [location.pathname])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  if (excludedPaths.some((path) => location.pathname.startsWith(path))) return null

  const recipeHref = `/ki-assistent?prompt=${encodeURIComponent(t.aiWidgetRecipePrompt)}`
  const businessHref = `/ki-assistent?prompt=${encodeURIComponent(t.aiWidgetBusinessPrompt)}`
  const bizBenefitsHref = `/ki-assistent?prompt=${encodeURIComponent(t.aiWidgetBizBenefitsPrompt)}`
  const supplyHref = `/ki-assistent?prompt=${encodeURIComponent(t.aiWidgetSupplyPrompt)}`
  const deliveryHref = `/ki-assistent?prompt=${encodeURIComponent(t.aiWidgetDeliveryPrompt)}`

  return (
    <div className={`ak-ai-launcher${isChristmas ? ' is-christmas' : ''}${open ? ' is-open' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      {open && (
        <section className="ak-ai-launcher__panel" id="ak-ai-launcher-panel" role="dialog" aria-label={t.aiBrandName} aria-modal="false">
          <header className="ak-ai-launcher__header">
            <div className="ak-ai-launcher__brand-mark"><AssistantMark /></div>
            <div className="ak-ai-launcher__heading">
              <strong>{t.aiBrandName}</strong>
              <span><i aria-hidden="true" />{t.aiWidgetReady}</span>
            </div>
            <button className="ak-ai-launcher__close" type="button" onClick={() => setOpen(false)} aria-label={t.aiWidgetCloseLabel}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
            </button>
          </header>
          <p className="ak-ai-launcher__message">{t.aiWidgetMessage}</p>
          <div className="ak-ai-launcher__suggestions">
            <Link to={recipeHref} onClick={() => setOpen(false)}>{t.aiWidgetRecipe}<span aria-hidden="true">↗</span></Link>
            <Link to={businessHref} onClick={() => setOpen(false)}>{t.aiWidgetBusiness}<span aria-hidden="true">↗</span></Link>
            <Link to={bizBenefitsHref} onClick={() => setOpen(false)}>{t.aiWidgetBizBenefits}<span aria-hidden="true">↗</span></Link>
            <Link to={supplyHref} onClick={() => setOpen(false)}>{t.aiWidgetSupply}<span aria-hidden="true">↗</span></Link>
            <Link to={deliveryHref} onClick={() => setOpen(false)}>{t.aiWidgetDelivery}<span aria-hidden="true">↗</span></Link>
          </div>
          <Link className="ak-ai-launcher__cta" to="/ki-assistent" onClick={() => setOpen(false)}>
            <AssistantMark />{t.aiWidgetCta}<span aria-hidden="true">→</span>
          </Link>
        </section>
      )}
      <button
        className="ak-ai-launcher__button"
        type="button"
        aria-label={open ? t.aiWidgetCloseLabel : t.aiWidgetOpenLabel}
        aria-expanded={open}
        aria-controls="ak-ai-launcher-panel"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <svg className="ak-ai-launcher__x" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg> : <AssistantMark />}
        {!open && <span className="ak-ai-launcher__ping" aria-hidden="true" />}
      </button>
    </div>
  )
}
