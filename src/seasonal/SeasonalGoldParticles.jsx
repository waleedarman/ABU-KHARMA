import goldSpark from '../assets/welcome-game/christmas/effects/gold-spark.png'

const particles = [
  { left: '61%', top: '19%', size: '20px', delay: '-1.7s' },
  { left: '84%', top: '33%', size: '13px', delay: '-3.2s' },
  { left: '72%', top: '67%', size: '24px', delay: '-.6s' },
  { left: '93%', top: '74%', size: '16px', delay: '-2.4s' },
  { left: '49%', top: '72%', size: '12px', delay: '-4.1s' },
]

export default function SeasonalGoldParticles() {
  return (
    <div className="ak-seasonal-sparkles" aria-hidden="true">
      {particles.map((particle, index) => (
        <img
          key={index}
          src={goldSpark}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ '--spark-left': particle.left, '--spark-top': particle.top, '--spark-size': particle.size, '--spark-delay': particle.delay }}
        />
      ))}
    </div>
  )
}
