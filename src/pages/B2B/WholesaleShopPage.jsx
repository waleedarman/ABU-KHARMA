import { Link } from 'react-router-dom'
import packaging from '@ak-home/business-packaging.png'
import filteredPhoto from '@ak-shop/filtered-product.webp'
import unfilteredPhoto from '@ak-shop/unfiltered-product.webp'
import { useLanguage } from '../../i18n/LanguageContext'
import './B2BTheme.css'

const PRODUCTS = [
  {
    slug: 'gefiltert',
    photo: filteredPhoto,
    badgeKey: 'b2bVarietyFiltered',
    nameKey: 'b2bProductFilteredName',
    shortKey: 'b2bProductFilteredShort',
  },
  {
    slug: 'ungefiltert',
    photo: unfilteredPhoto,
    badgeKey: 'b2bVarietyUnfiltered',
    nameKey: 'b2bProductUnfilteredName',
    shortKey: 'b2bProductUnfilteredShort',
  },
]

function WholesaleShopPage() {
  const { t } = useLanguage()

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <section className="ak-b2b-intro" aria-labelledby="b2b-shop-title">
          <div className="ak-b2b-intro__copy">
            <p className="ak-b2b__eyebrow">{t.b2bShopEyebrow}</p>
            <h1 id="b2b-shop-title" className="ak-b2b__title">
              {t.b2bShopTitle}
            </h1>
            <p className="ak-b2b__lead">{t.b2bShopLead}</p>
            <p className="ak-b2b-note">{t.b2bShopSupplyNote}</p>
          </div>
          <div className="ak-b2b-intro__media">
            <img src={packaging} alt="" />
          </div>
        </section>

        <section className="ak-b2b-products" aria-label={t.b2bNavWholesale}>
          {PRODUCTS.map((product) => (
            <article key={product.slug} className="ak-b2b-product">
              <div className="ak-b2b-product__media">
                <img src={product.photo} alt="" />
              </div>
              <div>
                <p className="ak-b2b-product__badge">{t[product.badgeKey]}</p>
                <h2>{t[product.nameKey]}</h2>
                <p>{t[product.shortKey]}</p>
                <div className="ak-b2b-product__actions">
                  <Link to={`/unternehmen/bestellen/${product.slug}`} className="ak-b2b__btn ak-b2b__btn--primary">
                    {t.b2bCtaStart}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  )
}

export default WholesaleShopPage
