import { useEffect, useMemo, useRef, useState } from 'react'
import wallUrl from '@ak-game/christmas/decor/stone-wall.png'
import rockUrl from '@ak-game/game/rock.png'
import sackUrl from '@ak-game/christmas/decor/seed-sack.png'
import lanternUrl from '@ak-game/christmas/decor/lantern.png'
import { GAMEPLAY_CONFIG, levelConfig } from '../../game/gameConfig'
import { getSeasonalTheme } from '../../game/seasonalThemes'
import { useGameEngine } from '../../game/useGameEngine'
import { useLanguage } from '../../i18n/LanguageContext'
import { useSeasonalTheme } from '../../seasonal/SeasonalThemeContext.js'

const snowflakes = Array.from({ length: 24 }, (_, i) => i)

function GameScreen({ audio, onComplete }) {
  const audioRef = useRef(audio)
  const { t, tf, isRtl } = useLanguage()
  const { activeTheme, isChristmas } = useSeasonalTheme()
  const theme = getSeasonalTheme(activeTheme)
  const gameTitle = isChristmas ? t.gameInfoTitle : t.gameClassicTitle
  const [muted, setMuted] = useState(() => Boolean(audio?.isMuted?.()))
  const [helpOpen, setHelpOpen] = useState(false)
  const [countdown, setCountdown] = useState(3)
  const [running, setRunning] = useState(false)
  const [nextCountdown, setNextCountdown] = useState(null)
  const { arenaRef, layerRef, playerElRef, hud, start, beginNextLevel, finish, togglePause, setPointerX, clearPointer, holdLeft, holdRight, resume } = useGameEngine({ enabled: true, audioRef, onComplete, themeId: activeTheme })

  useEffect(() => { audioRef.current = audio }, [audio])
  useEffect(() => {
    if (!isChristmas) {
      audio?.stopChristmasMusic?.()
      return undefined
    }
    audio?.unlock?.()
    audio?.startChristmasMusic?.()
    return () => audio?.stopChristmasMusic?.()
  }, [audio, isChristmas])
  useEffect(() => {
    let value = 3
    const timer = window.setInterval(() => {
      value -= 1
      if (value <= 0) {
        window.clearInterval(timer)
        setCountdown(0)
        setRunning(true)
        audio?.unlock?.()
        audio?.playClick?.()
        if (isChristmas) audio?.startChristmasMusic?.()
        start()
      } else setCountdown(value)
    }, 650)
    return () => window.clearInterval(timer)
  }, [start, audio, isChristmas])

  useEffect(() => {
    if (nextCountdown === null) return undefined
    if (nextCountdown <= 0) {
      beginNextLevel()
      return undefined
    }
    const timer = window.setTimeout(() => {
      if (nextCountdown === 1) {
        setNextCountdown(null)
        beginNextLevel()
      } else setNextCountdown(nextCountdown - 1)
    }, 700)
    return () => window.clearTimeout(timer)
  }, [nextCountdown, beginNextLevel])

  const hearts = useMemo(() => Array.from({ length: GAMEPLAY_CONFIG.maxLives }, (_, i) => i < hud.hearts), [hud.hearts])
  const levelRule = levelConfig(hud.level)
  const stageProgress = Math.min(100, (hud.stageScore / levelRule.requiredScore) * 100)
  const timeLabel = `${Math.max(0, Math.ceil(hud.timeLeft))}s`
  const icon = theme.assets.icons
  const stop = (event) => event.stopPropagation()
  const continueToNextLevel = () => {
    audio?.playClick?.()
    setNextCountdown(3)
  }

  return (
    <main className="ak-wg-game" dir={isRtl ? 'rtl' : 'ltr'}>
      <div
        ref={arenaRef}
        className={`ak-wg-arena${hud.hitFlash ? ' is-hit' : ''}${hud.paused ? ' is-paused' : ''}${hud.goldenRush ? ' is-golden-rush' : ''}${hud.slowMotion ? ' is-slow-motion' : ''}`}
        style={{ '--arena-bg': `url("${theme.assets.background}")`, '--arena-bg-mobile': `url("${theme.assets.mobileBackground}")`, '--gold-spark': `url("${theme.assets.goldSpark}")` }}
        onPointerDown={(e) => {
          // Touch/pen drag moves the hero. Mouse clicks no longer steal keyboard control.
          if (e.pointerType === 'mouse') return
          setPointerX(e.clientX)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') return
          setPointerX(e.clientX)
        }}
        onPointerUp={clearPointer}
        onPointerCancel={clearPointer}
      >
        {isChristmas && (
          <div className="ak-wg-snow" aria-hidden="true">
            {snowflakes.map((i) => (
              <i key={i} style={{ left: `${(i * 47 + 4) % 100}%`, animationDelay: `${i * -0.8}s`, backgroundImage: `url("${theme.assets.snowParticle}")` }} />
            ))}
          </div>
        )}
        {hud.wallInset > 8 && (
          <div className="ak-wg-side-walls" aria-hidden="true">
            <div className="ak-wg-side-walls__panel is-left" style={{ width: hud.wallInset, backgroundImage: `url("${wallUrl}")` }} />
            <div className="ak-wg-side-walls__panel is-right" style={{ width: hud.wallInset, backgroundImage: `url("${wallUrl}")` }} />
          </div>
        )}
        <header className="ak-wg-hud" aria-label={t.gameHudInfo}>
          <img className="ak-wg-hud__brand" src={theme.assets.logo} alt="Abu Kharma — Nablus since 1918" />
          <div className="ak-wg-hud__chip"><img src={icon.trophy} alt=""/><span>{t.gameHudScore}: {hud.score}</span></div>
          <div className="ak-wg-hud__chip ak-wg-hud__lives" aria-label={tf('gameHudLives', { count: hud.hearts })}>{hearts.map((alive, i) => <img key={i} src={theme.assets.heart} alt={alive ? '♥' : ''} className={alive ? '' : 'is-empty'} />)}</div>
          <div className="ak-wg-hud__chip"><img src={icon.level} alt=""/><span>{t.gameHudLevel}: {hud.level}</span></div>
          <div className="ak-wg-hud__chip ak-wg-hud__discount"><img src={icon.gift} alt=""/><div><span>{t.gameHudDiscount}: {hud.discount}%</span><div className="ak-wg-hud__bar"><i style={{ width: `${stageProgress}%` }}/></div></div></div>
          <div className="ak-wg-hud__chip ak-wg-hud__timer"><img src={icon.timer} alt=""/><span>{timeLabel}</span></div>
          <div className="ak-wg-hud__controls">
            <button type="button" className="ak-wg-hud__round" aria-label={muted ? t.gameHudSoundOn : t.gameHudSoundOff} title={muted ? t.gameHudSoundOn : t.gameHudSoundOff} onClick={(e) => { stop(e); const next = audio?.toggleMute?.(); setMuted(Boolean(next)); if (!next) audio?.playClick?.() }}><img src={muted ? icon.mute : icon.sound} alt=""/></button>
            <button type="button" className="ak-wg-hud__round" aria-label={hud.paused ? t.gameHudResume : t.gameHudPause} onClick={(e) => { stop(e); audio?.playClick?.(); togglePause() }}><img src={hud.paused ? icon.play : icon.pause} alt=""/></button>
            <button type="button" className="ak-wg-hud__round" aria-label={t.gameHudInfo} onClick={(e) => { stop(e); togglePause(); setHelpOpen(true) }}><img src={icon.info} alt=""/></button>
          </div>
        </header>
        {isChristmas && (
          <div className="ak-wg-season-ribbon">
            <img src={icon.snowflake} alt="" />
            {t.gameWelcomeTitle}
          </div>
        )}
        <div className="ak-wg-stage-progress" aria-live="polite">{tf('gameStageProgress', { score: hud.stageScore, target: levelRule.requiredScore })}</div>
        {hud.combo > 0 && <div className="ak-wg-combo" key={hud.combo}>{tf('gameCombo', { count: hud.combo, target: GAMEPLAY_CONFIG.comboLength })}</div>}
        {hud.goldenRush && <div className="ak-wg-event-pill">{t.gameGoldenRush}</div>}
        {hud.slowMotion && <div className="ak-wg-event-pill ak-wg-event-pill--slow"><img src={icon.timer} alt=""/>{t.gameSlowMotion}</div>}
        <div ref={layerRef} className="ak-wg-layer" aria-hidden="true" />
        {hud.floats.map((float) => <span key={float.id} className={`ak-wg-float${float.text.startsWith('COMBO') ? ' is-combo' : ''}`} style={{ left: float.x, top: float.y }}>{float.text}</span>)}
        <div
          ref={playerElRef}
          className={`ak-wg-player${isChristmas && theme.assets.heroRunSheet ? '' : ' is-classic'}`}
        >
          <img className="ak-wg-player__idle" src={theme.assets.heroIdle} alt="" draggable={false} />
          {isChristmas && theme.assets.heroRunSheet ? (
            <i className="ak-wg-player__run" style={{ backgroundImage: `url("${theme.assets.heroRunSheet}")` }} />
          ) : null}
        </div>
        <div className="ak-wg-touch"><button type="button" aria-label="Left" onPointerDown={(e) => { stop(e); holdLeft(true) }} onPointerUp={() => holdLeft(false)} onPointerCancel={() => holdLeft(false)} onPointerLeave={() => holdLeft(false)}><img src={icon.left} alt=""/></button><button type="button" aria-label="Right" onPointerDown={(e) => { stop(e); holdRight(true) }} onPointerUp={() => holdRight(false)} onPointerCancel={() => holdRight(false)} onPointerLeave={() => holdRight(false)}><img src={icon.right} alt=""/></button></div>
        {!running && <div className="ak-wg-countdown" aria-live="polite"><span>{countdown || t.gameCountdownLabel}</span></div>}
        {hud.stageOutcome === 'success' && nextCountdown === null && <div className="ak-wg-pause ak-wg-transition"><section className="ak-wg-modal ak-wg-stage-modal"><div className="ak-wg-celebration" aria-hidden="true">✦ ✧ ✦</div><p className="ak-wg-modal__eyebrow">{tf('gameStageComplete', { level: hud.level })}</p><h2>{tf('gameStageReward', { discount: hud.discount })}</h2><p>{tf('gameStageScore', { score: hud.stageScore })}</p><p className="ak-wg-verified">{t.gameRewardAfterValidation}</p><div className="ak-wg-stage-actions"><button className="ak-wg-btn" onClick={() => { audio?.playClick?.(); finish() }}>{tf('gameClaimDiscount', { discount: hud.discount })}</button>{hud.level < GAMEPLAY_CONFIG.levels.length && <button className="ak-wg-btn ak-wg-btn--ghost" onClick={continueToNextLevel}>{t.gameContinueChallenge}</button>}</div></section></div>}
        {nextCountdown !== null && <div className="ak-wg-countdown" aria-live="polite"><span>{nextCountdown || t.gameCountdownLabel}</span></div>}
        {helpOpen && <div className="ak-wg-pause" onPointerDown={() => { setHelpOpen(false); resume() }}><section className="ak-wg-modal" role="dialog" aria-modal="true" aria-labelledby="wg-help-title" onPointerDown={stop}><button className="ak-wg-modal__close" onClick={() => { setHelpOpen(false); resume() }} aria-label={t.storyGameClose}><img src={icon.close} alt=""/></button><h2 id="wg-help-title">{gameTitle}</h2><p>{t.gameInfoIntro}</p><ul><li><img src={theme.assets.blackSeed} alt=""/>{t.gameInfoBlackSeed}</li><li><img src={theme.assets.goldenSeed} alt=""/>{t.gameInfoGoldenSeed}</li><li><img src={theme.assets.gift} alt=""/>{t.gameInfoGift}</li><li><img src={theme.assets.heart} alt=""/>{t.gameInfoHeart}</li><li><img src={rockUrl} alt=""/><img src={sackUrl} alt="" style={{ marginInlineStart: 4 }} /><img src={lanternUrl} alt="" style={{ marginInlineStart: 4 }} />{t.gameInfoHazard}</li><li><img src={icon.timer} alt=""/>{t.gameInfoSlowMotion}</li></ul><button className="ak-wg-btn" onClick={() => { setHelpOpen(false); resume() }}>{t.gameHudResume}</button></section></div>}
      </div>
    </main>
  )
}
export default GameScreen
