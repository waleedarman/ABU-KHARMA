import { useCallback, useEffect, useRef, useState } from 'react'
import blackUrl from '@ak-game/game/black-seed.png'
import goldenUrl from '@ak-game/game/golden-seed.png'
import rockUrl from '@ak-game/game/rock.png'
import {
  GAME_CONFIG,
  difficultyForLevel,
  discountFromScore,
  levelFromScore,
  normalizeDisplayScore,
  pickItemType,
} from './gameConfig'

let itemSeq = 0

function createItem(arenaWidth) {
  const type = pickItemType()
  const size = type === 'rock' ? 46 : type === 'golden' ? 42 : 34
  const margin = 24
  const x = margin + Math.random() * Math.max(1, arenaWidth - size - margin * 2)
  return {
    id: `item-${++itemSeq}-${Date.now()}`,
    type,
    x,
    y: -size,
    size,
    collected: false,
    missed: false,
  }
}

function srcForType(type) {
  if (type === 'golden') return goldenUrl
  if (type === 'rock') return rockUrl
  return blackUrl
}

export function useGameEngine({ enabled, audioRef, onComplete }) {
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

  const [hud, setHud] = useState({
    score: 0,
    hearts: GAME_CONFIG.maxHearts,
    level: 1,
    discount: 0,
    timeLeft: GAME_CONFIG.durationSeconds,
    paused: false,
    hitFlash: false,
    floats: [],
    started: false,
  })

  useEffect(() => {
    onCompleteRef.current = onComplete
    enabledRef.current = enabled
  }, [onComplete, enabled])

  const endGame = useCallback(
    (reason) => {
      if (completedRef.current) return
      completedRef.current = true
      const snap = stateRef.current
      if (!snap) return
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
      const score = normalizeDisplayScore(snap.score)
      const discountPercent = discountFromScore(score)
      audioRef?.current?.playGameOver?.()
      onCompleteRef.current?.({ score, discountPercent, reason })
    },
    [audioRef],
  )

  const publishHud = useCallback((snap, force = false) => {
    setHud((prev) => {
      if (
        !force &&
        prev.score === snap.score &&
        prev.hearts === snap.hearts &&
        prev.level === snap.level &&
        prev.discount === snap.discount &&
        Math.ceil(prev.timeLeft) === Math.ceil(snap.timeLeft) &&
        prev.paused === snap.paused &&
        prev.hitFlash === snap.hitFlash &&
        prev.floats.length === snap.floats.length
      ) {
        return prev
      }
      return {
        score: snap.score,
        hearts: snap.hearts,
        level: snap.level,
        discount: snap.discount,
        timeLeft: snap.timeLeft,
        paused: snap.paused,
        hitFlash: snap.hitFlash,
        floats: snap.floats.slice(),
        started: true,
      }
    })
  }, [])

  const removeItemEl = useCallback((id) => {
    const el = itemElsRef.current.get(id)
    if (el?.parentNode) el.parentNode.removeChild(el)
    itemElsRef.current.delete(id)
  }, [])

  const clearItemEls = useCallback(() => {
    for (const id of [...itemElsRef.current.keys()]) removeItemEl(id)
  }, [removeItemEl])

  const ensureItemEl = useCallback(
    (item) => {
      const layer = layerRef.current
      if (!layer) return null
      let el = itemElsRef.current.get(item.id)
      if (!el) {
        el = document.createElement('img')
        el.className = `ak-wg-item ak-wg-item--${item.type}`
        el.alt = ''
        el.draggable = false
        el.src = srcForType(item.type)
        el.style.width = `${item.size}px`
        el.style.height = `${item.size}px`
        layer.appendChild(el)
        itemElsRef.current.set(item.id, el)
      }
      return el
    },
    [],
  )

  const loopRef = useRef(null)

  loopRef.current = (ts) => {
    const snap = stateRef.current
    if (!snap || completedRef.current || !enabledRef.current) return
    if (snap.paused) return

    if (!lastTsRef.current) lastTsRef.current = ts
    const dt = Math.min(0.05, (ts - lastTsRef.current) / 1000)
    lastTsRef.current = ts

    const arena = arenaRef.current
    if (!arena) {
      rafRef.current = requestAnimationFrame((t) => loopRef.current(t))
      return
    }

    const rect = arena.getBoundingClientRect()
    const width = rect.width
    const height = rect.height
    const playerW = Math.max(70, Math.min(130, width * GAME_CONFIG.playerWidthRatio))
    const playerH = playerW * 1.35
    const groundY = height * 0.78

    let vx = 0
    if (keysRef.current.left) vx -= 1
    if (keysRef.current.right) vx += 1
    if (pointerXRef.current != null) {
      const target = pointerXRef.current - playerW / 2
      const delta = target - snap.playerX
      vx = Math.abs(delta) > 6 ? Math.sign(delta) : 0
    }

    snap.playerX += vx * GAME_CONFIG.playerSpeed * dt
    snap.playerX = Math.max(8, Math.min(width - playerW - 8, snap.playerX))
    if (vx !== 0) snap.facing = vx > 0 ? 1 : -1
    snap.moving = vx !== 0

    const playerEl = playerElRef.current
    if (playerEl) {
      playerEl.style.left = `${snap.playerX}px`
      playerEl.style.top = `${groundY - playerH}px`
      playerEl.style.width = `${playerW}px`
      playerEl.style.height = `${playerH}px`
      playerEl.style.transform = `scaleX(${snap.facing < 0 ? -1 : 1})`
      playerEl.classList.toggle('is-moving', snap.moving)
    }

    if (GAME_CONFIG.enforceTimeLimit && GAME_CONFIG.durationSeconds > 0) {
      snap.timeLeft = Math.max(0, snap.timeLeft - dt)
      if (snap.timeLeft <= 0) {
        publishHud(snap, true)
        endGame('time')
        return
      }
    } else {
      snap.timeLeft = 0
    }

    snap.level = levelFromScore(snap.score)
    const { fallSpeed, spawnInterval } = difficultyForLevel(snap.level)

    spawnAccRef.current += dt * 1000
    if (spawnAccRef.current >= spawnInterval) {
      spawnAccRef.current = 0
      snap.items.push(createItem(width))
    }

    const hb = GAME_CONFIG.basketHitbox
    const basket = {
      x: snap.playerX + playerW * hb.offsetXRatio,
      y: groundY - playerH + playerH * hb.offsetYRatio,
      w: playerW * hb.widthRatio,
      h: playerH * hb.heightRatio,
    }
    if (snap.facing < 0) {
      basket.x = snap.playerX + playerW * (1 - hb.offsetXRatio - hb.widthRatio)
    }

    const now = performance.now()
    const bornFloats = []
    const aliveIds = new Set()

    for (const item of snap.items) {
      if (item.collected || item.missed) continue
      item.y += fallSpeed * dt
      aliveIds.add(item.id)

      const el = ensureItemEl(item)
      if (el) {
        el.style.left = `${item.x}px`
        el.style.top = `${item.y}px`
      }

      const overlaps =
        item.x < basket.x + basket.w &&
        item.x + item.size > basket.x &&
        item.y < basket.y + basket.h &&
        item.y + item.size > basket.y

      if (overlaps) {
        item.collected = true
        removeItemEl(item.id)
        if (item.type === 'rock') {
          snap.hearts = Math.max(0, snap.hearts - 1)
          snap.hitFlashUntil = now + 280
          audioRef?.current?.playHit?.()
          if (snap.hearts <= 0) {
            snap.hitFlash = true
            publishHud(snap, true)
            endGame('hearts')
            return
          }
        } else {
          const pts = item.type === 'golden' ? GAME_CONFIG.points.golden : GAME_CONFIG.points.black
          snap.score = Math.min(GAME_CONFIG.maxScore, snap.score + pts)
          snap.discount = discountFromScore(snap.score)
          if (item.type === 'golden') audioRef?.current?.playGolden?.()
          else audioRef?.current?.playCatch?.()
          bornFloats.push({
            id: `f-${item.id}`,
            x: basket.x + basket.w / 2,
            y: basket.y,
            text: `+${pts}`,
            born: now,
          })
        }
        continue
      }

      if (item.y > height + 40) {
        item.missed = true
        removeItemEl(item.id)
      }
    }

    snap.items = snap.items.filter((item) => !item.collected && !item.missed)
    for (const id of [...itemElsRef.current.keys()]) {
      if (!aliveIds.has(id)) removeItemEl(id)
    }

    snap.floats = [...snap.floats, ...bornFloats].filter((f) => now - f.born < 900)
    snap.hitFlash = now < (snap.hitFlashUntil || 0)

    hudAccRef.current += dt
    if (hudAccRef.current >= 0.08 || bornFloats.length || snap.hitFlash) {
      hudAccRef.current = 0
      publishHud(snap)
    }

    rafRef.current = requestAnimationFrame((t) => loopRef.current(t))
  }

  const startLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    lastTsRef.current = 0
    rafRef.current = requestAnimationFrame((t) => loopRef.current(t))
  }, [])

  const start = useCallback(() => {
    const arena = arenaRef.current
    const width = arena?.getBoundingClientRect().width || window.innerWidth
    const height = arena?.getBoundingClientRect().height || window.innerHeight
    const playerW = Math.max(70, Math.min(130, width * GAME_CONFIG.playerWidthRatio))
    const playerH = playerW * 1.35
    const groundY = height * 0.78

    completedRef.current = false
    spawnAccRef.current = 0
    lastTsRef.current = 0
    hudAccRef.current = 0
    keysRef.current = { left: false, right: false }
    pointerXRef.current = null
    clearItemEls()

    stateRef.current = {
      started: true,
      paused: false,
      score: 0,
      hearts: GAME_CONFIG.maxHearts,
      level: 1,
      discount: 0,
      timeLeft: GAME_CONFIG.durationSeconds,
      playerX: width / 2 - playerW / 2,
      facing: 1,
      moving: false,
      hitFlash: false,
      hitFlashUntil: 0,
      floats: [],
      items: [],
    }

    const playerEl = playerElRef.current
    if (playerEl) {
      playerEl.style.left = `${stateRef.current.playerX}px`
      playerEl.style.top = `${groundY - playerH}px`
      playerEl.style.width = `${playerW}px`
      playerEl.style.height = `${playerH}px`
      playerEl.style.transform = 'scaleX(1)'
    }

    publishHud(stateRef.current, true)
    startLoop()
  }, [clearItemEls, publishHud, startLoop])

  const togglePause = useCallback(() => {
    const snap = stateRef.current
    if (!snap || completedRef.current || !snap.started) return
    snap.paused = !snap.paused
    publishHud(snap, true)
    if (!snap.paused) startLoop()
    else cancelAnimationFrame(rafRef.current)
  }, [publishHud, startLoop])

  useEffect(() => {
    if (!enabled) return undefined

    function onKeyDown(e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true
        e.preventDefault()
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keysRef.current.right = true
        e.preventDefault()
      }
      if (e.key === ' ' || e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault()
        togglePause()
      }
    }
    function onKeyUp(e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [enabled, togglePause])

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current)
      completedRef.current = true
      clearItemEls()
    }
  }, [clearItemEls])

  return {
    arenaRef,
    layerRef,
    playerElRef,
    hud,
    start,
    togglePause,
    setPointerX: (clientX) => {
      const arena = arenaRef.current
      if (!arena) return
      pointerXRef.current = clientX - arena.getBoundingClientRect().left
    },
    clearPointer: () => {
      pointerXRef.current = null
    },
    holdLeft: (active) => {
      keysRef.current.left = active
    },
    holdRight: (active) => {
      keysRef.current.right = active
    },
    resume: () => {
      if (stateRef.current?.paused) togglePause()
    },
  }
}
