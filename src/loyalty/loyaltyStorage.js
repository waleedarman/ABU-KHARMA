/**
 * Frontend loyalty / Treueprogramm persistence.
 * Swap with a server-authoritative API later without changing page UI.
 */

import { getSession } from '../auth/mockAuth'

const STORAGE_KEY = 'abu-kharma-loyalty-v1'
const EVENT = 'abu-kharma-loyalty-change'
const CHECKOUT_PENDING_KEY = 'abu-kharma-loyalty-checkout-pending'
export const STAMPS_PER_REWARD = 8

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function writeAll(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  window.dispatchEvent(new Event(EVENT))
}

export function getLoyaltyCustomerKey() {
  const session = getSession()
  if (session?.email) return `b2c:${String(session.email).toLowerCase()}`
  return 'guest:local'
}

function defaultState() {
  return {
    stamps: 0,
    creditedOrderIds: [],
    rewardStatus: 'none', // none | available | reserved
    updatedAt: Date.now(),
  }
}

export function getLoyaltyState(customerKey = getLoyaltyCustomerKey()) {
  const all = readAll()
  const current = all[customerKey]
  if (!current || typeof current.stamps !== 'number') return defaultState()
  return {
    ...defaultState(),
    ...current,
    creditedOrderIds: Array.isArray(current.creditedOrderIds) ? current.creditedOrderIds : [],
  }
}

function saveLoyaltyState(next, customerKey = getLoyaltyCustomerKey()) {
  const all = readAll()
  all[customerKey] = { ...next, updatedAt: Date.now() }
  writeAll(all)
  return all[customerKey]
}

function syncRewardStatus(state) {
  if (state.rewardStatus === 'reserved') {
    if (state.stamps >= STAMPS_PER_REWARD) return state
    return { ...state, rewardStatus: 'none' }
  }
  if (state.stamps >= STAMPS_PER_REWARD) {
    return { ...state, rewardStatus: 'available' }
  }
  return { ...state, rewardStatus: 'none' }
}

/** Visible stamps on the current card (0–8). */
export function getVisibleStampCount(state = getLoyaltyState()) {
  return Math.min(STAMPS_PER_REWARD, Math.max(0, state.stamps))
}

export function getRemainingToReward(state = getLoyaltyState()) {
  if (state.stamps >= STAMPS_PER_REWARD) return 0
  return STAMPS_PER_REWARD - state.stamps
}

export function isRewardReady(state = getLoyaltyState()) {
  return state.rewardStatus === 'available' || state.stamps >= STAMPS_PER_REWARD
}

/**
 * Credit paid bottles after order confirmation. Idempotent per orderId.
 * Free / reward bottles do not earn stamps.
 */
/** Force absolute stamp count (demo / testing). */
export function setLoyaltyStamps(count) {
  const stamps = Math.max(0, Math.floor(Number(count) || 0))
  const state = getLoyaltyState()
  try {
    sessionStorage.removeItem(CHECKOUT_PENDING_KEY)
  } catch {
    // ignore
  }
  const next = syncRewardStatus({
    ...state,
    stamps,
    rewardStatus: 'none',
  })
  return saveLoyaltyState(next)
}

export function creditLoyaltyStamps({ orderId, bottles = 1, isFree = false }) {
  if (!orderId || isFree) {
    return { state: getLoyaltyState(), added: 0, duplicate: false }
  }

  const amount = Math.max(0, Math.floor(Number(bottles) || 0))
  if (!amount) return { state: getLoyaltyState(), added: 0, duplicate: false }

  const state = getLoyaltyState()
  if (state.creditedOrderIds.includes(orderId)) {
    return { state, added: 0, duplicate: true }
  }

  const next = syncRewardStatus({
    ...state,
    stamps: state.stamps + amount,
    creditedOrderIds: [...state.creditedOrderIds, orderId].slice(-80),
  })

  return { state: saveLoyaltyState(next), added: amount, duplicate: false }
}

export function reserveLoyaltyReward() {
  const state = getLoyaltyState()
  if (state.stamps < STAMPS_PER_REWARD && state.rewardStatus !== 'available') {
    return { ok: false, state, reason: 'not-ready' }
  }
  if (state.rewardStatus === 'reserved') {
    return { ok: true, state, already: true }
  }
  const next = { ...state, rewardStatus: 'reserved' }
  try {
    sessionStorage.setItem(CHECKOUT_PENDING_KEY, '1')
  } catch {
    // ignore
  }
  return { ok: true, state: saveLoyaltyState(next), already: false }
}

export function releaseLoyaltyReservation() {
  const state = getLoyaltyState()
  if (state.rewardStatus !== 'reserved') return state
  try {
    sessionStorage.removeItem(CHECKOUT_PENDING_KEY)
  } catch {
    // ignore
  }
  const next = syncRewardStatus({ ...state, rewardStatus: 'none' })
  return saveLoyaltyState(next)
}

/** Call when loyalty checkout was abandoned without confirmation. */
export function reconcileLoyaltyReservation() {
  let pending = false
  try {
    pending = sessionStorage.getItem(CHECKOUT_PENDING_KEY) === '1'
  } catch {
    pending = false
  }
  const state = getLoyaltyState()
  if (state.rewardStatus === 'reserved' && !pending) {
    return releaseLoyaltyReservation()
  }
  return state
}

/**
 * Confirm redemption after a successful free-bottle order.
 * Resets one full cycle but keeps overflow stamps.
 */
export function confirmLoyaltyRedemption({ orderId }) {
  const state = getLoyaltyState()
  if (state.rewardStatus !== 'reserved' && state.stamps < STAMPS_PER_REWARD) {
    return { ok: false, state, reason: 'not-reserved' }
  }
  if (orderId && state.creditedOrderIds.includes(`redeem:${orderId}`)) {
    return { ok: false, state, reason: 'duplicate' }
  }

  const remaining = Math.max(0, state.stamps - STAMPS_PER_REWARD)
  const next = syncRewardStatus({
    ...state,
    stamps: remaining,
    rewardStatus: 'none',
    creditedOrderIds: orderId
      ? [...state.creditedOrderIds, `redeem:${orderId}`].slice(-80)
      : state.creditedOrderIds,
  })

  try {
    sessionStorage.removeItem(CHECKOUT_PENDING_KEY)
  } catch {
    // ignore
  }

  return { ok: true, state: saveLoyaltyState(next) }
}

export function clearLoyaltyCheckoutPending() {
  try {
    sessionStorage.removeItem(CHECKOUT_PENDING_KEY)
  } catch {
    // ignore
  }
}

export function markLoyaltyCheckoutPending() {
  try {
    sessionStorage.setItem(CHECKOUT_PENDING_KEY, '1')
  } catch {
    // ignore
  }
}

export function subscribeLoyalty(callback) {
  const handler = () => callback()
  window.addEventListener(EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}
