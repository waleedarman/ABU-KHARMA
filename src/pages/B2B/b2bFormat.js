import { commercialStatusLabel, centsToEuroLabel } from '../../services/wholesaleConfig'

export function localeFor(lang) {
  if (lang === 'ar') return 'ar'
  if (lang === 'en') return 'en-GB'
  return 'de-DE'
}

export function money(cents, lang) {
  return centsToEuroLabel(cents, localeFor(lang))
}

export function statusLabel(status, lang) {
  return commercialStatusLabel(status, lang)
}

export function formatDay(value, lang) {
  if (!value) return '—'
  const date = typeof value === 'number' ? new Date(value) : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: 'medium' }).format(date)
}

export function requireB2B(navigate, next) {
  navigate('/konto-auswaehlen', { state: { accountHint: 'b2b', next } })
}
