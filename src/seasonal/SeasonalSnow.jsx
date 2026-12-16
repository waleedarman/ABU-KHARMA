import snowflake from '../assets/welcome-game/christmas/effects/snow-particle.png'

const layers = [
  { name: 'far', count: 8, size: [9, 15], duration: [21, 31], opacity: [0.38, 0.56], blur: 0 },
  { name: 'middle', count: 6, size: [17, 25], duration: [15, 23], opacity: [0.52, 0.76], blur: 0 },
  { name: 'near', count: 4, size: [30, 42], duration: [19, 29], opacity: [0.42, 0.62], blur: 1.6 },
]
const heroLayers = [
  { name: 'far', count: 8, size: [5, 9], duration: [25, 35], opacity: [0.18, 0.3], blur: 0.2 },
  { name: 'middle', count: 5, size: [9, 14], duration: [21, 29], opacity: [0.22, 0.36], blur: 0.4 },
  { name: 'near', count: 2, size: [14, 18], duration: [25, 33], opacity: [0.18, 0.28], blur: 1 },
]

function range(min, max, index, seed) {
  const normalized = ((index * seed + seed * 17) % 97) / 97
  return min + (max - min) * normalized
}

export default function SeasonalSnow({ density = 'regular' }) {
  const activeLayers = density === 'minimal' ? minimalLayers : density === 'hero' ? heroLayers : layers
  const countFactor = density === 'light' ? 0.5 : 1
  return (
    <div className={`ak-seasonal-snow ak-seasonal-snow--${density}`} aria-hidden="true">
      {activeLayers.map((layer) =>
        Array.from({ length: Math.max(1, Math.round(layer.count * countFactor)) }, (_, index) => {
          const item = index + (layer.name === 'far' ? 1 : layer.name === 'middle' ? 13 : 23)
          return (
            <img
              key={`${layer.name}-${index}`}
              className={`ak-seasonal-snow__flake ak-seasonal-snow__flake--${layer.name}`}
              src={snowflake}
              alt=""
              loading="lazy"
              decoding="async"
              style={{
                '--flake-left': `${range(0, 100, item, 23)}%`,
                '--flake-delay': `${-range(0, 26, item, 11)}s`,
                '--flake-duration': `${range(layer.duration[0], layer.duration[1], item, 31)}s`,
                '--flake-size': `${range(layer.size[0], layer.size[1], item, 19)}px`,
                '--flake-opacity': range(layer.opacity[0], layer.opacity[1], item, 41),
                '--flake-blur': `${layer.blur}px`,
                '--flake-drift': `${range(-32, 36, item, 29)}px`,
                '--flake-spin': `${range(-160, 160, item, 17)}deg`,
              }}
            />
          )
        }),
      )}
    </div>
  )
}
