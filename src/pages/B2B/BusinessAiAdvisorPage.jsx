import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import aiSymbol from '@ak-ai/ai-symbol.png'
import sidebarNablus from '@ak-ai/sidebar-nablus.png'
import topLeaves from '@ak-ai/top-right-leaves.png'
import stillLife from '@ak-ai/bottom-right-still-life.png'
import recipesArt from '@ak-ai/recipes-card-art.png'
import applicationArt from '@ak-ai/application-card-art.png'
import wellnessArt from '@ak-ai/wellness-card-art.png'
import iconRecipes from '@ak-ai/icon-recipes.png'
import iconApplication from '@ak-ai/icon-application.png'
import iconWellness from '@ak-ai/icon-wellness.png'
import { useLanguage } from '../../i18n/LanguageContext'
import { AIBusinessService, AuthService, CommercialLeadService } from '../../services'
import '../AiChat/AiChatPage.css'
import './B2BTheme.css'

const INDUSTRIES = [
  {
    id: 'food',
    titleKey: 'b2bIndustryFood',
    text: 'Dressings, Spezialitäten, Würzöle',
    prompt: 'Lebensmittelproduktion: neues Premium-Produkt mit Schwarzkümmelöl aus Nablus',
    art: recipesArt,
    icon: iconRecipes,
  },
  {
    id: 'cosmetics',
    titleKey: 'b2bIndustryCosmetics',
    text: 'Seren, Face Oils, Clean Beauty',
    prompt: 'Kosmetik: Pflegeformel mit charakterstarkem Schwarzkümmelöl',
    art: wellnessArt,
    icon: iconWellness,
  },
  {
    id: 'haircare',
    titleKey: 'b2bIndustryHair',
    text: 'Haaröle, Seren, Leave-on',
    prompt: 'Haarpflege: Haaröl- oder Serumkonzept mit Schwarzkümmelöl',
    art: applicationArt,
    icon: iconApplication,
  },
  {
    id: 'personalcare',
    titleKey: 'b2bIndustryPersonal',
    text: 'Körperöle, Balms, Daily Care',
    prompt: 'Körperpflege: Körperöl oder Balm mit klarer Ölbasis',
    art: wellnessArt,
    icon: iconWellness,
  },
  {
    id: 'other',
    titleKey: 'b2bWhAppRetail',
    text: 'Eigenmarken & Distribution',
    prompt: 'Handel und Distribution: Eigenmarken-Konzept mit Schwarzkümmelöl',
    art: recipesArt,
    icon: iconRecipes,
  },
]

const SUGGESTIONS = [
  { id: 's1', label: 'Neues Produktkonzept', prompt: 'Wir möchten ein neues Produkt mit Schwarzkümmelöl entwickeln.' },
  { id: 's2', label: 'Rohstoffmenge schätzen', prompt: 'Schätzen Sie den Rohstoffbedarf für 1000 Liter Fertigware bei 3 % Ölanteil.' },
  { id: 's3', label: 'Gefiltert oder ungefiltert?', prompt: 'Welche Ölsorte passt besser für unser Sortiment?' },
]

const COPY = {
  b2bAiFoodConcept: 'Würzöle & Feinkost mit Nablus-Charakter',
  b2bAiFoodRole: 'Gefiltertes Öl als aromatisches Kernöl in Dressings oder Spezialitäten.',
  b2bAiFoodOpportunity: 'Differenzierung über Herkunft und milde Sensorik im Premium-Lebensmittelsegment.',
  b2bAiFoodConsider: 'Sensoriktests und Kennzeichnung vor Markteinführung prüfen.',
  b2bAiCosmeticsConcept: 'Pflegeformel mit intensiverem Ölprofil',
  b2bAiCosmeticsRole: 'Ungefiltertes Öl als charaktergebender Rohstoff.',
  b2bAiCosmeticsOpportunity: 'Authentische Herkunftsgeschichte für Clean-Beauty-Linien.',
  b2bAiCosmeticsConsider: 'Stabilität, Geruch und regulatorische Einstufung fachlich absichern.',
  b2bAiHairConcept: 'Haaröl- oder Serumkonzept',
  b2bAiHairRole: 'Schwarzkümmelöl als Anteil in Haaröl-Mischungen.',
  b2bAiHairOpportunity: 'Storytelling um Nablus und traditionelle Pflege.',
  b2bAiHairConsider: 'Verträglichkeit und Mischpartner in Laborversuchen klären.',
  b2bAiPersonalConcept: 'Körperpflege mit klarer Ölbasis',
  b2bAiPersonalRole: 'Gefiltertes Öl in Körperölen oder Balms.',
  b2bAiPersonalOpportunity: 'Ruhiges Sensorikprofil für tägliche Pflege.',
  b2bAiPersonalConsider: 'Konservierung und Packmittel auf Ölbasis abstimmen.',
  b2bAiOtherConcept: 'Eigenmarken- und Distributionskonzept',
  b2bAiOtherRole: 'Schwarzkümmelöl als differenzierender Rohstoff im Sortiment.',
  b2bAiOtherOpportunity: 'Abstimmung von Sorte und Menge auf Ihr Briefing.',
  b2bAiOtherConsider: 'Technische Validierung vor Serienentscheidung.',
}

function textFor(key, t) {
  return t[key] || COPY[key] || key
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function IconBubble() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5v5A3.5 3.5 0 0 1 15.5 15H11l-4 3.2V15H8.5A3.5 3.5 0 0 1 5 11.5v-5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconSend() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h12M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconSpark() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.5 13.8 9l5.7 1.2-4.4 3.7 1.3 5.6L12 16.8 7.6 19.5l1.3-5.6L4.5 10.2 10.2 9 12 3.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function detectIndustry(text) {
  const value = String(text || '').toLowerCase()
  if (/haar|hair/.test(value)) return 'haircare'
  if (/kosmetik|cosmetic|serum|beauty/.test(value)) return 'cosmetics'
  if (/körper|body|balm|personal/.test(value)) return 'personalcare'
  if (/handel|retail|distribution|eigenmarke/.test(value)) return 'other'
  if (/lebensmittel|food|dressing|küche|spezial/.test(value)) return 'food'
  return null
}

function parseVolume(text) {
  const match = String(text || '').match(/(\d+)\s*(?:liter|l\b)/i)
  return match ? Number(match[1]) : 1000
}

function parseInclusion(text) {
  const match = String(text || '').match(/(\d+[.,]?\d*)\s*%/)
  return match ? Number(String(match[1]).replace(',', '.')) : 3
}

function BusinessAiAdvisorPage() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [industry, setIndustry] = useState('food')
  const [status, setStatus] = useState('')
  const [messages, setMessages] = useState([])
  const [lastRec, setLastRec] = useState(null)

  const hasMessages = messages.length > 0
  const industryMeta = useMemo(
    () => INDUSTRIES.find((item) => item.id === industry) || INDUSTRIES[0],
    [industry],
  )

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, typing])

  function startNewChat() {
    setMessages([])
    setLastRec(null)
    setDraft('')
    setStatus('')
    setTyping(false)
    setSidebarOpen(false)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  async function sendMessage(rawText, forcedIndustry) {
    const text = (rawText ?? draft).trim()
    if (!text || typing) return

    const nextIndustry = forcedIndustry || detectIndustry(text) || industry
    setIndustry(nextIndustry)
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text },
    ])
    setDraft('')
    setTyping(true)
    setStatus('')

    const result = await AIBusinessService.generateRecommendation({
      industry: nextIndustry,
      productCategory: text,
      application: text,
      objective: text,
      productionVolumeLiters: parseVolume(text),
      inclusionPercent: parseInclusion(text),
    })

    setLastRec(result)
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: 'Hier ist eine strukturierte Demonstrationsempfehlung für Ihr Unternehmen.',
        recommendation: result,
        isDemo: true,
      },
    ])
    setTyping(false)
  }

  function onSubmit(event) {
    event.preventDefault()
    sendMessage()
  }

  function applyPrompt(prompt, nextIndustry) {
    if (nextIndustry) setIndustry(nextIndustry)
    sendMessage(prompt, nextIndustry)
  }

  async function saveRec(recommendation) {
    const rec = recommendation || lastRec
    if (!rec) return
    if (!AuthService.isB2BLoggedIn()) {
      AuthService.setAccountType('b2b')
      navigate('/anmelden', { state: { next: '/unternehmen/ki-berater', accountHint: 'b2b' } })
      return
    }
    const saved = await AIBusinessService.saveRecommendation(rec)
    setStatus(saved.ok ? t.b2bSaved : t.b2bWhSubmitFail)
  }

  async function requestSampleFromRec(recommendation) {
    const rec = recommendation || lastRec
    if (!rec) return
    if (!AuthService.isB2BLoggedIn()) {
      AuthService.setAccountType('b2b')
      navigate('/anmelden', {
        state: { next: '/unternehmen/grosshandel?intent=sample', accountHint: 'b2b' },
      })
      return
    }
    const user = AuthService.getCurrentUser()
    const result = await CommercialLeadService.createSample({
      variety: rec.suggestedVarietySlug,
      volumeMl: 250,
      application: rec.application || industryMeta.text,
      notes: `Aus KI-Empfehlung ${rec.id}`,
      companyName: user?.companyName || '',
      contactName: user?.contactName || '',
      email: user?.email || '',
      phone: user?.phone || '',
    })
    if (result.ok) navigate('/unternehmen/konto?tab=samples')
    else setStatus(t.b2bWhSubmitFail)
  }

  function startQuote(recommendation) {
    const rec = recommendation || lastRec
    if (!rec?.orderPrefill) return
    const { slug, liters, packagingId } = rec.orderPrefill
    navigate(`/unternehmen/grosshandel?intent=rfq&slug=${slug}&liters=${liters}&packaging=${packagingId}`)
  }

  return (
    <main className="ak-ai-page ak-ai-page--business">
      <button
        type="button"
        className="ak-ai-page__menu-btn"
        aria-label={t.b2bNavMenu}
        onClick={() => setSidebarOpen(true)}
      >
        ☰
      </button>

      <aside className={`ak-ai-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <img src={sidebarNablus} alt="" className="ak-ai-sidebar__bg" aria-hidden="true" />
        <div className="ak-ai-sidebar__inner">
          <button type="button" className="ak-ai-sidebar__new" onClick={startNewChat}>
            <IconPlus />
            Neue Unterhaltung
          </button>

          <button type="button" className="ak-ai-sidebar__active is-selected" onClick={startNewChat}>
            <IconBubble />
            <span>Abu Kharma Business AI</span>
          </button>

          <p className="ak-ai-sidebar__label">Branchen-Ideen</p>
          <ul className="ak-ai-sidebar__history">
            {INDUSTRIES.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={industry === item.id ? 'is-selected' : undefined}
                  onClick={() => applyPrompt(item.prompt, item.id)}
                >
                  <IconBubble />
                  <span>{t[item.titleKey] || item.id}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {sidebarOpen ? (
        <button
          type="button"
          className="ak-ai-page__scrim"
          aria-label="Menü schließen"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <section className="ak-ai-main">
        <img src={topLeaves} alt="" className="ak-ai-main__leaves" aria-hidden="true" />
        <img src={stillLife} alt="" className="ak-ai-main__still" aria-hidden="true" />

        <div className="ak-ai-main__scroll">
          {!hasMessages ? (
            <div className="ak-ai-welcome">
              <div className="ak-ai-welcome__badge-row">
                <img src={aiSymbol} alt="" className="ak-ai-welcome__symbol" />
                <span className="ak-ai-demo-badge">Demo · Business</span>
              </div>
              <h1 className="ak-ai-welcome__title">Abu Kharma Business AI</h1>
              <p className="ak-ai-welcome__subtitle">{t.b2bAiLead}</p>

              <div className="ak-ai-cards ak-ai-cards--business">
                {INDUSTRIES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="ak-ai-card"
                    onClick={() => applyPrompt(item.prompt, item.id)}
                  >
                    <div className="ak-ai-card__copy">
                      <img src={item.icon} alt="" className="ak-ai-card__icon" />
                      <h2>{t[item.titleKey] || item.id}</h2>
                      <p>{item.text}</p>
                    </div>
                    <img src={item.art} alt="" className="ak-ai-card__art" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="ak-ai-thread" aria-live="polite">
              {messages.map((message) => (
                <article key={message.id} className={`ak-ai-msg ak-ai-msg--${message.role}`}>
                  {message.role === 'assistant' ? (
                    <img src={aiSymbol} alt="" className="ak-ai-msg__avatar" />
                  ) : null}
                  <div className="ak-ai-msg__bubble">
                    {message.text ? <div className="ak-ai-msg__text">{message.text}</div> : null}
                    {message.recommendation ? (
                      <div className="ak-b2b-ai-rec">
                        <h3>{textFor(message.recommendation.conceptKey, t)}</h3>
                        <div className="ak-b2b-ai-rec__meta">
                          <span>
                            {message.recommendation.suggestedVarietySlug === 'ungefiltert'
                              ? t.b2bVarietyUnfiltered
                              : t.b2bVarietyFiltered}
                          </span>
                          {message.recommendation.suggestedLiters ? (
                            <span>{message.recommendation.suggestedLiters} L Rohstoff (Schätzung)</span>
                          ) : null}
                        </div>
                        <ul>
                          <li>
                            <strong>Rolle</strong>
                            {textFor(message.recommendation.roleKey, t)}
                          </li>
                          <li>
                            <strong>Chance</strong>
                            {textFor(message.recommendation.opportunityKey, t)}
                          </li>
                          <li>
                            <strong>Hinweise</strong>
                            {textFor(message.recommendation.considerKey, t)}
                          </li>
                        </ul>
                        <p className="ak-b2b-ai-rec__note">{t.b2bAiDisclaimer}</p>
                        <div className="ak-b2b-ai-rec__actions">
                          <button type="button" onClick={() => saveRec(message.recommendation)}>
                            {t.b2bAiSave}
                          </button>
                          <button type="button" onClick={() => requestSampleFromRec(message.recommendation)}>
                            Muster
                          </button>
                          <button
                            type="button"
                            className="is-primary"
                            onClick={() => startQuote(message.recommendation)}
                          >
                            Angebot
                          </button>
                          <Link to="/unternehmen/grosshandel">Großhandel</Link>
                        </div>
                      </div>
                    ) : null}
                    {message.isDemo ? <span className="ak-ai-msg__demo">Demo-Antwort</span> : null}
                  </div>
                </article>
              ))}
              {typing ? (
                <article className="ak-ai-msg ak-ai-msg--assistant">
                  <img src={aiSymbol} alt="" className="ak-ai-msg__avatar" />
                  <div className="ak-ai-msg__bubble ak-ai-msg__bubble--typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </article>
              ) : null}
              {status ? <p className="ak-b2b-ai-status">{status}</p> : null}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <div className="ak-ai-composer-wrap">
          <form className="ak-ai-composer" onSubmit={onSubmit}>
            <span className="ak-ai-composer__attach" aria-hidden="true">
              <IconSpark />
            </span>
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Beschreiben Sie Produkt, Branche oder Innovationsziel …"
              aria-label="Nachricht eingeben"
              disabled={typing}
            />
            <button
              type="submit"
              className="ak-ai-composer__send"
              aria-label="Senden"
              disabled={typing || !draft.trim()}
            >
              <IconSend />
            </button>
          </form>

          {!hasMessages ? (
            <div className="ak-ai-suggestions">
              {SUGGESTIONS.map((item) => (
                <button key={item.id} type="button" onClick={() => applyPrompt(item.prompt)}>
                  <IconSpark />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  )
}

export default BusinessAiAdvisorPage
