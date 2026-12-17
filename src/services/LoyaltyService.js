import { getSession, isB2CLoggedIn } from '../auth/mockAuth'
import { PLATFORM } from './platformConfig'
import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { supabase } from '../lib/supabaseClient'
import { mapLoyaltyRow } from '../lib/supabaseMappers'
import { AdminAuth } from './AdminAuth'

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

function userIdOf() {
  return getSession()?.userId || null
}

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && userIdOf())
}

function readLoyaltyLocal(key) {
  if (!key) return defaultLoyalty()
  const current = getDb().loyalty?.[key]
  return current
    ? { ...defaultLoyalty(), ...current, rewards: { ...defaultLoyalty().rewards, ...current.rewards } }
    : defaultLoyalty()
}

function writeLoyaltyLocal(key, next) {
  updateDb((db) => {
    db.loyalty = { ...db.loyalty, [key]: { ...next, updatedAt: Date.now() } }
    return db
  })
  return readLoyaltyLocal(key)
}

async function readLoyaltyRemote() {
  const { data, error } = await supabase.rpc('loyalty_ensure_account')
  if (error) {
    console.warn('[LoyaltyService] ensure/read failed', error.message)
    return null
  }
  return mapLoyaltyRow(data)
}

let remoteLoyaltyCfg = null
let remoteLoyaltyLoadedAt = 0

function loyaltyConfig() {
  const override = getDb().adminSettings?.loyalty || remoteLoyaltyCfg
  return override ? { ...PLATFORM.loyalty, ...override } : PLATFORM.loyalty
}

async function ensureRemoteLoyaltyConfig() {
  if (!import.meta.env.VITE_SUPABASE_URL) return
  if (remoteLoyaltyCfg && Date.now() - remoteLoyaltyLoadedAt < 60_000) return
  const { data } = await supabase.from('platform_settings').select('loyalty').eq('id', 'default').maybeSingle()
  if (data?.loyalty) {
    remoteLoyaltyCfg = data.loyalty
    remoteLoyaltyLoadedAt = Date.now()
    updateDb((db) => {
      db.adminSettings = { ...(db.adminSettings || {}), loyalty: { ...PLATFORM.loyalty, ...data.loyalty } }
      return db
    })
  }
}

function cacheRemote(next) {
  const key = keyOf() || (userIdOf() ? `uid:${userIdOf()}` : null)
  if (key && next) writeLoyaltyLocal(key, next)
  return next
}

export const LoyaltyService = {
  subscribe: subscribeDb,
  getConfig: loyaltyConfig,

  getState(customerKey = keyOf()) {
    return readLoyaltyLocal(customerKey)
  },

  async getStateAsync(customerKey = keyOf()) {
    await ensureRemoteLoyaltyConfig()
    if (remoteEnabled()) {
      const remote = await readLoyaltyRemote()
      if (remote) return cacheRemote(remote)
    }
    return readLoyaltyLocal(customerKey)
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
    const state = await this.getStateAsync()
    const cfg = loyaltyConfig()
    if (state.rewards.discountUnlocked && !state.rewards.discountRedeemed) {
      return { percent: cfg.discountRewardPercent, type: 'loyalty-discount' }
    }
    return null
  },

  async creditEligibleDelivery(order) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      if (!order?.id) return { ok: false, reason: 'no-order' }
      const { data, error } = await supabase.rpc('loyalty_credit_delivery', { p_order_id: order.id })
      if (error) {
        console.warn('[LoyaltyService] credit_delivery failed', error.message)
        return { ok: false, reason: error.message }
      }
      const state = mapLoyaltyRow(data)
      cacheRemote(state)
      return { ok: true, state }
    }

    const key = order.customerKey || keyOf()
    if (!key) return { ok: false, reason: 'no-customer' }
    if (order.status !== 'zugestellt') return { ok: false, reason: 'not-delivered' }
    if (order.loyaltyReward || order.isFreeBottle) return { ok: false, reason: 'reward-order' }
    if (order.cancelled || order.refunded || order.status === 'storniert' || order.status === 'retoure') {
      return { ok: false, reason: 'ineligible-status' }
    }
    const totalValue = Number(order.totalValue || 0)
    if (totalValue < loyaltyConfig().minQualifyingValue) return { ok: false, reason: 'below-minimum' }
    const state = readLoyaltyLocal(key)
    if (state.stampedOrderIds.includes(order.id)) return { ok: false, reason: 'already-stamped', state }
    const bottles = Math.max(1, Number(order.qualifyingBottles || order.bottleCount || 1))
    let stamps = state.stamps + bottles
    const rewards = { ...state.rewards }
    const cfg = loyaltyConfig()
    if (stamps >= cfg.discountMilestone) rewards.discountUnlocked = true
    if (stamps >= cfg.freeBottleMilestone) {
      rewards.freeBottleAvailable = true
      stamps = Math.min(stamps, cfg.freeBottleMilestone)
    }
    const next = {
      ...state,
      stamps,
      stampedOrderIds: [...state.stampedOrderIds, order.id].slice(-120),
      rewards,
    }
    writeLoyaltyLocal(key, next)
    return { ok: true, added: bottles, state: next }
  },

  async reserveFreeBottle() {
    if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('loyalty_reserve_free_bottle')
      if (error) return { ok: false, reason: error.message }
      const state = cacheRemote(mapLoyaltyRow(data))
      return { ok: true, state }
    }
    const key = keyOf()
    const state = await this.getStateAsync(key)
    if (!this.isFreeBottleReady(state)) return { ok: false, reason: 'not-ready' }
    if (state.rewards.freeBottleReserved) return { ok: true, already: true, state }
    const next = {
      ...state,
      rewards: { ...state.rewards, freeBottleAvailable: true, freeBottleReserved: true },
    }
    writeLoyaltyLocal(key, next)
    return { ok: true, state: next }
  },

  async releaseFreeBottleReservation() {
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('loyalty_release_free_bottle')
      if (error) {
        console.warn('[LoyaltyService] release_free_bottle failed', error.message)
        return null
      }
      return cacheRemote(mapLoyaltyRow(data))
    }
    const key = keyOf()
    if (!key) return null
    const state = await this.getStateAsync(key)
    if (!state.rewards.freeBottleReserved) return state
    const next = { ...state, rewards: { ...state.rewards, freeBottleReserved: false } }
    writeLoyaltyLocal(key, next)
    return next
  },

  async confirmFreeBottleRedemption(orderId) {
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('loyalty_confirm_free_bottle', {
        p_order_id: orderId || null,
      })
      if (error) return { ok: false, reason: error.message }
      return { ok: true, state: cacheRemote(mapLoyaltyRow(data)) }
    }
    const key = keyOf()
    const state = await this.getStateAsync(key)
    if (!this.isFreeBottleReady(state) && !state.rewards.freeBottleReserved) {
      return { ok: false, reason: 'not-ready' }
    }
    const overflow = Math.max(0, state.stamps - loyaltyConfig().freeBottleMilestone)
    const next = {
      ...state,
      stamps: overflow,
      cycle: state.cycle + 1,
      rewards: { ...state.rewards, freeBottleAvailable: false, freeBottleReserved: false },
      stampedOrderIds: orderId
        ? [...state.stampedOrderIds, `redeem:${orderId}`].slice(-120)
        : state.stampedOrderIds,
    }
    writeLoyaltyLocal(key, next)
    return { ok: true, state: next }
  },

  async markDiscountRedeemed(orderId) {
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('loyalty_mark_discount_redeemed', {
        p_order_id: orderId || null,
      })
      if (error) return { ok: false, reason: error.message }
      return { ok: true, state: cacheRemote(mapLoyaltyRow(data)) }
    }
    const key = keyOf()
    const state = await this.getStateAsync(key)
    if (!state.rewards.discountUnlocked || state.rewards.discountRedeemed) {
      return { ok: false, reason: 'unavailable' }
    }
    const next = {
      ...state,
      rewards: { ...state.rewards, discountRedeemed: true, discountRedeemedOrderId: orderId },
      stampedOrderIds: orderId
        ? [...state.stampedOrderIds, `discount:${orderId}`].slice(-120)
        : state.stampedOrderIds,
    }
    writeLoyaltyLocal(key, next)
    return { ok: true, state: next }
  },

  /** Admin-only local demo helper — blocked when Supabase is live. */
  async setStamps(count) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      if (!AdminAuth.isLoggedIn()) return defaultLoyalty()
      // Live mode: stamps may only change via loyalty_credit_delivery RPC.
      console.warn('[LoyaltyService] setStamps blocked on live Supabase — use delivery credit RPC')
      return this.getStateAsync()
    }
    const key = keyOf()
    if (!key) return defaultLoyalty()
    const stamps = Math.max(0, Math.floor(Number(count) || 0))
    const rewards = { ...defaultLoyalty().rewards }
    const cfg = loyaltyConfig()
    if (stamps >= cfg.discountMilestone) rewards.discountUnlocked = true
    if (stamps >= cfg.freeBottleMilestone) rewards.freeBottleAvailable = true
    const next = { ...(await this.getStateAsync(key)), stamps, rewards }
    writeLoyaltyLocal(key, next)
    return next
  },
}

export default LoyaltyService
