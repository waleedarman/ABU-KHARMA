import { COMMERCIAL_STATUS, ORDER_STATUS } from '../../services'

/** Arabic display labels for admin UI only — does not change storefront config. */
export const ADMIN_ORDER_STATUS_AR = {
  [ORDER_STATUS.RECEIVED]: 'تم الاستلام',
  [ORDER_STATUS.CONFIRMED]: 'مؤكَّد',
  [ORDER_STATUS.PREPARING]: 'قيد التحضير',
  [ORDER_STATUS.SHIPPED]: 'تم الشحن',
  [ORDER_STATUS.OUT_FOR_DELIVERY]: 'في التوصيل',
  [ORDER_STATUS.DELIVERED]: 'تم التسليم',
  [ORDER_STATUS.CANCELLED]: 'ملغى',
  [ORDER_STATUS.RETURNED]: 'مرتجع',
}

export const ADMIN_COMMERCIAL_STATUS_AR = {
  [COMMERCIAL_STATUS.RECEIVED]: 'تم الاستلام',
  [COMMERCIAL_STATUS.REVIEW]: 'قيد المراجعة',
  [COMMERCIAL_STATUS.CONFIRMED]: 'مؤكَّد',
  [COMMERCIAL_STATUS.PRODUCTION]: 'في الإنتاج',
  [COMMERCIAL_STATUS.QC]: 'مراقبة الجودة',
  [COMMERCIAL_STATUS.PACKAGING]: 'التعبئة',
  [COMMERCIAL_STATUS.EXPORT]: 'تصدير من فلسطين',
  [COMMERCIAL_STATUS.TRANSPORT]: 'نقل دولي',
  [COMMERCIAL_STATUS.CUSTOMS]: 'التخليص الجمركي',
  [COMMERCIAL_STATUS.ARRIVED_DE]: 'في ألمانيا',
  [COMMERCIAL_STATUS.DELIVERED]: 'تم التسليم',
  [COMMERCIAL_STATUS.CANCELLED]: 'ملغى',
  [COMMERCIAL_STATUS.REJECTED]: 'مرفوض',
}

export function adminOrderStatusLabel(status) {
  return ADMIN_ORDER_STATUS_AR[status] || status || '—'
}

export function adminCommercialStatusLabel(status) {
  return ADMIN_COMMERCIAL_STATUS_AR[status] || status || '—'
}

const PRODUCT_AR = {
  gefiltert: 'زيت حبة البركة (مصفّى)',
  ungefiltert: 'زيت حبة البركة (غير مصفّى)',
  'qizha-paste': 'معجون القزحة',
  'black-seed-oil': 'زيت حبة البركة',
  'gift-set': 'طقم هدية',
}

export function adminProductLabel(productId) {
  if (!productId) return '—'
  return PRODUCT_AR[productId] || String(productId)
}

const CONTRACT_STATUS_AR = {
  entwurf: 'مسودّة',
  gesendet: 'مُرسل',
  akzeptiert: 'مقبول',
}

export function adminContractStatusLabel(status) {
  return CONTRACT_STATUS_AR[status] || status || '—'
}

export function adminSizeLabel(sizeId) {
  if (!sizeId || sizeId === 'set') return sizeId === 'set' ? 'طقم' : '—'
  if (/g$/i.test(String(sizeId))) return String(sizeId).replace(/g$/i, ' غ')
  return `${sizeId} مل`
}
