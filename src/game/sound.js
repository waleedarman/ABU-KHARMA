/** Lightweight Web Audio SFX — no external audio files required. */

function safeContext() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  return new AC()
}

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

  return {
    isMuted: () => muted,
    setMuted(value) {
      muted = Boolean(value)
      persistMuted()
    },
    toggleMute() {
      muted = !muted
      persistMuted()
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
    dispose() {
      if (ctx) {
        ctx.close().catch(() => {})
        ctx = null
      }
    },
  }
}
