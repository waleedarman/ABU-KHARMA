import { siteImages } from '@ak-site/site-assets.js'
const logo = siteImages['/images/brand/logo-vertical.png']
import leaf from '@ak-account/left-leaf-decoration.png'
import divider from '@ak-account/heading-divider.png'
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

  return (
    <main className="ak-account-page" dir={isRtl ? 'rtl' : 'ltr'}>
      <img
        src={leaf}
        alt=""
        className="ak-account-page__leaf"
        aria-hidden="true"
      />

      <div className="ak-account-page__inner">
        <img
          src={logo}
          alt="Abu Kharma Nablus — Since 1918"
          className="ak-account-page__logo"
        />

        <h1 className="ak-account-page__title">{t.chooseAccountTitle}</h1>

        <img
          src={divider}
          alt=""
          className="ak-account-page__divider"
          aria-hidden="true"
        />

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
            onSelect={() => selectAccount('b2b')}
          />
        </div>
      </div>

      <img
        src={tatreez}
        alt=""
        className="ak-account-page__tatreez"
        aria-hidden="true"
      />
    </main>
  )
}

export default KontoAuswaehlen
