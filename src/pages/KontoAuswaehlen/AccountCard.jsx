import { Link } from 'react-router-dom'

function AccountCard({
  photo,
  photoAlt,
  icon,
  iconAlt,
  title,
  badge,
  description,
  buttonLabel,
  to,
  state,
  onSelect,
}) {
  return (
    <article className="ak-account-card">
      <div className="ak-account-card__media">
        <img src={photo} alt={photoAlt} className="ak-account-card__photo" />
        <img src={icon} alt={iconAlt} className="ak-account-card__icon" />
      </div>

      <div className="ak-account-card__body">
        <h2 className="ak-account-card__title">{title}</h2>
        <span className="ak-account-card__badge">{badge}</span>
        <p className="ak-account-card__text">{description}</p>
        <Link
          to={to}
          state={state}
          className="ak-account-card__button"
          onClick={onSelect}
        >
          {buttonLabel} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  )
}

export default AccountCard
