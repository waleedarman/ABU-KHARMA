import { siteImages } from '@ak-site/site-assets.js'
import { useMemo } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'

function IconFamily() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 20.5c-1.4-1.6-3.8-4.1-5.2-6.6C5.3 11.5 5 10 5 8.8A4.2 4.2 0 0 1 12 5.5a4.2 4.2 0 0 1 7 3.3c0 1.2-.3 2.7-1.8 5.1-1.4 2.5-3.8 5-5.2 6.6Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M9.2 10.2c.8-.9 1.7-1.2 2.8-.4M12.8 9.4c.7-.8 1.6-1 2.4-.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconCalendar() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="5.5" width="16" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 3.8v3.2M16 3.8v3.2M4 9.5h16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8.5 13h2M13.5 13h2M8.5 16.2h2M13.5 16.2h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconPin() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="11" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function Heritage() {
  const { t, isRtl } = useLanguage()

  const highlights = useMemo(
    () => [
      { icon: <IconFamily />, label: t.storyHeritageHighlightFamily },
      { icon: <IconCalendar />, label: t.storyHeritageHighlightSince },
      { icon: <IconPin />, label: t.storyHeritageHighlightLocation },
    ],
    [t],
  )

  return (
    <section id="wurzeln" className="ak-heritage" aria-labelledby="ak-heritage-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-heritage__skyline" aria-hidden="true">
        <img src={siteImages['/images/home-heritage/nablus-skyline-detail.webp']} alt="" />
      </div>

      <div className="ak-heritage__inner">
        <div className="ak-heritage__media">
          <img
            src={siteImages['/images/home-heritage/nablus-heritage.webp']}
            alt={t.storyHeritageCollageAlt}
            className="ak-heritage__collage"
          />
        </div>

        <div className="ak-heritage__content">
          <p className="ak-heritage__eyebrow">
            <span className="ak-heritage__eyebrow-rule" aria-hidden="true" />
            {t.storyHeritageEyebrow}
            <span className="ak-heritage__eyebrow-rule" aria-hidden="true" />
          </p>
          <h2 id="ak-heritage-title" className="ak-heritage__title">
            {t.storyHeritageTitle}
          </h2>
          <p className="ak-heritage__text">{t.storyHeritageText}</p>

          <ul className="ak-heritage__highlights">
            {highlights.map((item) => (
              <li key={item.label} className="ak-heritage__highlight">
                <span className="ak-heritage__icon">{item.icon}</span>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

export default Heritage
