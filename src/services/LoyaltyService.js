import { getSession, isB2CLoggedIn } from '../auth/mockAuth'
import { PLATFORM } from './platformConfig'
import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'

function defaultLoyalty() {
  return {
    stamps: 0,
    cycle: 1,
    stampedOrderIds: [],
    rewards: {
      discountUnlocked: false,
      discountRedeemed: false,
      freeBottleAvailable: false,
      freeBottleReserved: false,
    },
    updatedAt: Date.now(),
  }
}

function keyOf() {
  return customerKeyFromSession(getSession())
}

function readLoyalty(key) {
  if (!key) return defaultLoyalty()
  const current = getDb().loyalty?.[key]
  return current ? { ...defaultLoyalty(), ...current, rewards: { ...defaultLoyalty().rewards, ...current.rewards } } : defaultLoyalty()
}

function writeLoyalty(key, next) {
  updateDb((db) => {
    db.loyalty = { ...db.loyalty, [key]: { ...next, updatedAt: Date.now() } }
    return db
  })
  return readLoyalty(key)
}

function loyaltyConfig() {
  const override = getDb().adminSettings?.loyalty
  return override ? { ...PLATFORM.loyalty, ...override } : PLATFORM.loyalty
}

export const LoyaltyService = {
  subscribe: subscribeDb,
  getConfig: loyaltyConfig,

  getState(customerKey = keyOf()) {
    return readLoyalty(customerKey)
  },

  getVisibleStampCount(state = this.getState()) {
    const cfg = loyaltyConfig()
    return Math.min(cfg.freeBottleMilestone, Math.max(0, state.stamps))
  },

  isFreeBottleReady(state = this.getState()) {
    const cfg = loyaltyConfig()
    return Boolean(state.rewards.freeBottleAvailable) || state.stamps >= cfg.freeBottleMilestone
  },

  async getApplicableDiscountReward() {
    if (!isB2CLoggedIn()) return null
    const state = this.getState()
    const cfg = loyaltyConfig()
    if (state.rewards.discountUnlocked && !state.rewards.discountRedeemed) {
      return { percent: cfg.discountRewardPercent, type: 'loyalty-discount' }
    }
    return null
  },

  /**
   * Critical: only call after delivery confirmation, once per order.
   */
  async creditEligibleDelivery(order) {
    const key = order.customerKey || keyOf()
    if (!key) return { ok: false, reason: 'no-customer' }
    if (order.status !== 'zugestellt') return { ok: false, reason: 'not-delivered' }
    if (order.loyaltyReward || order.isFreeBottle) return { ok: false, reason: 'reward-order' }
    if (order.cancelled || order.refunded || order.status === 'storniert' || order.status === 'retoure') {
      return { ok: false, reason: 'ineligible-status' }
    }

    const totalValue = Number(order.totalValue || 0)
    if (totalValue < loyaltyConfig().minQualifyingValue) {
      return { ok: false, reason: 'below-minimum' }
    }

    const state = readLoyalty(key)
    if (state.stampedOrderIds.includes(order.id)) {
      return { ok: false, reason: 'already-stamped', state }
    }

    const bottles = Math.max(
      1,
      Number(order.qualifyingBottles || order.bottleCount || 1),
    )
    let stamps = state.stamps + bottles
    const rewards = { ...state.rewards }
    const cfg = loyaltyConfig()

    if (stamps >= cfg.discountMilestone) {
      rewards.discountUnlocked = true
    }

    if (stamps >= cfg.freeBottleMilestone) {
      rewards.freeBottleAvailable = true
      // Keep overflow into next cycle after free bottle is redeemed, not automatically.
      stamps = Math.min(stamps, cfg.freeBottleMilestone)
    }

    const next = writeLoyalty(key, {
      ...state,
      stamps,
      stampedOrderIds: [...state.stampedOrderIds, order.id].slice(-120),
      rewards,
    })

    return { ok: true, added: bottles, state: next }
  },

  async reserveFreeBottle() {
    if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    const key = keyOf()
    const state = readLoyalty(key)
    if (!this.isFreeBottleReady(state)) return { ok: false, reason: 'not-ready' }
    if (state.rewards.freeBottleReserved) return { ok: true, already: true, state }
    const next = writeLoyalty(key, {
      ...state,
      rewards: { ...state.rewards, freeBottleAvailable: true, freeBottleReserved: true },
    })
    return { ok: true, state: next }
  },

  async releaseFreeBottleReservation() {
    const key = keyOf()
    if (!key) return null
    const state = readLoyalty(key)
    if (!state.rewards.freeBottleReserved) return state
    return writeLoyalty(key, {
      ...state,
      rewards: { ...state.rewards, freeBottleReserved: false },
    })
  },

  async confirmFreeBottleRedemption(orderId) {
    const key = keyOf()
    const state = readLoyalty(key)
    if (!this.isFreeBottleReady(state) && !state.rewards.freeBottleReserved) {
      return { ok: false, reason: 'not-ready' }
    }
    const overflow = Math.max(0, state.stamps - loyaltyConfig().freeBottleMilestone)
    const next = writeLoyalty(key, {
      ...state,
      stamps: overflow,
      cycle: state.cycle + 1,
      rewards: {
        ...state.rewards,
        freeBottleAvailable: false,
        freeBottleReserved: false,
        // Preserve unused discount reward across cycles
      },
      stampedOrderIds: orderId
        ? [...state.stampedOrderIds, `redeem:${orderId}`].slice(-120)
        : state.stampedOrderIds,
    })
    return { ok: true, state: next }
  },

  async markDiscountRedeemed(orderId) {
    const key = keyOf()
    const state = readLoyalty(key)
    if (!state.rewards.discountUnlocked || state.rewards.discountRedeemed) {
      return { ok: false, reason: 'unavailable' }
    }
    const next = writeLoyalty(key, {
      ...state,
      rewards: { ...state.rewards, discountRedeemed: true, discountRedeemedOrderId: orderId },
    })
    return { ok: true, state: next }
  },

  /** Demo helper — does not credit from checkout. */
  async setStamps(count) {
    const key = keyOf()
    if (!key) return defaultLoyalty()
    const stamps = Math.max(0, Math.floor(Number(count) || 0))
    const rewards = { ...defaultLoyalty().rewards }
    const cfg = loyaltyConfig()
    if (stamps >= cfg.discountMilestone) rewards.discountUnlocked = true
    if (stamps >= cfg.freeBottleMilestone) rewards.freeBottleAvailable = true
    return writeLoyalty(key, { ...readLoyalty(key), stamps, rewards })
  },
}

export default LoyaltyService
