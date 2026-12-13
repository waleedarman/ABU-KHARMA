import { useLocation } from 'react-router-dom'
import { siteImages } from '@ak-site/site-assets.js'
const logo = siteImages['/images/brand/logo-vertical.png']
import tatreez from '@ak-account/palestinian-tatreez.png'
import b2cPhoto from '@ak-account/b2c-black-seed-oil.png'
import b2bPhoto from '@ak-account/b2b-black-seeds.png'
import b2cIcon from '@ak-account/b2c-account-icon.png'
import b2bIcon from '@ak-account/b2b-account-icon.png'
import AccountCard from './AccountCard'
import { setAccountType } from '../../auth/mockAuth'
import { useLanguage } from '../../i18n/LanguageContext'
import './KontoAuswaehlen.css'

function selectAccount(type) {
  setAccountType(type)
}

function KontoAuswaehlen() {
  const { t, isRtl } = useLanguage()
  const location = useLocation()
  const passed = location.state && typeof location.state === 'object' ? location.state : {}

  return (
    <main
      className="ak-account-page"
      dir={isRtl ? 'rtl' : 'ltr'}
      style={{ backgroundImage: `url(${siteImages['/images/auth/login-background.webp']})` }}
    >
      <div className="ak-account-page__veil" aria-hidden="true" />
      <div className="ak-account-page__inner">
        <div className="ak-account-page__content">
          <section className="ak-account-page__copy">
            <img
              src={logo}
              alt="Abu Kharma Nablus — Since 1918"
              className="ak-account-page__logo"
            />
          </section>

          <section className="ak-account-page__choices">
            <h1 className="ak-account-page__title">{t.chooseAccountTitle}</h1>
            <p className="ak-account-page__subtitle">{t.chooseAccountSubtitle}</p>
            <div className="ak-account-page__cards">
              <AccountCard
                photo={b2cPhoto}
                photoAlt={t.chooseAccountB2CPhotoAlt}
                icon={b2cIcon}
                iconAlt=""
                title={t.chooseAccountB2CTitle}
                badge="B2C"
                description={t.chooseAccountB2CDesc}
                buttonLabel={t.chooseAccountB2CButton}
                to="/anmelden"
                state={{ ...passed, accountHint: 'b2c' }}
                onSelect={() => selectAccount('b2c')}
              />
              <AccountCard
                photo={b2bPhoto}
                photoAlt={t.chooseAccountB2BPhotoAlt}
                icon={b2bIcon}
                iconAlt=""
                title={t.chooseAccountB2BTitle}
                badge="B2B"
                description={t.chooseAccountB2BDesc}
                buttonLabel={t.chooseAccountB2BButton}
                to="/anmelden"
                state={{ ...passed, accountHint: 'b2b' }}
                onSelect={() => selectAccount('b2b')}
              />
            </div>
          </section>
        </div>
      </div>

      <img src={tatreez} alt="" className="ak-account-page__tatreez" aria-hidden="true" />
    </main>
  )
}

export default KontoAuswaehlen
