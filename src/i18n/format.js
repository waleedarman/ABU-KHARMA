const LOCALES = {
  de: 'de-DE',
  en: 'en-GB',
  ar: 'ar',
}

export function localeForLang(lang) {
  return LOCALES[lang] || LOCALES.de
}

export function formatEuro(value, lang = 'de') {
  return new Intl.NumberFormat(localeForLang(lang), {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0)
}

export function formatNumber(value, lang = 'de', options = {}) {
  return new Intl.NumberFormat(localeForLang(lang), options).format(Number(value) || 0)
}

export function formatDate(value, lang = 'de', options = { dateStyle: 'medium' }) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(localeForLang(lang), options).format(date)
}

export function formatDateTime(value, lang = 'de') {
  return formatDate(value, lang, { dateStyle: 'medium', timeStyle: 'short' })
}

/** Replace `{name}` placeholders in a template string. */
export function fill(template, vars = {}) {
  if (!template) return ''
  return String(template).replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] == null ? `{${key}}` : String(vars[key]),
  )
}
