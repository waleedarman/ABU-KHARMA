import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { fill, formatDate, formatDateTime, formatEuro, formatNumber, localeForLang } from './format'
import { supportedLanguages, translations } from './translations'

const LanguageContext = createContext(null)
const STORAGE_KEY = 'abu-kharma-lang'

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return supportedLanguages.includes(saved) ? saved : 'de'
    } catch {
      return 'de'
    }
  })

  function setLang(next) {
    if (!supportedLanguages.includes(next)) return
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.classList.toggle('is-rtl', lang === 'ar')
    document.documentElement.classList.toggle('is-ltr', lang !== 'ar')
  }, [lang])

  const value = useMemo(() => {
    const dict = translations[lang] || translations.de
    return {
      lang,
      setLang,
      t: dict,
      isRtl: lang === 'ar',
      locale: localeForLang(lang),
      tf: (key, vars) => fill(dict[key] ?? key, vars),
      formatEuro: (n) => formatEuro(n, lang),
      formatNumber: (n, options) => formatNumber(n, lang, options),
      formatDate: (v, options) => formatDate(v, lang, options),
      formatDateTime: (v) => formatDateTime(v, lang),
    }
  }, [lang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) {
    const dict = translations.de
    return {
      lang: 'de',
      setLang: () => {},
      t: dict,
      isRtl: false,
      locale: 'de-DE',
      tf: (key, vars) => fill(dict[key] ?? key, vars),
      formatEuro: (n) => formatEuro(n, 'de'),
      formatNumber: (n, options) => formatNumber(n, 'de', options),
      formatDate: (v, options) => formatDate(v, 'de', options),
      formatDateTime: (v) => formatDateTime(v, 'de'),
    }
  }
  return ctx
}
