/**
 * Shared B2B commercial lifecycle.
 * One commercial order record is the source of truth for the business portal,
 * the ABU KHARMA admin dashboard, and the existing logistics portal.
 * Frontend role checks are prototype gates, not production authorization.
 */

import { getSession } from '../auth/mockAuth'
import { getProductById } from '../data/products'
import { AdminAuth } from './AdminAuth'
import { InventoryService } from './InventoryService'
import { LogisticsAuth } from './LogisticsAuth'
import { businessKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { NotificationService } from './NotificationService'
import {
  COMMERCIAL_FULFILLMENT_FLOW,
  COMMERCIAL_RULES,
  COMMERCIAL_STATUS,
  commercialStageIndex,
  demoUnitCostCents,
  estimateShippingCents,
  quantityDiscountPercent,
  ORDERING_METHOD,
  COMMERCIAL_STATUS_LABELS,
  LEGACY_STATUS_MAP,
  LOGISTICS_SUPPLIER,
  LOGISTICS_SUPPLIERS,
  PAYMENT_STATUS,
  PACKAGING_OPTIONS,
  PAYMENT_TERMS_DEMO,
  WHOLESALE_PRODUCTS,
  cartonCount,
  packingBreakdown,
  centsToEuroLabel,
  estimateLineCents,
  estimateOrderCents,
  packagingCompatible,
  productRule,
  shipmentEstimate,
} from './wholesaleConfig'

const TERMINAL = new Set([COMMERCIAL_STATUS.COMPLETED, COMMERCIAL_STATUS.REJECTED, COMMERCIAL_STATUS.CANCELLED])

function flattenCommercial() {
  const map = getDb().commercialOrders || {}
  return Object.values(map).flatMap((list) => (Array.isArray(list) ? list : []))
}

function normalizeStatus(status) {
  return LEGACY_STATUS_MAP[status] || status
}

function normalizeOrder(order) {
  if (!order) return null
  const status = normalizeStatus(order.status)
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : order.productId
      ? [
          {
            productId: order.retailProductId || order.productId,
            sizeId: order.sizeId || 'legacy',
            units: order.liters || order.units || 0,
            cartons: order.packagingUnits || 0,
            packagingRequirement: order.packagingId || '',
          },
        ]
      : []
  return {
    ...order,
    status,
    reference: order.reference || order.id,
    items,
    offers: Array.isArray(order.offers) ? order.offers : [],
    activity: Array.isArray(order.activity) ? order.activity : order.statusHistory || [],
    paymentStatus: order.paymentStatus || PAYMENT_STATUS.UNPAID,
    productionStatus: order.productionStatus || 'not_started',
    shipmentStatus: order.shipmentStatus || 'not_assigned',
  }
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

function writeOrder(orderId, mutator) {
  const current = flattenCommercial().find((item) => item.id === orderId)
  if (!current) return { ok: false, reason: 'not-found' }
  let updated = null
  updateDb((db) => {
    const key = current.businessKey
    const list = db.commercialOrders[key] || []
    db.commercialOrders[key] = list.map((item) => {
      if (item.id !== orderId) return item
      updated = mutator({ ...item }, db)
      return updated
    })
    return db
  })
  return updated ? { ok: true, order: normalizeOrder(updated) } : { ok: false, reason: 'not-found' }
}

function appendActivity(order, { actor, role, action, detail, status }) {
  const at = Date.now()
  const nextStatus = status || order.status
  return {
    ...order,
    status: nextStatus,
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
  const key = businessKeyFromSession(getSession())
  if (!key || key !== order.businessKey) return { ok: false, reason: 'forbidden' }
  return { ok: true }
}

function requireAdmin() {
  if (!AdminAuth.isLoggedIn()) return { ok: false, reason: 'admin-auth' }
  return { ok: true, actor: AdminAuth.getAdmin()?.email || 'admin' }
}

function requireSupplier(order) {
  const session = LogisticsAuth.getSession()
  if (!session?.supplierId) return { ok: false, reason: 'supplier-auth' }
  const assigned = order?.shipment?.supplierId || order?.logisticsSupplierId || LOGISTICS_SUPPLIER.id
  if (order && assigned !== session.supplierId) return { ok: false, reason: 'forbidden' }
  return { ok: true, actor: session.email, supplierId: session.supplierId }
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
  return offers.find((item) => item.version === order.currentOfferVersion) || offers[offers.length - 1] || null
}

function buildOffer(order, payload = {}) {
  const lines = (payload.lines || order.items || []).map((line) => {
    const source = (order.items || []).find((item) => item.productId === line.productId && item.sizeId === line.sizeId) || line
    const units = Math.floor(Number(source.units) || 0)
    const unitCents = Math.floor(Number(line.unitCents) || 0)
    const quantityDiscountPercent = quantityDiscountPercentFor(units)
    const discountedUnitCents = Math.max(0, Math.round(unitCents * (1 - quantityDiscountPercent / 100)))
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
  const estimatedShippingCents = estimateShippingCents(order.items || [])
  const shippingCents = Math.max(0, Math.floor(Number(payload.shippingCents ?? estimatedShippingCents) || 0))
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
    estimatedShippingCents,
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

function quantityDiscountPercentFor(units) {
  return quantityDiscountPercent(units)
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

async function inventorySnapshot(items) {
  const lines = []
  for (const item of items) {
    const stock = await InventoryService.getStock(item.productId, item.sizeId)
    const available = Math.max(0, Number(stock) || 0)
    const shortage = Math.max(0, item.units - available)
    lines.push({
      productId: item.productId,
      sizeId: item.sizeId,
      requested: item.units,
      available,
      shortage,
      productionNeeded: shortage,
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
  const hasQuantity = hasItems
    ? order.items.every((item) => Number(item.units) > 0)
    : Number(order?.liters) > 0
  if (!hasQuantity) issues.push('quantity')
  if (hasItems && (!Array.isArray(inventory?.lines) || !inventory.lines.length)) issues.push('inventory')
  return { ok: issues.length === 0, issues }
}

function ensureSeededDemoOrders() {
  const db = getDb()
  if (db.meta?.commercialLifecycleSeeded) return
  updateDb((next) => {
    next.meta = { ...next.meta, commercialLifecycleSeeded: true, version: 5 }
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
    return WHOLESALE_PRODUCTS.map((product) => ({
      productId: product.id,
      capacities: { ...(productRule(product.id)?.unitsPerCarton || {}) },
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
    return { ok: true, productId, capacities: next }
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
    ensureSeededDemoOrders()
    if (!businessKey) return []
    return (getDb().commercialOrders?.[businessKey] || [])
      .map(normalizeOrder)
      .sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAllPending() {
    ensureSeededDemoOrders()
    return flattenCommercial()
      .map(normalizeOrder)
      .filter((order) =>
        [COMMERCIAL_STATUS.PENDING_REVIEW, COMMERCIAL_STATUS.AWAITING_CLARIFICATION].includes(order.status),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAll() {
    ensureSeededDemoOrders()
    return flattenCommercial().map(normalizeOrder).sort((a, b) => b.createdAt - a.createdAt)
  },

  async getById(orderId) {
    ensureSeededDemoOrders()
    const found = flattenCommercial().find((order) => order.id === orderId || order.reference === orderId)
    return normalizeOrder(found)
  },

  async inspectInventory(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    return { ok: true, ...(await inventorySnapshot(order.items)) }
  },

  listLogisticsSuppliers() {
    return LOGISTICS_SUPPLIERS.map((supplier) => ({
      id: supplier.id,
      name: supplier.name,
      origin: supplier.origin,
    }))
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
    return writeOrder(orderId, (item) =>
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
    const businessKey = businessKeyFromSession(session)
    if (!businessKey) return { ok: false, reason: 'auth' }

    if (idempotencyKey) {
      const existing = (getDb().commercialOrders?.[businessKey] || []).find(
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
    const merchandiseCents = checked.items.reduce((sum, line) => sum + line.estimate.lineCents, 0)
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
      merchandiseCents,
      shippingCents: 0,
      totalCents: merchandiseCents,
      totalLabel: centsToEuroLabel(merchandiseCents),
      estimateOnly: true,
      confirmedByAdmin: false,
      offers: [],
      currentOfferVersion: 0,
      clarification: null,
      rejectionReason: '',
      logisticsSupplierId: LOGISTICS_SUPPLIER.id,
      shipmentEstimate: shipment,
      inventoryAllocation: null,
      shipment: null,
      agreement: null,
      invoiceId: null,
      receipt: null,
      idempotencyKey: idempotencyKey || null,
      snapshotNote: 'Demonstration estimate only. Commercial values are confirmed in the offer.',
    }

    updateDb((db) => {
      const list = Array.isArray(db.commercialOrders[businessKey]) ? db.commercialOrders[businessKey] : []
      db.commercialOrders = { ...db.commercialOrders, [businessKey]: [order, ...list].slice(0, 80) }
      pushAdminNote(db, {
        type: 'b2b-request',
        refId: order.id,
        title: 'طلب تجاري جديد',
        text: order.reference,
        href: `/admin/b2b-bestellungen?q=${order.id}`,
      })
      return db
    })

    return { ok: true, order: normalizeOrder(order) }
  },

  async customerReplyClarification(orderId, message) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.AWAITING_CLARIFICATION) return { ok: false, reason: 'invalid-status' }
    if (!String(message || '').trim()) return { ok: false, reason: 'message' }
    return writeOrder(orderId, (item) =>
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
  },

  async acceptOffer(orderId) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.OFFER_SENT) return { ok: false, reason: 'invalid-status' }
    const offer = currentOffer(order)
    if (!offer || offer.status !== 'sent') return { ok: false, reason: 'offer' }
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
      status: 'awaiting_approval',
      approvals: { business: null, admin: null },
      versions: [{ version: 1, offerVersion: offer.version, createdAt: Date.now() }],
      simulated: true,
      note: 'Demonstration agreement. Electronic approval is not a certified legal signature.',
    }
    const result = writeOrder(orderId, (item, db) => {
      const offers = (item.offers || []).map((row) =>
        row.version === offer.version ? { ...row, status: 'accepted', acceptedAt: Date.now() } : row,
      )
      db.commercialAgreements = { ...(db.commercialAgreements || {}), [agreement.id]: agreement }
      return appendActivity(
        { ...item, offers, agreement, commercialStatus: COMMERCIAL_STATUS.AWAITING_CONFIRMATION },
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
          title: 'قبل العميل العرض',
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
    const result = writeOrder(orderId, (item) =>
      appendActivity(
        { ...item, rejectionReason: String(reason || '').trim(), commercialStatus: COMMERCIAL_STATUS.CANCELLED },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'offer_rejected',
          detail: String(reason || '').trim(),
          status: COMMERCIAL_STATUS.CANCELLED,
        },
      ),
    )
    if (result.ok) {
      updateDb((db) => {
        pushAdminNote(db, {
          type: 'offer-rejected',
          refId: `${orderId}:rejected`,
          title: 'رفض العميل العرض',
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
    const result = writeOrder(orderId, (item) =>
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
          title: 'طلب تعديل على العرض',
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
    const problem = String(issue || '').trim()
    const result = writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          receipt: {
            confirmedAt: Date.now(),
            issue: problem,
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
          title: problem ? 'مشكلة تسليم' : 'أكد العميل الاستلام',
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
    const result = writeOrder(orderId, (item) =>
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
        title: 'Rückfrage zur Handelsanfrage',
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
    return writeOrder(orderId, (item) =>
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
  },

  async adminRequestLogisticsQuote() {
    return { ok: false, reason: 'use-offer-estimate' }
  },

  async supplierSubmitQuote() {
    return { ok: false, reason: 'use-supplier-confirmation' }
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
    if (built.lines.some((line) => line.units < 1 || line.unitCents < 1)) return { ok: false, reason: 'offer-lines' }
    const deliveryFrom = String(payload.deliveryFrom || payload.deliveryDate || '').trim()
    const deliveryTo = String(payload.deliveryTo || payload.deliveryDate || '').trim()
    if (send && (!payload.paymentTerms || !deliveryFrom || !deliveryTo || !payload.validUntil)) {
      return { ok: false, reason: 'offer-fields' }
    }
    if (deliveryFrom && deliveryTo && deliveryFrom > deliveryTo) return { ok: false, reason: 'delivery-range' }
    if (send && (isPastDate(deliveryFrom) || isPastDate(deliveryTo))) return { ok: false, reason: 'delivery-past' }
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
      estimateFlags: {
        shipping: true,
        prices: true,
      },
      savedAt: Date.now(),
      sentAt: send ? Date.now() : null,
    }
    const result = writeOrder(orderId, (item) => {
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
          ? 'Überarbeitetes Angebot'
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
    if (![COMMERCIAL_STATUS.AWAITING_CONFIRMATION, COMMERCIAL_STATUS.CONFIRMED].includes(order.status)) {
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
    return writeOrder(orderId, (item, db) => {
      db.paymentRecords = { ...(db.paymentRecords || {}), [orderId]: payment }
      return appendActivity(
        { ...item, payment, paymentStatus: payment.status },
        { actor: gate.actor, role: 'admin', action: 'payment_recorded', detail: payment.status },
      )
    })
  },

  async approveAgreement(orderId, role) {
    const order = await this.getById(orderId)
    if (!order?.agreement) return { ok: false, reason: 'agreement-required' }
    if (order.status !== COMMERCIAL_STATUS.AWAITING_CONFIRMATION) return { ok: false, reason: 'invalid-status' }
    const dates = deliveryIssue(order.agreement)
    if (dates) return { ok: false, reason: dates }
    let actor = ''
    if (role === 'business') {
      const gate = requireBusinessOwner(order)
      if (!gate.ok) return gate
      actor = getSession()?.email || 'business'
    } else if (role === 'admin') {
      const gate = requireAdmin()
      if (!gate.ok) return gate
      actor = gate.actor
    } else {
      return { ok: false, reason: 'role' }
    }
    if (order.agreement.approvals?.[role]?.at) return { ok: true, duplicate: true, order }
    const stamp = { at: Date.now(), actor, role }
    return writeOrder(orderId, (item, db) => {
      const agreement = {
        ...item.agreement,
        approvals: { ...(item.agreement.approvals || {}), [role]: stamp },
      }
      const both = agreement.approvals.business?.at && agreement.approvals.admin?.at
      agreement.status = both ? 'approved' : 'awaiting_approval'
      agreement.locked = Boolean(both)
      db.commercialAgreements = { ...(db.commercialAgreements || {}), [agreement.id]: agreement }
      return appendActivity(
        { ...item, agreement },
        { actor, role, action: 'agreement_approved', detail: `${role} ${new Date(stamp.at).toISOString()}` },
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
    if (!order.agreement?.approvals?.business?.at || !order.agreement?.approvals?.admin?.at) {
      return { ok: false, reason: 'approvals-required' }
    }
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
    const result = writeOrder(orderId, (item, db) => {
      db.commercialAgreements = { ...(db.commercialAgreements || {}), [agreement.id]: agreement }
      db.paymentRecords = { ...(db.paymentRecords || {}), [orderId]: payment }
      db.supplyContracts = db.supplyContracts || {}
      const list = db.supplyContracts[item.businessKey] || []
      db.supplyContracts[item.businessKey] = [
        {
          id: agreement.id,
          commercialOrderId: order.id,
          status: 'akzeptiert',
          createdAt: Date.now(),
          title: order.reference,
          version: agreement.version,
        },
        ...list,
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
    NotificationService.notifyBusiness(order.businessKey, {
      type: 'order-confirmed',
      refId: orderId,
      title: 'Auftrag bestätigt',
      text: order.reference,
      href: `/unternehmen/auftraege/${orderId}`,
    })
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
    const lines = snapshot.lines
      .filter((line) => line.available > 0)
      .map((line) => ({
        productId: line.productId,
        sizeId: line.sizeId,
        qty: Math.min(line.available, line.requested),
      }))
      .filter((line) => line.qty > 0)
    if (lines.length) {
      const reserved = await InventoryService.reserve(lines)
      if (!reserved.ok) return { ok: false, reason: 'inventory', issues: reserved.issues }
    }
    return writeOrder(orderId, (item) =>
      appendActivity(
        {
          ...item,
          inventoryAllocation: { allocatedAt: Date.now(), lines, snapshot },
          productionStatus: 'allocated',
        },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'inventory_allocated',
          detail: `${lines.length} lines`,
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
    if (![COMMERCIAL_STATUS.IN_PRODUCTION, COMMERCIAL_STATUS.PACKAGING, COMMERCIAL_STATUS.CONFIRMED].includes(order.status)) {
      return { ok: false, reason: 'invalid-status' }
    }
    const nextStatus = patch.status === 'packaging' ? COMMERCIAL_STATUS.PACKAGING : order.status === COMMERCIAL_STATUS.CONFIRMED ? COMMERCIAL_STATUS.IN_PRODUCTION : order.status
    return writeOrder(orderId, (item) =>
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
    if (!order || ![COMMERCIAL_STATUS.PACKAGING, COMMERCIAL_STATUS.IN_PRODUCTION].includes(order.status)) {
      return { ok: false, reason: 'invalid-status' }
    }
    if (!order.inventoryAllocation?.allocatedAt) return { ok: false, reason: 'inventory-not-allocated' }
    const result = writeOrder(orderId, (item) =>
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
      NotificationService.notifyBusiness(order.businessKey, {
        type: 'production-completed',
        refId: orderId,
        title: 'Produktion abgeschlossen',
        text: order.reference,
        href: `/unternehmen/auftraege/${orderId}`,
      })
    }
    return result
  },

  async adminAssignShipment(orderId, payload = {}) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const readyStatuses = [
      COMMERCIAL_STATUS.CONFIRMED,
      COMMERCIAL_STATUS.IN_PRODUCTION,
      COMMERCIAL_STATUS.PACKAGING,
      COMMERCIAL_STATUS.READY_FOR_PICKUP,
    ]
    if (!readyStatuses.includes(order.status)) return { ok: false, reason: 'invalid-status' }
    if (!order.inventoryAllocation?.allocatedAt) return { ok: false, reason: 'inventory-not-allocated' }
    if (order.shipment?.assignedAt) return { ok: true, duplicate: true, order }
    const supplierId = String(payload.supplierId || order.logisticsSupplierId || LOGISTICS_SUPPLIER.id)
    const supplier = LOGISTICS_SUPPLIERS.find((item) => item.id === supplierId)
    if (!supplier) return { ok: false, reason: 'supplier' }
    if (!String(payload.readyDate || payload.pickupDate || '').trim()) return { ok: false, reason: 'pickup-date' }
    const estimate = order.shipmentEstimate || shipmentEstimate(order.items)
    const address = reviewAddress(order)
    const dimensions = (order.items || []).map((item) => {
      const rule = productRule(item.productId)
      const cm = rule?.cartonCm
      return cm ? `${item.sizeId}:${cm.l}x${cm.w}x${cm.h}cm` : item.sizeId
    }).join(' · ')
    const shipment = {
      id: `shp-${order.id}`,
      orderId: order.id,
      supplierId: supplier.id,
      status: 'assigned',
      origin: COMMERCIAL_RULES.origin,
      destination: `${address.street || ''} ${address.houseNumber || ''}, ${address.postalCode || ''} ${address.city || ''}, DE`.replace(/\s+/g, ' ').trim(),
      cartons: estimate.cartons,
      weightKg: estimate.weightKg,
      dimensions,
      readyDate: payload.readyDate || payload.pickupDate,
      pickupDate: payload.pickupDate || payload.readyDate,
      deliveryFrom: order.agreement?.deliveryFrom || '',
      deliveryTo: order.agreement?.deliveryTo || order.agreement?.deliveryDate || '',
      items: (order.items || []).map((item) => ({
        productId: item.productId,
        sizeId: item.sizeId,
        units: item.units,
        handlingCartons: item.handlingCartons || item.cartons,
      })),
      assignedAt: Date.now(),
      trackingNumber: '',
      events: [{ at: Date.now(), action: 'assign', note: 'Shipment assigned' }],
      proofOfDelivery: null,
      logisticsConfirmed: false,
    }
    const result = writeOrder(orderId, (item, db) => {
      db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
      return appendActivity(
        {
          ...item,
          shipment,
          shipmentId: shipment.id,
          shipmentStatus: 'assigned',
          logisticsSupplierId: supplier.id,
        },
        {
          actor: gate.actor,
          role: 'admin',
          action: 'shipment_assigned',
          detail: shipment.id,
          status: COMMERCIAL_STATUS.AWAITING_SUPPLIER,
        },
      )
    })
    if (result.ok) {
      NotificationService.notifySupplier(supplier.id, {
        type: 'shipment-assigned',
        refId: shipment.id,
        title: 'Sendung zugewiesen',
        text: order.reference,
        href: '/demo-logistik',
      })
    }
    return result
  },

  async supplierConfirmLogistics(orderId, payload = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireSupplier(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.AWAITING_SUPPLIER) return { ok: false, reason: 'invalid-status' }
    const shippingCostCents = Math.floor(Number(payload.shippingCostCents) || 0)
    const deliveryFrom = String(payload.deliveryFrom || payload.deliveryDate || '').trim()
    const deliveryTo = String(payload.deliveryTo || payload.deliveryDate || '').trim()
    if (!payload.pickupAvailable || shippingCostCents <= 0 || !payload.pickupDate || !deliveryFrom || !deliveryTo) {
      return { ok: false, reason: 'quote-fields' }
    }
    const agreedShipping = Number(order.agreement?.shippingCents || 0)
    const agreedFrom = order.agreement?.deliveryFrom || ''
    const agreedTo = order.agreement?.deliveryTo || order.agreement?.deliveryDate || ''
    const costChanged = agreedShipping > 0 && shippingCostCents !== agreedShipping
    const dateChanged = Boolean((agreedFrom && deliveryFrom < agreedFrom) || (agreedTo && deliveryTo > agreedTo))
    const confirmation = {
      pickupAvailable: true,
      pickupDate: payload.pickupDate,
      shippingCostCents,
      deliveryFrom,
      deliveryTo,
      durationDays: Number(payload.durationDays) || COMMERCIAL_RULES.logisticsRates.durationDaysMin,
      confirmedAt: Date.now(),
      supplierId: gate.supplierId,
    }
    const needsApproval = costChanged || dateChanged
    const result = writeOrder(orderId, (item, db) => {
      const shipment = {
        ...item.shipment,
        pickupDate: confirmation.pickupDate,
        logisticsConfirmation: confirmation,
        logisticsConfirmed: !needsApproval,
        status: needsApproval ? 'change_pending' : 'accepted',
      }
      db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
      db.logisticsQuotations = {
        ...(db.logisticsQuotations || {}),
        [`lquote-${order.id}`]: { id: `lquote-${order.id}`, orderId: order.id, ...confirmation, status: 'submitted' },
      }
      return appendActivity(
        {
          ...item,
          shipment,
          logisticsQuote: confirmation,
          pendingLogisticsChange: needsApproval ? confirmation : null,
        },
        {
          actor: gate.actor,
          role: 'supplier',
          action: 'logistics_quote_submitted',
          detail: needsApproval ? 'Logistics change needs customer approval' : 'Logistics confirmed',
          status: needsApproval ? COMMERCIAL_STATUS.AWAITING_LOGISTICS_CHANGE : COMMERCIAL_STATUS.READY_FOR_PICKUP,
        },
      )
    })
    if (result.ok) {
      NotificationService.notifyBusiness(order.businessKey, {
        type: needsApproval ? 'logistics-change' : 'logistics-confirmed',
        refId: orderId,
        title: needsApproval ? 'Änderung der Versandbedingungen' : 'Versand bestätigt',
        text: order.reference,
        href: `/unternehmen/auftraege/${orderId}`,
      })
      updateDb((db) => {
        pushAdminNote(db, {
          type: 'logistics-quote',
          refId: orderId,
          title: needsApproval ? 'تعديل شحن يحتاج موافقة العميل' : 'أكد المورّد الشحن',
          text: order.reference,
          href: `/admin/b2b-bestellungen?q=${orderId}`,
        })
        return db
      })
    }
    return result
  },

  async customerApproveLogisticsChange(orderId, { accept = true } = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireBusinessOwner(order)
    if (!gate.ok) return gate
    if (order.status !== COMMERCIAL_STATUS.AWAITING_LOGISTICS_CHANGE) return { ok: false, reason: 'invalid-status' }
    const pending = order.pendingLogisticsChange
    if (!pending) return { ok: false, reason: 'offer' }
    if (!accept) {
      return writeOrder(orderId, (item) =>
        appendActivity(
          { ...item, pendingLogisticsChange: { ...pending, rejectedAt: Date.now() } },
          {
            actor: getSession()?.email,
            role: 'business',
            action: 'logistics_change_rejected',
            detail: 'Customer rejected logistics change',
            status: COMMERCIAL_STATUS.AWAITING_SUPPLIER,
          },
        ),
      )
    }
    return writeOrder(orderId, (item, db) => {
      const agreement = {
        ...item.agreement,
        shippingCents: pending.shippingCostCents,
        deliveryFrom: pending.deliveryFrom,
        deliveryTo: pending.deliveryTo,
        deliveryDate: pending.deliveryTo,
        totalCents: (item.agreement.totalCents || 0) - (item.agreement.shippingCents || 0) + pending.shippingCostCents,
      }
      const shipment = {
        ...item.shipment,
        logisticsConfirmed: true,
        status: 'accepted',
        deliveryFrom: pending.deliveryFrom,
        deliveryTo: pending.deliveryTo,
      }
      db.commercialAgreements = { ...(db.commercialAgreements || {}), [agreement.id]: agreement }
      db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
      return appendActivity(
        { ...item, agreement, shipment, pendingLogisticsChange: null, shippingCents: pending.shippingCostCents, totalCents: agreement.totalCents },
        {
          actor: getSession()?.email,
          role: 'business',
          action: 'logistics_change_approved',
          detail: 'Customer approved logistics change',
          status: COMMERCIAL_STATUS.READY_FOR_PICKUP,
        },
      )
    })
  },

  async supplierUpdateShipment(orderId, action, payload = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const gate = requireSupplier(order)
    if (!gate.ok) return gate
    if (!order.shipment?.assignedAt) return { ok: false, reason: 'not-assigned' }
    if (!order.shipment.logisticsConfirmed && !['accept', 'tracking'].includes(action)) {
      return { ok: false, reason: 'logistics-not-confirmed' }
    }

    const map = {
      accept: { from: [COMMERCIAL_STATUS.READY_FOR_PICKUP, COMMERCIAL_STATUS.AWAITING_SUPPLIER], status: COMMERCIAL_STATUS.READY_FOR_PICKUP, shipmentStatus: 'accepted' },
      pickup_date: { from: [COMMERCIAL_STATUS.READY_FOR_PICKUP], status: COMMERCIAL_STATUS.READY_FOR_PICKUP, shipmentStatus: 'pickup_scheduled' },
      collect: { from: [COMMERCIAL_STATUS.READY_FOR_PICKUP], status: COMMERCIAL_STATUS.COLLECTED, shipmentStatus: 'collected' },
      export: { from: [COMMERCIAL_STATUS.COLLECTED], status: COMMERCIAL_STATUS.IN_TRANSIT, shipmentStatus: 'in_transit' },
      transit: { from: [COMMERCIAL_STATUS.COLLECTED, COMMERCIAL_STATUS.EXPORT_PREPARATION], status: COMMERCIAL_STATUS.IN_TRANSIT, shipmentStatus: 'in_transit' },
      customs: { from: [COMMERCIAL_STATUS.IN_TRANSIT], status: COMMERCIAL_STATUS.CUSTOMS, shipmentStatus: 'customs' },
      arrived: { from: [COMMERCIAL_STATUS.CUSTOMS, COMMERCIAL_STATUS.IN_TRANSIT], status: COMMERCIAL_STATUS.IN_TRANSIT, shipmentStatus: 'in_transit' },
      out_for_delivery: { from: [COMMERCIAL_STATUS.CUSTOMS, COMMERCIAL_STATUS.IN_TRANSIT, COMMERCIAL_STATUS.ARRIVED_DE], status: COMMERCIAL_STATUS.OUT_FOR_DELIVERY, shipmentStatus: 'out_for_delivery' },
      deliver: { from: [COMMERCIAL_STATUS.OUT_FOR_DELIVERY], status: COMMERCIAL_STATUS.DELIVERED, shipmentStatus: 'delivered' },
      tracking: { from: null, status: order.status, shipmentStatus: order.shipmentStatus },
    }
    const step = map[action]
    if (!step) return { ok: false, reason: 'action' }
    if (step.from && !step.from.includes(order.status)) return { ok: false, reason: 'invalid-status' }
    if (action === 'deliver' && !String(payload.proof || '').trim()) return { ok: false, reason: 'proof-required' }

    const result = writeOrder(orderId, (item, db) => {
      const event = {
        at: Date.now(),
        action,
        note: payload.note || payload.proof || '',
        trackingNumber: payload.trackingNumber || item.shipment.trackingNumber || '',
      }
      const shipment = {
        ...item.shipment,
        status: step.shipmentStatus,
        trackingNumber: payload.trackingNumber || item.shipment.trackingNumber,
        pickupDate: payload.pickupDate || item.shipment.pickupDate || '',
        proofOfDelivery: action === 'deliver' ? { text: payload.proof.trim(), at: Date.now() } : item.shipment.proofOfDelivery,
        events: [...(item.shipment.events || []), event],
      }
      db.commercialShipments = { ...(db.commercialShipments || {}), [shipment.id]: shipment }
      return appendActivity(
        { ...item, shipment, shipmentStatus: step.shipmentStatus },
        {
          actor: gate.actor,
          role: 'supplier',
          action: `shipment_${action}`,
          detail: event.note,
          status: step.status,
        },
      )
    })
    if (result.ok) {
      NotificationService.notifyBusiness(order.businessKey, {
        type: `shipment-${action}`,
        refId: `${orderId}:${action}`,
        title: action === 'deliver' ? 'Lieferung abgeschlossen' : 'Sendungsstatus aktualisiert',
        text: order.reference,
        href: `/unternehmen/auftraege/${orderId}`,
      })
      updateDb((db) => {
        pushAdminNote(db, {
          type: 'shipment-update',
          refId: `${orderId}:${action}`,
          title: 'تحديث شحنة',
          text: `${order.reference} · ${action}`,
          href: `/admin/b2b-bestellungen?q=${orderId}`,
        })
        return db
      })
    }
    return result
  },

  async adminIssueInvoice(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await this.getById(orderId)
    if (!order?.agreement) return { ok: false, reason: 'agreement-required' }
    if (order.invoiceId) {
      const status = order.paymentStatus === PAYMENT_STATUS.SIMULATED_PAID ? 'paid-demo' : 'due-demo'
      const refreshed = writeOrder(orderId, (item, db) => {
        const list = db.businessInvoices[item.businessKey] || []
        db.businessInvoices = {
          ...db.businessInvoices,
          [item.businessKey]: list.map((invoice) => (
            invoice.id === item.invoiceId
              ? { ...invoice, status, paymentTerms: item.agreement?.paymentTerms || invoice.paymentTerms }
              : invoice
          )),
        }
        return item
      })
      return { ok: true, duplicate: true, order: refreshed.order || order }
    }
    const invoice = invoiceRecord(order, order.paymentStatus)
    return writeOrder(orderId, (item, db) => {
      const list = db.businessInvoices[item.businessKey] || []
      db.businessInvoices = { ...db.businessInvoices, [item.businessKey]: [invoice, ...list] }
      return appendActivity(
        { ...item, invoiceId: invoice.id },
        { actor: gate.actor, role: 'admin', action: 'invoice_issued', detail: invoice.id },
      )
    })
  },

  listLogisticsQueue() {
    const session = LogisticsAuth.getSession()
    if (!session?.supplierId) return { requests: [], shipments: [] }
    const db = getDb()
    const orders = flattenCommercial().map(normalizeOrder)
    const requests = orders
      .filter((order) => order.shipment?.supplierId === session.supplierId && order.status === COMMERCIAL_STATUS.AWAITING_SUPPLIER)
      .map((order) => ({
        id: order.shipment.id,
        orderId: order.id,
        reference: order.reference,
        origin: order.shipment.origin,
        destination: order.shipment.destination,
        cartons: order.shipment.cartons,
        weightKg: order.shipment.weightKg,
        dimensions: order.shipment.dimensions,
        items: order.shipment.items || order.items,
        pickupDate: order.shipment.pickupDate,
        readyDate: order.shipment.readyDate,
        deliveryFrom: order.shipment.deliveryFrom,
        deliveryTo: order.shipment.deliveryTo,
        status: 'requested',
      }))
    const shipments = orders.filter(
      (order) => order.shipment?.supplierId === session.supplierId && order.shipment?.assignedAt && order.shipment?.logisticsConfirmed,
    )
    return { requests, shipments, quotations: Object.values(db.logisticsQuotations || {}) }
  },

  /** Compatibility wrappers used by older admin actions. */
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
