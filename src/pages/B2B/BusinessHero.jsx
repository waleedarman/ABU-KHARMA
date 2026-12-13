import { Link } from 'react-router-dom'
import homeHero from '@ak-home/home-hero-nablus.jpg'
import tatreezMotif from '../../assets/site-images/auth/tatreez-motif.png'
import { useLanguage } from '../../i18n/LanguageContext'
import '../UnsereGeschichte/HeroHome.css'

function BusinessHero() {
  const { t, isRtl } = useLanguage()

  return (
    <section id="geschichte" className="ak-hero ak-hero--home" aria-labelledby="ak-hero-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <img
        src={homeHero}
        alt=""
        className="ak-hero__bg"
        aria-hidden="true"
        loading="eager"
        fetchPriority="high"
        decoding="async"
      />

      <div className="ak-hero__content">
        <p className="ak-hero__eyebrow">{t.storyBizHeroEyebrow}</p>
        <h1 id="ak-hero-title" className="ak-hero__title">{t.storyBizHeroTitle}</h1>
        <div className="ak-hero__rule" aria-hidden="true">
          <span />
          <img src={tatreezMotif} alt="" />
          <span />
        </div>
        <p className="ak-hero__subtitle">{t.storyBizHeroSubtitle}</p>

        <div className="ak-hero__actions">
          <Link to="/unternehmen/produkte" className="ak-hero__btn ak-hero__btn--primary">
            {t.storyBizHeroProductsCta}
          </Link>
          <Link to="/unternehmen/anfrage" className="ak-hero__btn ak-hero__btn--secondary">
            {t.storyBizHeroRequestCta}
          </Link>
        </div>
      </div>
    </section>
  )
}

export default BusinessHero
