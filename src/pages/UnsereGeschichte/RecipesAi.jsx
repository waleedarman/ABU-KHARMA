import { siteImages } from '@ak-site/site-assets.js'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import './RecipesAiMobile.css'

function IconChef() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8.2 10.2c-1.4-.3-2.4-1.5-2.4-3 0-1.8 1.4-3.2 3.1-3.2.5 0 1 .1 1.4.4C11 3.5 12 3 13.1 3c1.7 0 3.1 1.2 3.3 2.8.4-.2.8-.3 1.3-.3 1.7 0 3.1 1.4 3.1 3.2 0 1.4-.9 2.6-2.2 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M7.5 10.5h9v2.2c0 1.4-.7 2.3-1.6 2.7v3.1H9.1v-3.1c-.9-.4-1.6-1.3-1.6-2.7v-2.2Z" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function IconPrep() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 13.2h14c-.5 3.6-3.5 5.8-7 5.8s-6.5-2.2-7-5.8Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.5 9.2c.6-1.4 1.6-2.2 2.6-1.7M12.2 7.4c.3-1.3 1.2-2 2.1-1.6M15.8 8.6c.7-1.1 1.7-1.5 2.4-.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconSpark() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2 13.7 8.8l5.8 1.2-4.5 3.8 1.4 5.7L12 16.7 7.6 19.5l1.4-5.7L4.5 10l5.8-1.2L12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconKitchenAi() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5.5" y="8" width="13" height="11" rx="3.2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="9.2" cy="13" r="1.1" fill="currentColor" />
      <circle cx="14.8" cy="13" r="1.1" fill="currentColor" />
      <path d="M9.5 16.2h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M9 5.2c.4-1.2 1.3-2 2.5-2s2.1.8 2.5 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M12 3.2v2.2M8.2 6.4l1.2 1.2M15.8 6.4l-1.2 1.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function IconFork() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8 3.5v6.2M11 3.5v6.2M5 3.5v6.2c0 1.7 1.3 3 3 3h0c1.7 0 3-1.3 3-3V3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M11 12.7V20.5M16.5 3.5v8.2c0 1.3.7 2.3 2 2.8V20.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function IconLeaf() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 18.5C7.5 9 14.2 5.2 20 4.5 19.2 11 14.8 17.5 5 18.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8.5 15.2 14 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function IconTips() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3.5c3.4 0 6 2.5 6 5.7 0 2.2-1.2 4-3 5.1V17H9v-2.7c-1.8-1.1-3-2.9-3-5.1 0-3.2 2.6-5.7 6-5.7Z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 20h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function IconArrow() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h12M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconChat() {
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

function advisorPathWithPrompt(basePath, prompt) {
  const params = new URLSearchParams({ prompt })
  return `${basePath}?${params.toString()}`
}

function RecipesAi() {
  const { t, isRtl } = useLanguage()
  const { pathname } = useLocation()
  const advisorTo = pathname.startsWith('/unternehmen') ? '/unternehmen/anfrage' : '/ki-assistent'

  const features = [
    { icon: <IconChef />, label: t.storyRecipesFeature1 },
    { icon: <IconPrep />, label: t.storyRecipesFeature2 },
    { icon: <IconSpark />, label: t.storyRecipesFeature3 },
  ]

  const recipes = [
    {
      src: siteImages['/images/home-recipes/qizha-yogurt.webp'],
      caption: t.storyRecipesCap1,
      alt: t.storyRecipesAlt1,
      prompt: t.storyRecipesPrompt1,
      wide: true,
    },
    {
      src: siteImages['/images/home-recipes/qizha-spread.webp'],
      caption: t.storyRecipesCap2,
      alt: t.storyRecipesAlt2,
      prompt: t.storyRecipesPrompt2,
    },
    {
      src: siteImages['/images/home-recipes/black-seed-oil-salad.webp'],
      caption: t.storyRecipesCap3,
      alt: t.storyRecipesAlt3,
      prompt: t.storyRecipesPrompt3,
    },
  ]

  const chips = [
    { label: t.storyRecipesChip1, prompt: t.storyRecipesChipPrompt1, icon: <IconFork /> },
    { label: t.storyRecipesChip2, prompt: t.storyRecipesChipPrompt2, icon: <IconLeaf /> },
    { label: t.storyRecipesChip3, prompt: t.storyRecipesChipPrompt3, icon: <IconTips /> },
  ]

  return (
    <section id="rezepte" className="ak-recipes" aria-labelledby="ak-recipes-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-recipes__wrap">
        <header className="ak-recipes__head">
          <p className="ak-recipes__eyebrow">
            <span className="ak-recipes__eyebrow-rule" aria-hidden="true" />
            {t.storyRecipesEyebrow}
          </p>
          <h2 id="ak-recipes-title" className="ak-recipes__title">
            {t.storyRecipesTitle}
          </h2>
          <p className="ak-recipes__lead">{t.storyRecipesLead}</p>

          <ul className="ak-recipes__features">
            {features.map((feature) => (
              <li key={feature.label}>
                <span className="ak-recipes__feature-icon">{feature.icon}</span>
                <span className="ak-recipes__feature-label">{feature.label}</span>
              </li>
            ))}
          </ul>
        </header>

        <div className="ak-recipes__grid">
          <div className="ak-recipes__mosaic">
            {recipes.map((item) => (
              <Link
                key={item.src}
                to={advisorPathWithPrompt(advisorTo, item.prompt)}
                className={`ak-recipes__card${item.wide ? ' is-wide' : ''}`}
              >
                <img src={item.src} alt={item.alt} />
                <span className="ak-recipes__card-shade" aria-hidden="true" />
                <span className="ak-recipes__card-content">
                  <span className="ak-recipes__card-title">{item.caption}</span>
                  {item.wide ? (
                    <span className="ak-recipes__card-cta">
                      {t.storyRecipesViewCta}
                      <span className="ak-recipes__card-cta-arrow" aria-hidden="true">
                        <IconArrow />
                      </span>
                    </span>
                  ) : (
                    <span className="ak-recipes__card-arrow" aria-hidden="true">
                      <IconArrow />
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>

          <aside className="ak-recipes__ai" aria-label={t.storyRecipesAiName}>
            <div className="ak-recipes__ai-head">
              <div className="ak-recipes__ai-avatar" aria-hidden="true">
                <IconKitchenAi />
              </div>
              <div>
                <strong>{t.storyRecipesAiName}</strong>
                <span>{t.storyRecipesAiMeta}</span>
              </div>
            </div>

            <div className="ak-recipes__ai-body">
              <p className="ak-recipes__ai-example-label">{t.storyRecipesAiExampleLabel}</p>
              <div className="ak-recipes__ai-sample">
                <span className="ak-recipes__ai-sample-icon" aria-hidden="true">
                  <IconKitchenAi />
                </span>
                <p>{t.storyRecipesAiSample}</p>
              </div>

              <div className="ak-recipes__chips">
                {chips.map((chip) => (
                  <Link key={chip.label} to={advisorPathWithPrompt(advisorTo, chip.prompt)} className="ak-recipes__chip">
                    <span className="ak-recipes__chip-icon" aria-hidden="true">
                      {chip.icon}
                    </span>
                    {chip.label}
                  </Link>
                ))}
              </div>
            </div>

            <Link to={advisorTo} className="ak-recipes__ai-cta">
              <IconChat />
              {t.storyRecipesAiCta}
              <span aria-hidden="true">→</span>
            </Link>
          </aside>
        </div>
      </div>
    </section>
  )
}

export default RecipesAi
