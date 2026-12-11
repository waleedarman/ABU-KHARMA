/**
 * Commercial / wholesale orders — isolated from B2C retail OrderService.
 * Future Admin Dashboard must call the same transition/confirm APIs.
 */

import { getSession } from '../auth/mockAuth'
import { businessKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import {
  COMMERCIAL_FULFILLMENT_FLOW,
  COMMERCIAL_STATUS,
  COMMERCIAL_STATUS_LABELS,
  PACKAGING_OPTIONS,
  PAYMENT_TERMS_DEMO,
  WHOLESALE_PRODUCTS,
  centsToEuroLabel,
  estimateOrderCents,
  packagingCompatible,
} from './wholesaleConfig'

function flattenCommercial() {
  const map = getDb().commercialOrders || {}
  return Object.values(map).flatMap((list) => (Array.isArray(list) ? list : []))
}

function ensureSeededDemoOrders() {
  const db = getDb()
  if (db.meta?.commercialSeeded) return
  const demoKey = 'b2b:demo-partner@abukharma.example'
  const now = Date.now()
  const historyOrder = {
    id: 'co-demo-history-001',
    businessKey: demoKey,
    createdAt: now - 1000 * 60 * 60 * 24 * 45,
    updatedAt: now - 1000 * 60 * 60 * 24 * 3,
    status: COMMERCIAL_STATUS.TRANSPORT,
    statusHistory: COMMERCIAL_FULFILLMENT_FLOW.slice(0, 8).map((status, index) => ({
      status,
      at: now - 1000 * 60 * 60 * 24 * (45 - index * 4),
      actor: index === 0 ? 'business' : 'admin-demo',
      label: COMMERCIAL_STATUS_LABELS[status],
    })),
    companyName: 'Nordlicht Naturprodukte GmbH',
    contactName: 'Demo Partner',
    businessEmail: 'demo-partner@abukharma.example',
    phone: '+49 30 000000',
    vatId: 'DE123456789',
    productId: 'gefiltert-bulk',
    variety: 'filtered',
    liters: 250,
    packagingId: 'container-20l',
    packagingLabel: '20-Liter-Gebinde (Demo-Konzept)',
    unitCents: 1480,
    merchandiseCents: 250 * 1480,
    shippingCents: 18000 + 250 * 45,
    totalCents: 250 * 1480 + 18000 + 250 * 45,
    totalLabel: centsToEuroLabel(250 * 1480 + 18000 + 250 * 45),
    deliveryAddress: {
      street: 'Hafenstraße',
      houseNumber: '12',
      postalCode: '20457',
      city: 'Hamburg',
      country: 'DE',
    },
    preferredDeliveryDate: null,
    notes: 'Seeded demonstration supply order for tracking UI.',
    paymentTermsId: PAYMENT_TERMS_DEMO.id,
    confirmedByAdmin: true,
    estimateOnly: false,
    productionBatchId: 'pb-demo-001',
    shipmentId: 'cs-demo-001',
    invoiceId: 'inv-demo-001',
    idempotencyKey: 'seed-history-001',
  }

  updateDb((next) => {
    next.commercialOrders = {
      ...next.commercialOrders,
      [demoKey]: [historyOrder],
    }
    next.productionBatches = {
      ...next.productionBatches,
      'pb-demo-001': {
        id: 'pb-demo-001',
        commercialOrderId: historyOrder.id,
        status: COMMERCIAL_STATUS.TRANSPORT,
        liters: 250,
        variety: 'filtered',
        updatedAt: now - 1000 * 60 * 60 * 24 * 3,
      },
    }
    next.commercialShipments = {
      ...next.commercialShipments,
      'cs-demo-001': {
        id: 'cs-demo-001',
        commercialOrderId: historyOrder.id,
        status: COMMERCIAL_STATUS.TRANSPORT,
        origin: 'Nablus, Palestine',
        destination: 'Hamburg, DE',
        updatedAt: now - 1000 * 60 * 60 * 24 * 3,
        note: 'Demonstration demonstration shipment — not a live carrier feed.',
      },
    }
    next.businessInvoices = {
      ...next.businessInvoices,
      [demoKey]: [
        {
          id: 'inv-demo-001',
          commercialOrderId: historyOrder.id,
          totalCents: historyOrder.totalCents,
          totalLabel: historyOrder.totalLabel,
          terms: PAYMENT_TERMS_DEMO.id,
          status: 'issued-demo',
          createdAt: now - 1000 * 60 * 60 * 24 * 40,
        },
      ],
    }
    next.meta = { ...next.meta, commercialSeeded: true }
    return next
  })
}

export const CommercialOrderService = {
  STATUS: COMMERCIAL_STATUS,
  STATUS_LABELS: COMMERCIAL_STATUS_LABELS,
  FLOW: COMMERCIAL_FULFILLMENT_FLOW,
  subscribe: subscribeDb,

  getProducts() {
    return WHOLESALE_PRODUCTS
  },

  getProduct(slugOrId) {
    return (
      WHOLESALE_PRODUCTS.find((item) => item.slug === slugOrId || item.id === slugOrId) || null
    )
  },

  getPackagingOptions() {
    return PACKAGING_OPTIONS
  },

  quote({ liters, packagingId }) {
    const qtyCheck =
      Number(liters) >= 20 && Number(liters) <= 5000
        ? { ok: true }
        : { ok: false, reason: 'quantity-range' }
    const pack = packagingCompatible(packagingId, liters)
    const estimate = estimateOrderCents(liters)
    return {
      ok: qtyCheck.ok && pack.ok,
      quantityOk: qtyCheck.ok,
      packagingOk: pack.ok,
      packagingReason: pack.reason || null,
      packagingUnits: pack.units,
      estimate,
      merchandiseLabel: centsToEuroLabel(estimate.merchandiseCents),
      shippingLabel: centsToEuroLabel(estimate.shippingCents),
      totalLabel: centsToEuroLabel(estimate.totalCents),
      unitLabel: centsToEuroLabel(estimate.unitCents),
      estimateOnly: true,
    }
  },

  async listForBusiness(businessKey = businessKeyFromSession(getSession())) {
    ensureSeededDemoOrders()
    if (!businessKey) return []
    const list = getDb().commercialOrders?.[businessKey] || []
    return [...list].sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAllPending() {
    ensureSeededDemoOrders()
    return flattenCommercial()
      .filter((order) => order.status === COMMERCIAL_STATUS.RECEIVED || order.status === COMMERCIAL_STATUS.REVIEW)
      .sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAll() {
    ensureSeededDemoOrders()
    return flattenCommercial().sort((a, b) => b.createdAt - a.createdAt)
  },

  async getById(orderId) {
    ensureSeededDemoOrders()
    return flattenCommercial().find((order) => order.id === orderId) || null
  },

  /**
   * Business customer submission. Does NOT confirm pricing/production.
   * Does NOT touch B2C retail inventory or loyalty.
   */
  async create(payload, { idempotencyKey } = {}) {
    const session = getSession()
    const businessKey = businessKeyFromSession(session)
    if (!businessKey) return { ok: false, reason: 'auth' }

    if (idempotencyKey) {
      const existing = (getDb().commercialOrders?.[businessKey] || []).find(
        (order) => order.idempotencyKey === idempotencyKey,
      )
      if (existing) return { ok: true, duplicate: true, order: existing }
    }

    const product = this.getProduct(payload.productId || payload.slug)
    if (!product) return { ok: false, reason: 'product' }

    const quote = this.quote({ liters: payload.liters, packagingId: payload.packagingId })
    if (!quote.ok) return { ok: false, reason: 'configuration', quote }

    const packaging = PACKAGING_OPTIONS.find((item) => item.id === payload.packagingId)
    const now = Date.now()
    const order = {
      id: `co-${now}-${Math.random().toString(36).slice(2, 7)}`,
      businessKey,
      createdAt: now,
      updatedAt: now,
      status: COMMERCIAL_STATUS.RECEIVED,
      statusHistory: [
        {
          status: COMMERCIAL_STATUS.RECEIVED,
          at: now,
          actor: 'business',
          label: COMMERCIAL_STATUS_LABELS[COMMERCIAL_STATUS.RECEIVED],
        },
      ],
      companyName: payload.companyName,
      contactName: payload.contactName,
      businessEmail: payload.businessEmail,
      phone: payload.phone || '',
      vatId: payload.vatId || '',
      productId: product.id,
      variety: product.variety,
      retailProductId: product.retailProductId,
      liters: quote.estimate.liters,
      packagingId: packaging.id,
      packagingLabelKey: packaging.labelKey,
      packagingUnits: quote.packagingUnits,
      unitCents: quote.estimate.unitCents,
      merchandiseCents: quote.estimate.merchandiseCents,
      shippingCents: quote.estimate.shippingCents,
      totalCents: quote.estimate.totalCents,
      totalLabel: quote.totalLabel,
      deliveryAddress: {
        ...payload.deliveryAddress,
        country: 'DE',
      },
      preferredDeliveryDate: payload.preferredDeliveryDate || null,
      notes: payload.notes || '',
      paymentTermsId: PAYMENT_TERMS_DEMO.id,
      confirmedByAdmin: false,
      estimateOnly: true,
      productionBatchId: null,
      shipmentId: null,
      invoiceId: null,
      idempotencyKey: idempotencyKey || null,
      snapshotNote: 'Estimated commercial value — subject to administrative confirmation.',
    }

    updateDb((db) => {
      const list = Array.isArray(db.commercialOrders[businessKey])
        ? db.commercialOrders[businessKey]
        : []
      db.commercialOrders = {
        ...db.commercialOrders,
        [businessKey]: [order, ...list].slice(0, 80),
      }
      return db
    })

    return { ok: true, order }
  },

  /**
   * ADMIN-BOUND OPERATIONS (not exposed in customer UI).
   * Future Admin Dashboard / trusted backend will call these.
   */
  async adminConfirmOrder(orderId, { finalUnitCents, agreedDeliveryDate, actor = 'admin' } = {}) {
    return adminTransition(orderId, COMMERCIAL_STATUS.CONFIRMED, {
      actor,
      patch: {
        confirmedByAdmin: true,
        estimateOnly: false,
        unitCents: finalUnitCents,
        agreedDeliveryDate: agreedDeliveryDate || null,
      },
    })
  },

  async adminRejectOrder(orderId, { reason = '', actor = 'admin' } = {}) {
    return adminTransition(orderId, COMMERCIAL_STATUS.REJECTED, {
      actor,
      patch: { rejectionReason: reason, confirmedByAdmin: false },
    })
  },

  async adminAdvanceSupply(orderId, { actor = 'admin' } = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const idx = COMMERCIAL_FULFILLMENT_FLOW.indexOf(order.status)
    if (idx < 0 || idx >= COMMERCIAL_FULFILLMENT_FLOW.length - 1) {
      return { ok: false, reason: 'cannot-advance', order }
    }
    return adminTransition(orderId, COMMERCIAL_FULFILLMENT_FLOW[idx + 1], { actor })
  },

  async adminSetStatus(orderId, status, { actor = 'admin', patch = {} } = {}) {
    return adminTransition(orderId, status, { actor, patch })
  },
}

async function adminTransition(orderId, nextStatus, { actor = 'admin', patch = {} } = {}) {
  const order = await CommercialOrderService.getById(orderId)
  if (!order) return { ok: false, reason: 'not-found' }
  const now = Date.now()
  let updated = null
  updateDb((db) => {
    const list = db.commercialOrders[order.businessKey] || []
    db.commercialOrders[order.businessKey] = list.map((item) => {
      if (item.id !== orderId) return item
      updated = {
        ...item,
        ...patch,
        status: nextStatus,
        updatedAt: now,
        statusHistory: [
          ...(item.statusHistory || []),
          {
            status: nextStatus,
            at: now,
            actor,
            label: COMMERCIAL_STATUS_LABELS[nextStatus] || nextStatus,
          },
        ],
      }
      return updated
    })
    return db
  })
  return updated ? { ok: true, order: updated } : { ok: false, reason: 'not-found' }
}

export default CommercialOrderService
