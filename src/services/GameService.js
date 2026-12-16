import { getSession, isB2CLoggedIn } from '../auth/mockAuth'
import { ORDER_STATUS, PLATFORM } from './platformConfig'
import { customerKeyFromSession, getDb, updateDb } from './mockDb'
import { GAMEPLAY_CONFIG, discountForCompletedLevel } from '../game/gameConfig'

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
    let remaining = Math.max(0, Number(score) || 0)
    let highest = 0
    for (const level of GAMEPLAY_CONFIG.levels) {
      if (remaining < level.requiredScore) break
      remaining -= level.requiredScore
      highest = level.id
    }
    return discountForCompletedLevel(highest)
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

  async saveAttempt({ score, levelScores = [] }) {
    if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    const key = accountKey()
    const existing = getDb().game?.[key]
    if (existing?.completed) return { ok: true, state: existing, duplicate: true }
    const eligible = await this.isEligibleToPlay()
    if (!eligible.ok) {
      return { ok: false, reason: eligible.reason, state: eligible.state }
    }
    let highestCompletedLevel = 0
    const validatedLevelScores = []
    const reportedLevels = Array.isArray(levelScores) ? levelScores : []
    for (let index = 0; index < Math.min(GAMEPLAY_CONFIG.levels.length, reportedLevels.length); index += 1) {
      const level = GAMEPLAY_CONFIG.levels[index]
      const levelScore = Math.max(0, Math.floor(Number(reportedLevels[index]) || 0))
      if (levelScore < level.requiredScore) break
      validatedLevelScores.push(levelScore)
      highestCompletedLevel = level.id
    }
    const percent = discountForCompletedLevel(highestCompletedLevel)
    const payload = {
      completed: true,
      score: Math.max(0, Math.min(GAMEPLAY_CONFIG.levels.reduce((sum, level) => sum + level.requiredScore, 0), Math.floor(Number(score) || 0))),
      levelScores: validatedLevelScores,
      highestCompletedLevel,
      discountPercent: percent,
      rewardStatus: percent > 0 ? 'validated' : 'no-reward',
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
      if (prev.appliedToOrderId) {
        next = prev
        return db
      }
      next = { ...prev, appliedToOrderId: orderId, appliedAt: Date.now() }
      db.game = { ...db.game, [key]: next }
      return db
    })
    return next
  },
}

export default GameService
