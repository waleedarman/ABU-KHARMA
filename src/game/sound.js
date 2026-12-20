/** Lightweight Web Audio SFX — no external audio files required. */

function safeContext() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  return new AC()
}

/** Simple festive loop (approx. Jingle Bells motif) for Christmas mode. */
const CHRISTMAS_MELODY = [
  [659, 0.22], [659, 0.22], [659, 0.4],
  [659, 0.22], [659, 0.22], [659, 0.4],
  [659, 0.22], [784, 0.22], [523, 0.22], [587, 0.22], [659, 0.55],
  [698, 0.22], [698, 0.22], [698, 0.22], [698, 0.22],
  [698, 0.22], [659, 0.22], [659, 0.18], [659, 0.18],
  [659, 0.22], [587, 0.22], [587, 0.22], [659, 0.22], [587, 0.45], [784, 0.5],
]

export function createGameAudio() {
  const storageKey = 'abu-kharma-game-muted'
  let ctx = null
  let muted = (() => {
    try {
      return localStorage.getItem(storageKey) === '1'
    } catch {
      return false
    }
  })()
  let musicTimer = null
  let musicWanted = false
  let musicNote = 0

  function persistMuted() {
    try {
      localStorage.setItem(storageKey, muted ? '1' : '0')
    } catch {
      // Audio remains usable when browser storage is unavailable.
    }
  }

  function ensure() {
    if (!ctx) ctx = safeContext()
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }

  function tone({ freq = 440, duration = 0.12, type = 'sine', gain = 0.08, slide = 0 }) {
    // Game sound is disabled completely.
    return
    if (muted) return
    const audio = ensure()
    if (!audio) return

    const now = audio.currentTime
    const osc = audio.createOscillator()
    const amp = audio.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slide) osc.frequency.linearRampToValueAtTime(freq + slide, now + duration)
    amp.gain.setValueAtTime(0.0001, now)
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.02)
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(amp)
    amp.connect(audio.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  function clearMusicTimer() {
    if (musicTimer != null) {
      window.clearTimeout(musicTimer)
      musicTimer = null
    }
  }

  function scheduleMusicNote() {
    clearMusicTimer()
    if (!musicWanted || muted) return
    const audio = ensure()
    if (!audio) return
    const [freq, duration] = CHRISTMAS_MELODY[musicNote % CHRISTMAS_MELODY.length]
    musicNote += 1
    tone({ freq, duration: Math.max(0.08, duration * 0.85), type: 'triangle', gain: 0.035, slide: 12 })
    musicTimer = window.setTimeout(scheduleMusicNote, Math.round(duration * 1000))
  }

  function startChristmasMusic() {
    musicWanted = true
    if (muted) return
    ensure()
    if (musicTimer != null) return
    musicNote = 0
    scheduleMusicNote()
  }

  function stopChristmasMusic() {
    musicWanted = false
    clearMusicTimer()
  }

  return {
    isMuted: () => muted,
    setMuted(value) {
      muted = Boolean(value)
      persistMuted()
      if (muted) clearMusicTimer()
      else if (musicWanted) scheduleMusicNote()
    },
    toggleMute() {
      muted = !muted
      persistMuted()
      if (muted) clearMusicTimer()
      else if (musicWanted) scheduleMusicNote()
      return muted
    },
    unlock() {
      ensure()
    },
    playCatch() {
      tone({ freq: 620, duration: 0.1, type: 'triangle', gain: 0.07, slide: 180 })
    },
    playGolden() {
      tone({ freq: 740, duration: 0.14, type: 'sine', gain: 0.09, slide: 260 })
      setTimeout(() => tone({ freq: 980, duration: 0.1, type: 'triangle', gain: 0.05 }), 70)
    },
    playGift() {
      tone({ freq: 520, duration: 0.12, type: 'triangle', gain: 0.065, slide: 260 })
      setTimeout(() => tone({ freq: 780, duration: 0.16, type: 'sine', gain: 0.05, slide: 180 }), 80)
    },
    playHeart() {
      tone({ freq: 430, duration: 0.12, type: 'sine', gain: 0.055, slide: 160 })
    },
    playPowerup() {
      tone({ freq: 540, duration: 0.18, type: 'sine', gain: 0.065, slide: 360 })
      setTimeout(() => tone({ freq: 900, duration: 0.16, type: 'triangle', gain: 0.04 }), 80)
    },
    playCombo() {
      tone({ freq: 660, duration: 0.12, type: 'triangle', gain: 0.07, slide: 220 })
      setTimeout(() => tone({ freq: 990, duration: 0.16, type: 'sine', gain: 0.06, slide: 180 }), 100)
    },
    playGoldenRush() {
      tone({ freq: 520, duration: 0.22, type: 'triangle', gain: 0.055, slide: 320 })
      setTimeout(() => tone({ freq: 840, duration: 0.24, type: 'sine', gain: 0.05, slide: 240 }), 120)
    },
    playLevelUp() {
      tone({ freq: 540, duration: 0.12, type: 'triangle', gain: 0.06, slide: 220 })
      setTimeout(() => tone({ freq: 820, duration: 0.18, type: 'sine', gain: 0.055, slide: 260 }), 90)
    },
    playHit() {
      tone({ freq: 160, duration: 0.18, type: 'square', gain: 0.06, slide: -80 })
    },
    playGameOver() {
      tone({ freq: 320, duration: 0.2, type: 'sine', gain: 0.07, slide: -120 })
      setTimeout(() => tone({ freq: 220, duration: 0.28, type: 'triangle', gain: 0.06 }), 120)
    },
    playClick() {
      tone({ freq: 500, duration: 0.06, type: 'triangle', gain: 0.04 })
    },
    /** Short festive cue when Christmas mode turns on. */
    playChristmasMode() {
      tone({ freq: 523, duration: 0.14, type: 'triangle', gain: 0.07, slide: 40 })
      setTimeout(() => tone({ freq: 659, duration: 0.14, type: 'sine', gain: 0.06, slide: 30 }), 110)
      setTimeout(() => tone({ freq: 784, duration: 0.18, type: 'triangle', gain: 0.07, slide: 50 }), 220)
      setTimeout(() => tone({ freq: 1046, duration: 0.28, type: 'sine', gain: 0.055, slide: 80 }), 360)
      startChristmasMusic()
    },
    startChristmasMusic,
    stopChristmasMusic,
    dispose() {
      stopChristmasMusic()
      if (ctx) {
        ctx.close().catch(() => {})
        ctx = null
      }
    },
  }
}
