import { Link, useLocation } from 'react-router-dom'
import illustration from '@ak-home/ai-advisor-illustration.png'
import { useLanguage } from '../../i18n/LanguageContext'

function AiAdvisor() {
  const { t, isRtl } = useLanguage()
  const { pathname } = useLocation()
  const advisorTo = pathname.startsWith('/unternehmen') ? '/unternehmen/ki-berater' : '/ki-assistent'

  return (
    <section id="ki" className="ak-ai" aria-labelledby="ak-ai-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-ai__banner">
        <div className="ak-ai__brand">
          <img src={illustration} alt={t.storyAiIllustrationAlt} className="ak-ai__illustration" />
        </div>

        <div className="ak-ai__copy">
          <h2 id="ak-ai-title" className="ak-ai__title">
            {t.storyAiTitle}
          </h2>
          <p className="ak-ai__text">{t.storyAiText}</p>
        </div>

        <Link to={advisorTo} className="ak-ai__cta">
          {t.storyAiCta} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  )
}

export default AiAdvisor