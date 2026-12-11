import { useState } from 'react'
import iconPassword from '@ak-login/icon-password.png'
import iconEye from '@ak-login/icon-eye.png'
import { useLanguage } from '../../../i18n/LanguageContext'

function PasswordField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
  error,
  required = false,
  showIcon = false,
  showRequiredMark = false,
  leadingIcon = false,
}) {
  const { t } = useLanguage()
  const [show, setShow] = useState(false)

  return (
    <div className={`ak-auth-field${error ? ' has-error' : ''}${leadingIcon ? ' has-leading-icon' : ''}`}>
      <label htmlFor={id} className="ak-auth-field__label">
        {showIcon && !leadingIcon ? (
          <img src={iconPassword} alt="" className="ak-auth-field__icon" aria-hidden="true" />
        ) : null}
        <span>
          {label}
          {showRequiredMark ? <span className="ak-auth-field__required"> *</span> : null}
        </span>
      </label>
      <div className="ak-auth-field__password">
        {leadingIcon ? (
          <img src={iconPassword} alt="" className="ak-auth-field__leading" aria-hidden="true" />
        ) : null}
        <input
          id={id}
          name={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          className="ak-auth-field__input"
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
        />
        <button
          type="button"
          className="ak-auth-field__toggle"
          aria-label={show ? t.hidePassword : t.showPassword}
          onClick={() => setShow((v) => !v)}
        >
          <img src={iconEye} alt="" aria-hidden="true" />
        </button>
      </div>
      {error ? <p className="ak-auth-field__error">{error}</p> : null}
    </div>
  )
}

export default PasswordField
