import { Link } from 'react-router-dom'
import packaging from '@ak-home/business-packaging.png'
import './B2BTheme.css'

function BusinessHomePage() {
  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <section className="ak-b2b-hero" aria-labelledby="b2b-home-title">
          <div>
            <p className="ak-b2b__eyebrow">Abu Kharma Business</p>
            <h1 id="b2b-home-title" className="ak-b2b__title">
              Schwarzkümmelöl für kommerzielle Partnerschaften.
            </h1>
            <p className="ak-b2b__lead">
              Direkte Versorgung aus Nablus nach Deutschland. Auftragsbezogene Produktion,
              kommerzielle Mengen und ein klarer Weg von Muster über Angebot bis zur Lieferung.
            </p>
            <div className="ak-b2b__actions">
              <Link to="/unternehmen/grosshandel" className="ak-b2b__btn ak-b2b__btn--primary">
                Zum Großhandel
              </Link>
              <Link to="/unternehmen/ki-berater" className="ak-b2b__btn ak-b2b__btn--ghost">
                KI-Innovationsberater
              </Link>
            </div>
            <p className="ak-b2b-note">
              Mengen, Preise und Kapazitäten sind Demonstrationswerte zur Planung — keine verbindlich
              freigegebenen Fertigungszusagen.
            </p>
          </div>
          <div className="ak-b2b-hero__media">
            <img src={packaging} alt="Kommerzielle Abu-Kharma-Verpackung" />
          </div>
        </section>

        <section className="ak-b2b-pillars" aria-label="Leistungen">
          <article>
            <h3>Direkt aus Nablus</h3>
            <p>Geplantes Liefermodell von der Produktion in Palästina bis zur Ankunft in Deutschland.</p>
          </article>
          <article>
            <h3>Produktion nach Auftrag</h3>
            <p>Kommerzielle Mengen werden für Ihr Unternehmen geplant — getrennt vom Einzelhandelslager.</p>
          </article>
          <article>
            <h3>Muster & Angebote</h3>
            <p>Muster anfordern oder ein Angebot einholen, bevor Sie eine Großbestellung aufgeben.</p>
          </article>
        </section>

        <section className="ak-b2b-cta-band">
          <div>
            <h2>Bereit für die nächste Charge?</h2>
            <p className="ak-b2b__lead" style={{ marginTop: 8 }}>
              Konfigurieren Sie Liter und Verpackungskonzept oder starten Sie mit einer Musteranfrage.
            </p>
          </div>
          <div className="ak-b2b__actions" style={{ marginTop: 0 }}>
            <Link to="/unternehmen/grosshandel" className="ak-b2b__btn ak-b2b__btn--primary">
              Großbestellung planen
            </Link>
            <Link to="/unternehmen/grosshandel?intent=sample" className="ak-b2b__btn ak-b2b__btn--ghost">
              Muster anfordern
            </Link>
          </div>
        </section>
      </div>
    </main>
  )
}

export default BusinessHomePage
