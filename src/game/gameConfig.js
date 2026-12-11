/** Configurable welcome-game rules — mirrors PLATFORM.game for the engine. */

import { PLATFORM, discountFromScoreConfig } from '../services/platformConfig'

export const GAME_CONFIG = {
  durationSeconds: PLATFORM.game.enforceTimeLimit ? PLATFORM.game.durationSeconds || 45 : 0,
  enforceTimeLimit: PLATFORM.game.enforceTimeLimit,
  maxHearts: PLATFORM.game.maxHearts,
  maxScore: PLATFORM.game.maxScore,
  points: { black: 10, golden: 30 },
  discountTiers: PLATFORM.game.discountTiers,
  maxDiscountPercent: PLATFORM.game.maxDiscountPercent,
  spawnIntervalMs: { start: 1100, min: 450 },
  fallSpeed: { start: 150, max: 340 },
  playerSpeed: 460,
  levelEveryPoints: 40,
  itemWeights: { black: 0.62, golden: 0.18, rock: 0.2 },
  playerWidthRatio: 0.12,
  basketHitbox: {
    widthRatio: 0.55,
    heightRatio: 0.22,
    offsetXRatio: 0.35,
    offsetYRatio: 0.28,
  },
}

export function discountFromScore(score) {
  return discountFromScoreConfig(score, PLATFORM.game)
}

export function levelFromScore(score) {
  const points = Math.max(0, Number(score) || 0)
  return Math.max(1, Math.floor(points / GAME_CONFIG.levelEveryPoints) + 1)
}

export function difficultyForLevel(level) {
  const t = Math.min(1, Math.max(0, (level - 1) / 6))
  const fallSpeed =
    GAME_CONFIG.fallSpeed.start +
    (GAME_CONFIG.fallSpeed.max - GAME_CONFIG.fallSpeed.start) * t
  const spawnInterval =
    GAME_CONFIG.spawnIntervalMs.start -
    (GAME_CONFIG.spawnIntervalMs.start - GAME_CONFIG.spawnIntervalMs.min) * t
  return { fallSpeed, spawnInterval }
}

export function pickItemType(random = Math.random) {
  const { black, golden } = GAME_CONFIG.itemWeights
  const roll = random()
  if (roll < black) return 'black'
  if (roll < black + golden) return 'golden'
  return 'rock'
}

export function normalizeDisplayScore(rawScore) {
  return Math.max(0, Math.min(GAME_CONFIG.maxScore, Math.round(Number(rawScore) || 0)))
}
