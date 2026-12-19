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

/**
 * Admin is Arabic-only with RTL layout (sidebar on the right), like Logistics.
 * Does not change B2C/B2B LanguageContext.
 */
export function useAdminI18n() {
  useEffect(() => {
    try {
      localStorage.removeItem('abu-kharma-admin-lang')
    } catch {
      // ignore
    }
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
    document.documentElement.classList.add('is-rtl')
    document.documentElement.classList.remove('is-ltr')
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
