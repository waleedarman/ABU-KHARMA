import { useSeasonalTheme } from './SeasonalThemeContext.js'

function Sprig({ side }) {
  return (
    <svg className={`ak-navbar__garland-sprig ak-navbar__garland-sprig--${side}`} viewBox="0 0 180 68" fill="none" aria-hidden="true">
      <path className="ak-navbar__garland-stem" d="M-8 8C24 8 37 22 61 23c29 2 45-14 75-12 20 1 32 11 51 23" />
      <g className="ak-navbar__garland-needles">
        <path d="m9 10 3-8M18 12l9-8M26 15l4-9M35 18l10-8M44 21l5-10M54 23l11-9M65 22l5-9M77 20l12-8M88 17l5-8M100 14l12-7M112 12l5-7M125 12l10-7M138 14l4-6M149 17l10-5M160 21l3-6" />
        <path d="m12 10-4 8M23 14l-7 9M35 18l-3 9M48 21l-8 9M61 22l-3 9M75 20l-7 9M88 17l-3 9M102 14l-8 9M116 12l-3 9M131 13l-6 8M145 16l-3 8M158 20l-5 7M169 25l-2 7" />
      </g>
      <g className="ak-navbar__garland-bauble ak-navbar__garland-bauble--red">
        <path d="M29 17v18" /><path className="ak-navbar__garland-cap" d="M26 34h6v3h-6z" />
        <circle cx="29" cy="43" r="7" /><circle className="ak-navbar__garland-glint" cx="27" cy="41" r="1.5" />
      </g>
      <g className="ak-navbar__garland-bauble ak-navbar__garland-bauble--gold">
        <path d="M105 13v21" /><path className="ak-navbar__garland-cap" d="M102 33h6v3h-6z" />
        <circle cx="105" cy="43" r="6" /><circle className="ak-navbar__garland-glint" cx="103" cy="41" r="1.3" />
      </g>
      <g className="ak-navbar__garland-light">
        <circle cx="53" cy="22" r="2.2" /><circle cx="82" cy="19" r="2" /><circle cx="133" cy="13" r="2.2" />
      </g>
      <path className="ak-navbar__garland-star" d="m160 7 2.2 5.1 5.5.4-4.2 3.4 1.4 5.2-4.9-2.9-4.6 2.9 1.3-5.2-4.1-3.4 5.4-.4L160 7Z" />
    </svg>
  )
}

export default function SeasonalNavGarland() {
  const { isChristmas } = useSeasonalTheme()
  if (!isChristmas) return null

  return (
    <div className="ak-navbar__seasonal-garland" aria-hidden="true">
      <Sprig side="left" />
      <Sprig side="right" />
    </div>
  )
}
