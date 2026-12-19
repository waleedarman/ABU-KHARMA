import { useMemo, useState } from 'react'

const INK = '#202820'
const LINE = '#e3e7e0'
const SAGE = '#e9efe5'
const ACCENT = '#7a2e3a'

const VIEW_W = 100
const VIEW_H = 120

/** Simplified Germany silhouette (viewBox 0 0 100 120). */
const GERMANY_PATH =
  'M 26 11 L 34 8 43 7 52 6 61 7 69 9 76 8 83 11 88 15 91 20 93 26 92 32 94 38 93 44 94 50 92 56 90 62 87 68 84 74 79 79 74 84 68 88 61 91 54 93 47 92 40 89 34 84 29 78 25 71 22 64 19 57 17 50 15 43 14 36 16 29 20 22 26 11 Z' +
  ' M 93 32 L 97 28 99 34 98 40 95 44 Z'

export const MI_CITY_COORDS = {
  hamburg: { id: 'hamburg', name: 'Hamburg', x: 44, y: 14 },
  berlin: { id: 'berlin', name: 'Berlin', x: 78, y: 30 },
  leipzig: { id: 'leipzig', name: 'Leipzig', x: 68, y: 40 },
  dusseldorf: { id: 'dusseldorf', name: 'Düsseldorf', x: 18, y: 34 },
  cologne: { id: 'cologne', name: 'Cologne', x: 22, y: 40 },
  frankfurt: { id: 'frankfurt', name: 'Frankfurt', x: 32, y: 50 },
  stuttgart: { id: 'stuttgart', name: 'Stuttgart', x: 38, y: 66 },
  munich: { id: 'munich', name: 'Munich', x: 58, y: 82 },
}

function defaultFormatEuro(n) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0)
}

function resolveCities(cities) {
  if (!cities?.length) {
    return Object.values(MI_CITY_COORDS).map((c) => ({ ...c, orders: 0, revenue: 0, intensity: 0.35 }))
  }
  return cities.map((c) => {
    const base = MI_CITY_COORDS[c.id] || { id: c.id, name: c.name || c.id, x: 50, y: 50 }
    return { ...base, ...c }
  })
}

function markerRadius(intensity) {
  const t = Math.min(1, Math.max(0, Number(intensity) || 0))
  return 2.8 + t * 4.2
}

export default function GermanyMarketMap({
  cities,
  selectedId,
  onSelect,
  formatEuro = defaultFormatEuro,
  hint = 'Hover or select a city',
}) {
  const [hoverId, setHoverId] = useState(null)
  const points = useMemo(() => resolveCities(cities), [cities])
  const active = hoverId || selectedId

  return (
    <figure className="ak-mi-map" aria-label="Germany market map">
      <svg className="ak-mi-map__svg" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img">
        <rect className="ak-mi-map__bg" width={VIEW_W} height={VIEW_H} fill={SAGE} rx="4" />
        <path className="ak-mi-map__land" d={GERMANY_PATH} fill="#f4f7f2" stroke={LINE} strokeWidth="0.6" />
        {points.map((city) => {
          const selected = city.id === selectedId
          const hovered = city.id === hoverId
          const r = markerRadius(city.intensity)
          const opacity = 0.32 + Math.min(1, Math.max(0, city.intensity)) * 0.6
          return (
            <g
              key={city.id}
              className={`ak-mi-map__marker${selected ? ' is-selected' : ''}${hovered ? ' is-hovered' : ''}`}
              transform={`translate(${city.x}, ${city.y})`}
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
              onMouseEnter={() => setHoverId(city.id)}
              onMouseLeave={() => setHoverId((id) => (id === city.id ? null : id))}
              onClick={() => onSelect?.(city.id)}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${city.name}, ${formatEuro(city.revenue)}, ${city.orders} orders`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect?.(city.id)
                }
              }}
            >
              <title>
                {city.name}
                {city.orders ? ` · ${city.orders} orders` : ''}
                {city.revenue ? ` · ${formatEuro(city.revenue)}` : ''}
              </title>
              {selected ? (
                <circle r={r + 2.2} fill="none" stroke={ACCENT} strokeWidth="0.9" opacity="0.85" />
              ) : null}
              <circle
                className="ak-mi-map__dot"
                r={r}
                fill={selected ? ACCENT : INK}
                fillOpacity={selected ? 0.92 : opacity}
                stroke={selected ? ACCENT : LINE}
                strokeWidth={selected ? 0.5 : 0.35}
              />
              <text
                className="ak-mi-map__label"
                y={r + 4.2}
                textAnchor="middle"
                fill={INK}
                fontSize="3.6"
                fontWeight={selected || hovered ? 700 : 500}
                opacity={selected || hovered ? 1 : 0.55}
              >
                {city.name}
              </text>
            </g>
          )
        })}
      </svg>
      {active ? (
        <figcaption className="ak-mi-map__caption">
          {(() => {
            const c = points.find((p) => p.id === active)
            if (!c) return null
            return (
              <>
                <strong>{c.name}</strong>
                <span>
                  {c.orders} · {formatEuro(c.revenue)}
                </span>
              </>
            )
          })()}
        </figcaption>
      ) : (
        <figcaption className="ak-mi-map__caption ak-mi-map__caption--muted">{hint}</figcaption>
      )}
    </figure>
  )
}
