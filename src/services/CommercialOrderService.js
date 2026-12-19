/**
 * Shared B2B commercial lifecycle.
 * One commercial order record is the source of truth for the business portal,
 * the ABU KHARMA admin dashboard. External delivery is updated manually by admin.
 * Frontend role checks are prototype gates, not production authorization.
 */

import { getAccountType, getSession } from '../auth/mockAuth'
import { getProductById } from '../data/products'
import { AdminAuth } from './AdminAuth'
import { InventoryService } from './InventoryService'
import { businessKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { NotificationService } from './NotificationService'
import { supabase } from '../lib/supabaseClient'
import { commercialToRow, mapCommercialRow } from '../lib/supabaseMappers'
import { withTimeout } from '../lib/async'
import {
  COMMERCIAL_FULFILLMENT_FLOW,
  COMMERCIAL_RULES,
  COMMERCIAL_STATUS,
  commercialStageIndex,
  demoUnitCostCents,
  ORDERING_METHOD,
  COMMERCIAL_STATUS_LABELS,
  LEGACY_STATUS_MAP,
  PAYMENT_STATUS,
  PACKAGING_OPTIONS,
  PAYMENT_TERMS_DEMO,
  WHOLESALE_PRODUCTS,
  packingBreakdown,
  centsToEuroLabel,
  estimateLineCents,
  estimateOrderCents,
  packagingCompatible,
  productRule,
  shipmentEstimate,
  LOGISTICS_SUPPLIER,
} from './wholesaleConfig'

const TERMINAL = new Set([COMMERCIAL_STATUS.COMPLETED, COMMERCIAL_STATUS.REJECTED, COMMERCIAL_STATUS.CANCELLED])

function flattenCommercial() {
  const map = getDb().commercialOrders || {}
  return Object.values(map).flatMap((list) => (Array.isArray(list) ? list : []))
}

function normalizeStatus(status) {
  return LEGACY_STATUS_MAP[status]
    || (status === 'awaiting_supplier_confirmation' || status === 'awaiting_logistics_change_approval'
      ? COMMERCIAL_STATUS.READY_FOR_PICKUP
      : status)
}

function resolveCurrentOfferVersion(order) {
  const offers = Array.isArray(order?.offers) ? order.offers : []
  const explicit = Number(order?.currentOfferVersion) || 0
  if (explicit > 0) return explicit
  const active = [...offers].reverse().find((item) => ['sent', 'accepted'].includes(item?.status))
  if (Number(active?.version) > 0) return Number(active.version)
  return offers.reduce((max, item) => Math.max(max, Number(item?.version) || 0), 0)
}

function normalizeOrder(order) {
  if (!order) return null
  const status = normalizeStatus(order.status)
  const items = normalizeLegacyItems(order)
  const offers = Array.isArray(order.offers) ? order.offers : []
  return {
    ...order,
    status,
    commercialStatus: status,
    reference: order.reference || order.id,
    items,
    offers,
    currentOfferVersion: resolveCurrentOfferVersion({ ...order, offers }),
    activity: Array.isArray(order.activity) ? order.activity : order.statusHistory || [],
    paymentStatus: order.paymentStatus || PAYMENT_STATUS.UNPAID,
    productionStatus: order.productionStatus || 'not_started',
    shipmentStatus: order.shipment?.status || order.shipmentStatus || 'not_assigned',
  }
}

function normalizeLegacyItems(order) {
  if (Array.isArray(order.items) && order.items.length) {
    return order.items.map((item) => {
      const rawProductId = item.productId || item.retailProductId
      const productId = productRule(rawProductId) ? rawProductId : 'black-seed-oil'
      const rule = productRule(productId)
      const providedSize = String(item.sizeId || '')
      const sizeId = rule?.sizes.some((size) => size.id === providedSize)
        ? providedSize
        : String(rule?.sizes[0]?.id || (productId === 'gift-set' ? 'set' : productId === 'qizha-paste' ? '200g' : '500'))
      const rawUnits = Number(item.units || item.qty || item.requestedQuantity || 0)
      const units = Math.max(0, Math.floor(rawUnits))
      const cartonCapacity = Number(item.cartonCapacity || rule?.unitsPerCarton?.[sizeId] || 1)
      return {
        ...item,
        productId,
        sizeId,
        sizeLabel: item.sizeLabel || rule?.sizes.find((size) => size.id === sizeId)?.label || sizeId,
        units,
        requestedQuantity: item.requestedQuantity ?? units,
        cartonCapacity,
        fullCartons: Math.floor(units / cartonCapacity),
        remainingUnits: units % cartonCapacity,
        handlingCartons: Math.ceil(units / cartonCapacity),
        cartons: Math.ceil(units / cartonCapacity),
        estimate: item.estimate || estimateLineCents(productId, sizeId, units),
      }
    }).filter((item) => item.productId && item.units > 0)
  }

  const liters = Number(order.liters || order.units || 0)
  const productId = order.productId || order.retailProductId || (order.variety === 'qizha' ? 'qizha-paste' : 'black-seed-oil')
  const sizeId = String(order.sizeId || (productId === 'qizha-paste' ? '200g' : productId === 'gift-set' ? 'set' : '500'))
  const rule = productRule(productId)
  if (!rule || liters <= 0) return []
  const unitCount = order.productId || order.retailProductId
    ? liters
    : productId === 'black-seed-oil' ? liters * 2 : liters
  const units = Math.max(rule.minUnits, Math.ceil(unitCount))
  const cartonCapacity = rule.unitsPerCarton[sizeId] || 1
  return [{
    productId,
    sizeId,
    sizeLabel: rule.sizes.find((size) => size.id === sizeId)?.label || sizeId,
    orderingMethod: ORDERING_METHOD.UNITS,
    requestedQuantity: units,
    cartonCapacity,
    units,
    fullCartons: Math.floor(units / cartonCapacity),
    remainingUnits: units % cartonCapacity,
    handlingCartons: Math.ceil(units / cartonCapacity),
    cartons: Math.ceil(units / cartonCapacity),
    packagingRequirement: order.packagingId || '',
    estimate: estimateLineCents(productId, sizeId, units),
    migrationNote: 'Reconstructed from legacy demo quantity. Confirm quantity with the business before quoting.',
  }]
}

function nextReference() {
  const year = new Date().getFullYear()
  const count = flattenCommercial().length + 1
  return `AK-B2B-${year}-${String(count).padStart(4, '0')}`
}

function pushAdminNote(db, entry) {
  const list = Array.isArray(db.adminNotifications) ? db.adminNotifications : []
  const exists = list.some((item) => item.type === entry.type && item.refId === entry.refId)
  if (exists) return
  db.adminNotifications = [
    { id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), read: false, ...entry },
    ...list,
  ].slice(0, 100)
}

function pushAdminNoteForOrder(order, type, refId, title) {
  updateDb((db) => {
    pushAdminNote(db, {
      type,
      refId,
      title,
      text: order.reference,
      href: `/admin/b2b-bestellungen?q=${order.id}`,
    })
    return db
  })
}

function pushBusinessNotification(order, type, refId, title) {
  return NotificationService.notifyBusiness(order.businessKey, {
    type,
    refId,
    title,
    text: order.reference,
    href: `/unternehmen/auftraege/${order.id}`,
  })
}

async function syncCommercialRemote(order) {
  if (!import.meta.env.VITE_SUPABASE_URL || !order) return { ok: true, skipped: true }
  const userId = order.userId || getSession()?.userId || AdminAuth.getAdmin()?.userId
  if (!userId && !order.businessKey?.startsWith('uid:')) {
    return { ok: false, reason: 'auth', error: 'missing user id for remote sync' }
  }
  const resolvedUserId = order.userId || (order.businessKey?.startsWith('uid:') ? order.businessKey.slice(4) : userId)
  if (!resolvedUserId) {
    return { ok: false, reason: 'auth', error: 'missing user id for remote sync' }
  }
  const row = commercialToRow({ ...order, userId: resolvedUserId }, resolvedUserId)
  const { id: rowId, ...patch } = row
  try {
    const result = await Promise.race([
      // Prefer update+select so RLS “0 rows” is visible; fall back to upsert for new rows.
      (async () => {
        const updated = await supabase
          .from('commercial_orders')
          .update(patch)
          .eq('id', rowId)
          .select('id')
        if (updated.error) return updated
        if (Array.isArray(updated.data) && updated.data.length) return updated
        return supabase.from('commercial_orders').upsert(row).select('id')
      })(),
      new Promise((resolve) =>
        setTimeout(() => resolve({ error: { message: 'sync timeout' }, data: null }), 8000),
      ),
    ])
    if (result?.error) {
      console.warn('[CommercialOrderService] supabase sync failed', result.error.message)
      return { ok: false, reason: 'persist', error: result.error.message }
    }
    if (!result?.data?.length) {
      console.warn('[CommercialOrderService] supabase sync wrote 0 rows', rowId)
      return { ok: false, reason: 'persist', error: 'remote write blocked or missing row' }
    }
    return { ok: true }
  } catch (err) {
    const message = err?.message || String(err)
    console.warn('[CommercialOrderService] supabase sync failed', message)
    return { ok: false, reason: 'persist', error: message }
  }
}

async function fetchCommercialRemote({ userId = null, orderId = null } = {}) {
  if (!import.meta.env.VITE_SUPABASE_URL) return []
  return withTimeout(
    (async () => {
      let query = supabase.from('commercial_orders').select('*').order('created_at', { ascending: false })
      if (userId) query = query.eq('user_id', userId)
      if (orderId) query = query.eq('id', orderId)
      if (!orderId) query = query.limit(100)
      const { data, error } = await query
      if (error || !data) {
        if (error) console.warn('[CommercialOrderService] remote fetch failed', error.message)
        return []
      }
      return data.map(mapCommercialRow)
    })(),
    2000,
    [],
  )
}

async function writeOrder(orderId, mutator) {
  // Always prefer live row when Supabase is configured — local mockDb can be stale/mis-keyed.
  let current = flattenCommercial().find((item) => item.id === orderId) || null
  if (import.meta.env.VITE_SUPABASE_URL) {
    const remote = await fetchCommercialRemote({ orderId })
    if (remote[0]) current = remote[0]
  }
  if (!current) return { ok: false, reason: 'not-found' }

  const preferredKey = current.businessKey || (current.userId ? `uid:${current.userId}` : 'unknown')
  let updated = null
  updateDb((db) => {
    const bags = { ...(db.commercialOrders || {}) }
    let foundKey = null
    Object.entries(bags).forEach(([key, list]) => {
      if (foundKey || !Array.isArray(list)) return
      if (list.some((item) => item.id === orderId)) foundKey = key
    })
    const key = foundKey || preferredKey
    const list = Array.isArray(bags[key]) ? bags[key] : []
    const base = list.find((item) => item.id === orderId) || current
    const nextList = list.some((item) => item.id === orderId)
      ? list.map((item) => {
        if (item.id !== orderId) return item
        updated = mutator({ ...current, ...item, ...current }, db)
        return updated
      })
      : [mutator({ ...current }, db), ...list]
    if (!updated) updated = nextList.find((item) => item?.id === orderId) || null
    bags[key] = nextList.filter(Boolean)
    // Drop duplicates of this id under other keys so later writes hit the same bag.
    Object.keys(bags).forEach((otherKey) => {
      if (otherKey === key || !Array.isArray(bags[otherKey])) return
      bags[otherKey] = bags[otherKey].filter((item) => item.id !== orderId)
    })
    db.commercialOrders = bags
    return db
  })
  if (updated) {
    const sync = await syncCommercialRemote(updated)
    if (import.meta.env.VITE_SUPABASE_URL && !sync.ok) {
      return {
        ok: false,
        reason: sync.reason || 'persist',
        message: sync.error || 'remote sync failed',
        order: normalizeOrder(updated),
      }
    }
    return { ok: true, order: normalizeOrder(updated) }
  }
  return { ok: false, reason: 'not-found' }
}

function appendActivity(order, { actor, role, action, detail, status }) {
  const at = Date.now()
  const nextStatus = status || order.status
  return {
    ...order,
    status: nextStatus,
    commercialStatus: nextStatus,
    updatedAt: at,
    statusHistory: [
      ...(order.statusHistory || []),
      { status: nextStatus, at, actor, label: COMMERCIAL_STATUS_LABELS[nextStatus] || nextStatus },
    ],
    activity: [
      ...(order.activity || []),
      { at, actor, role, action, detail: detail || '', status: nextStatus },
    ],
  }
}

function requireBusinessOwner(order) {
  const session = getSession()
  if (!session) return { ok: false, reason: 'forbidden' }
  const accountType = session.accountType || getAccountType() || ''
  const email = String(session.email || '').toLowerCase()
  const orderEmail = String(order.businessEmail || order.contactEmail || '').toLowerCase()
  const uidKey = session.userId ? `uid:${session.userId}` : null
  const emailKey = email ? `b2b:${email}` : null
  const ownsByUser =
    (uidKey && (order.businessKey === uidKey || order.userId === session.userId)) ||
    (emailKey && order.businessKey === emailKey) ||
    (email && orderEmail && email === orderEmail)
  if (!ownsByUser) return { ok: false, reason: 'forbidden' }
  // Ownership match is enough; account-type flag can briefly drift after SQL/profile refresh.
  if (accountType && accountType !== 'b2b' && !(session.userId && order.userId === session.userId)) {
    return { ok: false, reason: 'forbidden' }
  }
  return { ok: true }
}

function requireAdmin() {
  if (!AdminAuth.isLoggedIn()) return { ok: false, reason: 'admin-auth' }
  return { ok: true, actor: AdminAuth.getAdmin()?.email || 'admin' }
}

function validateItems(items) {
  if (!Array.isArray(items) || !items.length) return { ok: false, reason: 'items-required' }
  const normalized = []
  for (const raw of items) {
    const product = WHOLESALE_PRODUCTS.find((item) => item.id === raw.productId)
    const rule = productRule(raw.productId)
    if (!product || !rule) return { ok: false, reason: 'product' }
    const size = rule.sizes.find((item) => item.id === String(raw.sizeId))
    if (!size) return { ok: false, reason: 'size' }
    const orderingMethod = raw.orderingMethod === ORDERING_METHOD.CARTONS ? ORDERING_METHOD.CARTONS : ORDERING_METHOD.UNITS
    const quantity = raw.requestedQuantity ?? (orderingMethod === ORDERING_METHOD.CARTONS ? raw.fullCartons || raw.cartons : raw.units)
    const packing = packingBreakdown(product.id, size.id, { orderingMethod, quantity })
    if (packing.cartonCapacity < 1) return { ok: false, reason: 'carton-capacity' }
    if (packing.units < rule.minUnits) return { ok: false, reason: 'moq', productId: raw.productId, minUnits: rule.minUnits }
    if (packing.units > 20000) return { ok: false, reason: 'quantity-range' }
    if (packing.handlingCartons < 1) return { ok: false, reason: 'cartons' }
    normalized.push({
      productId: product.id,
      sizeId: size.id,
      sizeLabel: size.label,
      orderingMethod: packing.orderingMethod,
      requestedQuantity: packing.requestedQuantity,
      cartonCapacity: packing.cartonCapacity,
      units: packing.units,
      fullCartons: packing.fullCartons,
      remainingUnits: packing.remainingUnits,
      handlingCartons: packing.handlingCartons,
      cartons: packing.handlingCartons,
      packagingRequirement: String(raw.packagingRequirement || '').trim(),
      estimate: estimateLineCents(product.id, size.id, packing.units),
    })
  }
  return { ok: true, items: normalized }
}

function currentOffer(order) {
  const offers = order.offers || []
  const version = resolveCurrentOfferVersion(order)
  return offers.find((item) => item.version === version) || offers[offers.length - 1] || null
}

function buildOffer(order, payload = {}) {
  const lines = (payload.lines || order.items || []).map((line) => {
    const source = (order.items || []).find((item) => item.productId === line.productId && item.sizeId === line.sizeId) || line
    const units = Math.floor(Number(line.units ?? source.units) || 0)
    const unitCents = Math.floor(
      Number(line.unitCents) || Number(source.unitCents) || Number(source.estimate?.unitCents) || 0,
    )
    const quantityDiscountPercent = 0
    const discountedUnitCents = unitCents
    const unitCostCents = demoUnitCostCents(line.productId, line.sizeId)
    return {
      productId: line.productId,
      sizeId: line.sizeId,
      sizeLabel: source.sizeLabel || line.sizeId,
      orderingMethod: source.orderingMethod || ORDERING_METHOD.UNITS,
      requestedQuantity: source.requestedQuantity ?? units,
      cartonCapacity: source.cartonCapacity,
      units,
      fullCartons: source.fullCartons,
      remainingUnits: source.remainingUnits,
      handlingCartons: source.handlingCartons || source.cartons,
      unitCents,
      quantityDiscountPercent,
      discountedUnitCents,
      lineCents: units * discountedUnitCents,
      unitCostCents,
      costCents: units * unitCostCents,
    }
  })
  const merchandiseCents = lines.reduce((sum, line) => sum + line.units * line.unitCents, 0)
  const quantityDiscountCents = lines.reduce((sum, line) => sum + line.units * (line.unitCents - line.discountedUnitCents), 0)
  const afterQuantityCents = merchandiseCents - quantityDiscountCents
  const commercialDiscountPercent = Math.max(0, Math.min(40, Number(payload.commercialDiscountPercent) || 0))
  const commercialDiscountCents = Math.round(afterQuantityCents * (commercialDiscountPercent / 100))
  const netMerchandiseCents = afterQuantityCents - commercialDiscountCents
  const packagingCents = Math.max(0, Math.floor(Number(payload.packagingCents) || 0))
  const shippingCents = Math.max(0, Math.floor(Number(payload.shippingCents) || 0))
  const taxCents = Math.max(0, Math.floor(Number(payload.taxCents) || 0))
  const otherCents = Math.max(0, Math.floor(Number(payload.otherCents) || 0))
  const totalCents = netMerchandiseCents + packagingCents + shippingCents + taxCents + otherCents
  const costCents = lines.reduce((sum, line) => sum + line.costCents, 0) + packagingCents + shippingCents
  const profitCents = totalCents - costCents
  const marginPercent = totalCents > 0 ? Math.round((profitCents / totalCents) * 1000) / 10 : 0
  return {
    lines,
    merchandiseCents,
    quantityDiscountCents,
    commercialDiscountPercent,
    commercialDiscountCents,
    packagingCents,
    shippingConfirmed: payload.shippingConfirmed === true,
    shippingCents,
    taxCents,
    otherCents,
    totalCents,
    totalLabel: centsToEuroLabel(totalCents),
    internal: {
      costCents,
      profitCents,
      marginPercent,
    },
  }
}

function todayIso() {
  const date = new Date()
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function isPastDate(value) {
  return Boolean(value) && value < todayIso()
}

function deliveryIssue(source) {
  const from = source?.deliveryFrom || source?.deliveryDate || ''
  const to = source?.deliveryTo || source?.deliveryDate || ''
  if (!from || !to) return 'offer-fields'
  if (from > to) return 'delivery-range'
  if (isPastDate(from) || isPastDate(to)) return 'delivery-past'
  return ''
}

function paymentRequiresConfirmation(terms) {
  return terms === 'prepaid-demo'
}

function agreementPayment(order, status) {
  const terms = order.agreement?.paymentTerms || order.payment?.terms || PAYMENT_TERMS_DEMO.id
  return {
    method: order.payment?.method || 'bank-transfer-demo',
    terms,
    status,
    simulated: true,
    recordedAt: Date.now(),
    note: 'Simulated payment record. No real charge was processed.',
  }
}

function invoiceRecord(order, paymentStatus) {
  return {
    id: `inv-${order.id}`,
    commercialOrderId: order.id,
    reference: order.reference,
    totalCents: order.agreement.totalCents,
    totalLabel: centsToEuroLabel(order.agreement.totalCents),
    paymentTerms: order.agreement.paymentTerms,
    status: paymentStatus === PAYMENT_STATUS.SIMULATED_PAID ? 'paid-demo' : 'due-demo',
    createdAt: Date.now(),
    simulated: true,
  }
}

const COMMERCIAL_STOCK_LOCATION = 'ps'

async function inventorySnapshot(items, location = COMMERCIAL_STOCK_LOCATION) {
  const lines = []
  for (const item of items) {
    const stock = await InventoryService.getStock(item.productId, item.sizeId, location)
    const available = Math.max(0, Number(stock) || 0)
    const shortage = Math.max(0, item.units - available)
    lines.push({
      productId: item.productId,
      sizeId: item.sizeId,
      requested: item.units,
      available,
      shortage,
      productionNeeded: shortage,
      location,
    })
  }
  const shortageUnits = lines.reduce((sum, line) => sum + line.shortage, 0)
  return {
    lines,
    shortageUnits,
    estimatedProductionDays: shortageUnits > 0 ? COMMERCIAL_RULES.productionDaysPerMissingUnitGroup : 0,
    estimatedPackagingDays: shortageUnits > 0 ? COMMERCIAL_RULES.packagingDaysWithShortage : COMMERCIAL_RULES.packagingDaysInStock,
    productionNeeded: shortageUnits > 0,
  }
}

function reviewAddress(order) {
  return order?.deliveryAddress || order?.shippingAddress || {}
}

function reviewReadiness(order, inventory) {
  const issues = []
  if (!String(order?.companyName || '').trim()) issues.push('company')
  if (!String(order?.contactName || order?.companyName || '').trim()) issues.push('contact')
  if (!String(order?.businessEmail || order?.email || '').trim()) issues.push('email')
  const address = reviewAddress(order)
  if (!address.street || !address.postalCode || !address.city) issues.push('address')
  const hasItems = Array.isArray(order?.items) && order.items.length > 0
  const hasQuantity = hasItems && order.items.every((item) => Number(item.units) > 0 && item.productId && item.sizeId)
  if (!hasQuantity) issues.push('quantity')
  if (order?.migrationNeedsQuantityConfirmation) issues.push('legacy-quantity-confirmation')
  if (hasItems && (!Array.isArray(inventory?.lines) || !inventory.lines.length)) issues.push('inventory')
  return { ok: issues.length === 0, issues }
}

function ensureSeededDemoOrders() {
  const db = getDb()
  if (db.meta?.commercialLifecycleSeeded >= 7) return
  updateDb((next) => {
    const commercialOrders = { ...(next.commercialOrders || {}) }
    Object.entries(commercialOrders).forEach(([businessKey, list]) => {
      commercialOrders[businessKey] = (Array.isArray(list) ? list : []).map((legacy) => {
        const normalized = normalizeOrder(legacy)
        const needsRepair = !Array.isArray(legacy.items) || !legacy.items.length
          || !legacy.deliveryAddress || !legacy.contactName || !legacy.businessEmail
        const invalidItems = normalized.items.some((item) => !productRule(item.productId)?.sizes.some((size) => size.id === item.sizeId) || item.units < 1)
        if (!needsRepair && !invalidItems) return { ...legacy, status: normalized.status, commercialStatus: normalized.status }
        const address = reviewAddress(legacy)
        const now = Date.now()
        return {
          ...legacy,
          legacySnapshot: legacy.legacySnapshot || {
            status: legacy.status,
            liters: legacy.liters,
            totalCents: legacy.totalCents,
            migratedAt: now,
          },
          status: COMMERCIAL_STATUS.PENDING_REVIEW,
          commercialStatus: COMMERCIAL_STATUS.PENDING_REVIEW,
          items: normalized.items,
          companyName: legacy.companyName || address.company || '',
          contactName: legacy.contactName || legacy.companyName || address.company || '',
          businessEmail: legacy.businessEmail || legacy.email || '',
          deliveryAddress: { ...address, country: address.country || 'DE' },
          offers: [],
          currentOfferVersion: 0,
          agreement: null,
          invoiceId: null,
          paymentStatus: PAYMENT_STATUS.UNPAID,
          confirmedByAdmin: false,
          estimateOnly: true,
          inventoryAllocation: null,
          shipment: null,
          idempotencyKey: null,
          migrationNeedsQuantityConfirmation: true,
          statusHistory: [...(legacy.statusHistory || []), {
            status: COMMERCIAL_STATUS.PENDING_REVIEW,
            at: now,
            actor: 'system',
            label: 'Legacy demo request repaired; reconstructed quantity needs confirmation.',
          }],
          activity: [...(legacy.activity || legacy.statusHistory || []), {
            at: now,
            actor: 'system',
            role: 'system',
            action: 'legacy_request_repaired',
            detail: 'Reconstructed from legacy demo data. Confirm requested quantity before quoting.',
            status: COMMERCIAL_STATUS.PENDING_REVIEW,
          }],
        }
      })
    })
    next.commercialOrders = commercialOrders
    next.meta = { ...next.meta, commercialLifecycleSeeded: 7, version: 7 }
    return next
  })
}

export const CommercialOrderService = {
  STATUS: COMMERCIAL_STATUS,
  STATUS_LABELS: COMMERCIAL_STATUS_LABELS,
  FLOW: COMMERCIAL_FULFILLMENT_FLOW,
  STAGES: commercialStageIndex,
  RULES: COMMERCIAL_RULES,
  subscribe: subscribeDb,

  getProducts() {
    return WHOLESALE_PRODUCTS.map((item) => ({
      ...item,
      catalog: getProductById(item.retailProductId),
      rule: productRule(item.id),
    }))
  },

  getProduct(slugOrId) {
    return this.getProducts().find((item) => item.slug === slugOrId || item.id === slugOrId) || null
  },

  describeQuantity(productId, sizeId, orderingMethod, quantity) {
    return packingBreakdown(productId, sizeId, { orderingMethod, quantity })
  },

  getCartonCapacities() {
    const overrides = getDb().b2bCartonCapacities || {}
    return WHOLESALE_PRODUCTS.map((product) => ({
      productId: product.id,
      capacities: {
        ...(productRule(product.id)?.unitsPerCarton || {}),
        ...(overrides[product.id] || {}),
      },
    }))
  },

  async adminSaveCartonCapacities(productId, capacities) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const rule = COMMERCIAL_RULES.products[productId]
    if (!rule) return { ok: false, reason: 'product' }
    const next = {}
    for (const size of rule.sizes) {
      const capacity = Math.floor(Number(capacities?.[size.id]) || 0)
      if (capacity < 1 || capacity > 500) return { ok: false, reason: 'carton-capacity' }
      next[size.id] = capacity
    }
    updateDb((db) => {
      db.b2bCartonCapacities = {
        ...(db.b2bCartonCapacities || {}),
        [productId]: next,
      }
      return db
    })
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data, error: readError } = await supabase
        .from('platform_settings')
        .select('store')
        .eq('id', 'default')
        .maybeSingle()
      if (readError) {
        return { ok: false, reason: 'persist', message: readError.message }
      }
      const store = { ...(data?.store || {}) }
      store.b2bCartonCapacities = {
        ...(store.b2bCartonCapacities || {}),
        [productId]: next,
      }
      const { error } = await supabase
        .from('platform_settings')
        .upsert({
          id: 'default',
          store,
          updated_at: new Date().toISOString(),
          updated_by: AdminAuth.getAdmin()?.userId || null,
        })
      if (error) return { ok: false, reason: 'persist', message: error.message }
    }
    return { ok: true, productId, capacities: next }
  },

  /** Invoices derived from commercial_orders.payment (live) or mockDb cache. */
  async listInvoicesForBusiness(businessKey) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const orders = await this.listAll()
      return orders
        .filter((o) => {
          if (!o.invoiceId && !o.invoice && !o.payment?.invoice) return false
          if (!businessKey) return true
          return (
            o.businessKey === businessKey ||
            (businessKey.startsWith('uid:') && o.userId === businessKey.slice(4)) ||
            (businessKey.startsWith('b2b:') &&
              String(o.businessEmail || '').toLowerCase() === businessKey.slice(4))
          )
        })
        .map((o) => o.invoice || o.payment?.invoice || { id: o.invoiceId, commercialOrderId: o.id })
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    }
    const map = getDb().businessInvoices || {}
    if (businessKey) return Array.isArray(map[businessKey]) ? map[businessKey] : []
    return Object.values(map).flatMap((v) => (Array.isArray(v) ? v : []))
  },

  getPackagingOptions() {
    return PACKAGING_OPTIONS
  },

  quote({ liters, packagingId, items } = {}) {
    if (items) {
      const checked = validateItems(items)
      if (!checked.ok) return { ok: false, reason: checked.reason, estimateOnly: true }
      const merchandiseCents = checked.items.reduce((sum, line) => sum + line.estimate.lineCents, 0)
      return {
        ok: true,
        items: checked.items,
        merchandiseCents,
        estimateOnly: true,
        shipment: shipmentEstimate(checked.items),
        totalLabel: centsToEuroLabel(merchandiseCents),
      }
    }
    const estimate = estimateOrderCents(liters)
    return { ok: Boolean(packagingId) || true, estimate, estimateOnly: true, ...packagingCompatible(packagingId, liters) }
  },

  async listForBusiness(businessKey = businessKeyFromSession(getSession())) {
    const session = getSession()
    if (import.meta.env.VITE_SUPABASE_URL) {
      const remote = session?.userId
        ? await fetchCommercialRemote({ userId: session.userId })
        : []
      return remote.map(normalizeOrder).sort((a, b) => b.createdAt - a.createdAt)
    }
    ensureSeededDemoOrders()
    if (!businessKey) return []
    return (getDb().commercialOrders?.[businessKey] || [])
      .map(normalizeOrder)
      .sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAllPending() {
    const all = await this.listAll()
    return all
      .filter((order) =>
        [COMMERCIAL_STATUS.PENDING_REVIEW, COMMERCIAL_STATUS.AWAITING_CLARIFICATION].includes(order.status),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAll() {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const remote = await fetchCommercialRemote()
      // Remote mode: never fall back to local seed (avoids subscribe↔seed loops)
      return remote.map(normalizeOrder).sort((a, b) => b.createdAt - a.createdAt)
    }
    ensureSeededDemoOrders()
    return flattenCommercial().map(normalizeOrder).sort((a, b) => b.createdAt - a.createdAt)
  },

  async getById(orderId) {
    if (import.meta.env.VITE_SUPABASE_URL && orderId) {
      const remote = await fetchCommercialRemote({ orderId })
      if (remote[0]) return normalizeOrder(remote[0])
      return null
    }
    ensureSeededDemoOrders()
    const found = flattenCommercial().find((order) => order.id === orderId || order.reference === orderId)
    return normalizeOrder(found)
  },

  async inspectInventory(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    return { ok: true, ...(await inventorySnapshot(order.items)) }
  },

  async inspectReview(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found', issues: ['not-found'] }
    const inventory = await this.inspectInventory(orderId)
    return { ...reviewReadiness(order, inventory), inventory }
  },

  previewOffer(order, payload = {}) {
    return buildOffer(order, payload)
  },

  async adminAcceptRequest(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order || order.status !== COMMERCIAL_STATUS.PENDING_REVIEW) return { ok: false, reason: 'invalid-status' }
    const review = await this.inspectReview(orderId)
    if (!review.ok) return { ok: false, reason: 'review-incomplete', issues: review.issues }
    return await writeOrder(orderId, (item) =>
      appendActivity(
        { ...item, commercialStatus: COMMERCIAL_STATUS.PREPARING_OFFER },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'request_accepted',
          detail: 'Preliminary acceptance. Commercial offer can be prepared.',
          status: COMMERCIAL_STATUS.PREPARING_OFFER,
        },
      ),
    )
  },

  async create(payload, { idempotencyKey } = {}) {
    const session = getSession()
    const businessKey = session?.userId
      ? `uid:${session.userId}`
      : businessKeyFromSession(session)
    if (!businessKey) return { ok: false, reason: 'auth' }

    if (idempotencyKey) {
      const existing =
        flattenCommercial().find((order) => order.idempotencyKey === idempotencyKey) ||
        (getDb().commercialOrders?.[businessKey] || []).find(
          (order) => order.idempotencyKey === idempotencyKey,
        )
      if (existing) return { ok: true, duplicate: true, order: normalizeOrder(existing) }
    }

    const checked = validateItems(payload.items)
    if (!checked.ok) return checked

    const address = payload.deliveryAddress || {}
    if (!address.street || !address.postalCode || !address.city) return { ok: false, reason: 'address' }
    if (!/^\d{5}$/.test(String(address.postalCode))) return { ok: false, reason: 'postal' }

    const now = Date.now()
    const reference = nextReference()
    const shipment = shipmentEstimate(checked.items)
    const order = {
      id: reference,
      reference,
      businessKey,
      createdAt: now,
      updatedAt: now,
      status: COMMERCIAL_STATUS.PENDING_REVIEW,
      commercialStatus: COMMERCIAL_STATUS.PENDING_REVIEW,
      paymentStatus: PAYMENT_STATUS.UNPAID,
      productionStatus: 'not_started',
      shipmentStatus: 'not_assigned',
      statusHistory: [
        {
          status: COMMERCIAL_STATUS.PENDING_REVIEW,
          at: now,
          actor: 'business',
          label: COMMERCIAL_STATUS_LABELS.pending_review,
        },
      ],
      activity: [
        {
          at: now,
          actor: session.email,
          role: 'business',
          action: 'request_submitted',
          detail: 'Commercial request submitted. Not a confirmed purchase.',
          status: COMMERCIAL_STATUS.PENDING_REVIEW,
        },
      ],
      companyName: payload.companyName,
      contactName: payload.contactName,
      businessEmail: payload.businessEmail,
      phone: payload.phone || '',
      vatId: payload.vatId || '',
      items: checked.items,
      packagingNotes: payload.packagingNotes || '',
      deliveryAddress: { ...address, country: 'DE' },
      preferredDeliveryDate: payload.preferredDeliveryDate || null,
      notes: payload.notes || '',
      merchandiseCents: null,
      shippingCents: null,
      totalCents: null,
      totalLabel: '',
      estimateOnly: true,
      confirmedByAdmin: false,
      offers: [],
      currentOfferVersion: 0,
      clarification: null,
      rejectionReason: '',
      shipmentEstimate: shipment,
      inventoryAllocation: null,
      shipment: null,
      agreement: null,
      invoiceId: null,
      receipt: null,
      idempotencyKey: idempotencyKey || null,
      snapshotNote: 'No price has been set. Abu Kharma will prepare a commercial offer.',
    }

    if (session.userId) {
      order.userId = session.userId
      order.businessKey = `uid:${session.userId}`
    }

    const localKey = order.businessKey || businessKey
    updateDb((db) => {
      const list = Array.isArray(db.commercialOrders[localKey]) ? db.commercialOrders[localKey] : []
      db.commercialOrders = { ...db.commercialOrders, [localKey]: [order, ...list].slice(0, 80) }
      pushAdminNote(db, {
        type: 'b2b-request',
        refId: order.id,
        title: 'Ø·Ù„Ø¨ ØªØ¬Ø§Ø±ÙŠ Ø¬Ø¯ÙŠØ¯',
        text: order.reference,
        href: `/admin/b2b-bestellungen?q=${order.id}`,
      })
      return db
    })

    const sync = await syncCommercialRemote(order)
    if (import.meta.env.VITE_SUPABASE_URL && !sync.ok) {
      updateDb((db) => {
        const list = Array.isArray(db.commercialOrders[localKey]) ? db.commercialOrders[localKey] : []
        db.commercialOrders = {
          ...db.commercialOrders,
          [localKey]: list.filter((item) => item.id !== order.id),
        }
        return db
      })
      return {
        ok: false,
        reason: sync.reason || 'persist',
        message: sync.error || 'remote sync failed',
      }
    }

    return { ok: true, order: normalizeOrder(order) }
  },

  async customerReplyClarification(orderId, message) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.AWAITING_CLARIFICATION) return { ok: false, reason: 'invalid-status' }
    if (!String(message || '').trim()) return { ok: false, reason: 'message' }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          clarification: { ...(item.clarification || {}), reply: message.trim(), repliedAt: Date.now() },
        },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'clarification_replied',
          detail: message.trim(),
          status: COMMERCIAL_STATUS.PENDING_REVIEW,
        },
      ),
    )
    if (result.ok) pushAdminNoteForOrder(order, 'clarification-replied', `${orderId}:clarification-replied:${Date.now()}`, 'Business replied to the clarification')
    return result
  },

  async customerUpdateRequest(orderId, payload = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    const editable = [
      COMMERCIAL_STATUS.PENDING_REVIEW,
      COMMERCIAL_STATUS.AWAITING_CLARIFICATION,
      COMMERCIAL_STATUS.PREPARING_OFFER,
      COMMERCIAL_STATUS.OFFER_SENT,
      COMMERCIAL_STATUS.REVISION_REQUESTED,
    ]
    if (!editable.includes(order.status) || order.agreement) return { ok: false, reason: 'invalid-status' }
    const checked = validateItems(payload.items)
    if (!checked.ok) return checked
    const address = payload.deliveryAddress || {}
    if (!address.street || !address.postalCode || !address.city) return { ok: false, reason: 'address' }
    if (!/^\d{5}$/.test(String(address.postalCode))) return { ok: false, reason: 'postal' }
    const wasOffered = [COMMERCIAL_STATUS.OFFER_SENT, COMMERCIAL_STATUS.REVISION_REQUESTED].includes(order.status)
    const result = await writeOrder(orderId, (item) => {
      const offers = (item.offers || []).map((offer) =>
        offer.version === item.currentOfferVersion && offer.status === 'sent'
          ? { ...offer, status: 'superseded', supersededAt: Date.now(), supersededReason: 'request_changed' }
          : offer,
      )
      return appendActivity(
        {
          ...item,
          items: checked.items,
          migrationNeedsQuantityConfirmation: false,
          deliveryAddress: { ...address, country: 'DE' },
          shipmentEstimate: shipmentEstimate(checked.items),
          offers,
          currentOfferVersion: offers.reduce((max, offer) => Math.max(max, offer.version || 0), 0),
          agreement: null,
          invoiceId: null,
        },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'request_updated',
          detail: 'Requested quantities or delivery address updated before agreement.',
          status: wasOffered ? COMMERCIAL_STATUS.REVISION_REQUESTED : COMMERCIAL_STATUS.PENDING_REVIEW,
        },
      )
    })
    if (result.ok) pushAdminNoteForOrder(order, 'request-updated', `${orderId}:updated:${result.order.updatedAt}`, 'Business updated the request')
    return result
  },

  async acceptOffer(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.OFFER_SENT) return { ok: false, reason: 'invalid-status' }
    const offer = currentOffer(order)
    if (!offer || offer.status !== 'sent') return { ok: false, reason: 'offer' }
    if (!offer.validUntil || offer.validUntil < todayIso()) return { ok: false, reason: 'offer-expired' }
    const dates = deliveryIssue(offer)
    if (dates) return { ok: false, reason: dates }
    const agreement = {
      id: `agr-${order.id}`,
      orderId: order.id,
      reference: order.reference,
      version: 1,
      createdAt: Date.now(),
      offerVersion: offer.version,
      lines: offer.lines,
      merchandiseCents: offer.merchandiseCents,
      packagingCents: offer.packagingCents,
      shippingCents: offer.shippingCents,
      taxCents: offer.taxCents,
      totalCents: offer.totalCents,
      paymentTerms: offer.paymentTerms,
      deliveryDate: offer.deliveryTo || offer.deliveryDate,
      deliveryFrom: offer.deliveryFrom || '',
      deliveryTo: offer.deliveryTo || offer.deliveryDate || '',
      quantityDiscountCents: offer.quantityDiscountCents || 0,
      commercialDiscountPercent: offer.commercialDiscountPercent || 0,
      commercialDiscountCents: offer.commercialDiscountCents || 0,
      validUntil: offer.validUntil,
      terms: offer.terms,
      locked: false,
      status: 'awaiting_admin',
      approvals: {
        business: { at: Date.now(), actor: getSession()?.email || 'business', role: 'business' },
        admin: null,
      },
      versions: [{ version: 1, offerVersion: offer.version, createdAt: Date.now() }],
      simulated: true,
      note: 'Demonstration agreement. Electronic approval is not a certified legal signature.',
      requestMeta: {
        ...(order.requestMeta || {}),
        ...(order.deliveryAddress ? { deliveryAddress: order.deliveryAddress } : {}),
        ...(order.phone ? { phone: order.phone } : {}),
        ...(order.vatId ? { vatId: order.vatId } : {}),
        currentOfferVersion: offer.version,
      },
    }
    const result = await writeOrder(orderId, (item, db) => {
      const sourceOffers = (item.offers || []).length ? item.offers : (order.offers || [])
      const offers = sourceOffers.map((row) =>
        Number(row.version) === Number(offer.version)
          ? { ...row, status: 'accepted', acceptedAt: Date.now() }
          : row,
      )
      db.commercialAgreements = { ...(db.commercialAgreements || {}), [agreement.id]: agreement }
      return appendActivity(
        {
          ...item,
          offers,
          agreement,
          currentOfferVersion: offer.version,
          requestMeta: agreement.requestMeta,
          commercialStatus: COMMERCIAL_STATUS.AWAITING_CONFIRMATION,
        },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'offer_accepted',
          detail: `Offer v${offer.version} accepted. Agreement ${agreement.id} generated.`,
          status: COMMERCIAL_STATUS.AWAITING_CONFIRMATION,
        },
      )
    })
    if (result.ok) {
      updateDb((db) => {
        pushAdminNote(db, {
          type: 'offer-accepted',
          refId: `${orderId}:accepted`,
          title: 'Ù‚Ø¨Ù„ Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø§Ù„Ø¹Ø±Ø¶',
          text: order.reference,
          href: `/admin/b2b-bestellungen?q=${orderId}`,
        })
        return db
      })
    }
    return result
  },

  async rejectOffer(orderId, reason) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.OFFER_SENT) {
      return { ok: false, reason: 'invalid-status' }
    }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        { ...item, rejectionReason: String(reason || '').trim() },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'offer_rejected',
          detail: String(reason || '').trim(),
          status: COMMERCIAL_STATUS.REJECTED,
        },
      ),
    )
    if (result.ok) {
      updateDb((db) => {
        pushAdminNote(db, {
          type: 'offer-rejected',
          refId: `${orderId}:rejected`,
          title: 'Ø±ÙØ¶ Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø§Ù„Ø¹Ø±Ø¶',
          text: order.reference,
          href: `/admin/b2b-bestellungen?q=${orderId}`,
        })
        return db
      })
    }
    return result
  },

  async requestOfferRevision(orderId, comments) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.OFFER_SENT) return { ok: false, reason: 'invalid-status' }
    if (!String(comments || '').trim()) return { ok: false, reason: 'message' }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          negotiation: [...(item.negotiation || []), { at: Date.now(), actor: 'business', comments: comments.trim() }],
        },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'revision_requested',
          detail: comments.trim(),
          status: COMMERCIAL_STATUS.REVISION_REQUESTED,
        },
      ),
    )
    if (result.ok) {
      updateDb((db) => {
        pushAdminNote(db, {
          type: 'revision-requested',
          refId: `${orderId}:rev:${Date.now()}`,
          title: 'Ø·Ù„Ø¨ ØªØ¹Ø¯ÙŠÙ„ Ø¹Ù„Ù‰ Ø§Ù„Ø¹Ø±Ø¶',
          text: order.reference,
          href: `/admin/b2b-bestellungen?q=${orderId}`,
        })
        return db
      })
    }
    return result
  },

  async confirmReceipt(orderId, { issue = '' } = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.DELIVERED) return { ok: false, reason: 'invalid-status' }
    if (order.receipt?.status === 'issue_reported') return { ok: false, reason: 'delivery-issue-open' }
    const problem = String(issue || '').trim()
    if (order.receipt?.status === 'resolved' && problem) return { ok: false, reason: 'delivery-issue-resolved' }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          receipt: {
            ...(item.receipt || {}),
            confirmedAt: Date.now(),
            issue: problem || item.receipt?.issue || '',
            status: problem ? 'issue_reported' : 'confirmed',
          },
        },
        {
          actor: getSession()?.email,
          role: 'business',
          action: problem ? 'delivery_issue' : 'receipt_confirmed',
          detail: problem || 'Receipt confirmed',
          status: problem ? COMMERCIAL_STATUS.DELIVERED : COMMERCIAL_STATUS.COMPLETED,
        },
      ),
    )
    if (result.ok) {
      updateDb((db) => {
        pushAdminNote(db, {
          type: problem ? 'delivery-issue' : 'receipt-confirmed',
          refId: `${orderId}:receipt`,
          title: problem ? 'Ù…Ø´ÙƒÙ„Ø© ØªØ³Ù„ÙŠÙ…' : 'Ø£ÙƒØ¯ Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø§Ù„Ø§Ø³ØªÙ„Ø§Ù…',
          text: order.reference,
          href: `/admin/b2b-bestellungen?q=${orderId}`,
        })
        return db
      })
    }
    return result
  },

  async reorder(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.COMPLETED) return { ok: false, reason: 'invalid-status' }
    return {
      ok: true,
      draft: {
        items: order.items.map((item) => ({
          productId: item.productId,
          sizeId: item.sizeId,
          orderingMethod: item.orderingMethod || ORDERING_METHOD.UNITS,
          requestedQuantity: item.requestedQuantity ?? item.units,
          cartonCapacity: item.cartonCapacity,
          units: item.units,
          fullCartons: item.fullCartons,
          remainingUnits: item.remainingUnits,
          cartons: item.cartons,
          packagingRequirement: item.packagingRequirement,
        })),
        deliveryAddress: order.deliveryAddress,
        packagingNotes: order.packagingNotes,
        notes: `Reorder of ${order.reference}. New commercial review required.`,
      },
    }
  },

  async adminRequestClarification(orderId, message) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    if (!String(message || '').trim()) return { ok: false, reason: 'message' }
    const order = await this.getById(orderId)
    if (!order || order.status !== COMMERCIAL_STATUS.PENDING_REVIEW) return { ok: false, reason: 'invalid-status' }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        { ...item, clarification: { question: message.trim(), askedAt: Date.now() } },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'clarification_requested',
          detail: message.trim(),
          status: COMMERCIAL_STATUS.AWAITING_CLARIFICATION,
        },
      ),
    )
    if (result.ok) {
      NotificationService.notifyBusiness(order.businessKey, {
        type: 'clarification',
        refId: orderId,
        title: 'RÃ¼ckfrage zur Handelsanfrage',
        text: order.reference,
        href: `/unternehmen/auftraege/${orderId}`,
      })
    }
    return result
  },

  async adminRejectOrder(orderId, { reason = '', actor } = {}) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order || TERMINAL.has(order.status) || order.confirmedByAdmin) return { ok: false, reason: 'invalid-status' }
    if (!String(reason || '').trim()) return { ok: false, reason: 'reason' }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        { ...item, rejectionReason: reason.trim() },
        {
          actor: actor || gate.actor,
          role: 'admin',
          action: 'request_rejected',
          detail: reason.trim(),
          status: COMMERCIAL_STATUS.REJECTED,
        },
      ),
    )
    if (result.ok) pushBusinessNotification(order, 'request-rejected', `${orderId}:rejected`, `Request rejected: ${reason.trim()}`)
    return result
  },

  async adminSaveOffer(orderId, payload, { send = false } = {}) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const allowed = [
      COMMERCIAL_STATUS.PREPARING_OFFER,
      COMMERCIAL_STATUS.REVISION_REQUESTED,
      COMMERCIAL_STATUS.OFFER_SENT,
    ]
    if (!allowed.includes(order.status)) return { ok: false, reason: 'invalid-status' }
    const built = buildOffer(order, payload)
    const offerKeys = built.lines.map((line) => `${line.productId}:${line.sizeId}`)
    const orderKeys = (order.items || []).map((line) => `${line.productId}:${line.sizeId}`)
    if (
      built.lines.length !== orderKeys.length
      || new Set(offerKeys).size !== offerKeys.length
      || orderKeys.some((key) => !offerKeys.includes(key))
      || built.lines.some((line) => {
        const requested = order.items.find((item) => item.productId === line.productId && item.sizeId === line.sizeId)
        return line.units < 1 || line.unitCents < 1 || !requested || line.units !== requested.units
      })
    ) return { ok: false, reason: 'offer-lines' }
    const deliveryFrom = String(payload.deliveryFrom || payload.deliveryDate || '').trim()
    const deliveryTo = String(payload.deliveryTo || payload.deliveryDate || '').trim()
    if (send && (!payload.paymentTerms || !deliveryFrom || !deliveryTo || !payload.validUntil || payload.shippingConfirmed !== true)) {
      return { ok: false, reason: 'offer-fields' }
    }
    if (send && (!Number.isFinite(Number(payload.shippingCents)) || Number(payload.shippingCents) < 0)) {
      return { ok: false, reason: 'shipping-unconfirmed' }
    }
    if (deliveryFrom && deliveryTo && deliveryFrom > deliveryTo) return { ok: false, reason: 'delivery-range' }
    if (send && (isPastDate(deliveryFrom) || isPastDate(deliveryTo))) return { ok: false, reason: 'delivery-past' }
    if (send && (!payload.validUntil || isPastDate(String(payload.validUntil)))) return { ok: false, reason: 'offer-expired' }
    const existingDraft = (order.offers || []).find((item) => item.status === 'draft')
    const maxVersion = (order.offers || []).reduce((max, item) => Math.max(max, item.version || 0), 0)
    const version = existingDraft?.version || (order.status === COMMERCIAL_STATUS.OFFER_SENT || order.status === COMMERCIAL_STATUS.REVISION_REQUESTED ? maxVersion + 1 : maxVersion + 1)
    const offer = {
      id: existingDraft?.id || `offer-${order.id}-v${version}`,
      version,
      status: send ? 'sent' : 'draft',
      ...built,
      paymentTerms: payload.paymentTerms || PAYMENT_TERMS_DEMO.id,
      productionTimeline: payload.productionTimeline || '',
      deliveryFrom,
      deliveryTo,
      deliveryDate: deliveryTo,
      validUntil: payload.validUntil || '',
      terms: payload.terms || '',
      estimateFlags: { shipping: false, prices: false },
      savedAt: Date.now(),
      sentAt: send ? Date.now() : null,
    }
    const result = await writeOrder(orderId, (item) => {
      const offers = [...(item.offers || []).filter((row) => row.status !== 'draft' && row.version !== offer.version)]
      if (!send) {
        const withoutDraft = offers.filter((row) => row.version !== offer.version)
        return appendActivity(
          { ...item, offers: [...withoutDraft, offer], currentOfferVersion: offer.version },
          { actor: gate.actor, role: 'admin', action: 'offer_draft_saved', detail: `v${offer.version}` },
        )
      }
      const previous = offers.map((row) => (row.status === 'sent' ? { ...row, status: 'superseded' } : row))
      return appendActivity(
        {
          ...item,
          offers: [...previous.filter((row) => row.version !== offer.version), offer],
          currentOfferVersion: offer.version,
          totalCents: offer.totalCents,
          totalLabel: offer.totalLabel,
          shippingCents: offer.shippingCents,
          estimateOnly: false,
        },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'offer_sent',
          detail: `v${offer.version}`,
          status: COMMERCIAL_STATUS.OFFER_SENT,
        },
      )
    })
    if (result.ok && send) {
      NotificationService.notifyBusiness(order.businessKey, {
        type: order.offers?.length ? 'offer-revised' : 'offer-received',
        refId: `${orderId}:v${offer.version}`,
        title: order.offers?.some((item) => item.status === 'sent' || item.status === 'superseded')
          ? 'Ãœberarbeitetes Angebot'
          : 'Handelsangebot erhalten',
        text: order.reference,
        href: `/unternehmen/auftraege/${orderId}`,
      })
    }
    return result.ok ? { ...result, offer } : result
  },

  async adminRecordPayment(orderId, { method, terms, status }) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if (order.status !== COMMERCIAL_STATUS.AWAITING_CONFIRMATION) {
      return { ok: false, reason: 'invalid-status' }
    }
    const agreedTerms = order.agreement?.paymentTerms || terms || PAYMENT_TERMS_DEMO.id
    const nextStatus = paymentRequiresConfirmation(agreedTerms)
      ? PAYMENT_STATUS.SIMULATED_PAID
      : status === PAYMENT_STATUS.SIMULATED_PAID
        ? PAYMENT_STATUS.SIMULATED_PAID
        : PAYMENT_STATUS.WAIVED_ON_TERMS
    const payment = {
      method: method || 'bank-transfer-demo',
      terms: agreedTerms,
      status: nextStatus,
      simulated: true,
      recordedAt: Date.now(),
      note: 'Simulated payment record. No real charge was processed.',
    }
    return await writeOrder(orderId, (item, db) => {
      db.paymentRecords = { ...(db.paymentRecords || {}), [orderId]: payment }
      return appendActivity(
        { ...item, payment, paymentStatus: payment.status },
        { actor: gate.actor, role: 'admin', action: 'payment_recorded', detail: payment.status },
      )
    })
  },

  async adminConfirmAgreement(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if (order.confirmedByAdmin && order.agreement?.locked && order.agreement?.status === 'accepted') {
      if (!order.invoiceId) await this.adminIssueInvoice(orderId)
      const allocated = await this.adminAllocateInventory(orderId)
      const fresh = await this.getById(orderId)
      if (!allocated.ok) return { ok: false, reason: allocated.reason || 'inventory', order: fresh }
      return { ok: true, duplicate: true, order: fresh, agreement: fresh?.agreement }
    }
    if (order.status !== COMMERCIAL_STATUS.AWAITING_CONFIRMATION && order.status !== COMMERCIAL_STATUS.OFFER_ACCEPTED) {
      return { ok: false, reason: 'invalid-status' }
    }
    if (!order.agreement?.approvals?.business?.at) return { ok: false, reason: 'business-acceptance-required' }
    const agreedTerms = order.agreement.paymentTerms || PAYMENT_TERMS_DEMO.id
    if (paymentRequiresConfirmation(agreedTerms) && order.paymentStatus !== PAYMENT_STATUS.SIMULATED_PAID) {
      return { ok: false, reason: 'payment-required' }
    }
    const dates = deliveryIssue(order.agreement)
    if (dates) return { ok: false, reason: dates }
    const offer = currentOffer(order)
    if (!offer || offer.status !== 'accepted') return { ok: false, reason: 'offer' }
    const paymentStatus = paymentRequiresConfirmation(agreedTerms)
      ? PAYMENT_STATUS.SIMULATED_PAID
      : order.paymentStatus === PAYMENT_STATUS.SIMULATED_PAID
        ? PAYMENT_STATUS.SIMULATED_PAID
        : PAYMENT_STATUS.WAIVED_ON_TERMS
    const payment = agreementPayment(order, paymentStatus)
    const agreement = {
      ...order.agreement,
      acceptedAt: Date.now(),
      approvals: {
        ...(order.agreement.approvals || {}),
        admin: { at: Date.now(), actor: gate.actor, role: 'admin' },
      },
      paymentMethod: payment.method,
      paymentTerms: order.agreement.paymentTerms || offer.paymentTerms,
      deliveryFrom: order.agreement.deliveryFrom || offer.deliveryFrom || '',
      deliveryTo: order.agreement.deliveryTo || offer.deliveryTo || offer.deliveryDate || '',
      deliveryDate: order.agreement.deliveryDate || offer.deliveryTo || offer.deliveryDate || '',
      lines: order.agreement.lines || offer.lines,
      merchandiseCents: order.agreement.merchandiseCents ?? offer.merchandiseCents,
      quantityDiscountCents: order.agreement.quantityDiscountCents ?? offer.quantityDiscountCents ?? 0,
      commercialDiscountCents: order.agreement.commercialDiscountCents ?? offer.commercialDiscountCents ?? 0,
      shippingCents: order.agreement.shippingCents ?? offer.shippingCents,
      packagingCents: order.agreement.packagingCents ?? offer.packagingCents,
      totalCents: order.agreement.totalCents ?? offer.totalCents,
      terms: order.agreement.terms || offer.terms,
      status: 'accepted',
      locked: true,
    }
    const result = await writeOrder(orderId, (item, db) => {
      db.commercialAgreements = { ...(db.commercialAgreements || {}), [agreement.id]: agreement }
      db.paymentRecords = { ...(db.paymentRecords || {}), [orderId]: payment }
      db.supplyContracts = db.supplyContracts || {}
      const list = db.supplyContracts[item.businessKey] || []
      db.supplyContracts[item.businessKey] = [
        {
          id: agreement.id,
          commercialOrderId: order.id,
          status: 'accepted-demo',
          createdAt: Date.now(),
          title: order.reference,
          version: agreement.version,
          totalCents: agreement.totalCents,
        },
        ...list.filter((contract) => contract.id !== agreement.id),
      ]
      return appendActivity(
        {
          ...item,
          agreement,
          payment,
          paymentStatus,
          confirmedByAdmin: true,
          commercialStatus: COMMERCIAL_STATUS.CONFIRMED,
        },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'agreement_confirmed',
          detail: agreement.id,
          status: COMMERCIAL_STATUS.CONFIRMED,
        },
      )
    })
    if (!result.ok) return result
    await this.adminIssueInvoice(orderId)
    const allocated = await this.adminAllocateInventory(orderId)
    const fresh = await this.getById(orderId)
    pushBusinessNotification(order, 'order-confirmed', orderId, 'Agreement approved; order preparation started')
    if (!allocated.ok) return { ok: false, reason: allocated.reason || 'inventory', order: fresh, agreement }
    return { ok: true, order: fresh, agreement }
  },

  async adminAllocateInventory(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if (![COMMERCIAL_STATUS.CONFIRMED, COMMERCIAL_STATUS.IN_PRODUCTION].includes(order.status)) {
      return { ok: false, reason: 'invalid-status' }
    }
    if (!order.agreement?.locked && order.agreement?.status !== 'accepted' && !order.confirmedByAdmin) {
      return { ok: false, reason: 'agreement-required' }
    }
    if (order.inventoryAllocation?.allocatedAt) return { ok: true, duplicate: true, order }
    const snapshot = await inventorySnapshot(order.items)
    const shortages = snapshot.lines.filter((line) => line.shortage > 0)
    if (shortages.length) {
      const shortageWrite = await writeOrder(orderId, (item) =>
        appendActivity(
          {
            ...item,
            inventoryAllocation: { status: 'awaiting-production', allocatedAt: null, lines: [], shortages, snapshot },
            productionStatus: 'needs_production',
          },
          {
            actor: gate.actor,
            role: 'admin',
            action: 'inventory_shortage_found',
            detail: `${snapshot.shortageUnits} units need production or preparation. No stock reserved.`,
            status: COMMERCIAL_STATUS.IN_PRODUCTION,
          },
        ),
      )
      return shortageWrite.ok
        ? { ok: true, needsProduction: true, shortages, order: await this.getById(orderId) }
        : { ok: false, reason: 'not-found' }
    }
    const lines = snapshot.lines.map((line) => ({
        productId: line.productId,
        sizeId: line.sizeId,
        qty: line.requested,
      }))
    const reserved = await InventoryService.reserve(lines, {
      location: COMMERCIAL_STOCK_LOCATION,
      refId: `b2b-${orderId}`,
    })
    if (!reserved.ok) {
      // Race / stale read: treat insufficient PS stock like a production gap, not a hard failure.
      const shortageWrite = await writeOrder(orderId, (item) =>
        appendActivity(
          {
            ...item,
            inventoryAllocation: {
              status: 'awaiting-production',
              allocatedAt: null,
              lines: [],
              shortages: lines.map((line) => ({ ...line, shortage: line.qty, available: 0 })),
              snapshot,
              reserveError: reserved.issues?.[0]?.message || 'insufficient stock',
            },
            productionStatus: 'needs_production',
          },
          {
            actor: gate.actor,
            role: 'admin',
            action: 'inventory_shortage_found',
            detail: reserved.issues?.[0]?.message || 'Reserve failed; production required.',
            status: COMMERCIAL_STATUS.IN_PRODUCTION,
          },
        ),
      )
      return shortageWrite.ok
        ? { ok: true, needsProduction: true, order: await this.getById(orderId) }
        : { ok: false, reason: 'inventory', issues: reserved.issues }
    }
    return await writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          inventoryAllocation: { status: 'reserved', allocatedAt: Date.now(), lines, shortages: [], snapshot },
          productionStatus: 'allocated',
        },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'inventory_allocated',
          detail: `${lines.length} lines @ ${COMMERCIAL_STOCK_LOCATION}`,
          status: COMMERCIAL_STATUS.IN_PRODUCTION,
        },
      ),
    )
  },

  async adminUpdateProduction(orderId, patch = {}) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if (order.status !== COMMERCIAL_STATUS.IN_PRODUCTION || !order.inventoryAllocation?.allocatedAt) {
      return { ok: false, reason: 'invalid-status' }
    }
    if (patch.status !== 'packaging') return { ok: false, reason: 'production-step' }
    const nextStatus = COMMERCIAL_STATUS.PACKAGING
    return await writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          production: { ...(item.production || {}), ...patch, updatedAt: Date.now() },
          productionStatus: patch.status || item.productionStatus,
        },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'production_updated',
          detail: patch.note || patch.status || '',
          status: nextStatus,
        },
      ),
    )
  },

  async adminMarkReady(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order || order.status !== COMMERCIAL_STATUS.PACKAGING) {
      return { ok: false, reason: 'invalid-status' }
    }
    const allocated = new Map((order.inventoryAllocation?.lines || []).map((line) => [`${line.productId}:${line.sizeId}`, Number(line.qty) || 0]))
    const fullyAllocated = order.items.every((line) => allocated.get(`${line.productId}:${line.sizeId}`) === Number(line.units))
    if (!order.inventoryAllocation?.allocatedAt || !fullyAllocated) return { ok: false, reason: 'inventory-incomplete' }
    const result = await writeOrder(orderId, (item) =>
      appendActivity(
        { ...item, productionStatus: 'ready', readyAt: Date.now() },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'ready_for_pickup',
          detail: 'Shipment prepared',
          status: COMMERCIAL_STATUS.READY_FOR_PICKUP,
        },
      ),
    )
    if (result.ok) {
      pushBusinessNotification(order, 'production-completed', orderId, 'Order is ready for carrier pickup')
    }
    return result
  },

  async adminCompleteProduction(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order || order.status !== COMMERCIAL_STATUS.IN_PRODUCTION) return { ok: false, reason: 'invalid-status' }
    const shortages = order.inventoryAllocation?.shortages || []
    if (!shortages.length) return this.adminAllocateInventory(orderId)
    if (order.production?.completedAt) return this.adminAllocateInventory(orderId)
    await InventoryService.addStock(
      shortages.map((line) => ({
        productId: line.productId,
        sizeId: line.sizeId,
        qty: line.shortage || line.qty || 0,
      })),
      { location: COMMERCIAL_STOCK_LOCATION },
    )
    await writeOrder(orderId, (item) => appendActivity(
      {
        ...item,
        production: { ...(item.production || {}), completedAt: Date.now(), completedLines: shortages },
        productionStatus: 'production_completed',
        inventoryAllocation: { ...item.inventoryAllocation, status: 'ready_to_reserve' },
      },
      {
        actor: gate.actor,
        role: 'admin',
        action: 'production_completed',
        detail: 'Demo production added the missing units to stock.',
        status: COMMERCIAL_STATUS.IN_PRODUCTION,
      },
    ))
    return this.adminAllocateInventory(orderId)
  },

  async customerCancelOrder(orderId, reason = '') {
    return this.cancelOrder(orderId, reason, 'business')
  },

  async adminCancelOrder(orderId, reason = '') {
    return this.cancelOrder(orderId, reason, 'admin')
  },

  async cancelOrder(orderId, reason = '', requestedRole = 'admin') {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    let actor
    let role
    if (requestedRole === 'admin') {
      const gate = requireAdmin()
      if (!gate.ok) return gate
      actor = AdminAuth.getAdmin()?.email || 'admin'
      role = 'admin'
    } else {
      const gate = requireBusinessOwner(order)
      if (!gate.ok) return gate
      actor = getSession()?.email || 'business'
      role = 'business'
    }
    const blocked = new Set([
      COMMERCIAL_STATUS.COLLECTED,
      COMMERCIAL_STATUS.EXPORT_PREPARATION,
      COMMERCIAL_STATUS.IN_TRANSIT,
      COMMERCIAL_STATUS.CUSTOMS,
      COMMERCIAL_STATUS.ARRIVED_DE,
      COMMERCIAL_STATUS.OUT_FOR_DELIVERY,
      COMMERCIAL_STATUS.DELIVERED,
      COMMERCIAL_STATUS.COMPLETED,
      COMMERCIAL_STATUS.REJECTED,
      COMMERCIAL_STATUS.CANCELLED,
    ])
    if (blocked.has(order.status)) return { ok: false, reason: 'invalid-status' }
    if (order.inventoryAllocation?.allocatedAt && !order.inventoryAllocation.releasedAt) {
      await InventoryService.release(order.inventoryAllocation.lines || [])
    }
    const result = await writeOrder(orderId, (item, db) => {
      if (item.agreement?.id) {
        db.commercialAgreements = {
          ...(db.commercialAgreements || {}),
          [item.agreement.id]: { ...item.agreement, status: 'cancelled', cancelledAt: Date.now() },
        }
        db.supplyContracts = {
          ...(db.supplyContracts || {}),
          [item.businessKey]: (db.supplyContracts?.[item.businessKey] || []).map((contract) =>
            contract.id === item.agreement.id
              ? { ...contract, status: 'cancelled-demo', cancelledAt: Date.now() }
              : contract,
          ),
        }
      }
      if (item.invoiceId) {
        db.businessInvoices = {
          ...(db.businessInvoices || {}),
          [item.businessKey]: (db.businessInvoices?.[item.businessKey] || []).map((invoice) =>
            invoice.id === item.invoiceId ? { ...invoice, status: 'cancelled-demo', cancelledAt: Date.now() } : invoice,
          ),
        }
      }
      if (item.shipment?.id) {
        const shipment = { ...item.shipment, status: COMMERCIAL_STATUS.CANCELLED, cancelledAt: Date.now() }
        db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
        item.shipment = shipment
      }
      return appendActivity({
        ...item,
        cancellation: { at: Date.now(), actor, reason: String(reason || '').trim() },
        inventoryAllocation: item.inventoryAllocation
          ? { ...item.inventoryAllocation, releasedAt: Date.now(), status: 'released' }
          : item.inventoryAllocation,
      },
      {
        actor,
        role,
        action: 'order_cancelled',
        detail: String(reason || '').trim(),
        status: COMMERCIAL_STATUS.CANCELLED,
      },
      )
    })
    if (result.ok) {
      if (role === 'admin') pushBusinessNotification(order, 'order-cancelled', orderId, 'The commercial request was cancelled')
      else pushAdminNoteForOrder(order, 'order-cancelled', orderId + ':cancelled', 'Business cancelled the request')
    }
    return result
  },

  async adminAssignShipment(orderId, payload = {}) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if (order.status !== COMMERCIAL_STATUS.READY_FOR_PICKUP) return { ok: false, reason: 'invalid-status' }
    if (!order.inventoryAllocation?.allocatedAt) return { ok: false, reason: 'inventory-not-allocated' }
    if (order.shipment?.assignedAt) return { ok: true, duplicate: true, order }
    const estimate = order.shipmentEstimate || shipmentEstimate(order.items)
    const address = reviewAddress(order)
    const shipment = {
      id: 'shp-' + order.id,
      orderId: order.id,
      status: COMMERCIAL_STATUS.READY_FOR_PICKUP,
      origin: COMMERCIAL_RULES.origin,
      destination: [address.street, address.houseNumber, address.postalCode, address.city, 'DE'].filter(Boolean).join(', '),
      cartons: estimate.cartons,
      weightKg: estimate.weightKg,
      items: order.items.map((item) => ({
        productId: item.productId,
        sizeId: item.sizeId,
        units: item.units,
        handlingCartons: item.handlingCartons || item.cartons,
      })),
      pickupDate: payload.pickupDate || '',
      trackingNumber: '',
      assignedAt: Date.now(),
      assignedPartnerId: payload.partnerId || LOGISTICS_SUPPLIER.id,
      supplierId: payload.partnerId || LOGISTICS_SUPPLIER.id,
      carrierContact: { channel: 'portal', status: 'assigned' },
      events: [{ at: Date.now(), action: 'ready_for_pickup', note: 'Shipment handed to supplier logistics portal.' }],
      proofOfDelivery: null,
    }
    const result = await writeOrder(orderId, (item, db) => {
      db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
      return appendActivity(
        { ...item, shipment, shipmentId: shipment.id, shipmentStatus: COMMERCIAL_STATUS.READY_FOR_PICKUP },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'shipment_prepared',
          detail: 'Order sent to supplier. Remaining shipment steps continue in the logistics portal.',
          status: COMMERCIAL_STATUS.READY_FOR_PICKUP,
        },
      )
    })
    if (result.ok) pushBusinessNotification(order, 'shipment-ready', orderId + ':ready', 'Order is ready for carrier pickup')
    return result
  },

  /** Kept for compatibility; shipment progression after assign is owned by the supplier portal. */
  async adminUpdateShipment() {
    return { ok: false, reason: 'supplier-owned' }
  },

  async adminResolveDeliveryIssue(orderId, resolution) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order || order.receipt?.status !== 'issue_reported') return { ok: false, reason: 'delivery-issue-required' }
    const note = String(resolution || '').trim()
    if (!note) return { ok: false, reason: 'resolution-required' }
    const result = await writeOrder(orderId, (item) => appendActivity(
      {
        ...item,
        receipt: { ...item.receipt, status: 'resolved', resolution: note, resolvedAt: Date.now() },
      },
      {
        actor: gate.actor,
        role: 'admin',
        action: 'delivery_issue_resolved',
        detail: note,
        status: COMMERCIAL_STATUS.DELIVERED,
      },
    ))
    if (result.ok) pushBusinessNotification(order, 'delivery-issue-resolved', orderId + ':issue-resolved', 'Delivery issue reviewed by Abu Kharma')
    return result
  },

  async adminIssueInvoice(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order?.agreement || !order.confirmedByAdmin) return { ok: false, reason: 'agreement-required' }
    if (order.invoiceId) {
      const status = order.paymentStatus === PAYMENT_STATUS.SIMULATED_PAID ? 'paid-demo' : 'due-demo'
      const refreshed = await writeOrder(orderId, (item, db) => {
        const list = db.businessInvoices[item.businessKey] || []
        const nextInvoice = {
          ...(item.invoice || item.payment?.invoice || {}),
          id: item.invoiceId,
          totalCents: item.agreement.totalCents,
          totalLabel: centsToEuroLabel(item.agreement.totalCents),
          status,
          paymentTerms: item.agreement.paymentTerms || item.invoice?.paymentTerms,
        }
        db.businessInvoices = {
          ...db.businessInvoices,
          [item.businessKey]: list.map((invoice) =>
            invoice.id === item.invoiceId ? { ...invoice, ...nextInvoice } : invoice,
          ),
        }
        return {
          ...item,
          invoice: nextInvoice,
          payment: { ...(item.payment || {}), invoiceId: item.invoiceId, invoice: nextInvoice, status: item.paymentStatus },
        }
      })
      return { ok: true, duplicate: true, order: refreshed.order || order }
    }
    const invoice = invoiceRecord(order, order.paymentStatus)
    return await writeOrder(orderId, (item, db) => {
      const list = db.businessInvoices[item.businessKey] || []
      db.businessInvoices = { ...db.businessInvoices, [item.businessKey]: [invoice, ...list] }
      const payment = {
        ...(item.payment || {}),
        status: item.paymentStatus || item.payment?.status || PAYMENT_STATUS.UNPAID,
        invoiceId: invoice.id,
        invoice,
      }
      return appendActivity(
        { ...item, invoiceId: invoice.id, invoice, payment },
        { actor: gate.actor, role: 'admin', action: 'invoice_issued', detail: invoice.id },
      )
    })
  },

  async adminAttachContract(orderId, contract) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    return writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          agreement: {
            ...(item.agreement || {}),
            id: contract.id,
            contractStatus: contract.status || 'entwurf',
            terms: contract.terms,
            createdAt: contract.createdAt || Date.now(),
            updatedAt: Date.now(),
            totalCents: contract.totalCents ?? item.totalCents,
            totalLabel: contract.totalLabel,
            confirmedByAdmin: Boolean(item.confirmedByAdmin),
          },
        },
        { actor: gate.actor, role: 'admin', action: 'contract_created', detail: contract.id },
      ),
    )
  },

  async adminSetContractStatus(orderId, status) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    return writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          agreement: {
            ...(item.agreement || {}),
            contractStatus: status,
            status: item.agreement?.status || status,
            updatedAt: Date.now(),
            acceptedAt: status === 'akzeptiert' ? Date.now() : item.agreement?.acceptedAt || null,
            confirmedByAdmin: Boolean(item.confirmedByAdmin),
          },
        },
        { actor: gate.actor, role: 'admin', action: 'contract_status', detail: status },
      ),
    )
  },

  async adminMarkInvoicePaid(orderId, invoice) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    return writeOrder(orderId, (item, db) => {
      const nextInvoice = { ...(item.invoice || item.payment?.invoice || {}), ...invoice, status: 'bezahlt', paidAt: Date.now() }
      const list = db.businessInvoices[item.businessKey] || []
      db.businessInvoices = {
        ...db.businessInvoices,
        [item.businessKey]: list.map((inv) => (inv.id === nextInvoice.id ? nextInvoice : inv)),
      }
      return appendActivity(
        {
          ...item,
          invoice: nextInvoice,
          invoiceId: nextInvoice.id,
          paymentStatus: PAYMENT_STATUS.SIMULATED_PAID,
          payment: {
            ...(item.payment || {}),
            status: PAYMENT_STATUS.SIMULATED_PAID,
            invoiceId: nextInvoice.id,
            invoice: nextInvoice,
          },
        },
        { actor: gate.actor, role: 'admin', action: 'invoice_paid', detail: nextInvoice.id },
      )
    })
  },

  async adminConfirmOrder(orderId) {
    return this.adminConfirmAgreement(orderId)
  },

  async adminAdvanceSupply(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    return { ok: false, reason: 'use-lifecycle-actions', order }
  },

  async adminSetStatus() {
    return { ok: false, reason: 'transition-locked' }
  },
}

export default CommercialOrderService
