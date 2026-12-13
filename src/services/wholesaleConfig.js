/**
 * B2B commercial configuration.
 * Sizes come from the retail catalog. MOQ, carton capacity, weights, and
 * commercial unit prices are configurable demonstration values — not verified
 * company commercial terms.
 */

import { GIFT_SET_SIZES, PRODUCT_SIZES, QIZHA_SIZES } from '../data/products'
import { getDb } from './mockDb'

export const COMMERCIAL_STATUS = {
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  AWAITING_CLARIFICATION: 'awaiting_clarification',
  AWAITING_LOGISTICS: 'awaiting_logistics_quotation',
  PREPARING_OFFER: 'preparing_commercial_offer',
  OFFER_SENT: 'offer_sent',
  REVISION_REQUESTED: 'revision_requested',
  OFFER_ACCEPTED: 'offer_accepted',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
  CONFIRMED: 'confirmed',
  IN_PRODUCTION: 'in_production',
  PACKAGING: 'packaging',
  READY_FOR_PICKUP: 'ready_for_pickup',
  AWAITING_SUPPLIER: 'awaiting_supplier_confirmation',
  AWAITING_LOGISTICS_CHANGE: 'awaiting_logistics_change_approval',
  COLLECTED: 'collected',
  EXPORT_PREPARATION: 'export_preparation',
  IN_TRANSIT: 'in_transit',
  CUSTOMS: 'customs_clearance',
  ARRIVED_DE: 'arrived_in_germany',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',

  /** Legacy aliases so older admin/seed code keeps compiling. */
  RECEIVED: 'pending_review',
  REVIEW: 'pending_review',
  PRODUCTION: 'in_production',
  QC: 'packaging',
  EXPORT: 'export_preparation',
  TRANSPORT: 'in_transit',
}

export const COMMERCIAL_STATUS_LABELS = {
  draft: 'Entwurf',
  pending_review: 'In Prüfung',
  awaiting_clarification: 'Rückfrage offen',
  awaiting_logistics_quotation: 'Logistikangebot ausstehend',
  preparing_commercial_offer: 'Angebot in Vorbereitung',
  offer_sent: 'Angebot gesendet',
  revision_requested: 'Änderung angefragt',
  offer_accepted: 'Angebot angenommen',
  awaiting_confirmation: 'Bestätigung ausstehend',
  confirmed: 'Bestätigt',
  in_production: 'In Produktion',
  packaging: 'Verpackung',
  ready_for_pickup: 'Abholbereit',
  awaiting_supplier_confirmation: 'Logistikbestätigung ausstehend',
  awaiting_logistics_change_approval: 'Kundenfreigabe für Logistikänderung',
  collected: 'Abgeholt',
  export_preparation: 'Exportvorbereitung',
  in_transit: 'Im Transport',
  customs_clearance: 'Zollabfertigung',
  arrived_in_germany: 'In Deutschland angekommen',
  out_for_delivery: 'In Zustellung',
  delivered: 'Zugestellt',
  completed: 'Abgeschlossen',
  rejected: 'Abgelehnt',
  cancelled: 'Storniert',
  eingegangen: 'In Prüfung',
  wird_geprueft: 'In Prüfung',
  bestaetigt: 'Bestätigt',
  in_produktion: 'In Produktion',
  qualitaetskontrolle: 'Verpackung',
  verpackung: 'Verpackung',
  export_palaestina: 'Exportvorbereitung',
  internationaler_transport: 'Im Transport',
  zollabfertigung: 'Zollabfertigung',
  in_deutschland: 'In Deutschland angekommen',
  zugestellt: 'Zugestellt',
  storniert: 'Storniert',
  abgelehnt: 'Abgelehnt',
}

export const COMMERCIAL_STATUS_LABELS_I18N = {
  de: COMMERCIAL_STATUS_LABELS,
  en: {
    draft: 'Draft',
    pending_review: 'Pending review',
    awaiting_clarification: 'Awaiting clarification',
    awaiting_logistics_quotation: 'Awaiting logistics quotation',
    preparing_commercial_offer: 'Preparing commercial offer',
    offer_sent: 'Offer sent',
    revision_requested: 'Revision requested',
    offer_accepted: 'Offer accepted',
    awaiting_confirmation: 'Awaiting confirmation',
    confirmed: 'Confirmed',
    in_production: 'In production',
    packaging: 'Packaging',
    ready_for_pickup: 'Ready for pickup',
    awaiting_supplier_confirmation: 'Awaiting supplier confirmation',
    awaiting_logistics_change_approval: 'Awaiting logistics change approval',
    collected: 'Collected',
    export_preparation: 'Export preparation',
    in_transit: 'In transit',
    customs_clearance: 'Customs clearance',
    arrived_in_germany: 'Arrived in Germany',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    completed: 'Completed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
  },
  ar: {
    draft: 'مسودة',
    pending_review: 'قيد المراجعة',
    awaiting_clarification: 'بانتظار التوضيح',
    awaiting_logistics_quotation: 'بانتظار عرض الشحن',
    preparing_commercial_offer: 'إعداد العرض التجاري',
    offer_sent: 'أُرسل العرض',
    revision_requested: 'طُلب تعديل',
    offer_accepted: 'قُبل العرض',
    awaiting_confirmation: 'بانتظار التأكيد',
    confirmed: 'مؤكد',
    in_production: 'قيد الإنتاج',
    packaging: 'التعبئة',
    ready_for_pickup: 'جاهز للاستلام',
    awaiting_supplier_confirmation: 'بانتظار تأكيد المورّد',
    awaiting_logistics_change_approval: 'بانتظار موافقة العميل على تعديل الشحن',
    collected: 'تم الاستلام من المصنع',
    export_preparation: 'تجهيز التصدير',
    in_transit: 'قيد النقل',
    customs_clearance: 'التخليص الجمركي',
    arrived_in_germany: 'وصل إلى ألمانيا',
    out_for_delivery: 'قيد التوصيل',
    delivered: 'تم التسليم',
    completed: 'مكتمل',
    rejected: 'مرفوض',
    cancelled: 'ملغى',
  },
}

export const COMMERCIAL_STAGES = [
  'review',
  'offer',
  'agreement',
  'preparation',
  'shipping',
]

export const COMMERCIAL_FULFILLMENT_FLOW = [
  COMMERCIAL_STATUS.PENDING_REVIEW,
  COMMERCIAL_STATUS.PREPARING_OFFER,
  COMMERCIAL_STATUS.OFFER_SENT,
  COMMERCIAL_STATUS.AWAITING_CONFIRMATION,
  COMMERCIAL_STATUS.CONFIRMED,
  COMMERCIAL_STATUS.IN_PRODUCTION,
  COMMERCIAL_STATUS.AWAITING_SUPPLIER,
  COMMERCIAL_STATUS.COLLECTED,
  COMMERCIAL_STATUS.IN_TRANSIT,
  COMMERCIAL_STATUS.CUSTOMS,
  COMMERCIAL_STATUS.OUT_FOR_DELIVERY,
  COMMERCIAL_STATUS.DELIVERED,
  COMMERCIAL_STATUS.COMPLETED,
]

export const LEGACY_STATUS_MAP = {
  eingegangen: 'pending_review',
  wird_geprueft: 'pending_review',
  awaiting_logistics_quotation: 'preparing_commercial_offer',
  bestaetigt: 'confirmed',
  in_produktion: 'in_production',
  qualitaetskontrolle: 'packaging',
  verpackung: 'packaging',
  export_palaestina: 'in_transit',
  export_preparation: 'in_transit',
  internationaler_transport: 'in_transit',
  zollabfertigung: 'customs_clearance',
  in_deutschland: 'in_transit',
  arrived_in_germany: 'in_transit',
  zugestellt: 'delivered',
  storniert: 'cancelled',
  abgelehnt: 'rejected',
}

export const PAYMENT_STATUS = {
  UNPAID: 'unpaid',
  TERMS_RECORDED: 'terms_recorded',
  SIMULATED_PAID: 'simulated_paid',
  WAIVED_ON_TERMS: 'due_on_terms',
}

export const LOGISTICS_SUPPLIER = {
  id: 'levant-export',
  name: 'Levant Export Logistics',
  email: 'logistics@abukharma.demo',
  password: 'Logistics123!',
  origin: 'Nablus, Palestine',
}

/** Demo suppliers available for commercial quote assignment. Replace with a suppliers table later. */
export const LOGISTICS_SUPPLIERS = [
  LOGISTICS_SUPPLIER,
  { id: 'nablus-freight', name: 'Nablus Freight Desk', origin: 'Nablus, Palestine' },
  { id: 'levant-coast', name: 'Levant Coast Forwarding', origin: 'Aqaba, Jordan' },
]

/**
 * Demonstration commercial rules. Change these values when verified
 * company MOQs, carton capacities, or wholesale prices are available.
 */
export const COMMERCIAL_RULES = {
  verified: false,
  currency: 'EUR',
  origin: 'Nablus, Palestine',
  productionDaysPerMissingUnitGroup: 14,
  packagingDaysInStock: 2,
  packagingDaysWithShortage: 4,
  taxRateDemo: 0,
  packagingCostCentsPerCartonDemo: 180,
  demoUnitCostRatio: 0.58,
  quantityDiscountTiers: [
    { minUnits: 192, percent: 8 },
    { minUnits: 96, percent: 5 },
    { minUnits: 48, percent: 3 },
  ],
  logisticsRates: {
    baseCents: 8500,
    perCartonCents: 420,
    perKgCents: 35,
    durationDaysMin: 12,
    durationDaysMax: 21,
  },
  products: {
    'qizha-paste': {
      sizes: QIZHA_SIZES,
      minUnits: 24,
      unitsPerCarton: { '200g': 12, '400g': 8 },
      demoUnitCents: { '200g': 980, '400g': 1680 },
      cartonWeightKg: { '200g': 3.2, '400g': 4.1 },
      cartonCm: { l: 40, w: 30, h: 22 },
    },
    'black-seed-oil': {
      sizes: PRODUCT_SIZES,
      minUnits: 24,
      unitsPerCarton: { 100: 24, 250: 12, 500: 6 },
      demoUnitCents: { 100: 540, 250: 860, 500: 1540 },
      cartonWeightKg: { 100: 3.4, 250: 4.2, 500: 4.6 },
      cartonCm: { l: 38, w: 28, h: 24 },
    },
    'gift-set': {
      sizes: GIFT_SET_SIZES,
      minUnits: 12,
      unitsPerCarton: { set: 6 },
      demoUnitCents: { set: 2790 },
      cartonWeightKg: { set: 3.8 },
      cartonCm: { l: 42, w: 32, h: 26 },
    },
  },
}

export const WHOLESALE_PRODUCTS = [
  {
    id: 'qizha-paste',
    retailProductId: 'qizha-paste',
    slug: 'qizha-paste',
    nameKey: 'productQizhaName',
    shortKey: 'productQizhaDesc',
  },
  {
    id: 'black-seed-oil',
    retailProductId: 'black-seed-oil',
    slug: 'black-seed-oil',
    nameKey: 'productOilName',
    shortKey: 'productOilDesc',
  },
  {
    id: 'gift-set',
    retailProductId: 'gift-set',
    slug: 'gift-set',
    nameKey: 'productGiftName',
    shortKey: 'productGiftDesc',
  },
]

export const QUANTITY_PRESETS_L = [20, 50, 100, 250, 500, 1000]
export const QUANTITY_RULES = { minLiters: 20, maxLiters: 5000, stepLiters: 1 }
export const PACKAGING_OPTIONS = [
  { id: 'retail-carton', labelKey: 'b2bPackCarton', litersPerUnit: null, compatibleMinLiters: 1 },
]
export const PRICE_TIERS_CENTS_PER_LITER = [{ minLiters: 1, maxLiters: 99999, cents: 0 }]
export const SHIPPING_ESTIMATE = { baseCents: 0, perLiterCents: 0, labelKey: 'b2bShippingEstimateNote' }
export const PAYMENT_TERMS_DEMO = { id: 'net30-demo', labelKey: 'b2bPaymentTermsDemo' }
export const BUSINESS_INDUSTRIES = ['food', 'cosmetics', 'haircare', 'personalcare', 'other']

export function centsToEuroLabel(cents, locale = 'de-DE') {
  const value = (Number(cents) || 0) / 100
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(value)
  } catch {
    return `${value.toFixed(2).replace('.', ',')} €`
  }
}

export function commercialStatusLabel(status, lang = 'de') {
  const normalized = LEGACY_STATUS_MAP[status] || status
  return (
    COMMERCIAL_STATUS_LABELS_I18N[lang]?.[normalized] ||
    COMMERCIAL_STATUS_LABELS[normalized] ||
    COMMERCIAL_STATUS_LABELS[status] ||
    status ||
    '—'
  )
}

export const ORDERING_METHOD = {
  UNITS: 'units',
  CARTONS: 'cartons',
}

function capacityOverrides(productId) {
  try {
    return getDb().b2bCartonCapacities?.[productId] || {}
  } catch {
    return {}
  }
}

export function productRule(productId) {
  const base = COMMERCIAL_RULES.products[productId]
  if (!base) return null
  const override = capacityOverrides(productId)
  const unitsPerCarton = { ...base.unitsPerCarton }
  Object.entries(override).forEach(([sizeId, value]) => {
    const capacity = Math.floor(Number(value) || 0)
    if (capacity > 0) unitsPerCarton[sizeId] = capacity
  })
  return { ...base, unitsPerCarton }
}

export function packingBreakdown(productId, sizeId, { orderingMethod = ORDERING_METHOD.UNITS, quantity } = {}) {
  const capacity = Math.floor(Number(productRule(productId)?.unitsPerCarton?.[sizeId]) || 0)
  const requestedQuantity = Math.max(0, Math.floor(Number(quantity) || 0))
  const method = orderingMethod === ORDERING_METHOD.CARTONS ? ORDERING_METHOD.CARTONS : ORDERING_METHOD.UNITS
  const units = method === ORDERING_METHOD.CARTONS ? requestedQuantity * capacity : requestedQuantity
  const fullCartons = capacity > 0 ? Math.floor(units / capacity) : 0
  const remainingUnits = capacity > 0 ? units % capacity : units
  return {
    orderingMethod: method,
    requestedQuantity,
    cartonCapacity: capacity,
    units,
    fullCartons,
    remainingUnits,
    handlingCartons: fullCartons + (remainingUnits > 0 ? 1 : 0),
  }
}

export function cartonCount(productId, sizeId, units) {
  return packingBreakdown(productId, sizeId, { orderingMethod: ORDERING_METHOD.UNITS, quantity: units }).handlingCartons
}

export function estimateLineCents(productId, sizeId, units) {
  const unit = productRule(productId)?.demoUnitCents?.[sizeId] || 0
  const qty = Math.max(0, Math.floor(Number(units) || 0))
  return { unitCents: unit, lineCents: unit * qty, estimateOnly: true }
}

export function priceTierForLiters() {
  return PRICE_TIERS_CENTS_PER_LITER[0]
}

export function estimateOrderCents(liters) {
  return {
    liters: Number(liters) || 0,
    unitCents: 0,
    merchandiseCents: 0,
    shippingCents: 0,
    totalCents: 0,
    tier: PRICE_TIERS_CENTS_PER_LITER[0],
  }
}

export function packagingCompatible() {
  return { ok: true, units: null }
}

export function quantityDiscountPercent(units) {
  const qty = Math.max(0, Math.floor(Number(units) || 0))
  const tier = (COMMERCIAL_RULES.quantityDiscountTiers || []).find((item) => qty >= item.minUnits)
  return tier ? tier.percent : 0
}

export function demoUnitCostCents(productId, sizeId) {
  const wholesale = productRule(productId)?.demoUnitCents?.[sizeId] || 0
  return Math.max(0, Math.round(wholesale * (COMMERCIAL_RULES.demoUnitCostRatio || 0.58)))
}

export function estimateShippingCents(items = []) {
  const estimate = shipmentEstimate(items)
  const rates = COMMERCIAL_RULES.logisticsRates
  return Math.max(0, Math.round(
    rates.baseCents + estimate.cartons * rates.perCartonCents + estimate.weightKg * rates.perKgCents,
  ))
}

export function commercialStageIndex(status) {
  const normalized = LEGACY_STATUS_MAP[status] || status
  if (['rejected', 'cancelled'].includes(normalized)) return 0
  if (['pending_review', 'awaiting_clarification'].includes(normalized)) return 0
  if (['preparing_commercial_offer', 'offer_sent', 'revision_requested'].includes(normalized)) return 1
  if (['offer_accepted', 'awaiting_confirmation'].includes(normalized)) return 2
  if ([
    'confirmed',
    'in_production',
    'packaging',
    'ready_for_pickup',
    'awaiting_supplier_confirmation',
    'awaiting_logistics_change_approval',
  ].includes(normalized)) return 3
  return 4
}

export function shipmentEstimate(items = []) {
  let cartons = 0
  let weightKg = 0
  items.forEach((item) => {
    const count = Number(item.handlingCartons) || cartonCount(item.productId, item.sizeId, item.units)
    const rule = productRule(item.productId)
    cartons += count
    weightKg += count * (rule?.cartonWeightKg?.[item.sizeId] || 0)
  })
  return {
    cartons,
    weightKg: Math.round(weightKg * 10) / 10,
    dimensionsNote: 'Kartonmaße sind konfigurierbare Demonstrationswerte.',
  }
}
