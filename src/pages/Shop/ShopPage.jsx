import { homeCollectionImages, siteImages } from '@ak-site/site-assets.js'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { InventoryService, ProductService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './Shop.css'

function resolveCopy(product, t) {
  return {
    name: (product.nameKey && t[product.nameKey]) || product.name,
    desc: (product.shortDescKey && t[product.shortDescKey]) || product.shortDesc,
  }
}

function ShopPage() {
  const { t, isRtl } = useLanguage()
  const discoverLabel = (t.shopDiscover || '').replace(/\s*[→←]\s*$/u, '').trim()
  const [params, setParams] = useSearchParams()
  const query = (params.get('q') || '').trim().toLowerCase()
  const [products, setProducts] = useState(() => ProductService.list())

  useEffect(() => {
    let alive = true
    async function load() {
      const list = ProductService.list()
      const withStock = await Promise.all(
        list.map(async (product) => {
          const stocked = await ProductService.withStock(product.id)
          const total = Object.values(stocked?.stock || {}).reduce((sum, n) => sum + (Number(n) || 0), 0)
          return {
            ...product,
            ...(stocked || {}),
            inStock: product.active !== false && total > 0,
            priceFrom: stocked?.priceFrom || product.priceFrom,
          }
        }),
      )
      if (alive) setProducts(withStock)
    }
    load()
    return InventoryService.subscribe ? InventoryService.subscribe(() => load()) : undefined
  }, [])

  const filtered = useMemo(() => {
    let list = [...products]
    if (query) {
      list = list.filter((item) => {
        const copy = resolveCopy(item, t)
        const hay = `${copy.name} ${copy.desc} ${item.badge}`.toLowerCase()
        return hay.includes(query)
      })
    }
    return list
  }, [products, query, t])

  function clearSearch() {
    const next = new URLSearchParams(params)
    next.delete('q')
    setParams(next, { replace: true })
  }

  return (
    <main className="ak-shop ak-shop--heritage" dir={isRtl ? 'rtl' : 'ltr'}>
      <section className="ak-shop-intro" aria-label={t.shopBannerAria}>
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
          <h1 className="ak-shop-intro__title">{t.shopHeroTitle}</h1>
          <p className="ak-shop-intro__text">{t.shopHeroText}</p>
          {query ? (
            <button type="button" className="ak-shop-intro__clear" onClick={clearSearch}>
              {t.shopSearchClear ? t.shopSearchClear.replace('{q}', params.get('q') || '') : t.back}
            </button>
          ) : null}
        </div>
      </section>

      <section className="ak-shop-collection" aria-label={t.shopCatalogAria}>
        {filtered.length === 0 ? (
          <p className="ak-shop-collection__empty">{t.shopEmpty}</p>
        ) : (
          <ul className="ak-shop-collection__grid">
            {filtered.map((product, index) => {
              const copy = resolveCopy(product, t)
              return (
                <li
                  key={product.id}
                  className="ak-shop-product"
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  <Link to={`/shop/${product.slug}`} className="ak-shop-product__media">
                    <img
                      src={homeCollectionImages[product.id] || product.photo}
                      alt={product.sceneAlt || copy.name}
                      className="ak-shop-product__img"
                      style={{ objectPosition: 'center' }}
                    />
                    <span className="ak-shop-product__veil" aria-hidden="true" />
                    <span className="ak-shop-product__peek">{t.shopDiscover}</span>
                  </Link>
                  <div className="ak-shop-product__meta">
                    {product.priceFrom ? (
                      <p className="ak-shop-product__price">
                        {t.shopFrom} {product.priceFrom}
                      </p>
                    ) : null}
                    <h2 className="ak-shop-product__title">
                      <Link to={`/shop/${product.slug}`}>{copy.name}</Link>
                    </h2>
                    <p className="ak-shop-product__desc">{copy.desc}</p>
                    <Link to={`/shop/${product.slug}`} className="ak-shop-product__cta">
                      <span>{discoverLabel || t.shopDiscover}</span>
                      <span className="ak-shop-product__cta-arrow" aria-hidden="true">
                        {isRtl ? '←' : '→'}
                      </span>
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="ak-shop-tatreez" aria-hidden="true">
        <img src={siteImages['/images/products-v2/tatreez-border.webp']} alt="" />
      </div>
    </main>
  )
}

export default ShopPage
