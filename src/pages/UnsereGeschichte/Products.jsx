import { ArrowRight, Droplet, Gift, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import nablusHeritage from '../../assets/site-images/home-heritage/nablus-heritage.webp'
import { getListedProducts } from '../../data/products'
import { useLanguage } from '../../i18n/LanguageContext'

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
    <div className="ak-kolektion__artwork" aria-label={t.storyCollectionHeritageAlt}>
      <div className="ak-kolektion__artwork-blob" />
      <div className="ak-kolektion__artwork-photo">
        <img src={nablusHeritage} alt={t.storyCollectionHeritageAlt} />
      </div>
      <svg className="ak-kolektion__foliage" viewBox="0 0 500 650" aria-hidden="true" focusable="false">
        <g className="ak-kolektion__foliage-red">
          <path className="ak-kolektion__stem" d="M28 316 C54 253 91 184 170 111" />
          <path d="M52 259 C19 244 2 215 4 188 C35 193 60 216 65 243 C62 249 57 255 52 259Z" />
          <path d="M76 217 C57 185 62 151 80 129 C103 155 107 185 91 213 C86 215 81 216 76 217Z" />
          <path d="M97 190 C103 155 128 130 158 123 C156 156 139 183 108 196 C104 194 100 192 97 190Z" />
          <path d="M112 163 C108 130 125 100 151 84 C161 115 152 145 126 167 C121 166 116 165 112 163Z" />
          <path d="M132 139 C144 107 174 88 205 88 C194 119 170 140 137 145 C135 143 133 141 132 139Z" />
          <path d="M57 266 C73 246 92 228 113 208" />
        </g>
        <g className="ak-kolektion__foliage-gold">
          <path className="ak-kolektion__stem" d="M465 502 C429 462 399 414 359 353" />
          <path d="M444 478 C461 449 488 435 500 438 C495 466 476 485 451 489 C448 486 446 482 444 478Z" />
          <path d="M417 443 C405 414 414 384 432 367 C447 393 444 420 424 444 C421 444 419 444 417 443Z" />
          <path d="M398 414 C373 394 364 364 371 340 C398 355 412 381 406 407 C403 410 401 412 398 414Z" />
          <path d="M382 384 C380 354 397 328 421 317 C426 346 415 371 390 387 C387 386 384 385 382 384Z" />
          <path d="M370 362 C348 341 344 310 354 288 C378 307 387 333 377 357 C375 359 372 361 370 362Z" />
          <path d="M451 488 C429 457 406 423 384 389" />
        </g>
        <g className="ak-kolektion__foliage-red ak-kolektion__foliage-small">
          <path className="ak-kolektion__stem" d="M375 566 C350 535 332 502 315 464" />
          <path d="M360 547 C375 527 397 519 416 524 C406 545 388 558 366 558 C364 554 362 551 360 547Z" />
          <path d="M343 519 C331 499 333 477 345 461 C359 480 360 501 347 520 C346 520 344 520 343 519Z" />
          <path d="M326 491 C308 477 301 455 306 437 C326 447 337 466 333 486 C331 488 329 490 326 491Z" />
          <path d="M366 557 C349 533 333 508 320 480" />
        </g>
      </svg>
      <p className="ak-kolektion__caption ak-kolektion__caption--top">{t.storyCollectionTopCaption}</p>
      <span className="ak-kolektion__caption-rule ak-kolektion__caption-rule--top" aria-hidden="true" />
      <p className="ak-kolektion__caption ak-kolektion__caption--bottom">{t.storyCollectionBottomCaption}</p>
      <span className="ak-kolektion__caption-rule ak-kolektion__caption-rule--bottom" aria-hidden="true" />
    </div>
  )
}

function Products() {
  const { t, isRtl } = useLanguage()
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
