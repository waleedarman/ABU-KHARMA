/** Seasonal mechanics live here; artwork is supplied separately by the active theme. */
export const GAMEPLAY_CONFIG = {
  maxLives: 3,
  /** Lives are for the whole run across all levels — no mid-run restores. */
  allowLifeRestore: false,
  invulnerabilityMs: 650,
  comboLength: 5,
  comboBonus: 20,
  goldenRush: { durationMs: 4500, chancePerSpawn: 0.006 },
  slowMotion: { durationMs: 2600, speedMultiplier: 0.55 },
  baseFallSpeed: 210,
  difficultyRamp: { start: 1.08, end: 1.55 },
  spawnAcceleration: 0.28,
  minimumItemLaneGap: 100,
  /** Never allow more than this many non-hazard spawns in a row. */
  maxSafeSpawns: 2,
  levels: [
    {
      id: 1,
      name: 'beginner',
      durationSeconds: 35,
      requiredScore: 190,
      rewardPercent: 5,
      fallingSpeedMultiplier: 1.45,
      spawnIntervalMs: 680,
      hazardChance: 0.34,
      maxSafeSpawns: 2,
      playableWidthRatio: 0.88,
    },
    {
      id: 2,
      name: 'collector',
      durationSeconds: 35,
      requiredScore: 300,
      rewardPercent: 10,
      fallingSpeedMultiplier: 2.0,
      spawnIntervalMs: 460,
      hazardChance: 0.42,
      maxSafeSpawns: 1,
      playableWidthRatio: 0.74,
    },
    {
      id: 3,
      name: 'master',
      durationSeconds: 40,
      requiredScore: 430,
      rewardPercent: 15,
      fallingSpeedMultiplier: 2.6,
      spawnIntervalMs: 320,
      hazardChance: 0.5,
      maxSafeSpawns: 1,
      playableWidthRatio: 0.6,
    },
  ],
  items: {
    black: { score: 10, weight: 0.52, speedMultiplier: 1, effect: 'seed', sound: 'catch', collision: 'score', size: 38 },
    golden: { score: 30, weight: 0.11, rushWeight: 0.4, speedMultiplier: 1.08, effect: 'gold', sound: 'golden', collision: 'score', size: 46 },
    gift: { score: 50, weight: 0.07, speedMultiplier: 0.96, effect: 'gift', sound: 'gift', collision: 'score', size: 54 },
    // Hearts disabled — 3 lives cover the full 3-level run.
    heart: { score: 0, weight: 0, speedMultiplier: 0.88, effect: 'heart', sound: 'heart', collision: 'restore-life', size: 42 },
    slow: { score: 0, weight: 0.02, speedMultiplier: 0.9, effect: 'slow', sound: 'powerup', collision: 'slow-motion', size: 42 },
    rock: { score: 0, weight: 0, speedMultiplier: 1.18, effect: 'hit', sound: 'hit', collision: 'damage', size: 48 },
    // Replaces falling walls — seed sacks / lanterns as hazards.
    sack: { score: 0, weight: 0, speedMultiplier: 0.95, effect: 'hit', sound: 'hit', collision: 'damage', size: 62 },
    lantern: { score: 0, weight: 0, speedMultiplier: 1.05, effect: 'hit', sound: 'hit', collision: 'damage', size: 44 },
  },
  playerSpeed: 780,
  playerPointerBoost: 1.35,
  playerWidthRatio: 0.16,
  playerHeightRatio: 1.05,
  groundLineRatio: 0.85,
  spawnMarginRatio: 0.1,
  basketHitbox: { widthRatio: 0.36, heightRatio: 0.22, offsetXRatio: 0.51, offsetYRatio: 0.42 },
}

export const HAZARD_TYPES = new Set(['rock', 'sack', 'lantern'])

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

function pickHazard(random) {
  const roll = random()
  if (roll < 0.5) return 'rock'
  if (roll < 0.82) return 'sack'
  return 'lantern'
}

export function chooseItemType(random, level, hearts, goldenRush = false, forceHazard = false) {
  const rules = levelConfig(level)
  if (forceHazard) return pickHazard(random)

  const hazardChance = rules.hazardChance || 0
  if (hazardChance > 0 && random() < hazardChance) return pickHazard(random)

  const weights = Object.entries(GAMEPLAY_CONFIG.items)
    .filter(([type]) => !HAZARD_TYPES.has(type))
    .map(([type, item]) => {
      if (type === 'heart') return [type, 0]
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
