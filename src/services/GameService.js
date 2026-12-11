import { getSession, isB2CLoggedIn } from '../auth/mockAuth'
import { ORDER_STATUS, PLATFORM, discountFromScoreConfig } from './platformConfig'
import { customerKeyFromSession, getDb, updateDb } from './mockDb'

function accountKey() {
  return customerKeyFromSession(getSession())
}

function customerHasPaidOrder(customerKey) {
  const list = getDb().orders?.[customerKey] || []
  return list.some(
    (order) =>
      order.status !== ORDER_STATUS.CANCELLED &&
      !order.loyaltyReward &&
      Number(order.totalValue || 0) > 0,
  )
}

function gameConfig() {
  const override = getDb().adminSettings?.game
  return override ? { ...PLATFORM.game, ...override } : { ...PLATFORM.game, enabled: true }
}

export const GameService = {
  getConfig() {
    return gameConfig()
  },

  discountFromScore(score) {
    return discountFromScoreConfig(score, gameConfig())
  },

  async isEligibleToPlay() {
    if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    const cfg = gameConfig()
    if (cfg.enabled === false) return { ok: false, reason: 'disabled' }
    const key = accountKey()
    const state = getDb().game?.[key]
    if (cfg.oneAttemptPerAccount && state?.completed) {
      return { ok: false, reason: 'already-played', state }
    }
    if (cfg.firstPurchaseOnly && customerHasPaidOrder(key)) {
      return { ok: false, reason: 'already-purchased', state }
    }
    return { ok: true, state: state || null }
  },

  async getState() {
    const key = accountKey()
    if (!key) return null
    return getDb().game?.[key] || null
  },

  async saveAttempt({ score, discountPercent }) {
    if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    const eligible = await this.isEligibleToPlay()
    if (!eligible.ok) {
      return { ok: false, reason: eligible.reason, state: eligible.state }
    }
    const key = accountKey()
    const percent = this.discountFromScore(score)
    const payload = {
      completed: true,
      score: Number(score) || 0,
      discountPercent: Number(discountPercent ?? percent) || 0,
      completedAt: Date.now(),
      attemptId: `game-${Date.now()}`,
      appliedToOrderId: null,
      skippedInvite: false,
    }
    updateDb((db) => {
      db.game = { ...db.game, [key]: payload }
      return db
    })
    try {
      const { NotificationService } = await import('./NotificationService')
      if (payload.discountPercent > 0) {
        NotificationService.notifyWelcomeReward(key, payload.discountPercent)
      }
    } catch {
      // optional
    }
    return { ok: true, state: payload }
  },

  async markInviteSkipped() {
    if (!isB2CLoggedIn()) return { ok: false }
    const key = accountKey()
    updateDb((db) => {
      const prev = db.game?.[key] || {}
      if (prev.completed) return db
      db.game = {
        ...db.game,
        [key]: { ...prev, skippedInvite: true, skippedAt: Date.now() },
      }
      return db
    })
    return { ok: true }
  },

  async getApplicableDiscountPercent() {
    if (!isB2CLoggedIn()) return 0
    const key = accountKey()
    const state = getDb().game?.[key]
    if (!state?.completed || state.appliedToOrderId) return 0
    if (PLATFORM.game.firstPurchaseOnly && customerHasPaidOrder(key)) return 0
    return Number(state.discountPercent) || 0
  },

  async markDiscountApplied(orderId) {
    const key = accountKey()
    if (!key) return null
    let next = null
    updateDb((db) => {
      const prev = db.game?.[key]
      if (!prev?.completed) return db
      next = { ...prev, appliedToOrderId: orderId, appliedAt: Date.now() }
      db.game = { ...db.game, [key]: next }
      return db
    })
    return next
  },
}

export default GameService
