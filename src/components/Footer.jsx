import { siteImages } from '@ak-site/site-assets.js'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import './Footer.css'

const logo = siteImages['/images/brand/logo-horizontal.png']
const tatreez = siteImages['/images/products-v2/tatreez-border.webp']

function Footer() {
  const { t, isRtl } = useLanguage()

  return (
    <footer className={`ak-footer${isRtl ? ' is-rtl' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      <img src={tatreez} alt="" className="ak-footer__tatreez" aria-hidden="true" />

      <div className="ak-footer__inner">
        <div className="ak-footer__brand">
          <img src={logo} alt="ABU KHARMA Nablus — Since 1918" className="ak-footer__logo" />
          <p className="ak-footer__motto">{t.footerMotto}</p>
        </div>

        <div className="ak-footer__col">
          <h3 className="ak-footer__heading">{t.footerShop}</h3>
          <ul className="ak-footer__list">
            <li>
              <Link to="/shop/qizha-paste">{t.footerQizhaShort || t.footerQizha}</Link>
            </li>
            <li>
              <Link to="/shop/black-seed-oil">{t.footerOil}</Link>
            </li>
            <li>
              <Link to="/shop/gift-set">{t.footerGift}</Link>
            </li>
          </ul>
        </div>

        <div className="ak-footer__col">
          <h3 className="ak-footer__heading">{t.footerService}</h3>
          <ul className="ak-footer__list">
            <li>
              <Link to="/unsere-geschichte#faq">{t.footerFaq}</Link>
            </li>
            <li>
              <Link to="/unsere-geschichte#qualitaet">{t.footerShipping}</Link>
            </li>
            <li>
              <Link to="/treueprogramm">{t.navLoyalty}</Link>
            </li>
          </ul>
        </div>

        <div className="ak-footer__col">
          <h3 className="ak-footer__heading">{t.footerAbout}</h3>
          <ul className="ak-footer__list">
            <li>
              <Link to="/unsere-geschichte#wurzeln">{t.footerHistory}</Link>
            </li>
            <li>
              <Link to="/unsere-geschichte#rezepte">{t.footerRecipes}</Link>
            </li>
            <li>
              <Link to="/unternehmen">{t.footerBusiness}</Link>
            </li>
          </ul>
        </div>

        <div className="ak-footer__col">
          <h3 className="ak-footer__heading">{t.footerMore}</h3>
          <ul className="ak-footer__list">
            <li>
              <Link to="/ki-assistent">{t.footerAi}</Link>
            </li>
            <li>
              <Link to="/unternehmen">{t.footerBusinessCustomers}</Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  )
}

export default Footer
