import { siteImages } from '@ak-site/site-assets.js'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'

function IconBread() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 11.5c0-3.2 3.1-5.8 7.5-5.8s7.5 2.6 7.5 5.8v5.2a1.8 1.8 0 0 1-1.8 1.8H6.3A1.8 1.8 0 0 1 4.5 16.7v-5.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M8 10.2v6.2M12 9.4v7M16 10.2v6.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconBowl() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12.5h14c-.4 3.4-3.2 5.5-7 5.5s-6.6-2.1-7-5.5Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.2 8.2c.5-1.2 1.4-1.8 2.3-1.4M12 6.2c.2-1.1 1-1.8 1.8-1.5M15.4 7.6c.6-1 1.5-1.4 2.2-.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconPin() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="11" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function BusinessDiscoverQizha() {
  const { t, isRtl } = useLanguage()
  const features = [
    { icon: <IconBread />, label: t.storyQizhaFeature1 },
    { icon: <IconBowl />, label: t.storyQizhaFeature2 },
    { icon: <IconPin />, label: t.storyQizhaFeature3 },
  ]

  return (
    <section id="qizha" className="ak-qizha" aria-labelledby="ak-qizha-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-qizha__photo">
        <img src={siteImages['/images/home-collection/qizha-food.webp']} alt={t.storyQizhaPhotoAlt} />
      </div>

      <div className="ak-qizha__copy">
        <p className="ak-qizha__eyebrow">
          <span className="ak-qizha__eyebrow-rule" aria-hidden="true" />
          {t.storyQizhaEyebrow}
          <span className="ak-qizha__eyebrow-rule" aria-hidden="true" />
        </p>
        <h2 id="ak-qizha-title" className="ak-qizha__title">
          {t.storyQizhaTitle}
        </h2>
        <p className="ak-qizha__lead">{t.storyQizhaLead}</p>

        <ul className="ak-qizha__features">
          {features.map((feature) => (
            <li key={feature.label}>
              <span className="ak-qizha__feature-icon">{feature.icon}</span>
              <span className="ak-qizha__feature-label">{feature.label}</span>
            </li>
          ))}
        </ul>

        <div className="ak-qizha__actions">
          <Link to="/unternehmen/produkte/qizha-paste" className="ak-qizha__cta">
            {t.storyQizhaCta}
          </Link>
        </div>
      </div>
    </section>
  )
}

export default BusinessDiscoverQizha
