import { siteImages } from '@ak-site/site-assets.js'
import { useId, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'

function FaqSection() {
  const { t, isRtl } = useLanguage()
  const baseId = useId()
  const [openIndex, setOpenIndex] = useState(0)

  const items = [
    { q: t.storyFaqQ1, a: t.storyFaqA1 },
    { q: t.storyFaqQ2, a: t.storyFaqA2 },
    { q: t.storyFaqQ3, a: t.storyFaqA3 },
    { q: t.storyFaqQ4, a: t.storyFaqA4 },
    { q: t.storyFaqQ5, a: t.storyFaqA5 },
    { q: t.storyFaqQ6, a: t.storyFaqA6 },
  ]

  return (
    <section id="faq" className="ak-faq" aria-labelledby="ak-faq-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-faq__shell">
        <div className="ak-faq__media" aria-hidden="true">
          <img src={siteImages['/images/home-faq/nablus-faq.webp']} alt="" />
        </div>

        <div className="ak-faq__content">
          <header className="ak-faq__head">
            <p className="ak-faq__eyebrow">
              <span className="ak-faq__eyebrow-rule" aria-hidden="true" />
              {t.storyFaqEyebrow}
              <span className="ak-faq__eyebrow-rule" aria-hidden="true" />
            </p>
            <h2 id="ak-faq-title" className="ak-faq__title">
              {t.storyFaqTitle}
            </h2>
          </header>

          <div className="ak-faq__list">
            {items.map((item, index) => {
              const isOpen = openIndex === index
              const panelId = `${baseId}-panel-${index}`
              const buttonId = `${baseId}-button-${index}`

              return (
                <div key={item.q} className={`ak-faq__item${isOpen ? ' is-open' : ''}`}>
                  <h3 className="ak-faq__question">
                    <button
                      type="button"
                      id={buttonId}
                      className="ak-faq__trigger"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIndex(isOpen ? -1 : index)}
                    >
                      <span>{item.q}</span>
                      <span className="ak-faq__icon" aria-hidden="true">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="ak-faq__panel"
                    hidden={!isOpen}
                  >
                    <p>{item.a}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

export default FaqSection
