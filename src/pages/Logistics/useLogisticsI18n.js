import { useEffect, useMemo } from 'react'
import { fill, formatDate, formatDateTime, formatEuro, formatNumber } from '../../i18n/format'
import { adminAr } from '../../i18n/adminTranslations'
import { siteAr } from '../../i18n/siteTranslations'
import { storyAr } from '../../i18n/storyTranslations'

/** Same Arabic admin pack — logistics portal mirrors Abu Kharma Ops language. */
const LOGISTICS_AR = { ...siteAr, ...storyAr, ...adminAr }

/** Logistics portal: Arabic copy + RTL layout (sidebar on the right). */
export function useLogisticsI18n() {
  useEffect(() => {
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
    document.documentElement.classList.add('is-rtl')
    document.documentElement.classList.remove('is-ltr')
  }, [])

  return useMemo(() => {
    const t = LOGISTICS_AR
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

export default useLogisticsI18n
