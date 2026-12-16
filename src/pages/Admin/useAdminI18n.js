import { useEffect, useMemo } from 'react'
import { fill, formatDate, formatDateTime, formatEuro, formatNumber } from '../../i18n/format'
import { adminAr } from '../../i18n/adminTranslations'
import { siteAr } from '../../i18n/siteTranslations'
import { storyAr } from '../../i18n/storyTranslations'

try {
  localStorage.removeItem('abu-kharma-admin-lang')
} catch {
  // ignore
}

/** Admin Arabic pack only — never DE/EN, never site LanguageContext. */
const ADMIN_AR = { ...siteAr, ...storyAr, ...adminAr }

/** Admin is Arabic-only — does not change global site language (B2C/B2B). */
export function useAdminI18n() {
  useEffect(() => {
    try {
      localStorage.removeItem('abu-kharma-admin-lang')
    } catch {
      // ignore
    }
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
  }, [])

  return useMemo(() => {
    const t = ADMIN_AR
    return {
      lang: 'ar',
      setLang: () => {},
      isRtl: true,
      locale: 'ar',
      t,
      tf: (key, vars) => fill(t[key] ?? key, vars),
      formatEuro: (n) => formatEuro(n, 'ar'),
      formatNumber: (n, options) => formatNumber(n, 'ar', options),
      formatDate: (v, options) => formatDate(v, 'ar', options),
      formatDateTime: (v) => formatDateTime(v, 'ar'),
    }
  }, [])
}
