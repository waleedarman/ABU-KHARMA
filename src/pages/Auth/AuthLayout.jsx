import { siteImages } from '@ak-site/site-assets.js'
import { useLanguage } from '../../i18n/LanguageContext'
import './Auth.css'

const AUTH_LOGO = siteImages['/images/brand/logo-vertical.png']
const TATREEZ_MOTIF = siteImages['/images/auth/tatreez-motif.png']

function MotifDivider({ className = '' }) {
  return (
    <div className={`ak-auth-motif ${className}`} aria-hidden="true">
      <span className="ak-auth-motif__line" />
      <img src={TATREEZ_MOTIF} alt="" className="ak-auth-motif__emblem" />
      <span className="ak-auth-motif__line" />
    </div>
  )
}

function AuthLayout({ children, variant = 'split' }) {
  const { t, isRtl } = useLanguage()

  return (
    <main
      className={`ak-auth-page ak-auth-page--${variant}${isRtl ? ' is-rtl' : ''}`}
      style={{ backgroundImage: `url(${siteImages['/images/auth/login-background.webp']})` }}
    >
      <div className="ak-auth-page__veil" aria-hidden="true" />

      <div className="ak-auth-page__content">
        {variant === 'split' ? (
          <section className="ak-auth-brand" aria-label="Abu Kharma">
            <img src={AUTH_LOGO} alt="Abu Kharma Nablus — Since 1918" className="ak-auth-brand__logo" />
            <MotifDivider className="ak-auth-brand__motif" />
            <p className="ak-auth-brand__tagline">
              {t.authTagline || 'From Nablus to the world.'}
            </p>
          </section>
        ) : (
          <div className="ak-auth-brand-mini">
            <img src={AUTH_LOGO} alt="Abu Kharma Nablus — Since 1918" className="ak-auth-brand-mini__logo" />
          </div>
        )}

        <div className="ak-auth-page__form-wrap">{children}</div>
      </div>
    </main>
  )
}

export { MotifDivider }
export default AuthLayout
