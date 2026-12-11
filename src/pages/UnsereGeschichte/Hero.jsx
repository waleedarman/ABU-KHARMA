import { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import heroBackground from '@ak-home/hero-background.webp'
import iconLeaf from '@ak-home/hero-leaf.png'
import iconQuality from '@ak-home/hero-quality.png'
import iconPin from '@ak-home/hero-pin.png'
import { useLanguage } from '../../i18n/LanguageContext'

function Hero() {
  const { t, isRtl } = useLanguage()
  const { pathname } = useLocation()
  const onBusinessHome = pathname === '/unternehmen' || pathname === '/unternehmen/'
  const businessCta = onBusinessHome ? '/unternehmen/grosshandel' : '/unternehmen'
  const businessLabel = onBusinessHome ? t.storyHeroWholesaleCta : t.storyHeroBusinessCta

  const features = useMemo(
    () => [
      { icon: iconLeaf, label: t.storyHeroFeatNatural },
      { icon: iconQuality, label: t.storyHeroFeatTradition },
      { icon: iconPin, label: t.storyHeroFeatOrigin },
    ],
    [t],
  )

  return (
    <section id="geschichte" className="ak-hero" aria-labelledby="ak-hero-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <img src={heroBackground} alt="" className="ak-hero__bg" aria-hidden="true" />
      <div className="ak-hero__scrim" aria-hidden="true" />

      <div className="ak-hero__content">
        <p className="ak-hero__eyebrow">{t.storyHeroEyebrow}</p>
        <h1 id="ak-hero-title" className="ak-hero__title">
          {t.storyHeroTitleLine1}
          {t.storyHeroTitleLine2 ? (
            <>
              <br />
              {t.storyHeroTitleLine2}
            </>
          ) : null}
        </h1>
        <p className="ak-hero__subtitle">{t.storyHeroSubtitle}</p>

        <div className="ak-hero__actions">
          <Link to="/shop" className="ak-hero__btn ak-hero__btn--primary">
            {t.storyHeroShopCta}
          </Link>
          <Link to={businessCta} className="ak-hero__btn ak-hero__btn--secondary">
            {businessLabel}
          </Link>
        </div>

        <ul className="ak-hero__features">
          {features.map((item) => (
            <li key={item.label} className="ak-hero__feature">
              <img src={item.icon} alt="" className="ak-hero__feature-icon" />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default Hero