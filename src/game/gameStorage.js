/**
 * Mock persistence for the welcome game.
 * Replace with Supabase / backend APIs later without changing screen UI.
 */

const STORAGE_KEY = 'abu-kharma-welcome-game'

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
  } catch {
    return null
  }
}

function write(value) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
}

export function getGameResult() {
  return read()
}

export function hasCompletedAttempt() {
  const result = read()
  return Boolean(result?.completed)
}

export function saveCompletedAttempt({ score, discountPercent }) {
  const payload = {
    completed: true,
    score: Number(score) || 0,
    discountPercent: Number(discountPercent) || 0,
    completedAt: Date.now(),
    attemptId: `local-${Date.now()}`,
    appliedToCart: false,
    // Future: userId, couponCode, serverValidated
  }
  write(payload)
  return payload
}

export function getWelcomeDiscount() {
  const result = read()
  if (!result?.completed) return 0
  if (result.appliedToCart) return 0
  return Number(result.discountPercent) || 0
}

export function peekWelcomeDiscount() {
  const result = read()
  if (!result?.completed) return 0
  return Number(result.discountPercent) || 0
}

export function markDiscountApplied() {
  const result = read()
  if (!result?.completed) return null
  const next = { ...result, appliedToCart: true, appliedAt: Date.now() }
  write(next)
  return next
}

export function clearGameResult() {
  localStorage.removeItem(STORAGE_KEY)
}

const FORCE_START_KEY = 'abu-kharma-game-force-start'

export function markGameForceStart() {
  try {
    sessionStorage.setItem(FORCE_START_KEY, '1')
  } catch {
    // ignore
  }
}

export function peekGameForceStart() {
  try {
    return sessionStorage.getItem(FORCE_START_KEY) === '1'
  } catch {
    return false
  }
}

export function clearGameForceStart() {
  try {
    sessionStorage.removeItem(FORCE_START_KEY)
  } catch {
    // ignore
  }
}
