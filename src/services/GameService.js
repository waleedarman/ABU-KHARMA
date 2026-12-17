import { getSession, isB2CLoggedIn } from '../auth/mockAuth'
import { ORDER_STATUS, PLATFORM } from './platformConfig'
import { customerKeyFromSession, getDb, updateDb } from './mockDb'
import { GAMEPLAY_CONFIG, discountForCompletedLevel } from '../game/gameConfig'
import { supabase } from '../lib/supabaseClient'
import { mapGameRow } from '../lib/supabaseMappers'
import { OrderService } from './OrderService'

function accountKey() {
  return customerKeyFromSession(getSession())
}

function userIdOf() {
  return getSession()?.userId || null
}

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && userIdOf())
}

function customerHasPaidOrderLocal(customerKey) {
  const list = getDb().orders?.[customerKey] || []
  return list.some(
    (order) =>
      order.status !== ORDER_STATUS.CANCELLED &&
      !order.loyaltyReward &&
      Number(order.totalValue || 0) > 0,
  )
}

async function customerHasPaidOrder(customerKey) {
  if (remoteEnabled()) {
    const orders = await OrderService.listForCustomer(`uid:${userIdOf()}`)
    return (orders || []).some(
      (order) =>
        order.status !== ORDER_STATUS.CANCELLED &&
        !order.loyaltyReward &&
        Number(order.totalValue || 0) > 0,
    )
  }
  return customerHasPaidOrderLocal(customerKey)
}

let remoteGameCfg = null
let remoteGameLoadedAt = 0

function gameConfig() {
  const override = getDb().adminSettings?.game || remoteGameCfg
  return override ? { ...PLATFORM.game, ...override } : { ...PLATFORM.game, enabled: true }
}

async function ensureRemoteGameConfig() {
  if (!import.meta.env.VITE_SUPABASE_URL) return
  if (remoteGameCfg && Date.now() - remoteGameLoadedAt < 60_000) return
  const { data } = await supabase.from('platform_settings').select('game').eq('id', 'default').maybeSingle()
  if (data?.game) {
    remoteGameCfg = data.game
    remoteGameLoadedAt = Date.now()
    updateDb((db) => {
      db.adminSettings = { ...(db.adminSettings || {}), game: { ...PLATFORM.game, enabled: true, ...data.game } }
      return db
    })
  }
}

function writeLocal(key, payload) {
  updateDb((db) => {
    db.game = { ...db.game, [key]: payload }
    return db
  })
}

async function readRemote(userId) {
  const { data, error } = await supabase
    .from('game_attempts')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    console.warn('[GameService] read failed', error.message)
    return null
  }
  return mapGameRow(data)
}

function cacheRemote(payload) {
  const key = accountKey()
  if (key && payload) writeLocal(key, payload)
  return payload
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
    await ensureRemoteGameConfig()
    const cfg = gameConfig()
    if (cfg.enabled === false) return { ok: false, reason: 'disabled' }
    const key = accountKey()
    const state = remoteEnabled() ? await readRemote(userIdOf()) : getDb().game?.[key]
    if (cfg.oneAttemptPerAccount && state?.completed) {
      return { ok: false, reason: 'already-played', state }
    }
    if (cfg.firstPurchaseOnly && (await customerHasPaidOrder(key))) {
      return { ok: false, reason: 'already-purchased', state }
    }
    return { ok: true, state: state || null }
  },

  async getState() {
    const key = accountKey()
    const userId = userIdOf()
    if (!key && !userId) return null
    if (remoteEnabled()) {
      const remote = await readRemote(userId)
      if (remote) return cacheRemote(remote)
    }
    return key ? getDb().game?.[key] || null : null
  },

  async saveAttempt({ score, levelScores = [] }) {
    if (!isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    const key = accountKey()

    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('game_save_attempt', {
        p_score: Math.max(0, Math.floor(Number(score) || 0)),
        p_level_scores: Array.isArray(levelScores) ? levelScores.map((n) => Math.max(0, Math.floor(Number(n) || 0))) : [],
      })
      if (error) {
        const reason = /already purchased/i.test(error.message)
          ? 'already-purchased'
          : /already/i.test(error.message)
            ? 'already-played'
            : error.message
        return { ok: false, reason }
      }
      const next = cacheRemote(mapGameRow(data))
      try {
        const { NotificationService } = await import('./NotificationService')
        if (next?.discountPercent > 0) NotificationService.notifyWelcomeReward(key, next.discountPercent)
      } catch {
        // optional
      }
      return { ok: true, state: next }
    }

    const existing = getDb().game?.[key]
    if (existing?.completed) return { ok: true, state: existing, duplicate: true }
    const eligible = await this.isEligibleToPlay()
    if (!eligible.ok) return { ok: false, reason: eligible.reason, state: eligible.state }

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
      score: Math.max(
        0,
        Math.min(
          GAMEPLAY_CONFIG.levels.reduce((sum, level) => sum + level.requiredScore, 0),
          Math.floor(Number(score) || 0),
        ),
      ),
      levelScores: validatedLevelScores,
      highestCompletedLevel,
      discountPercent: percent,
      rewardStatus: percent > 0 ? 'validated' : 'no-reward',
      completedAt: Date.now(),
      attemptId: `game-${Date.now()}`,
      appliedToOrderId: null,
      skippedInvite: false,
    }
    if (key) writeLocal(key, payload)
    return { ok: true, state: payload }
  },

  async markInviteSkipped() {
    if (!isB2CLoggedIn()) return { ok: false }
    const key = accountKey()
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('game_mark_skipped')
      if (error) return { ok: false, reason: error.message }
      return { ok: true, state: cacheRemote(mapGameRow(data)) }
    }
    const prev = (await this.getState()) || {}
    if (prev.completed) return { ok: true }
    const payload = { ...prev, skippedInvite: true, skippedAt: Date.now() }
    if (key) writeLocal(key, payload)
    return { ok: true }
  },

  async getApplicableDiscountPercent() {
    if (!isB2CLoggedIn()) return 0
    const key = accountKey()
    const state = await this.getState()
    if (!state?.completed || state.appliedToOrderId) return 0
    if (gameConfig().firstPurchaseOnly && (await customerHasPaidOrder(key))) return 0
    return Number(state.discountPercent) || 0
  },

  async markDiscountApplied(orderId) {
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('game_mark_discount_applied', { p_order_id: orderId })
      if (error) {
        console.warn('[GameService] mark_discount_applied failed', error.message)
        return null
      }
      return cacheRemote(mapGameRow(data))
    }
    const key = accountKey()
    if (!key) return null
    const prev = await this.getState()
    if (!prev?.completed) return null
    if (prev.appliedToOrderId) return prev
    const next = { ...prev, appliedToOrderId: orderId, appliedAt: Date.now() }
    writeLocal(key, next)
    return next
  },
}

export default GameService
