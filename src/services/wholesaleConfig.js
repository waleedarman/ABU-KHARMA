/**
 * Central B2B wholesale demonstration configuration.
 * Not verified company MOQs, capacity, or final commercial pricing.
 */

export const COMMERCIAL_STATUS = {
  RECEIVED: 'eingegangen',
  REVIEW: 'wird_geprueft',
  CONFIRMED: 'bestaetigt',
  PRODUCTION: 'in_produktion',
  QC: 'qualitaetskontrolle',
  PACKAGING: 'verpackung',
  EXPORT: 'export_palaestina',
  TRANSPORT: 'internationaler_transport',
  CUSTOMS: 'zollabfertigung',
  ARRIVED_DE: 'in_deutschland',
  DELIVERED: 'zugestellt',
  CANCELLED: 'storniert',
  REJECTED: 'abgelehnt',
}

export const COMMERCIAL_STATUS_LABELS = {
  [COMMERCIAL_STATUS.RECEIVED]: 'Bestellung eingegangen',
  [COMMERCIAL_STATUS.REVIEW]: 'Wird geprüft',
  [COMMERCIAL_STATUS.CONFIRMED]: 'Bestellung bestätigt',
  [COMMERCIAL_STATUS.PRODUCTION]: 'In Produktion',
  [COMMERCIAL_STATUS.QC]: 'Qualitätskontrolle',
  [COMMERCIAL_STATUS.PACKAGING]: 'Verpackung',
  [COMMERCIAL_STATUS.EXPORT]: 'Export aus Palästina',
  [COMMERCIAL_STATUS.TRANSPORT]: 'Internationaler Transport',
  [COMMERCIAL_STATUS.CUSTOMS]: 'Zollabfertigung',
  [COMMERCIAL_STATUS.ARRIVED_DE]: 'In Deutschland angekommen',
  [COMMERCIAL_STATUS.DELIVERED]: 'Zugestellt',
  [COMMERCIAL_STATUS.CANCELLED]: 'Storniert',
  [COMMERCIAL_STATUS.REJECTED]: 'Administrativ abgelehnt',
}

/** Happy-path supply chain for seeded demo history (admin will drive live updates). */
export const COMMERCIAL_FULFILLMENT_FLOW = [
  COMMERCIAL_STATUS.RECEIVED,
  COMMERCIAL_STATUS.REVIEW,
  COMMERCIAL_STATUS.CONFIRMED,
  COMMERCIAL_STATUS.PRODUCTION,
  COMMERCIAL_STATUS.QC,
  COMMERCIAL_STATUS.PACKAGING,
  COMMERCIAL_STATUS.EXPORT,
  COMMERCIAL_STATUS.TRANSPORT,
  COMMERCIAL_STATUS.CUSTOMS,
  COMMERCIAL_STATUS.ARRIVED_DE,
  COMMERCIAL_STATUS.DELIVERED,
]

export const WHOLESALE_PRODUCTS = [
  {
    id: 'gefiltert-bulk',
    retailProductId: 'gefiltert',
    slug: 'gefiltert',
    variety: 'filtered',
    badgeKey: 'b2bVarietyFiltered',
    nameKey: 'b2bProductFilteredName',
    shortKey: 'b2bProductFilteredShort',
    detailKeys: ['b2bInfoFiltered1', 'b2bInfoFiltered2', 'b2bInfoStorage', 'b2bInfoPackaging', 'b2bInfoApplications'],
  },
  {
    id: 'ungefiltert-bulk',
    retailProductId: 'ungefiltert',
    slug: 'ungefiltert',
    variety: 'unfiltered',
    badgeKey: 'b2bVarietyUnfiltered',
    nameKey: 'b2bProductUnfilteredName',
    shortKey: 'b2bProductUnfilteredShort',
    detailKeys: ['b2bInfoUnfiltered1', 'b2bInfoUnfiltered2', 'b2bInfoStorage', 'b2bInfoPackaging', 'b2bInfoApplications'],
  },
]

/** Demonstration quantity presets (liters). */
export const QUANTITY_PRESETS_L = [20, 50, 100, 250, 500, 1000]

export const QUANTITY_RULES = {
  minLiters: 20,
  maxLiters: 5000,
  stepLiters: 1,
}

/**
 * Demonstration packaging concepts — not verified manufacturing SKUs.
 * compatibleMinLiters enforces simple quantity fit.
 */
export const PACKAGING_OPTIONS = [
  {
    id: 'canister-5l',
    labelKey: 'b2bPack5l',
    litersPerUnit: 5,
    noteKey: 'b2bPackDemoNote',
    compatibleMinLiters: 20,
  },
  {
    id: 'container-20l',
    labelKey: 'b2bPack20l',
    litersPerUnit: 20,
    noteKey: 'b2bPackDemoNote',
    compatibleMinLiters: 20,
  },
  {
    id: 'custom-commercial',
    labelKey: 'b2bPackCustom',
    litersPerUnit: null,
    noteKey: 'b2bPackCustomNote',
    compatibleMinLiters: 50,
  },
]

/**
 * Price tiers in euro cents per liter (demo estimates awaiting confirmation).
 * Avoid float currency math in UI by converting via helpers.
 */
export const PRICE_TIERS_CENTS_PER_LITER = [
  { minLiters: 20, maxLiters: 49, cents: 1850 },
  { minLiters: 50, maxLiters: 99, cents: 1720 },
  { minLiters: 100, maxLiters: 249, cents: 1590 },
  { minLiters: 250, maxLiters: 499, cents: 1480 },
  { minLiters: 500, maxLiters: 999, cents: 1390 },
  { minLiters: 1000, maxLiters: 5000, cents: 1290 },
]

/** Demo international freight estimate (cents), scaled coarsely by volume. */
export const SHIPPING_ESTIMATE = {
  baseCents: 18000,
  perLiterCents: 45,
  labelKey: 'b2bShippingEstimateNote',
}

export const PAYMENT_TERMS_DEMO = {
  id: 'net30-demo',
  labelKey: 'b2bPaymentTermsDemo',
}

export const BUSINESS_INDUSTRIES = [
  'food',
  'cosmetics',
  'haircare',
  'personalcare',
  'other',
]

export function centsToEuroLabel(cents, locale = 'de-DE') {
  const value = (Number(cents) || 0) / 100
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(value)
  } catch {
    return `${value.toFixed(2).replace('.', ',')} €`
  }
}

export function priceTierForLiters(liters) {
  const qty = Number(liters) || 0
  return (
    PRICE_TIERS_CENTS_PER_LITER.find((tier) => qty >= tier.minLiters && qty <= tier.maxLiters) ||
    PRICE_TIERS_CENTS_PER_LITER[0]
  )
}

export function estimateOrderCents(liters) {
  const qty = Math.max(0, Math.floor(Number(liters) || 0))
  const tier = priceTierForLiters(qty)
  const merchandiseCents = qty * tier.cents
  const shippingCents = SHIPPING_ESTIMATE.baseCents + qty * SHIPPING_ESTIMATE.perLiterCents
  return {
    liters: qty,
    unitCents: tier.cents,
    merchandiseCents,
    shippingCents,
    totalCents: merchandiseCents + shippingCents,
    tier,
  }
}

export function packagingCompatible(packagingId, liters) {
  const pack = PACKAGING_OPTIONS.find((item) => item.id === packagingId)
  if (!pack) return { ok: false, reason: 'unknown-packaging' }
  const qty = Number(liters) || 0
  if (qty < QUANTITY_RULES.minLiters || qty > QUANTITY_RULES.maxLiters) {
    return { ok: false, reason: 'quantity-range' }
  }
  if (qty < pack.compatibleMinLiters) {
    return { ok: false, reason: 'packaging-min' }
  }
  if (pack.litersPerUnit && qty % pack.litersPerUnit !== 0) {
    return { ok: false, reason: 'packaging-multiple', multiple: pack.litersPerUnit }
  }
  const units = pack.litersPerUnit ? qty / pack.litersPerUnit : null
  return { ok: true, packaging: pack, units }
}
