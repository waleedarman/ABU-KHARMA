import { siteImages } from '@ak-site/site-assets.js'
import { useMemo, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'

const STEPS = [
  {
    image: siteImages['/images/home-heritage/selected-seeds.webp'],
    titleKey: 'storyJourneyStep1Title',
    textKey: 'storyJourneyStep1Text',
  },
  {
    image: siteImages['/images/home-heritage/oil-pressing.webp'],
    titleKey: 'storyJourneyStep2Title',
    textKey: 'storyJourneyStep2Text',
  },
  {
    image: siteImages['/images/home-heritage/gift-set-open-original.jpg'],
    titleKey: 'storyJourneyStep3Title',
    textKey: 'storyJourneyStep3Text',
  },
  {
    image: siteImages['/images/home-heritage/delivery-box.webp'],
    titleKey: 'storyJourneyStep4Title',
    textKey: 'storyJourneyStep4Text',
  },
]

function PathToGermany() {
  const { t, isRtl } = useLanguage()
  const [activeIndex, setActiveIndex] = useState(0)

  const steps = useMemo(
    () =>
      STEPS.map((step) => ({
        ...step,
        title: t[step.titleKey],
        text: t[step.textKey],
      })),
    [t],
  )

  const progress = steps.length > 1 ? activeIndex / (steps.length - 1) : 0

  return (
    <section id="qualitaet" className="ak-journey" aria-labelledby="ak-journey-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-journey__inner">
        <header className="ak-journey__header">
          <div className="ak-journey__title-row">
            <span className="ak-journey__gold-line" aria-hidden="true" />
            <h2 id="ak-journey-title" className="ak-journey__title">
              {t.storyJourneyTitle}
            </h2>
            <span className="ak-journey__gold-line" aria-hidden="true" />
          </div>
          <p className="ak-journey__subtitle">{t.storyJourneySubtitle}</p>
        </header>

        <div
          className="ak-journey__board"
          style={{ '--journey-progress': String(progress) }}
          onMouseLeave={() => setActiveIndex(0)}
        >
          <div className="ak-journey__rail" aria-hidden="true">
            <span className="ak-journey__rail-base" />
            <span className="ak-journey__rail-fill" />
          </div>

          <ol className="ak-journey__steps">
            {steps.map((step, index) => {
              const isActive = index === activeIndex
              const isReached = index <= activeIndex
              const number = String(index + 1).padStart(2, '0')

              return (
                <li
                  key={step.titleKey}
                  className={`ak-journey__step${isActive ? ' is-active' : ''}${isReached ? ' is-reached' : ''}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onFocus={() => setActiveIndex(index)}
                >
                  <button
                    type="button"
                    className="ak-journey__hit"
                    aria-current={isActive ? 'step' : undefined}
                    aria-label={`${number}. ${step.title}`}
                    onFocus={() => setActiveIndex(index)}
                  >
                    <span className="ak-journey__num">{number}</span>
                    <span className="ak-journey__photo">
                      <img src={step.image} alt="" />
                    </span>
                  </button>
                  <h3 className="ak-journey__step-title">{step.title}</h3>
                  <p className="ak-journey__step-text">{step.text}</p>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}

export default PathToGermany
