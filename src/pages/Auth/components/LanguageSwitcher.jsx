import { useState } from 'react'
import { useLanguage } from '../../../i18n/LanguageContext'
import flagDe from '@ak-login/flag-de.png'

const options = [
  { code: 'de', label: 'DE', flag: flagDe },
  { code: 'en', label: 'EN', flag: null },
  { code: 'ar', label: 'AR', flag: null },
]

function LanguageSwitcher() {
  const { lang, setLang, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const current = options.find((item) => item.code === lang) || options[0]

  return (
    <div className="ak-auth-lang">
      <button
        type="button"
        className="ak-auth-lang__button"
        aria-label={t.language}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {current.flag ? (
          <img src={current.flag} alt="" className="ak-auth-lang__flag" aria-hidden="true" />
        ) : (
          <span className="ak-auth-lang__badge" aria-hidden="true">
            {current.label}
          </span>
        )}
        <span>{current.label}</span>
        <span className="ak-auth-lang__chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <ul className="ak-auth-lang__menu" role="listbox">
          {options.map((item) => (
            <li key={item.code}>
              <button
                type="button"
                className={`ak-auth-lang__option${lang === item.code ? ' is-active' : ''}`}
                onClick={() => {
                  setLang(item.code)
                  setOpen(false)
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export default LanguageSwitcher
