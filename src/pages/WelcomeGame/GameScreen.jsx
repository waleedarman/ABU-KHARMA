import { siteImages } from '@ak-site/site-assets.js'
import { useEffect, useMemo, useRef, useState } from 'react'
const logo = siteImages['/images/brand/logo-mark.png']
import background from '@ak-game/game/background-reconstructed.webp'
import playerSprite from '@ak-game/game/player.png'
import heart from '@ak-game/game/heart.png'
import { GAME_CONFIG } from '../../game/gameConfig'
import { useGameEngine } from '../../game/useGameEngine'

function GameScreen({ audio, onComplete }) {
  const audioRef = useRef(audio)
  const [muted, setMuted] = useState(() => Boolean(audio?.isMuted?.()))

  useEffect(() => {
    audioRef.current = audio
  }, [audio])

  const {
    arenaRef,
    layerRef,
    playerElRef,
    hud,
    start,
    togglePause,
    setPointerX,
    clearPointer,
    holdLeft,
    holdRight,
    resume,
  } = useGameEngine({
    enabled: true,
    audioRef,
    onComplete,
  })

  useEffect(() => {
    const id = requestAnimationFrame(() => start())
    return () => cancelAnimationFrame(id)
  }, [start])

  const hearts = useMemo(
    () => Array.from({ length: GAME_CONFIG.maxHearts }, (_, i) => i < hud.hearts),
    [hud.hearts],
  )

  const discountProgress = Math.min(100, (hud.discount / GAME_CONFIG.maxDiscountPercent) * 100)
  const timeLabel = Math.max(0, Math.ceil(hud.timeLeft))

  return (
    <main className="ak-wg-game">
      <div
        ref={arenaRef}
        className={`ak-wg-arena${hud.hitFlash ? ' is-hit' : ''}${hud.paused ? ' is-paused' : ''}`}
        style={{ backgroundImage: `url(${background})` }}
        onPointerDown={(event) => setPointerX(event.clientX)}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse' && event.buttons === 0) return
          setPointerX(event.clientX)
        }}
        onPointerUp={clearPointer}
        onPointerCancel={clearPointer}
      >
        <header className="ak-wg-hud" aria-label="Spielstatus">
          <div className="ak-wg-hud__brand">
            <img src={logo} alt="Abu Kharma" />
          </div>

          <div className="ak-wg-hud__chip">
            <span className="ak-wg-hud__emoji" aria-hidden="true">
              🏆
            </span>
            <span>Punkte: {hud.score}</span>
          </div>

          <div className="ak-wg-hud__chip ak-wg-hud__lives" aria-label={`${hud.hearts} Herzen`}>
            {hearts.map((alive, index) => (
              <img
                key={index}
                src={heart}
                alt=""
                className={`ak-wg-hud__heart${alive ? '' : ' is-empty'}`}
              />
            ))}
          </div>

          <div className="ak-wg-hud__chip">
            <span className="ak-wg-hud__emoji" aria-hidden="true">
              📶
            </span>
            <span>Level: {hud.level}</span>
          </div>

          <div className="ak-wg-hud__chip ak-wg-hud__discount">
            <span className="ak-wg-hud__emoji" aria-hidden="true">
              🎁
            </span>
            <div className="ak-wg-hud__discount-copy">
              <span>Aktueller Rabatt: {hud.discount}%</span>
              <div className="ak-wg-hud__bar" aria-hidden="true">
                <i style={{ width: `${discountProgress}%` }} />
              </div>
            </div>
            <button
              type="button"
              className="ak-wg-hud__info"
              title={`Bis zu ${GAME_CONFIG.maxDiscountPercent}% je nach Punktzahl`}
              aria-label="Rabattinfo"
            >
              i
            </button>
          </div>

          <div className="ak-wg-hud__chip ak-wg-hud__timer">
            <span>{timeLabel}s</span>
          </div>

          <div className="ak-wg-hud__controls">
            <button
              type="button"
              className="ak-wg-hud__round"
              aria-label={muted ? 'Ton einschalten' : 'Ton stummschalten'}
              onClick={(e) => {
                e.stopPropagation()
                const next = audio?.toggleMute?.()
                setMuted(Boolean(next))
                if (!next) audio?.playClick?.()
              }}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              type="button"
              className="ak-wg-hud__round"
              aria-label={hud.paused ? 'Fortsetzen' : 'Pause'}
              onClick={(e) => {
                e.stopPropagation()
                audio?.playClick?.()
                togglePause()
              }}
            >
              {hud.paused ? '▶' : '❚❚'}
            </button>
          </div>
        </header>

        <div ref={layerRef} className="ak-wg-layer" aria-hidden="true" />

        {hud.floats.map((f) => (
          <span key={f.id} className="ak-wg-float" style={{ left: f.x, top: f.y }}>
            {f.text}
          </span>
        ))}

        <div ref={playerElRef} className="ak-wg-player">
          <img src={playerSprite} alt="Abu Kharma Sammler" draggable={false} />
        </div>

        <div className="ak-wg-touch" aria-hidden="true">
          <button
            type="button"
            className="ak-wg-touch__btn"
            onPointerDown={(e) => {
              e.stopPropagation()
              holdLeft(true)
            }}
            onPointerUp={() => holdLeft(false)}
            onPointerCancel={() => holdLeft(false)}
            onPointerLeave={() => holdLeft(false)}
          >
            ◀
          </button>
          <button
            type="button"
            className="ak-wg-touch__btn"
            onPointerDown={(e) => {
              e.stopPropagation()
              holdRight(true)
            }}
            onPointerUp={() => holdRight(false)}
            onPointerCancel={() => holdRight(false)}
            onPointerLeave={() => holdRight(false)}
          >
            ▶
          </button>
        </div>

        {hud.paused ? (
          <div className="ak-wg-pause">
            <div className="ak-wg-pause__card">
              <h2>Pause</h2>
              <p>Das Spiel ist angehalten. Sie können jederzeit weiterspielen.</p>
              <button
                type="button"
                className="ak-wg-btn"
                onClick={() => {
                  audio?.playClick?.()
                  resume()
                }}
              >
                Weiterspielen
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  )
}

export default GameScreen
