import { getPasswordStrength } from '../../../auth/validation'
import { useLanguage } from '../../../i18n/LanguageContext'

function PasswordStrength({ password }) {
  const { t } = useLanguage()
  const { score, key } = getPasswordStrength(password)

  const labelMap = {
    none: t.strengthNone,
    weak: t.strengthWeak,
    medium: t.strengthMedium,
    strong: t.strengthStrong,
    veryStrong: t.strengthVeryStrong,
  }

  return (
    <div className="ak-auth-strength" aria-live="polite">
      <div className="ak-auth-strength__label">
        <span>{t.strength}</span>
        <strong>{labelMap[key]}</strong>
      </div>
      <div className="ak-auth-strength__bars" data-score={score}>
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  )
}

export default PasswordStrength
