import { siteImages } from '@ak-site/site-assets.js'
import filteredPhoto from '@ak-shop/filtered-product.webp'
import unfilteredPhoto from '@ak-shop/unfiltered-product.webp'
import filteredBottle from '@ak-shop-products/filtered-bottle.png'
import unfilteredBottle from '@ak-shop-products/unfiltered-bottle.png'
import filteredStudio from '@ak-shop-products/filtered-product-photo.png'
import unfilteredStudio from '@ak-shop-products/unfiltered-product-photo.png'

const QIZHA_PHOTO = siteImages['/images/products-v2/qizha-paste.webp']
const OIL_PHOTO = siteImages['/images/products-v2/black-seed-oil.webp']
const GIFT_OPEN = siteImages['/images/products-v2/gift-set-open.webp']
const GIFT_DISPLAY = siteImages['/images/products-v2/gift-set-display.webp']
const GIFT_CLOSED = siteImages['/images/products-v2/gift-set-closed.webp']

/** Shared bottle sizes for oil SKUs (legacy + retail oil). */
export const PRODUCT_SIZES = [
  { id: '100', label: '100 ml', price: '7,90 €', priceValue: 7.9 },
  { id: '250', label: '250 ml', price: '12,90 €', priceValue: 12.9 },
  { id: '500', label: '500 ml', price: '22,90 €', priceValue: 22.9 },
]

/** Demo sizes for paste (configurable demonstration data). */
export const QIZHA_SIZES = [
  { id: '200g', label: '200 g', price: '14,90 €', priceValue: 14.9 },
  { id: '400g', label: '400 g', price: '24,90 €', priceValue: 24.9 },
]

/** Gift set sold as a single bundle unit. */
export const GIFT_SET_SIZES = [
  { id: 'set', label: 'Geschenkset', price: '39,90 €', priceValue: 39.9 },
]

export function getSizesForProduct(product) {
  if (product?.sizes?.length) return product.sizes
  return PRODUCT_SIZES
}

export function getSizeById(product, sizeId) {
  const sizes = getSizesForProduct(product)
  return sizes.find((item) => item.id === sizeId) || sizes[0] || PRODUCT_SIZES[1]
}

/**
 * Retail collection (listed) + legacy oil SKUs kept for carts, loyalty, and order history.
 * `listed: false` hides a product from the public shop grid without deleting it.
 */
export const PRODUCTS = [
  {
    id: 'qizha-paste',
    slug: 'qizha-paste',
    listed: true,
    badge: 'Qizha',
    variant: 'burgundy',
    category: 'qizha',
    name: 'Qizha – Schwarzkümmelpaste',
    nameKey: 'productQizhaName',
    shortDesc: 'Unsere traditionelle Schwarzkümmelpaste aus Nablus.',
    shortDescKey: 'productQizhaDesc',
    blurb: 'Handwerklich hergestellte Schwarzkümmelpaste aus Nablus – kräftig, authentisch und vielseitig in der Küche.',
    photo: QIZHA_PHOTO,
    gallery: [QIZHA_PHOTO],
    sceneAlt: 'Qizha Schwarzkümmelpaste Glas',
    priceFrom: '14,90 €',
    priceValue: 14.9,
    inStock: true,
    volume: '200 g',
    defaultSizeId: '200g',
    sizes: QIZHA_SIZES,
    objectPosition: '50% 55%',
    details:
      'Qizha ist unsere traditionelle Schwarzkümmelpaste aus Nablus – fein gemahlen und ohne unnötige Zusätze, für die arabische und mediterrane Küche.',
    highlights: ['Aus Nablus', 'Traditionelle Herstellung', 'Ideal zum Würzen und Streichen'],
    ingredients: 'Schwarzkümmelsamen (Nigella sativa), Sesam. Ohne künstliche Zusatzstoffe.',
    usage: 'Zum Würzen von Gerichten, als Aufstrich oder in Dips. Nach dem Öffnen kühl lagern.',
    storage: 'Kühl, trocken und lichtgeschützt aufbewahren. Nach dem Öffnen fest verschließen.',
    delivery: 'Versand innerhalb Deutschlands in der Regel in 2–4 Werktagen.',
  },
  {
    id: 'black-seed-oil',
    slug: 'black-seed-oil',
    listed: true,
    badge: 'Öl',
    variant: 'burgundy',
    category: 'schwarzkümmelöl',
    name: 'Schwarzkümmelöl',
    nameKey: 'productOilName',
    shortDesc: 'Schwarzkümmelöl – sorgfältig gewonnen.',
    shortDescKey: 'productOilDesc',
    blurb: 'Reines Schwarzkümmelöl aus Nablus – natürlich, hochwertig und sorgfältig gewonnen.',
    photo: OIL_PHOTO,
    gallery: [OIL_PHOTO],
    sceneAlt: 'Schwarzkümmelöl Flasche',
    priceFrom: '12,90 €',
    priceValue: 12.9,
    inStock: true,
    volume: '250 ml',
    defaultSizeId: '250',
    sizes: PRODUCT_SIZES,
    objectPosition: '50% 45%',
    details:
      'Unser Schwarzkümmelöl wird sorgfältig gewonnen und für den täglichen Gebrauch in Küche und Pflege abgefüllt.',
    highlights: ['Kaltgepresst', '100% natürlich aus Nablus', 'Drei Flaschengrößen'],
    ingredients: '100% Schwarzkümmelöl (Nigella sativa) aus Nablus. Ohne Zusatzstoffe.',
    usage: 'Ideal für Salate und die tägliche Küche. Bei Hautanwendung sparsam dosieren.',
    storage: 'Kühl, trocken und lichtgeschützt lagern. Nach dem Öffnen fest verschließen.',
    delivery: 'Versand innerhalb Deutschlands in der Regel in 2–4 Werktagen.',
  },
  {
    id: 'gift-set',
    slug: 'gift-set',
    listed: true,
    badge: 'Geschenkset',
    variant: 'burgundy',
    category: 'geschenkset',
    name: 'Qizha Geschenkset',
    nameKey: 'productGiftName',
    shortDesc: 'Ein besonderes Set mit Schwarzkümmelöl, Qizha und Rezeptideen.',
    shortDescKey: 'productGiftDesc',
    blurb: 'Das besondere Set mit Schwarzkümmelöl, Qizha und ausgewählten Rezeptideen – bereit zum Verschenken.',
    photo: GIFT_OPEN,
    gallery: [GIFT_OPEN, GIFT_DISPLAY, GIFT_CLOSED],
    sceneAlt: 'Qizha Geschenkset geöffnet',
    priceFrom: '39,90 €',
    priceValue: 39.9,
    inStock: true,
    volume: 'Set',
    defaultSizeId: 'set',
    sizes: GIFT_SET_SIZES,
    objectPosition: '50% 50%',
    bundleComponents: [
      { productId: 'black-seed-oil', label: 'Schwarzkümmelöl' },
      { productId: 'qizha-paste', label: 'Qizha-Paste' },
    ],
    details:
      'Das Qizha Geschenkset enthält Schwarzkümmelöl, Qizha-Paste und Rezeptideen in einer edlen Verpackung. Lagerbestand wird als fertiges Bundle geführt.',
    highlights: ['Öl + Qizha + Rezepte', 'Geschenkfertig', 'Limitierter Bundle-Bestand'],
    ingredients: 'Enthält die Inhalte von Schwarzkümmelöl und Qizha-Paste gemäß Etikettierung der Einzelprodukte.',
    usage: 'Ideal als Geschenk. Einzelprodukte wie auf den jeweiligen Etiketten beschrieben verwenden.',
    storage: 'Kühl und trocken lagern. Einzelprodukte nach dem Öffnen getrennt aufbewahren.',
    delivery: 'Versand innerhalb Deutschlands in der Regel in 2–4 Werktagen. Sichere Geschenkverpackung.',
  },

  // Legacy SKUs — kept for loyalty free bottle, old carts, and order history
  {
    id: 'gefiltert',
    slug: 'gefiltert',
    listed: false,
    badge: 'Gefiltert',
    variant: 'green',
    category: 'schwarzkümmelöl',
    name: 'Schwarzkümmelöl – Gefiltert',
    shortDesc: 'Milder Geschmack, klar und vielseitig.',
    blurb: 'Rein, mild und vielseitig – ideal für die tägliche Anwendung.',
    photo: filteredPhoto,
    gallery: [filteredPhoto, filteredStudio, filteredBottle],
    sceneAlt: 'Schwarzkümmelöl Gefiltert mit Verpackung',
    priceFrom: '12,90 €',
    priceValue: 12.9,
    inStock: true,
    volume: '250 ml',
    defaultSizeId: '250',
    sizes: PRODUCT_SIZES,
    details:
      'Unser gefiltertes Schwarzkümmelöl ist rein, mild und klar – ideal für den täglichen Gebrauch in der Küche und für die Pflege.',
    highlights: ['Milder, klarer Geschmack', 'Ideal für den täglichen Gebrauch', '100% natürlich aus Nablus'],
    ingredients:
      '100% kaltgepresstes Schwarzkümmelöl (Nigella sativa) aus Nablus. Ohne Zusatzstoffe, ohne Konservierungsstoffe.',
    usage:
      'Ideal für Salate, Dips und die tägliche Küche. Auch äußerlich sparsam auftragen. Vor der ersten Anwendung bei empfindlicher Haut einen Verträglichkeitstest durchführen.',
    storage:
      'Kühl, trocken und lichtgeschützt lagern. Nach dem Öffnen fest verschließen und innerhalb weniger Monate verbrauchen.',
    delivery:
      'Versand innerhalb Deutschlands in der Regel in 2–4 Werktagen. Sichere Verpackung zum Schutz der Flasche.',
  },
  {
    id: 'ungefiltert',
    slug: 'ungefiltert',
    listed: false,
    badge: 'Ungefiltert',
    variant: 'burgundy',
    category: 'schwarzkümmelöl',
    name: 'Schwarzkümmelöl – Ungefiltert',
    shortDesc: 'Intensiver Geschmack, besonders reich an natürlichen Inhaltsstoffen.',
    blurb: 'Ursprünglich, intensiv und reich an natürlichen Inhaltsstoffen.',
    photo: unfilteredPhoto,
    gallery: [unfilteredPhoto, unfilteredStudio, unfilteredBottle],
    sceneAlt: 'Schwarzkümmelöl Ungefiltert mit Verpackung',
    priceFrom: '12,90 €',
    priceValue: 12.9,
    inStock: true,
    volume: '250 ml',
    defaultSizeId: '250',
    sizes: PRODUCT_SIZES,
    details:
      'Unser ungefiltertes Schwarzkümmelöl bleibt in seiner natürlichen Form – intensiv im Geschmack und reich an wertvollen Pflanzenstoffen.',
    highlights: [
      'Intensiver, ursprünglicher Geschmack',
      'Reich an natürlichen Inhaltsstoffen',
      '100% natürlich aus Nablus',
    ],
    ingredients:
      '100% ungefiltertes, kaltgepresstes Schwarzkümmelöl (Nigella sativa) aus Nablus. Natürliche Trübung und Sediment möglich.',
    usage:
      'Für intensive Aromen in der Küche oder traditionelle Anwendungen. Vor Gebrauch leicht schütteln. Bei Hautanwendung sparsam dosieren.',
    storage:
      'Stehend, kühl und dunkel aufbewahren. Natürliche Ablagerungen sind unbedenklich und ein Zeichen der Ungefiltertheit.',
    delivery:
      'Versand innerhalb Deutschlands in der Regel in 2–4 Werktagen. Sichere Verpackung zum Schutz der Flasche.',
  },
]

export function getProductBySlug(slug) {
  return PRODUCTS.find((item) => item.slug === slug) || null
}

export function getProductById(id) {
  return PRODUCTS.find((item) => item.id === id) || null
}

export function getListedProducts() {
  return PRODUCTS.filter((item) => item.listed !== false)
}
