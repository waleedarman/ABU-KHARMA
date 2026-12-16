import { Link, useLocation } from 'react-router-dom'
import homeHero from '@ak-home/home-hero-nablus.jpg'
import homeHeroChristmas from '../../assets/seasonal/christmas/hero-christmas-edition.webp'
import homeHeroChristmasMobile from '../../assets/seasonal/christmas/hero-christmas-mobile.webp'
import b2bHeroStill from '@ak-home/b2b-hero-still.jpg'
import tatreezMotif from '../../assets/site-images/auth/tatreez-motif.png'
import SeasonalSnow from '../../seasonal/SeasonalSnow'
import { useLanguage } from '../../i18n/LanguageContext'
import './HeroBusiness.css'
import './HeroHome.css'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'

function Hero() {
  const { t, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const { pathname } = useLocation()
  const onBusinessHome = pathname === '/unternehmen' || pathname === '/unternehmen/'

  if (onBusinessHome) {
    return (
      <section id="geschichte" className="ak-hero ak-hero--business" aria-labelledby="ak-hero-title" dir={isRtl ? 'rtl' : 'ltr'}>
        <div
          className="ak-hero__bg"
          style={{ backgroundImage: `url(${b2bHeroStill})` }}
          aria-hidden="true"
        />
        <div className="ak-hero__scrim" aria-hidden="true" />
        <div className="ak-hero__shade" aria-hidden="true" />

        <div className="ak-hero__content">
          <p className="ak-hero__eyebrow">{t.storyBizHeroEyebrow}</p>
          <h1 id="ak-hero-title" className="ak-hero__title">{t.storyBizHeroTitle}</h1>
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

  return (
    <section id="geschichte" className="ak-hero ak-hero--home" aria-labelledby="ak-hero-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <picture className="ak-hero__media" aria-hidden="true">
        {isChristmas && <source media="(max-width: 760px)" srcSet={homeHeroChristmasMobile} />}
        <img
          src={isChristmas ? homeHeroChristmas : homeHero}
          alt=""
          className="ak-hero__bg"
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </picture>

      {isChristmas && (
        <>
          <div className="ak-hero__seasonal-light" aria-hidden="true" />
          <SeasonalSnow density="hero" />
        </>
      )}

      <div className="ak-hero__content">
        <p className="ak-hero__eyebrow">{t.storyHeroEyebrow}</p>
        <h1 id="ak-hero-title" className="ak-hero__title">
          {t.storyHeroTitleLine1}
          <br />
          {t.storyHeroTitleLine2}
        </h1>
        <div className="ak-hero__rule" aria-hidden="true">
          <span />
          <img src={tatreezMotif} alt="" />
          <span />
        </div>
        <p className="ak-hero__subtitle">{t.storyHeroSubtitle}</p>

        <div className="ak-hero__actions">
          <Link to="/unsere-geschichte" className="ak-hero__btn ak-hero__btn--primary">
            {t.storyHeroStoryCta}
          </Link>
          <Link to="/unternehmen" className="ak-hero__btn ak-hero__btn--secondary">
            {t.storyHeroBusinessCta}
          </Link>
        </div>
      </div>
    </section>
  )
}

export default Hero
