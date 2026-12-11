import { adminAr } from '../src/i18n/adminTranslations.js'

const latinHeavy = []
for (const [key, value] of Object.entries(adminAr)) {
  if (typeof value !== 'string') continue
  // mostly latin letters and spaces = likely untranslated EN/DE leftover
  const letters = value.replace(/[^A-Za-z\u0600-\u06FF]/g, '')
  const arabic = (letters.match(/[\u0600-\u06FF]/g) || []).length
  const latin = (letters.match(/[A-Za-z]/g) || []).length
  if (latin > 3 && arabic === 0) latinHeavy.push(`${key}: ${value}`)
}
console.log(latinHeavy.slice(0, 80).join('\n'))
console.log('\nTOTAL', latinHeavy.length)
