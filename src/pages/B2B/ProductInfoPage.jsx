import { siteImages } from '@ak-site/site-assets.js'
import { ArrowRight, Droplet, Gift, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CommercialOrderService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import '../Shop/Shop.css'

const cardArt = {
  'qizha-paste': { image: '/images/collection-redesign/qizha.webp', icon: Store },
  'black-seed-oil': { image: '/images/collection-redesign/black-seed-oil.webp', icon: Droplet },
  'gift-set': { image: '/images/collection-redesign/qizha-gift-set.webp', icon: Gift },
}

function ProductInfoPage() {
  const { t, isRtl } = useLanguage()
  const products = CommercialOrderService.getProducts()

  return (
    <main className="ak-shop ak-shop--heritage" dir={isRtl ? 'rtl' : 'ltr'}>
      <section className="ak-shop-intro" aria-label={t.b2bNavProducts}>
        <img
          src={siteImages['/images/products-v2/leaf-shadow.webp']}
          alt=""
          className="ak-shop-intro__leaf"
          aria-hidden="true"
        />
        <div className="ak-shop-intro__inner">
          <img
            src={siteImages['/images/products-v2/heading-ornament.webp']}
            alt=""
            className="ak-shop-intro__ornament"
            aria-hidden="true"
          />
          <h1 className="ak-shop-intro__title">{t.b2bCatalogTitle}</h1>
          <p className="ak-shop-intro__text">{t.b2bCatalogBrowse}</p>
        </div>
      </section>

      <section className="ak-shop-collection" aria-label={t.b2bNavProducts}>
        <ul className="ak-shop-collection__grid">
          {products.map((product, index) => {
            const art = cardArt[product.id]
            const Icon = art?.icon || Store
            return (
              <li
                key={product.id}
                className="ak-shop-product"
                style={{ animationDelay: `${index * 90}ms` }}
              >
                <Link to={`/unternehmen/produkte/${product.slug}`} className="ak-shop-product__card">
                  <span className="ak-shop-product__icon" aria-hidden="true">
                    <Icon size={22} strokeWidth={1.9} />
                  </span>
                  <h2 className="ak-shop-product__title">{t[product.nameKey]}</h2>
                  <p className="ak-shop-product__desc">{t[product.shortKey]}</p>
                  <p className="ak-shop-product__price">
                    <span>{t.b2bCatalogMoq}</span>
                    <strong>{product.rule.minUnits} {t.b2bFieldUnits}</strong>
                  </p>
                  <p className="ak-shop-product__desc">{t.b2bPriceAfterReview}</p>
                  <span className="ak-shop-product__media">
                    <img
                      src={art?.image || product.catalog?.photo}
                      alt={t[product.nameKey]}
                      className="ak-shop-product__img"
                    />
                  </span>
                  <span className="ak-shop-product__action">
                    <span className="ak-shop-product__arrow" aria-hidden="true">
                      <ArrowRight size={15} strokeWidth={2.4} />
                    </span>
                    <span className="ak-shop-product__label">{t.b2bCatalogOpen}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="ak-shop-tatreez" aria-hidden="true">
        <img src={siteImages['/images/products-v2/tatreez-border.webp']} alt="" />
      </div>
    </main>
  )
}

export default ProductInfoPage
