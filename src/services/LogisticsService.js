/**
 * Unified logistics partner portal service (B2C + B2B).
 * Live: Supabase RPCs + assignment columns. Offline: mockDb filters.
 */

import { getSession } from '../auth/mockAuth'
import { supabase } from '../lib/supabaseClient'
import { mapCommercialRow, mapOrderRow } from '../lib/supabaseMappers'
import { getDb, updateDb } from './mockDb'
import { ORDER_STATUS, ORDER_STATUS_LABELS } from './platformConfig'
import { COMMERCIAL_STATUS, COMMERCIAL_STATUS_LABELS, LOGISTICS_SUPPLIER } from './wholesaleConfig'
import { LogisticsAuth } from './LogisticsAuth'
import { OrderService } from './OrderService'
import { CommercialOrderService } from './CommercialOrderService'
import { AdminAuth } from './AdminAuth'
import { LoyaltyService } from './LoyaltyService'
import { cachedRequest, invalidateCache } from '../lib/requestCache'

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function partnerId() {
  // Prefer logistics portal session — never steal a B2C/admin site session id.
  return (
    LogisticsAuth.getSession()?.userId ||
    LogisticsAuth.getSession()?.supplierId ||
    (getSession()?.accountType === 'logistics' || getSession()?.account_type === 'logistics'
      ? getSession()?.userId
      : null) ||
    LOGISTICS_SUPPLIER.id
  )
}

function partnerIdsForQuery() {
  return [...new Set([partnerId(), LOGISTICS_SUPPLIER.id, LOGISTICS_SUPPLIER.legacyId].filter(Boolean))]
}

/** Only call logistics RPCs when the portal has a real logistics Supabase JWT. */
function canUseLogisticsRpc() {
  return remoteEnabled() && LogisticsAuth.isSupabaseSession()
}

function mapLogisticsError(message) {
  const raw = String(message || '').toLowerCase()
  if (raw.includes('forbidden')) return 'ليس لديك صلاحية شريك الشحن. سجّل الخروج ثم ادخل بحساب اللوجستيك.'
  if (raw.includes('not assigned') || raw.includes('not_assigned')) return 'هذه الشحنة غير مسندة لحسابك.'
  if (raw.includes('not authenticated')) return 'انتهت الجلسة. سجّل الدخول من جديد.'
  if (raw.includes('invalid status') || raw.includes('invalid_status')) return 'حالة الشحنة لا تسمح بهذا الإجراء.'
  if (raw.includes('preorder')) return 'الطلب مسبق — غير جاهز للشحن بعد.'
  return message || 'تعذر تنفيذ الإجراء.'
}

function isAssignedB2C(order, pid) {
  return Boolean(order?.logisticsPartnerId && String(order.logisticsPartnerId) === String(pid))
}

function isAssignedB2B(order, pid) {
  const assigned = order?.shipment?.assignedPartnerId || order?.shipment?.supplierId
  return Boolean(order?.shipment?.assignedAt && assigned && String(assigned) === String(pid))
}

/** Portal-facing status buckets (B2C DE local: new → preparing → transit → delivered). */
export const LOGISTICS_LANE = {
  NEW: 'new',
  PREPARING: 'preparing',
  WAITING: 'waiting', // B2B ready-for-pickup (and legacy alias)
  TRANSIT: 'transit',
  DELIVERED: 'delivered',
  ISSUE: 'issue',
}

export function b2cLane(order) {
  if (order?.logisticsMeta?.issue?.status === 'open') return LOGISTICS_LANE.ISSUE
  if (order?.status === ORDER_STATUS.DELIVERED) return LOGISTICS_LANE.DELIVERED
  if (order?.status === ORDER_STATUS.OUT_FOR_DELIVERY) return LOGISTICS_LANE.TRANSIT
  if (order?.status === ORDER_STATUS.PREPARING || order?.status === ORDER_STATUS.SHIPPED) {
    return LOGISTICS_LANE.PREPARING
  }
  return LOGISTICS_LANE.NEW
}

export function b2bLane(order) {
  const status = order?.shipment?.status || order?.status
  if (order?.shipment?.issue?.status === 'open' || order?.receipt?.status === 'issue_reported') {
    return LOGISTICS_LANE.ISSUE
  }
  if (status === COMMERCIAL_STATUS.DELIVERED || status === COMMERCIAL_STATUS.COMPLETED) {
    return LOGISTICS_LANE.DELIVERED
  }
  if (status === COMMERCIAL_STATUS.READY_FOR_PICKUP || status === COMMERCIAL_STATUS.COLLECTED) {
    return LOGISTICS_LANE.WAITING
  }
  return LOGISTICS_LANE.TRANSIT
}

export function logisticsStatusLabel(kind, order, lang = 'de') {
  if (kind === 'b2c') {
    const lane = b2cLane(order)
    if (lane === LOGISTICS_LANE.NEW) {
      return lang === 'ar' ? 'طلب جديد' : lang === 'en' ? 'New order' : 'Neue Bestellung'
    }
    if (lane === LOGISTICS_LANE.PREPARING) {
      return lang === 'ar' ? 'قيد التجهيز' : lang === 'en' ? 'Preparing' : 'In Vorbereitung'
    }
    if (lane === LOGISTICS_LANE.TRANSIT) {
      return lang === 'ar' ? 'قيد التوصيل' : lang === 'en' ? 'Out for delivery' : 'In Zustellung'
    }
    if (lane === LOGISTICS_LANE.DELIVERED) {
      return lang === 'ar' ? 'تم التسليم' : lang === 'en' ? 'Delivered' : 'Zugestellt'
    }
    return lang === 'ar' ? 'مشكلة' : lang === 'en' ? 'Issue' : 'Problem'
  }
  const lane = b2bLane(order)
  if (lane === LOGISTICS_LANE.WAITING) return lang === 'ar' ? 'جاهز للاستلام' : lang === 'en' ? 'Ready for pickup' : 'Abholbereit'
  if (lane === LOGISTICS_LANE.TRANSIT) return lang === 'ar' ? 'قيد الشحن الدولي' : lang === 'en' ? 'International shipping' : 'Internationaler Versand'
  if (lane === LOGISTICS_LANE.DELIVERED) return lang === 'ar' ? 'تم التسليم' : lang === 'en' ? 'Delivered' : 'Zugestellt'
  return lang === 'ar' ? 'مشكلة' : lang === 'en' ? 'Issue' : 'Problem'
}

function flattenLocalOrders() {
  const map = getDb().orders || {}
  return Object.values(map).flatMap((list) => (Array.isArray(list) ? list : []))
}

async function listRemoteB2C() {
  const ids = partnerIdsForQuery().filter((id) => /^[0-9a-f-]{36}$/i.test(String(id)))
  if (!ids.length) return []
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .in('logistics_partner_id', ids)
    .order('created_at', { ascending: false })
    .limit(80)
  if (error) {
    console.warn('[LogisticsService] b2c list failed', error.message)
    return []
  }
  return (data || []).map((row) => mapOrderRow(row, row.order_items || []))
}

async function listRemoteB2B(pid) {
  const { data, error } = await supabase
    .from('commercial_orders')
    .select('*')
    .not('shipment', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(80)
  if (error) {
    console.warn('[LogisticsService] b2b list failed', error.message)
    return []
  }
  return (data || [])
    .map((row) => mapCommercialRow(row))
    .filter((order) => isAssignedB2B(order, pid))
}

export const LogisticsService = {
  PARTNER: LOGISTICS_SUPPLIER,

  async listAssigned() {
    const pid = partnerId()
    if (remoteEnabled() && (LogisticsAuth.isSupabaseSession() || LogisticsAuth.getSession()?.userId)) {
      const [b2c, b2b] = await Promise.all([listRemoteB2C(), listRemoteB2B(pid)])
      return { b2c, b2b }
    }
    const b2c = flattenLocalOrders().filter((order) => isAssignedB2C(order, pid) || isAssignedB2C(order, LOGISTICS_SUPPLIER.id))
    const commercial = Object.values(getDb().commercialOrders || {})
    const b2b = commercial.filter((order) => isAssignedB2B(order, pid) || isAssignedB2B(order, LOGISTICS_SUPPLIER.id) || isAssignedB2B(order, LOGISTICS_SUPPLIER.legacyId))
    return { b2c, b2b }
  },

  async stats({ bypassCache = false } = {}) {
    const key = `logistics:stats:${partnerId()}`
    const build = async () => {
      const { b2c, b2b } = await this.listAssigned()
      const all = [
        ...b2c.map((o) => ({ kind: 'b2c', order: o, lane: b2cLane(o) })),
        ...b2b.map((o) => ({ kind: 'b2b', order: o, lane: b2bLane(o) })),
      ]
      return {
        total: all.length,
        waiting: all.filter(
          (x) =>
            x.lane === LOGISTICS_LANE.WAITING ||
            x.lane === LOGISTICS_LANE.NEW ||
            x.lane === LOGISTICS_LANE.PREPARING,
        ).length,
        newOrders: all.filter((x) => x.lane === LOGISTICS_LANE.NEW).length,
        preparing: all.filter((x) => x.lane === LOGISTICS_LANE.PREPARING).length,
        transit: all.filter((x) => x.lane === LOGISTICS_LANE.TRANSIT).length,
        delivered: all.filter((x) => x.lane === LOGISTICS_LANE.DELIVERED).length,
        issues: all.filter((x) => x.lane === LOGISTICS_LANE.ISSUE).length,
        b2c,
        b2b,
      }
    }
    if (bypassCache) {
      invalidateCache('logistics:stats:')
      return build()
    }
    return cachedRequest(key, build, { ttlMs: 8000 })
  },

  /** Admin: assign B2C order to logistics (marks Abholbereit / versendet). */
  async adminAssignB2C(orderId, partner = LOGISTICS_SUPPLIER.id) {
    if (!AdminAuth.isLoggedIn?.() && !AdminAuth.getAdmin?.()) {
      // Allow AdminService path callers who already gated.
    }
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('admin_assign_b2c_logistics', {
        p_order_id: orderId,
        p_partner_id: partner,
      })
      if (error) return { ok: false, reason: error.message }
      return { ok: true, order: mapOrderRow(data, []) }
    }
    const order = await OrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if ([ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED, ORDER_STATUS.RETURNED].includes(order.status)) {
      return { ok: false, reason: 'invalid-status' }
    }
    const nextStatus = [ORDER_STATUS.RECEIVED, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING].includes(order.status)
      ? ORDER_STATUS.SHIPPED
      : order.status
    const updated = {
      ...order,
      status: nextStatus,
      logisticsPartnerId: partner,
      logisticsMeta: {
        ...(order.logisticsMeta || {}),
        assignedAt: Date.now(),
        assignedBy: 'admin',
        lane: 'b2c',
      },
    }
    const key = order.customerKey || (order.userId ? `uid:${order.userId}` : null)
    if (key) {
      updateDb((db) => {
        const list = db.orders?.[key] || []
        db.orders = {
          ...db.orders,
          [key]: list.map((item) => (item.id === orderId ? updated : item)),
        }
        return db
      })
    }
    if (nextStatus !== order.status) {
      await OrderService.transitionStatus(orderId, nextStatus, { actor: 'admin-assign' })
      const after = await OrderService.getById(orderId)
      const merged = {
        ...after,
        logisticsPartnerId: partner,
        logisticsMeta: updated.logisticsMeta,
      }
      if (key) {
        updateDb((db) => {
          const list = db.orders?.[key] || []
          db.orders = {
            ...db.orders,
            [key]: list.map((item) => (item.id === orderId ? { ...item, ...merged } : item)),
          }
          return db
        })
      }
      return { ok: true, order: merged }
    }
    return { ok: true, order: updated }
  },

  async confirmPickup(kind, orderId, note = '') {
    if (kind === 'b2c') return b2cAction(orderId, note, '', 'confirm_pickup')
    return b2bAction(orderId, note, '', 'confirm_pickup')
  },

  async startPreparing(kind, orderId, note = '') {
    if (kind === 'b2c') return b2cAction(orderId, note, '', 'start_preparing')
    return { ok: false, reason: 'b2c-only' }
  },

  async startDelivery(kind, orderId, note = '') {
    if (kind === 'b2c') return b2cAction(orderId, note, '', 'start_delivery')
    return b2bAction(orderId, note, '', 'confirm_pickup')
  },

  async confirmDelivery(kind, orderId, { note = '', proof = '' } = {}) {
    if (kind === 'b2c') return b2cAction(orderId, note, proof, 'confirm_delivery')
    return b2bAction(orderId, note, proof, 'confirm_delivery')
  },

  async reportIssue(kind, orderId, note = '') {
    if (kind === 'b2c') return b2cAction(orderId, note, '', 'report_issue')
    return b2bAction(orderId, note, '', 'report_issue')
  },
}

async function writeLocalB2C(order) {
  const key = order.customerKey || (order.userId ? `uid:${order.userId}` : null)
  if (!key) return
  updateDb((db) => {
    const list = db.orders?.[key] || []
    db.orders = {
      ...db.orders,
      [key]: list.map((item) => (item.id === order.id ? order : item)),
    }
    return db
  })
}

async function offlineB2bJump(orderId, nextStatus, note = '', proof = '') {
  const order = await CommercialOrderService.getById(orderId)
  if (!order?.shipment?.assignedAt) return { ok: false, reason: 'shipment-required' }
  const now = Date.now()
  const shipment = {
    ...order.shipment,
    status: nextStatus,
    proofOfDelivery:
      nextStatus === COMMERCIAL_STATUS.DELIVERED
        ? { text: String(proof || note || 'delivered').trim(), at: now }
        : order.shipment.proofOfDelivery,
    events: [
      ...(order.shipment.events || []),
      { at: now, action: nextStatus, note: String(note || '').trim(), by: 'logistics' },
    ],
  }
  updateDb((db) => {
    const current = db.commercialOrders?.[orderId]
    if (!current) return db
    db.commercialOrders = {
      ...db.commercialOrders,
      [orderId]: { ...current, status: nextStatus, shipment, shipmentStatus: nextStatus, updatedAt: now },
    }
    db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
    return db
  })
  return { ok: true, order: await CommercialOrderService.getById(orderId) }
}

async function offlineB2bIssue(orderId, note) {
  const order = await CommercialOrderService.getById(orderId)
  if (!order?.shipment) return { ok: false, reason: 'shipment-required' }
  const shipment = {
    ...order.shipment,
    issue: { note: note || 'issue', at: Date.now(), status: 'open', by: 'logistics' },
  }
  updateDb((db) => {
    const current = db.commercialOrders?.[orderId]
    if (!current) return db
    db.commercialOrders = {
      ...db.commercialOrders,
      [orderId]: { ...current, shipment, updatedAt: Date.now() },
    }
    return db
  })
  return { ok: true, order: await CommercialOrderService.getById(orderId) }
}

async function b2cAction(orderId, note = '', proof = '', action = 'confirm_pickup') {
  if (canUseLogisticsRpc()) {
    const { data, error } = await supabase.rpc('logistics_b2c_transition', {
      p_order_id: orderId,
      p_action: action,
      p_note: note || null,
      p_proof: proof || null,
    })
    if (error) return { ok: false, reason: mapLogisticsError(error.message) }
    invalidateCache('logistics:stats:')
    return { ok: true, order: mapOrderRow(data, []) }
  }
  if (remoteEnabled()) {
    return {
      ok: false,
      reason: mapLogisticsError('forbidden'),
    }
  }

  const order = await OrderService.getById(orderId)
  if (!order) return { ok: false, reason: 'not-found' }
  if (!isAssignedB2C(order, partnerId()) && !isAssignedB2C(order, LOGISTICS_SUPPLIER.id)) {
    return { ok: false, reason: 'not-assigned' }
  }
  if (action === 'report_issue') {
    const updated = {
      ...order,
      logisticsMeta: {
        ...(order.logisticsMeta || {}),
        issue: { note: note || 'issue', at: Date.now(), status: 'open', by: 'logistics' },
      },
    }
    await writeLocalB2C(updated)
    return { ok: true, order: updated }
  }
  if (action === 'start_preparing' || (action === 'confirm_pickup' && [ORDER_STATUS.RECEIVED, ORDER_STATUS.CONFIRMED].includes(order.status))) {
    if (![ORDER_STATUS.RECEIVED, ORDER_STATUS.CONFIRMED].includes(order.status)) {
      return { ok: false, reason: 'invalid-status' }
    }
    return OrderService.transitionStatus(orderId, ORDER_STATUS.PREPARING, { actor: 'logistics' })
  }
  if (
    action === 'start_delivery' ||
    (action === 'confirm_pickup' && [ORDER_STATUS.PREPARING, ORDER_STATUS.SHIPPED].includes(order.status))
  ) {
    if (![ORDER_STATUS.PREPARING, ORDER_STATUS.SHIPPED].includes(order.status)) {
      return { ok: false, reason: 'invalid-status' }
    }
    return OrderService.transitionStatus(orderId, ORDER_STATUS.OUT_FOR_DELIVERY, { actor: 'logistics' })
  }
  if (action === 'confirm_delivery') {
    if (order.status !== ORDER_STATUS.OUT_FOR_DELIVERY) return { ok: false, reason: 'invalid-status' }
    const result = await OrderService.transitionStatus(orderId, ORDER_STATUS.DELIVERED, { actor: 'logistics' })
    if (result.ok) await LoyaltyService.creditEligibleDelivery(result.order)
    return result
  }
  return { ok: false, reason: 'unknown-action' }
}

async function b2bAction(orderId, note = '', proof = '', action = 'confirm_pickup') {
  if (canUseLogisticsRpc()) {
    const { data, error } = await supabase.rpc('logistics_b2b_transition', {
      p_order_id: orderId,
      p_action: action,
      p_note: note || null,
      p_proof: proof || null,
    })
    if (error) return { ok: false, reason: mapLogisticsError(error.message) }
    invalidateCache('logistics:stats:')
    return { ok: true, order: mapCommercialRow(data) }
  }

  if (action === 'confirm_pickup') return offlineB2bJump(orderId, COMMERCIAL_STATUS.IN_TRANSIT, note)
  if (action === 'confirm_delivery') return offlineB2bJump(orderId, COMMERCIAL_STATUS.DELIVERED, note, proof)
  if (action === 'report_issue') return offlineB2bIssue(orderId, note)
  return { ok: false, reason: 'unknown-action' }
}

LogisticsService.labels = {
  orderStatus: ORDER_STATUS_LABELS,
  commercialStatus: COMMERCIAL_STATUS_LABELS,
}

export default LogisticsService

