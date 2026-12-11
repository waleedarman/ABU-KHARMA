import { translations } from '../src/i18n/translations.js'
import { adminAr } from '../src/i18n/adminTranslations.js'

const keys = [
  'adminNavDashboard',
  'adminDashTitle',
  'adminGroupCommerce',
  'adminB2CTitle',
  'adminSettings',
  'save',
  'previous',
  'nextPage',
  'email',
  'password',
  'search',
  'loading',
  'status',
  'back',
  'next',
]

for (const key of keys) {
  const v = translations.ar[key] ?? adminAr[key]
  const latin = /^[A-Za-z0-9 .,_%()/-]+$/.test(String(v || ''))
  console.log(`${latin ? 'LATIN?' : 'ok   '} ${key}=${v}`)
}
