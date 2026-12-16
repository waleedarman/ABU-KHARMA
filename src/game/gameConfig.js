/** Seasonal mechanics live here; artwork is supplied separately by the active theme. */
export const GAMEPLAY_CONFIG = {
  maxLives: 3,
  invulnerabilityMs: 900,
  comboLength: 5,
  comboBonus: 20,
  goldenRush: { durationMs: 5000, chancePerSpawn: 0.008 },
  slowMotion: { durationMs: 3000, speedMultiplier: 0.55 },
  baseFallSpeed: 168,
  difficultyRamp: { start: 0.88, end: 1.1 },
  spawnAcceleration: 0.1,
  minimumItemLaneGap: 120,
  levels: [
    { id: 1, name: 'beginner', durationSeconds: 30, requiredScore: 100, rewardPercent: 5, fallingSpeedMultiplier: 1, spawnIntervalMs: 1300, hazardChance: 0 },
    { id: 2, name: 'collector', durationSeconds: 30, requiredScore: 180, rewardPercent: 10, fallingSpeedMultiplier: 1.5, spawnIntervalMs: 900, hazardChance: 0.12 },
    { id: 3, name: 'master', durationSeconds: 30, requiredScore: 280, rewardPercent: 15, fallingSpeedMultiplier: 2, spawnIntervalMs: 650, hazardChance: 0.22 },
  ],
  items: {
    black: { score: 10, weight: 0.57, speedMultiplier: 1, effect: 'seed', sound: 'catch', collision: 'score', size: 38 },
    golden: { score: 30, weight: 0.12, rushWeight: 0.42, speedMultiplier: 1.04, effect: 'gold', sound: 'golden', collision: 'score', size: 46 },
    gift: { score: 50, weight: 0.09, speedMultiplier: 0.94, effect: 'gift', sound: 'gift', collision: 'score', size: 54 },
    heart: { score: 0, weight: 0.04, speedMultiplier: 0.88, effect: 'heart', sound: 'heart', collision: 'restore-life', size: 42 },
    slow: { score: 0, weight: 0.025, speedMultiplier: 0.9, effect: 'slow', sound: 'powerup', collision: 'slow-motion', size: 42 },
    rock: { score: 0, weight: 0, speedMultiplier: 1.06, effect: 'hit', sound: 'hit', collision: 'damage', size: 48 },
  },
  playerSpeed: 500,
  playerWidthRatio: 0.16,
  playerHeightRatio: 1.05,
  groundLineRatio: 0.85,
  spawnMarginRatio: 0.1,
  basketHitbox: { widthRatio: 0.36, heightRatio: 0.22, offsetXRatio: 0.51, offsetYRatio: 0.42 },
}

// Kept as a compatibility facade for screens that display game limits.
export const GAME_CONFIG = {
  maxHearts: GAMEPLAY_CONFIG.maxLives,
  maxScore: GAMEPLAY_CONFIG.levels.reduce((sum, level) => sum + level.requiredScore, 0),
  maxDiscountPercent: GAMEPLAY_CONFIG.levels.at(-1).rewardPercent,
  levels: GAMEPLAY_CONFIG.levels,
  points: Object.fromEntries(Object.entries(GAMEPLAY_CONFIG.items).map(([key, item]) => [key, item.score])),
}

export function levelConfig(level) {
  return GAMEPLAY_CONFIG.levels[Math.max(0, Math.min(GAMEPLAY_CONFIG.levels.length - 1, level - 1))]
}

export function discountForCompletedLevel(level) {
  return level > 0 ? levelConfig(level).rewardPercent : 0
}

export function discountFromScore(score) {
  let remaining = Math.max(0, Number(score) || 0)
  let completed = 0
  for (const level of GAMEPLAY_CONFIG.levels) {
    if (remaining < level.requiredScore) break
    remaining -= level.requiredScore
    completed = level.id
  }
  return discountForCompletedLevel(completed)
}

export function normalizeDisplayScore(rawScore) {
  return Math.max(0, Math.min(GAME_CONFIG.maxScore, Math.round(Number(rawScore) || 0)))
}

export function chooseItemType(random, level, hearts, goldenRush = false) {
  const hazardChance = levelConfig(level).hazardChance
  if (hazardChance > 0 && random() < hazardChance) return 'rock'
  const weights = Object.entries(GAMEPLAY_CONFIG.items)
    .filter(([type]) => type !== 'rock')
    .map(([type, item]) => {
      if (type === 'heart' && hearts >= GAMEPLAY_CONFIG.maxLives) return [type, 0]
      if (type === 'golden' && goldenRush) return [type, item.rushWeight]
      return [type, item.weight]
    })
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0)
  let roll = random() * total
  for (const [type, weight] of weights) {
    roll -= weight
    if (roll < 0) return type
  }
  return 'black'
}
