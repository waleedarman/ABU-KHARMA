import { ArrowRight, Droplet, Gift, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getListedProducts } from '../../data/products'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'

const collectionCards = {
  'qizha-paste': {
    title: 'storyCollectionQizha',
    description: 'storyCollectionQizhaDesc',
    image: '/images/collection-redesign/qizha.webp',
    icon: Store,
  },
  'black-seed-oil': {
    title: 'storyCollectionOil',
    description: 'storyCollectionOilDesc',
    image: '/images/collection-redesign/black-seed-oil.webp',
    icon: Droplet,
  },
  'gift-set': {
    title: 'storyCollectionGift',
    description: 'storyCollectionGiftDesc',
    image: '/images/collection-redesign/qizha-gift-set.webp',
    icon: Gift,
  },
}

function HeritageArtwork({ t }) {
  return (
    <div className="ak-kolektion__artwork">
      <img
        className="ak-kolektion__artwork-full"
        src="/images/collection-redesign/heritage-artwork.webp"
        alt={t.storyCollectionHeritageAlt}
      />
      <p className="ak-kolektion__caption ak-kolektion__caption--top">{t.storyCollectionTopCaption}</p>
      <p className="ak-kolektion__caption ak-kolektion__caption--bottom">
        <span>{t.storyCollectionBottomCaption}</span>
        <span className="ak-kolektion__caption-line" aria-hidden="true" />
      </p>
    </div>
  )
}

function Products() {
  const { t, isRtl } = useLanguage()
  const { isChristmas } = useSeasonalTheme()
  const products = getListedProducts()

  return (
    <section id="produkte" className="ak-kolektion" aria-labelledby="ak-kolektion-title" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-kolektion__inner">
        <HeritageArtwork t={t} />

        <div className="ak-kolektion__intro">
          <span className="ak-kolektion__eyebrow">{t.storyCollectionEyebrow}</span>
          <h2 id="ak-kolektion-title" className="ak-kolektion__title">{t.storyCollectionHeading}</h2>
          <p className="ak-kolektion__subtitle">{t.storyCollectionDescription}</p>
          <Link to="/shop" className="ak-kolektion__main-cta">
            {t.storyCollectionCta}
            <ArrowRight aria-hidden="true" size={20} />
          </Link>
        </div>

        <ul className="ak-kolektion__grid">
          {products.map((product) => {
            const card = collectionCards[product.id]
            if (!card) return null
            const Icon = card.icon
            return (
              <li key={product.id} className="ak-kolektion__item">
                <Link to={`/shop/${product.slug}`} className="ak-kolektion__card" aria-label={`${t[card.title]} — ${t.storyCollectionSee}`}>
                  {isChristmas && <span className="ak-seasonal-product-badge ak-seasonal-product-badge--collection">{t.seasonalProductBadge}</span>}
                  <span className="ak-kolektion__icon"><Icon size={29} strokeWidth={1.9} aria-hidden="true" /></span>
                  <h3 className="ak-kolektion__name">{t[card.title]}</h3>
                  <p className="ak-kolektion__desc">{t[card.description]}</p>
                  <span className="ak-kolektion__media">
                    <img src={card.image} alt={t[`${card.title}Alt`] || t[card.title]} />
                  </span>
                  <span className="ak-kolektion__card-action">
                    <span className="ak-kolektion__arrow"><ArrowRight size={19} strokeWidth={2.4} aria-hidden="true" /></span>
                    <span className="ak-kolektion__card-label">{t.storyCollectionSee}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export default Products
