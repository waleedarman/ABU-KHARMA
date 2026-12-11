import { Link, useNavigate } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { PRODUCT_SIZES } from '../../data/products'
import { CartService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'

function ShopProductCard({ product }) {
  const { t, tf } = useLanguage()
  const navigate = useNavigate()
  const defaultSize =
    PRODUCT_SIZES.find((s) => s.id === product.defaultSizeId) || PRODUCT_SIZES[1]
  const [sizeId, setSizeId] = useState(defaultSize.id)
  const [note, setNote] = useState('')

  const size = useMemo(
    () => PRODUCT_SIZES.find((item) => item.id === sizeId) || defaultSize,
    [sizeId, defaultSize],
  )

  const stock = Number(product.stock?.[sizeId] ?? (product.inStock ? 99 : 0))
  const inStock = product.inStock !== false && stock > 0

  function addToCart(event) {
    event.preventDefault()
    if (!inStock) return
    CartService.add(product.id, 1, size.id)
    setNote(tf('pdpCartAdded', { qty: '1' }) || t.shopAdd)
    window.setTimeout(() => setNote(''), 1800)
  }

  function buyNow(event) {
    event.preventDefault()
    if (!inStock) return
    CartService.add(product.id, 1, size.id)
    navigate('/bestellung', { state: { fromCart: true } })
  }

  return (
    <article className="ak-cat-card ak-cat-card--grid ak-cat-card--simple">
      <div className="ak-cat-card__media">
        <Link to={`/shop/${product.slug}`} className="ak-cat-card__photo-link">
          <img src={product.photo} alt={product.sceneAlt} className="ak-cat-card__img" />
        </Link>
      </div>

      <div className="ak-cat-card__body">
        <Link to={`/shop/${product.slug}`} className="ak-cat-card__title-link">
          <h2 className="ak-cat-card__title">{product.name}</h2>
        </Link>
        <p className="ak-cat-card__desc">{product.shortDesc}</p>

        <div className="ak-cat-card__sizes" role="group" aria-label={t.pdpSize || 'Größe'}>
          {PRODUCT_SIZES.map((option) => {
            const optionStock = Number(product.stock?.[option.id] ?? (product.inStock ? 1 : 0))
            return (
              <button
                key={option.id}
                type="button"
                className={`ak-cat-card__size${sizeId === option.id ? ' is-active' : ''}`}
                onClick={() => setSizeId(option.id)}
                disabled={optionStock <= 0 && product.stock}
                aria-pressed={sizeId === option.id}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        <div className="ak-cat-card__row">
          <div>
            <p className="ak-cat-card__price">{size.price}</p>
            <p className="ak-cat-card__stock">
              {inStock ? t.pdpInStock || t.shopInStock : t.pdpOutOfStock || '—'}
            </p>
          </div>
        </div>

        <div className="ak-cat-card__actions">
          <button type="button" className="ak-cat-card__cart" onClick={addToCart} disabled={!inStock}>
            {t.shopAdd || t.pdpAddToCart}
          </button>
          <button type="button" className="ak-cat-card__buy" onClick={buyNow} disabled={!inStock}>
            {t.pdpBuyNow || 'Jetzt kaufen'}
          </button>
        </div>
        {note ? (
          <p className="ak-cat-card__note">
            {note} · <Link to="/warenkorb">{t.pdpOpenCart || t.navCart}</Link>
          </p>
        ) : null}
      </div>
    </article>
  )
}

export default ShopProductCard
