import divider from '../../assets/shared/home-section-divider.png'

function SectionDivider() {
  return (
    <div className="ak-section-divider" aria-hidden="true">
      <span className="ak-section-divider__rule" />
      <img src={divider} alt="" />
      <span className="ak-section-divider__rule" />
    </div>
  )
}

export default SectionDivider
