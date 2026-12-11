import { Link } from 'react-router-dom'

function FeatureIcon({ type }) {
  if (type === 'drop') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M12 3c3.5 5 6 8.2 6 11a6 6 0 1 1-12 0c0-2.8 2.5-6 6-11Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      </svg>
    )
  }
  if (type === 'check') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8.5 12.2 11 14.7 15.5 9.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  if (type === 'nature') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 16c4-1 7-4 8-9 1 5 4 8 8 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M12 7v11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 20c0-6 4-8 4-12a4 4 0 1 0-8 0c0 4 4 6 4 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  )
}

function ProductCard({ product, to = `/shop/${product.slug}` }) {
  return (
    <article className={`ak-product-card ak-product-card--${product.buttonVariant}`}>
      <button type="button" className="ak-product-card__wish" aria-label="Zur Wunschliste">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8.2a3.8 3.8 0 0 1 7 2.6C19 15.6 12 20 12 20Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <div className="ak-product-card__media">
        <img src={product.image} alt={product.imageAlt} />
      </div>

      <div className="ak-product-card__body">
        <h3 className="ak-product-card__title">{product.name}</h3>
        <ul className="ak-product-card__features">
          {product.features.map((feature) => (
            <li key={feature.text}>
              <span className="ak-product-card__feature-icon">
                <FeatureIcon type={feature.icon} />
              </span>
              <span>{feature.text}</span>
            </li>
          ))}
        </ul>
        <p className="ak-product-card__price">ab {product.priceFrom}</p>
        <Link to={to} className="ak-product-card__btn">
          Produkt ansehen <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  )
}

export default ProductCard
