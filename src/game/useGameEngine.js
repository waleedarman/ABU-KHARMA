import { useCallback, useEffect, useRef, useState } from 'react'
import rockUrl from '@ak-game/game/rock.png'
import { getSeasonalTheme } from './seasonalThemes'
import {
  GAMEPLAY_CONFIG,
  GAME_CONFIG,
  chooseItemType,
  discountForCompletedLevel,
  levelConfig,
  normalizeDisplayScore,
} from './gameConfig'

let itemSeq = 0
function srcForType(type, theme) {
  const assets = theme.assets
  if (type === 'golden') return assets.goldenSeed
  if (type === 'gift') return assets.gift
  if (type === 'heart') return assets.heart
  if (type === 'rock') return rockUrl
  if (type === 'slow') return assets.icons.timer
  return assets.blackSeed
}

function createItem(arenaWidth, level, hearts, goldenRush, existingItems) {
  let type = chooseItemType(Math.random, level, hearts, goldenRush)
  const config = GAMEPLAY_CONFIG.items[type]
  const margin = arenaWidth * GAMEPLAY_CONFIG.spawnMarginRatio
  const range = Math.max(1, arenaWidth - config.size - margin * 2)
  let x = margin + Math.random() * range
  if (type === 'rock' && existingItems.some((item) => item.type === 'rock' && item.y < 250 && Math.abs(item.x - x) < 125)) {
    type = 'black'
  }
  // On narrow screens, choose the clearest open lane when items are falling together.
  let bestPenalty = Infinity
  for (let attempt = 0; attempt < 7; attempt += 1) {
    const candidate = attempt === 0 ? x : margin + Math.random() * range
    const penalty = existingItems.reduce((sum, item) => {
      if (Math.abs(item.y + config.size) > 230) return sum
      const horizontalGap = Math.max(0, Math.abs(item.x - candidate) - (item.size + config.size) / 2)
      return sum + Math.max(0, GAMEPLAY_CONFIG.minimumItemLaneGap - horizontalGap)
    }, 0)
    if (penalty < bestPenalty) {
      bestPenalty = penalty
      x = candidate
    }
    if (penalty === 0) break
  }
  return { id: `item-${++itemSeq}-${Date.now()}`, type, x, y: -config.size, size: config.size, collected: false, missed: false }
}

export function useGameEngine({ enabled, audioRef, onComplete, themeId = 'default' }) {
  const theme = getSeasonalTheme(themeId)
  const arenaRef = useRef(null)
  const layerRef = useRef(null)
  const playerElRef = useRef(null)
  const keysRef = useRef({ left: false, right: false })
  const pointerXRef = useRef(null)
  const stateRef = useRef(null)
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)
  const spawnAccRef = useRef(0)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)
  const enabledRef = useRef(enabled)
  const itemElsRef = useRef(new Map())
  const hudAccRef = useRef(0)

  const [hud, setHud] = useState({ score: 0, stageScore: 0, hearts: GAMEPLAY_CONFIG.maxLives, level: 1, discount: 0, timeLeft: levelConfig(1).durationSeconds, elapsedTime: 0, paused: false, hitFlash: false, floats: [], combo: 0, goldenRush: false, slowMotion: false, stageOutcome: null })

  useEffect(() => {
    onCompleteRef.current = onComplete
    enabledRef.current = enabled
  }, [onComplete, enabled])

  const removeItemEl = useCallback((id) => {
    const element = itemElsRef.current.get(id)
    if (element?.parentNode) element.parentNode.removeChild(element)
    itemElsRef.current.delete(id)
  }, [])

  const clearItemEls = useCallback(() => {
    for (const id of [...itemElsRef.current.keys()]) removeItemEl(id)
  }, [removeItemEl])

  const publishHud = useCallback((snap, force = false) => {
    setHud((prev) => {
      const goldenRush = Boolean(snap.goldenRushUntil && snap.goldenRushUntil > performance.now())
      const slowMotion = Boolean(snap.slowUntil && snap.slowUntil > performance.now())
      if (!force && prev.score === snap.score && prev.stageScore === snap.stageScore && prev.hearts === snap.hearts && prev.level === snap.level && prev.discount === snap.discount && Math.ceil(prev.timeLeft) === Math.ceil(snap.timeLeft) && Math.floor(prev.elapsedTime) === Math.floor(snap.elapsedTime) && prev.paused === snap.paused && prev.hitFlash === snap.hitFlash && prev.floats.length === snap.floats.length && prev.combo === snap.combo && prev.goldenRush === goldenRush && prev.slowMotion === slowMotion && prev.stageOutcome === snap.stageOutcome) return prev
      return { score: snap.score, stageScore: snap.stageScore, hearts: snap.hearts, level: snap.level, discount: snap.discount, timeLeft: snap.timeLeft, elapsedTime: snap.elapsedTime, paused: snap.paused, hitFlash: snap.hitFlash, floats: snap.floats.slice(), combo: snap.combo, goldenRush, slowMotion, stageOutcome: snap.stageOutcome }
    })
  }, [])

  const endGame = useCallback((reason) => {
    if (completedRef.current) return
    completedRef.current = true
    const snap = stateRef.current
    if (!snap) return
    cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
    const score = normalizeDisplayScore(snap.score)
    audioRef?.current?.playGameOver?.()
    onCompleteRef.current?.({
      score,
      levelScores: snap.levelScores,
      completedLevels: snap.completedLevels,
      highestCompletedLevel: snap.completedLevels.length,
      discountPercent: discountForCompletedLevel(snap.completedLevels.length),
      reason,
    })
  }, [audioRef])

  const ensureItemEl = useCallback((item) => {
    const layer = layerRef.current
    if (!layer) return null
    let element = itemElsRef.current.get(item.id)
    if (!element) {
      element = document.createElement('img')
      element.className = `ak-wg-item ak-wg-item--${item.type}`
      element.alt = ''
      element.draggable = false
      element.src = srcForType(item.type, theme)
      element.style.width = `${item.size}px`
      element.style.height = `${item.size}px`
      layer.appendChild(element)
      itemElsRef.current.set(item.id, element)
    }
    return element
  }, [theme])

  const loopRef = useRef(null)
  // Mutable game state is intentionally advanced inside the RAF loop.
  // oxlint-disable-next-line react/refs
  loopRef.current = (ts) => {
    const snap = stateRef.current
    if (!snap || completedRef.current || !enabledRef.current || snap.paused) return
    if (!lastTsRef.current) lastTsRef.current = ts
    const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000)
    lastTsRef.current = ts
    snap.elapsedTime += dt
    snap.levelElapsed += dt
    snap.timeLeft = Math.max(0, levelConfig(snap.level).durationSeconds - snap.levelElapsed)

    const arena = arenaRef.current
    if (!arena) {
      rafRef.current = requestAnimationFrame((frame) => loopRef.current(frame))
      return
    }
    const { width, height } = arena.getBoundingClientRect()
    const playerW = Math.max(80, Math.min(250, width * GAMEPLAY_CONFIG.playerWidthRatio))
    const playerH = playerW * GAMEPLAY_CONFIG.playerHeightRatio
    const groundY = height * GAMEPLAY_CONFIG.groundLineRatio

    let vx = Number(keysRef.current.right) - Number(keysRef.current.left)
    if (pointerXRef.current != null) {
      const delta = pointerXRef.current - playerW / 2 - snap.playerX
      vx = Math.abs(delta) > 6 ? Math.sign(delta) : 0
    }
    snap.playerX = Math.max(8, Math.min(width - playerW - 8, snap.playerX + vx * GAMEPLAY_CONFIG.playerSpeed * dt))
    if (vx) snap.facing = vx > 0 ? 1 : -1
    const playerEl = playerElRef.current
    if (playerEl) {
      playerEl.style.left = `${snap.playerX}px`
      playerEl.style.top = `${groundY - playerH}px`
      playerEl.style.width = `${playerW}px`
      playerEl.style.height = `${playerH}px`
      playerEl.style.transform = `scaleX(${snap.facing < 0 ? -1 : 1})`
      playerEl.classList.toggle('is-moving', vx !== 0)
    }

    const now = performance.now()
    if (playerEl) playerEl.classList.toggle('is-invulnerable', now < snap.invulnerableUntil)
    const level = levelConfig(snap.level)
    snap.goldenRushUntil = snap.goldenRushUntil > now ? snap.goldenRushUntil : 0
    snap.slowUntil = snap.slowUntil > now ? snap.slowUntil : 0
    const progress = Math.min(1, snap.levelElapsed / level.durationSeconds)
    const smoothRamp = GAMEPLAY_CONFIG.difficultyRamp.start + progress * (GAMEPLAY_CONFIG.difficultyRamp.end - GAMEPLAY_CONFIG.difficultyRamp.start)
    const slowMultiplier = snap.slowUntil ? GAMEPLAY_CONFIG.slowMotion.speedMultiplier : 1
    const fallSpeed = GAMEPLAY_CONFIG.baseFallSpeed * level.fallingSpeedMultiplier * smoothRamp * slowMultiplier

    spawnAccRef.current += dt * 1000
    const spawnInterval = level.spawnIntervalMs * (1 - progress * GAMEPLAY_CONFIG.spawnAcceleration)
    if (spawnAccRef.current >= spawnInterval) {
      spawnAccRef.current -= spawnInterval
      if (snap.level >= 2 && !snap.goldenRushUsed && Math.random() < GAMEPLAY_CONFIG.goldenRush.chancePerSpawn) {
        snap.goldenRushUsed = true
        snap.goldenRushUntil = now + GAMEPLAY_CONFIG.goldenRush.durationMs
        audioRef?.current?.playGoldenRush?.()
      }
      snap.items.push(createItem(width, snap.level, snap.hearts, Boolean(snap.goldenRushUntil), snap.items))
    }

    const hb = GAMEPLAY_CONFIG.basketHitbox
    const basket = { x: snap.playerX + playerW * hb.offsetXRatio, y: groundY - playerH + playerH * hb.offsetYRatio, w: playerW * hb.widthRatio, h: playerH * hb.heightRatio }
    if (snap.facing < 0) basket.x = snap.playerX + playerW * (1 - hb.offsetXRatio - hb.widthRatio)
    const bornFloats = []
    const aliveIds = new Set()
    for (const item of snap.items) {
      if (item.collected || item.missed) continue
      // RAF owns these item objects; React does not render or retain them as state.
      // oxlint-disable-next-line react/immutability
      item.y += fallSpeed * GAMEPLAY_CONFIG.items[item.type].speedMultiplier * dt
      aliveIds.add(item.id)
      const el = ensureItemEl(item)
      if (el) { el.style.left = `${item.x}px`; el.style.top = `${item.y}px` }
      const overlaps = item.x < basket.x + basket.w && item.x + item.size > basket.x && item.y < basket.y + basket.h && item.y + item.size > basket.y
      if (overlaps) {
        item.collected = true
        removeItemEl(item.id)
        const rule = GAMEPLAY_CONFIG.items[item.type]
        if (rule.collision === 'damage') {
          snap.combo = 0
          if (now >= snap.invulnerableUntil) {
            snap.hearts = Math.max(0, snap.hearts - 1)
            snap.invulnerableUntil = now + GAMEPLAY_CONFIG.invulnerabilityMs
            snap.hitFlashUntil = now + 300
            audioRef?.current?.playHit?.()
            bornFloats.push({ id: `f-${item.id}`, x: basket.x + basket.w / 2, y: basket.y, text: '−1', born: now })
          }
        } else if (rule.collision === 'restore-life') {
          snap.combo = 0
          snap.hearts = Math.min(GAMEPLAY_CONFIG.maxLives, snap.hearts + 1)
          audioRef?.current?.playHeart?.()
          bornFloats.push({ id: `f-${item.id}`, x: basket.x + basket.w / 2, y: basket.y, text: '+1 ♥', born: now })
        } else if (rule.collision === 'slow-motion') {
          snap.combo = 0
          snap.slowUntil = now + GAMEPLAY_CONFIG.slowMotion.durationMs
          audioRef?.current?.playPowerup?.()
          bornFloats.push({ id: `f-${item.id}`, x: basket.x + basket.w / 2, y: basket.y, text: 'SLOW', born: now })
        } else {
          snap.score = Math.min(GAME_CONFIG.maxScore, snap.score + rule.score)
          snap.stageScore += rule.score
          audioRef?.current?.[rule.sound]?.()
          const isSeed = item.type === 'black' || item.type === 'golden'
          if (isSeed) {
            snap.combo += 1
            if (snap.combo >= GAMEPLAY_CONFIG.comboLength) {
              const bonus = GAMEPLAY_CONFIG.comboBonus
              snap.score = Math.min(GAME_CONFIG.maxScore, snap.score + bonus)
              snap.stageScore += bonus
              snap.combo = 0
              audioRef?.current?.playCombo?.()
              bornFloats.push({ id: `combo-${item.id}`, x: basket.x + basket.w / 2, y: basket.y - 25, text: `COMBO +${bonus}`, born: now })
            }
          } else snap.combo = 0
          bornFloats.push({ id: `f-${item.id}`, x: basket.x + basket.w / 2, y: basket.y, text: `+${rule.score}`, born: now })
        }
      } else if (item.y > height + 40) {
        item.missed = true
        if (item.type === 'black' || item.type === 'golden') snap.combo = 0
        removeItemEl(item.id)
      }
    }
    snap.items = snap.items.filter((item) => !item.collected && !item.missed)
    for (const id of [...itemElsRef.current.keys()]) if (!aliveIds.has(id)) removeItemEl(id)
    snap.floats = [...snap.floats, ...bornFloats].filter((float) => now - float.born < 900)
    snap.hitFlash = now < (snap.hitFlashUntil || 0)

    if (snap.hearts <= 0) {
      snap.paused = true
      publishHud(snap, true)
      endGame('hearts')
      return
    }
    if (snap.timeLeft <= 0) {
      const score = Math.floor(snap.stageScore)
      if (score >= level.requiredScore) {
        snap.completedLevels.push(score)
        snap.levelScores.push(score)
        snap.discount = level.rewardPercent
        snap.stageOutcome = 'success'
        snap.paused = true
        snap.timeLeft = 0
        clearItemEls()
        snap.items = []
        audioRef?.current?.playLevelUp?.()
      } else {
        snap.paused = true
        snap.stageOutcome = 'failed'
        clearItemEls()
        snap.items = []
        publishHud(snap, true)
        endGame('score')
        return
      }
    }

    hudAccRef.current += dt
    if (hudAccRef.current >= 0.08 || bornFloats.length || snap.hitFlash || snap.timeLeft === 0) {
      hudAccRef.current = 0
      publishHud(snap, snap.timeLeft === 0)
    }
    if (!snap.paused) rafRef.current = requestAnimationFrame((frame) => loopRef.current(frame))
  }

  const startLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame((frame) => loopRef.current(frame))
  }, [])

  const start = useCallback(() => {
    const arena = arenaRef.current
    const width = arena?.getBoundingClientRect().width || window.innerWidth
    const height = arena?.getBoundingClientRect().height || window.innerHeight
    const playerW = Math.max(80, Math.min(250, width * GAMEPLAY_CONFIG.playerWidthRatio))
    const playerH = playerW * GAMEPLAY_CONFIG.playerHeightRatio
    const snap = {
      started: true, paused: false, score: 0, stageScore: 0, hearts: GAMEPLAY_CONFIG.maxLives,
      level: 1, discount: 0, timeLeft: levelConfig(1).durationSeconds, elapsedTime: 0, levelElapsed: 0,
      playerX: width / 2 - playerW / 2, facing: 1, moving: false, hitFlash: false,
      hitFlashUntil: 0, invulnerableUntil: 0, floats: [], items: [], combo: 0,
      completedLevels: [], levelScores: [], goldenRushUsed: false, goldenRushUntil: 0, slowUntil: 0,
      stageOutcome: null,
    }
    completedRef.current = false
    spawnAccRef.current = 0
    lastTsRef.current = 0
    hudAccRef.current = 0
    keysRef.current = { left: false, right: false }
    pointerXRef.current = null
    stateRef.current = snap
    clearItemEls()
    if (playerElRef.current) {
      playerElRef.current.style.left = `${snap.playerX}px`
      playerElRef.current.style.top = `${height * GAMEPLAY_CONFIG.groundLineRatio - playerH}px`
      playerElRef.current.style.width = `${playerW}px`
      playerElRef.current.style.height = `${playerH}px`
      playerElRef.current.style.transform = 'scaleX(1)'
    }
    publishHud(snap, true)
    startLoop()
  }, [clearItemEls, publishHud, startLoop])

  const beginNextLevel = useCallback(() => {
    const snap = stateRef.current
    if (!snap || completedRef.current || snap.level >= GAMEPLAY_CONFIG.levels.length) return
    snap.level += 1
    snap.levelElapsed = 0
    snap.stageScore = 0
    snap.timeLeft = levelConfig(snap.level).durationSeconds
    snap.stageOutcome = null
    snap.paused = false
    spawnAccRef.current = 0
    snap.items = []
    clearItemEls()
    publishHud(snap, true)
    startLoop()
  }, [clearItemEls, publishHud, startLoop])

  const togglePause = useCallback(() => {
    const snap = stateRef.current
    if (!snap || completedRef.current || !snap.started || snap.stageOutcome) return
    snap.paused = !snap.paused
    publishHud(snap, true)
    if (!snap.paused) startLoop()
    else cancelAnimationFrame(rafRef.current)
  }, [publishHud, startLoop])

  useEffect(() => {
    if (!enabled) return undefined
    function onKeyDown(event) {
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') { keysRef.current.left = true; event.preventDefault() }
      if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') { keysRef.current.right = true; event.preventDefault() }
      if (event.key === ' ' || event.key === 'Escape' || event.key === 'p' || event.key === 'P') { event.preventDefault(); togglePause() }
    }
    function onKeyUp(event) {
      if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') keysRef.current.left = false
      if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') keysRef.current.right = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp) }
  }, [enabled, togglePause])

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current)
    completedRef.current = true
    clearItemEls()
  }, [clearItemEls])

  return {
    arenaRef, layerRef, playerElRef, hud, start, beginNextLevel, finish: () => endGame('claimed'), togglePause,
    setPointerX: (clientX) => { const arena = arenaRef.current; if (arena) pointerXRef.current = clientX - arena.getBoundingClientRect().left },
    clearPointer: () => { pointerXRef.current = null },
    holdLeft: (active) => { keysRef.current.left = active },
    holdRight: (active) => { keysRef.current.right = active },
    resume: () => { if (stateRef.current?.paused && !stateRef.current.stageOutcome) togglePause() },
  }
}
