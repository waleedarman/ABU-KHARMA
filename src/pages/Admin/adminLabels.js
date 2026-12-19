import { COMMERCIAL_STATUS, ORDER_STATUS } from '../../services'

/** Arabic display labels for admin UI only — does not change storefront config. */
export const ADMIN_ORDER_STATUS_AR = {
  [ORDER_STATUS.RECEIVED]: 'طلب جديد',
  [ORDER_STATUS.CONFIRMED]: 'مؤكَّد',
  [ORDER_STATUS.PREPARING]: 'قيد التجهيز',
  [ORDER_STATUS.SHIPPED]: 'جاهز للاستلام',
  [ORDER_STATUS.OUT_FOR_DELIVERY]: 'قيد التوصيل',
  [ORDER_STATUS.DELIVERED]: 'تم التسليم',
  [ORDER_STATUS.CANCELLED]: 'ملغى',
  [ORDER_STATUS.RETURNED]: 'مرتجع',
}

export const ADMIN_COMMERCIAL_STATUS_AR = {
  draft: 'مسودة',
  pending_review: 'قيد المراجعة',
  awaiting_clarification: 'بانتظار التوضيح',
  awaiting_logistics_quotation: 'إعداد العرض',
  preparing_commercial_offer: 'إعداد العرض',
  awaiting_supplier_confirmation: 'بانتظار تأكيد المورّد',
  awaiting_logistics_change_approval: 'بانتظار موافقة العميل على الشحن',
  offer_sent: 'بانتظار رد الشركة',
  revision_requested: 'طُلب تعديل',
  offer_accepted: 'قُبل العرض',
  awaiting_confirmation: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  in_production: 'قيد الإنتاج',
  packaging: 'التعبئة',
  ready_for_pickup: 'جاهز للاستلام',
  collected: 'تم الجمع',
  export_preparation: 'تجهيز التصدير',
  in_transit: 'قيد النقل',
  customs_clearance: 'التخليص الجمركي',
  arrived_in_germany: 'وصل ألمانيا',
  out_for_delivery: 'قيد التوصيل',
  delivered: 'تم التسليم',
  completed: 'مكتمل',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
  eingegangen: 'قيد المراجعة',
  wird_geprueft: 'قيد المراجعة',
  [COMMERCIAL_STATUS.CONFIRMED]: 'مؤكد',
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
