import { siteImages } from '@ak-site/site-assets.js'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'

function IconBulk() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 8.5 12 4.5l7.5 4v8.8L12 21.3 4.5 17.3V8.5Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 12.2v9M4.5 8.5 12 12.2 19.5 8.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function IconTerms() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 4.5h10a1.5 1.5 0 0 1 1.5 1.5v14L12 17.2 5.5 20V6A1.5 1.5 0 0 1 7 4.5Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 9h6M9 12.2h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconSupply() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 15.5h11.2V8.2H3.5v7.3Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M14.7 11.2h3.4l2.4 2.7v1.6H14.7" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="7.2" cy="17.6" r="1.6" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="17.2" cy="17.6" r="1.6" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function BusinessForBusiness() {
  const { t, isRtl } = useLanguage()

  const points = useMemo(
    () => [
      { icon: <IconBulk />, label: t.storyBizPointWholesale },
      { icon: <IconTerms />, label: t.storyBizPointTerms },
      { icon: <IconSupply />, label: t.storyBizPointSupply },
    ],
    [t],
  )

  return (
    <section id="unternehmen" className="ak-biz" aria-labelledby="ak-biz-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-biz__copy">
        <p className="ak-biz__eyebrow">
          {t.storyBizEyebrow}
          <span className="ak-biz__eyebrow-rule" aria-hidden="true" />
        </p>
        <h2 id="ak-biz-title" className="ak-biz__title">
          {t.storyBizTitle}
        </h2>
        <p className="ak-biz__lead">{t.storyBizLead}</p>

        <ul className="ak-biz__points">
          {points.map((point) => (
            <li key={point.label}>
              <span className="ak-biz__point-icon">{point.icon}</span>
              <span className="ak-biz__point-rule" aria-hidden="true" />
              <span className="ak-biz__point-label">{point.label}</span>
            </li>
          ))}
        </ul>

        <div className="ak-biz__actions">
          <Link to="/unternehmen/anfrage" className="ak-biz__cta">
            {t.storyBizHeroRequestCta}
          </Link>
        </div>
      </div>

      <div className="ak-biz__visual">
        <img src={siteImages['/images/home-business/business-wholesale.webp']} alt={t.storyBizPackagingAlt} />
        <span className="ak-biz__seam" aria-hidden="true" />
      </div>
    </section>
  )
}

export default BusinessForBusiness
