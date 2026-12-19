/** Configurable demo platform rules — swap values without rewriting page UI. */

export const ORDER_STATUS = {
  RECEIVED: 'eingegangen',
  CONFIRMED: 'bestaetigt',
  PREPARING: 'vorbereitung',
  SHIPPED: 'versendet',
  OUT_FOR_DELIVERY: 'zustellung',
  DELIVERED: 'zugestellt',
  CANCELLED: 'storniert',
  RETURNED: 'retoure',
}

export const ORDER_STATUS_LABELS = {
  [ORDER_STATUS.RECEIVED]: 'Neue Bestellung',
  [ORDER_STATUS.CONFIRMED]: 'Bestellung bestätigt',
  [ORDER_STATUS.PREPARING]: 'In Vorbereitung',
  [ORDER_STATUS.SHIPPED]: 'Abholbereit',
  [ORDER_STATUS.OUT_FOR_DELIVERY]: 'In Zustellung',
  [ORDER_STATUS.DELIVERED]: 'Zugestellt',
  [ORDER_STATUS.CANCELLED]: 'Storniert',
  [ORDER_STATUS.RETURNED]: 'Retourniert',
}

/** B2C DE local delivery happy path (new → preparing → out → delivered). */
export const FULFILLMENT_FLOW = [
  ORDER_STATUS.RECEIVED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.DELIVERED,
]

/** Inventory warehouse locations */
export const INVENTORY_LOCATION = {
  DE: 'de',
  PS: 'ps',
}

export const PLATFORM = {
  country: 'DE',
  currency: 'EUR',
  loyalty: {
    /** Eligible delivered purchases until free-bottle unlock (matches approved 8-stamp card). */
    freeBottleMilestone: 8,
    /** Mid-cycle discount unlock. */
    discountMilestone: 5,
    discountRewardPercent: 10,
    freeBottleSizeId: '250',
    minQualifyingValue: 7.9,
    allowCombineWelcomeAndLoyaltyDiscount: false,
    allowCombineDiscountAndFreeBottle: false,
  },
  game: {
    maxHearts: 3,
    /** Three timed stages use their own duration in the seasonal game rules. */
    enforceTimeLimit: true,
    durationSeconds: 30,
    maxScore: 560,
    maxDiscountPercent: 15,
    discountTiers: [
      { minScore: 0, percent: 0 },
      { minScore: 100, percent: 5 },
      { minScore: 280, percent: 10 },
      { minScore: 560, percent: 15 },
    ],
    oneAttemptPerAccount: true,
    firstPurchaseOnly: true,
  },
  deliveryOptions: [
    {
      id: 'standard',
      name: 'Standardversand (Demo)',
      etaLabel: '2–4 Werktage',
      etaDays: 3,
      cost: 4.9,
    },
    {
      id: 'express',
      name: 'Express (Demo)',
      etaLabel: '1–2 Werktage',
      etaDays: 2,
      cost: 7.9,
    },
    {
      id: 'pickup',
      name: 'Abholung geplant (Demo)',
      etaLabel: 'nach Vereinbarung',
      etaDays: 5,
      cost: 0,
    },
  ],
  inventory: {
    gefiltert: { 100: 48, 250: 80, 500: 32 },
    ungefiltert: { 100: 40, 250: 70, 500: 28 },
    'qizha-paste': { '200g': 36, '400g': 22 },
    'black-seed-oil': { 100: 48, 250: 80, 500: 32 },
    'gift-set': { set: 18 },
  },
}

export function discountFromScoreConfig(score, config = PLATFORM.game) {
  const capped = Math.max(0, Math.min(config.maxScore, Number(score) || 0))
  let percent = 0
  for (const tier of config.discountTiers) {
    if (capped >= tier.minScore) percent = tier.percent
  }
  return Math.min(config.maxDiscountPercent, percent)
}
