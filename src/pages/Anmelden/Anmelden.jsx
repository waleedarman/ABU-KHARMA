import { siteImages } from '@ak-site/site-assets.js'
const logo = siteImages['/images/brand/logo-vertical.png']
import leaves from '@ak-login/corner-leaves.png'
import botanicalDivider from '@ak-login/botanical-divider.png'
import productPhoto from '@ak-login/login-product-nablus.png'
import flagDe from '@ak-login/flag-de.png'
import tatreez from '@ak-welcome/images/tatreez-border.png'
import LoginForm from './LoginForm'
import './Anmelden.css'

function Anmelden() {
  return (
    <main className="ak-login-page">
      <img
        src={leaves}
        alt=""
        className="ak-login-page__leaves"
        aria-hidden="true"
      />

      <button type="button" className="ak-login-page__lang" aria-label="Sprache: Deutsch">
        <img src={flagDe} alt="" className="ak-login-page__flag" aria-hidden="true" />
        <span>DE</span>
        <span className="ak-login-page__chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      <div className="ak-login-page__layout">
        <section className="ak-login-brand" aria-label="Willkommen">
          <img
            src={logo}
            alt="Abu Kharma Nablus — Since 1918"
            className="ak-login-brand__logo"
          />

          <h2 className="ak-login-brand__title">Willkommen zurück</h2>
          <p className="ak-login-brand__text">
            Melden Sie sich bei Ihrem ABU KHARMA Konto an.
          </p>

          <img
            src={botanicalDivider}
            alt=""
            className="ak-login-brand__divider"
            aria-hidden="true"
          />

          <div className="ak-login-brand__photo-wrap">
            <img
              src={productPhoto}
              alt="Schwarzkümmelöl, Samen und Blüte vor der Kulisse von Nablus"
              className="ak-login-brand__photo"
            />
          </div>
        </section>

        <div className="ak-login-page__form-wrap">
          <LoginForm />
        </div>
      </div>

      <img
        src={tatreez}
        alt=""
        className="ak-login-page__tatreez"
        aria-hidden="true"
      />
    </main>
  )
}

export default Anmelden
