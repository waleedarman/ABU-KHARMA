import { getSession } from '../auth/mockAuth'
import {
  FULFILLMENT_FLOW,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  PLATFORM,
} from './platformConfig'
import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { InventoryService } from './InventoryService'
import { LoyaltyService } from './LoyaltyService'

function allOrdersMap() {
  return getDb().orders || {}
}

function flattenOrders() {
  const map = allOrdersMap()
  return Object.values(map).flatMap((list) => (Array.isArray(list) ? list : []))
}

export const OrderService = {
  STATUS: ORDER_STATUS,
  STATUS_LABELS: ORDER_STATUS_LABELS,
  subscribe: subscribeDb,

  async customerHasCompletedPurchase(customerKey) {
    const list = allOrdersMap()[customerKey] || []
    return list.some(
      (order) =>
        order.status !== ORDER_STATUS.CANCELLED &&
        !order.loyaltyReward &&
        Number(order.totalValue || 0) > 0,
    )
  },

  async listForCustomer(customerKey = customerKeyFromSession(getSession())) {
    if (!customerKey) return []
    const list = allOrdersMap()[customerKey] || []
    return [...list].sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAll() {
    return flattenOrders().sort((a, b) => b.createdAt - a.createdAt)
  },

  async getById(orderId) {
    return flattenOrders().find((order) => order.id === orderId) || null
  },

  async findByIdempotencyKey(idempotencyKey, { guestEmail = null } = {}) {
    if (!idempotencyKey) return null
    let customerKey = customerKeyFromSession(getSession())
    if (!customerKey && guestEmail) {
      customerKey = `guest:${String(guestEmail).trim().toLowerCase()}`
    }
    if (!customerKey) return null
    return (allOrdersMap()[customerKey] || []).find((order) => order.idempotencyKey === idempotencyKey) || null
  },

  async create(orderInput, { idempotencyKey, guestEmail = null } = {}) {
    let customerKey = customerKeyFromSession(getSession())
    if (!customerKey && guestEmail) {
      const email = String(guestEmail).trim().toLowerCase()
      if (!email || !email.includes('@')) return { ok: false, reason: 'guest-email' }
      customerKey = `guest:${email}`
    }
    if (!customerKey) return { ok: false, reason: 'auth' }

    if (idempotencyKey) {
      const existing = (allOrdersMap()[customerKey] || []).find(
        (order) => order.idempotencyKey === idempotencyKey,
      )
      if (existing) return { ok: true, duplicate: true, order: existing }
    }

    const reserve = await InventoryService.reserve(
      (orderInput.items || []).map((item) => ({
        productId: item.productId || item.id,
        sizeId: item.sizeId,
        qty: item.qty,
      })),
    )
    if (!reserve.ok) return { ok: false, reason: 'inventory', issues: reserve.issues }

    const now = Date.now()
    const order = {
      id: `order-${now}-${Math.random().toString(36).slice(2, 7)}`,
      idempotencyKey: idempotencyKey || null,
      customerKey,
      createdAt: now,
      updatedAt: now,
      status: ORDER_STATUS.RECEIVED,
      statusHistory: [
        {
          status: ORDER_STATUS.RECEIVED,
          at: now,
          actor: 'customer',
          label: ORDER_STATUS_LABELS[ORDER_STATUS.RECEIVED],
        },
      ],
      paymentStatus: 'demo-bezahlt',
      ...orderInput,
      loyaltyStampIssued: false,
    }

    updateDb((db) => {
      const list = Array.isArray(db.orders[customerKey]) ? db.orders[customerKey] : []
      db.orders = { ...db.orders, [customerKey]: [order, ...list].slice(0, 80) }
      return db
    })

    return { ok: true, order }
  },

  async transitionStatus(orderId, nextStatus, { actor = 'logistics' } = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }

    const allowedTerminal = [ORDER_STATUS.CANCELLED, ORDER_STATUS.RETURNED]
    if (order.status === ORDER_STATUS.DELIVERED && nextStatus !== ORDER_STATUS.RETURNED) {
      return { ok: false, reason: 'already-delivered', order }
    }
    if (allowedTerminal.includes(order.status) && nextStatus !== order.status) {
      return { ok: false, reason: 'terminal', order }
    }

    const now = Date.now()
    let updated = null
    updateDb((db) => {
      const list = db.orders[order.customerKey] || []
      db.orders[order.customerKey] = list.map((item) => {
        if (item.id !== orderId) return item
        updated = {
          ...item,
          status: nextStatus,
          updatedAt: now,
          statusHistory: [
            ...(item.statusHistory || []),
            {
              status: nextStatus,
              at: now,
              actor,
              label: ORDER_STATUS_LABELS[nextStatus] || nextStatus,
            },
          ],
        }
        return updated
      })
      return db
    })

    if (!updated) return { ok: false, reason: 'not-found' }

    if (nextStatus === ORDER_STATUS.CANCELLED || nextStatus === ORDER_STATUS.RETURNED) {
      await InventoryService.release(
        (updated.items || []).map((item) => ({
          productId: item.productId || item.id,
          sizeId: item.sizeId,
          qty: item.qty,
        })),
      )
    }

    if (nextStatus === ORDER_STATUS.DELIVERED) {
      const stamp = await LoyaltyService.creditEligibleDelivery(updated)
      if (stamp.ok) {
        updateDb((db) => {
          const list = db.orders[updated.customerKey] || []
          db.orders[updated.customerKey] = list.map((item) =>
            item.id === orderId ? { ...item, loyaltyStampIssued: true, loyaltyStampAt: Date.now() } : item,
          )
          return db
        })
        updated = await this.getById(orderId)
        try {
          const { NotificationService } = await import('./NotificationService')
          NotificationService.notifyLoyaltyReward(
            updated.customerKey,
            'Treuestempel',
            'Ein Treuestempel wurde Ihrem Konto gutgeschrieben (Demo).',
            `stamp:${orderId}`,
          )
        } catch {
          // optional
        }
      }
    }

    try {
      const { NotificationService } = await import('./NotificationService')
      NotificationService.notifyOrderStatus(updated)
    } catch {
      // optional
    }

    return { ok: true, order: updated }
  },

  async advanceFulfillment(orderId, { actor = 'logistics' } = {}) {
    const order = await this.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const idx = FULFILLMENT_FLOW.indexOf(order.status)
    if (idx < 0 || idx >= FULFILLMENT_FLOW.length - 1) {
      return { ok: false, reason: 'cannot-advance', order }
    }
    return this.transitionStatus(orderId, FULFILLMENT_FLOW[idx + 1], { actor })
  },

  getDeliveryOption(id) {
    return PLATFORM.deliveryOptions.find((item) => item.id === id) || PLATFORM.deliveryOptions[0]
  },

  estimateDeliveryDate(order) {
    const option = this.getDeliveryOption(order.deliveryMethodId)
    const base = order.createdAt || Date.now()
    return base + (option.etaDays || 3) * 24 * 60 * 60 * 1000
  },
}

export default OrderService
