import christmasBackground from '../assets/welcome-game/christmas/backgrounds/nablus-christmas.webp'
import christmasMobileBackground from '../assets/welcome-game/christmas/backgrounds/nablus-christmas-mobile.webp'
import logoPlaque from '../assets/welcome-game/christmas/ui/logo-plaque.png'
import heroIdle from '../assets/welcome-game/christmas/player/hero.png'
import heroRunSheet from '../assets/welcome-game/christmas/player/run-sheet.png'
import blackSeed from '../assets/welcome-game/christmas/collectibles/black-seed.png'
import goldenSeed from '../assets/welcome-game/christmas/collectibles/gold-seed.png'
import gift from '../assets/welcome-game/christmas/collectibles/gift.png'
import heart from '../assets/welcome-game/christmas/collectibles/heart.png'
import snowParticle from '../assets/welcome-game/christmas/effects/snow-particle.png'
import goldSpark from '../assets/welcome-game/christmas/effects/gold-spark.png'
import trophyIcon from '../assets/welcome-game/christmas/icons/trophy.svg'
import heartIcon from '../assets/welcome-game/christmas/icons/heart.svg'
import levelIcon from '../assets/welcome-game/christmas/icons/level.svg'
import giftIcon from '../assets/welcome-game/christmas/icons/gift.svg'
import timerIcon from '../assets/welcome-game/christmas/icons/timer.svg'
import soundIcon from '../assets/welcome-game/christmas/icons/sound.svg'
import muteIcon from '../assets/welcome-game/christmas/icons/mute.svg'
import pauseIcon from '../assets/welcome-game/christmas/icons/pause.svg'
import playIcon from '../assets/welcome-game/christmas/icons/play.svg'
import infoIcon from '../assets/welcome-game/christmas/icons/info.svg'
import snowflakeIcon from '../assets/welcome-game/christmas/icons/snowflake.svg'
import leftIcon from '../assets/welcome-game/christmas/icons/left.svg'
import rightIcon from '../assets/welcome-game/christmas/icons/right.svg'
import closeIcon from '../assets/welcome-game/christmas/icons/close.svg'
import classicBackground from '../assets/welcome-game/game/background-reconstructed.webp'
import classicHero from '../assets/welcome-game/game/player.png'
import classicBlackSeed from '../assets/welcome-game/game/black-seed.png'
import classicGoldenSeed from '../assets/welcome-game/game/golden-seed.png'

/** Themes share one asset contract so seasonal art can change without changing game rules. */
export const seasonalThemes = {
  christmas: {
    id: 'christmas',
    title: 'Weihnachten in Nablus',
    colors: {
      forest: '#19382c',
      forestDeep: '#10271c',
      burgundy: '#862e3b',
      gold: '#d9b56d',
      ivory: '#f5ebdd',
      winter: '#23374d',
    },
    assets: {
      background: christmasBackground,
      mobileBackground: christmasMobileBackground,
      logo: logoPlaque,
      heroIdle,
      heroRunSheet,
      blackSeed,
      goldenSeed,
      gift,
      heart,
      snowParticle,
      goldSpark,
      icons: {
        trophy: trophyIcon,
        heart: heartIcon,
        level: levelIcon,
        gift: giftIcon,
        timer: timerIcon,
        sound: soundIcon,
        mute: muteIcon,
        pause: pauseIcon,
        play: playIcon,
        info: infoIcon,
        snowflake: snowflakeIcon,
        left: leftIcon,
        right: rightIcon,
        close: closeIcon,
      },
    },
  },
}

seasonalThemes.default = {
  ...seasonalThemes.christmas,
  id: 'default',
  title: 'Harvest game',
  assets: {
    ...seasonalThemes.christmas.assets,
    background: classicBackground,
    mobileBackground: classicBackground,
    heroIdle: classicHero,
    heroRunSheet: '',
    blackSeed: classicBlackSeed,
    goldenSeed: classicGoldenSeed,
    goldSpark: '',
    snowParticle: '',
  },
}

export const ACTIVE_GAME_THEME = 'default'

export function getSeasonalTheme(themeId = ACTIVE_GAME_THEME) {
  return seasonalThemes[themeId] || seasonalThemes.default
}
