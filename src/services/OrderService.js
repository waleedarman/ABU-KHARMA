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
import { supabase } from '../lib/supabaseClient'
import { mapOrderRow } from '../lib/supabaseMappers'
import { withTimeout } from '../lib/async'

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

async function fetchRemoteOrders({ userId = null, orderId = null, light = false } = {}) {
  return withTimeout(
    (async () => {
      // List views don't need order_items — skip the join for speed.
      const select = light || (!orderId && !userId)
        ? '*'
        : '*, order_items(*)'
      let query = supabase.from('orders').select(select).order('created_at', { ascending: false })
      if (userId) query = query.eq('user_id', userId)
      if (orderId) query = query.eq('id', orderId)
      // Admin list: cap rows so the first paint stays fast
      if (!orderId) query = query.limit(light || !userId ? 100 : 50)
      const { data, error } = await query
      if (error || !data) {
        if (error) console.warn('[OrderService] remote fetch failed', error.message)
        return []
      }
      return data.map((row) => mapOrderRow(row, row.order_items || []))
    })(),
    2000,
    [],
  )
}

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
    const session = getSession()
    if (remoteEnabled() && session?.userId) {
      // Live mode: never fall back to local-only ghost orders
      return fetchRemoteOrders({ userId: session.userId })
    }
    if (!customerKey) return []
    const list = allOrdersMap()[customerKey] || []
    return [...list].sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAll({ light = true } = {}) {
    if (remoteEnabled()) {
      return fetchRemoteOrders({ light })
    }
    return flattenOrders().sort((a, b) => b.createdAt - a.createdAt)
  },

  async getById(orderId) {
    if (remoteEnabled() && orderId) {
      // Detail needs line items
      const remote = await fetchRemoteOrders({ orderId, light: false })
      return remote[0] || null
    }
    return flattenOrders().find((order) => order.id === orderId) || null
  },

  async findByIdempotencyKey(idempotencyKey, { guestEmail = null } = {}) {
    if (!idempotencyKey) return null
    const session = getSession()
    if (remoteEnabled() && session?.userId) {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('user_id', session.userId)
        .contains('rewards', { idempotencyKey })
        .maybeSingle()
      if (!error && data) return mapOrderRow(data, data.order_items || [])
    }
    let customerKey = customerKeyFromSession(session)
    if (!customerKey && guestEmail) {
      customerKey = `guest:${String(guestEmail).trim().toLowerCase()}`
    }
    if (!customerKey) return null
    return (allOrdersMap()[customerKey] || []).find((order) => order.idempotencyKey === idempotencyKey) || null
  },

  async create(orderInput, { idempotencyKey, guestEmail = null } = {}) {
    const session = getSession()
    const remote = remoteEnabled()

    // Live shop: every order must land in Supabase — guests must sign in first.
    if (remote && !session?.userId) {
      return { ok: false, reason: 'auth' }
    }

    let customerKey = customerKeyFromSession(session)
    if (!customerKey && guestEmail && !remote) {
      const email = String(guestEmail).trim().toLowerCase()
      if (!email || !email.includes('@')) return { ok: false, reason: 'guest-email' }
      customerKey = `guest:${email}`
    }
    if (!customerKey && session?.userId) customerKey = `uid:${session.userId}`
    if (!customerKey) return { ok: false, reason: 'auth' }

    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(idempotencyKey, { guestEmail })
      if (existing) return { ok: true, duplicate: true, order: existing }
    }

    const stockLines = (orderInput.items || []).map((item) => ({
      productId: item.productId || item.id,
      sizeId: item.sizeId,
      qty: item.qty,
    }))
    const reserve = await InventoryService.reserve(stockLines)
    if (!reserve.ok) return { ok: false, reason: 'inventory', issues: reserve.issues }
    const reserveRefId = reserve.refId || `reserve-${Date.now()}`

    const now = Date.now()
    const orderId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `ORD-${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`
        : `ORD-${String((now % 900000) + 100000)}`

    const order = {
      id: orderId,
      idempotencyKey: idempotencyKey || null,
      customerKey,
      userId: session?.userId || null,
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
      inventoryReserveRefId: reserveRefId,
      loyaltyStampIssued: false,
    }

    async function rollbackStock() {
      await InventoryService.release(stockLines, { refId: reserveRefId })
    }

    if (remote) {
      const subtotalCents = Math.round(
        Number(order.subtotalValue ?? order.subtotal ?? order.totalValue ?? 0) * 100,
      )
      const shippingCents = Math.round(Number(order.shippingCost || 0) * 100)
      const discountCents = Math.round(
        Number(order.discountValue ?? order.discountAmount ?? 0) * 100,
      )
      const totalCents = Math.round(Number(order.totalValue || 0) * 100)
      const shippingAddress = order.shippingAddress || order.address || {}
      const { error: orderError } = await supabase.from('orders').insert({
        id: order.id,
        user_id: session.userId,
        status: order.status,
        subtotal_cents: subtotalCents,
        shipping_cents: shippingCents,
        discount_cents: discountCents,
        total_cents: totalCents,
        delivery_option:
          order.deliveryMethodId || order.deliveryOptionId || order.deliveryOption || 'standard',
        shipping_address: shippingAddress,
        rewards: {
          welcomeDiscount: order.welcomeDiscount || 0,
          loyaltyDiscount: order.loyaltyDiscount || 0,
          gameDiscount: order.gameDiscount || 0,
          idempotencyKey: order.idempotencyKey || null,
          loyaltyReward: Boolean(order.loyaltyReward),
          isFreeBottle: Boolean(order.isFreeBottle),
          bottleCount: Number(order.bottleCount || order.qualifyingBottles || 0) || 1,
          inventoryReserveRefId: reserveRefId,
        },
        notes: order.notes || '',
      })

      if (orderError) {
        console.warn('[OrderService] supabase order insert failed', orderError.message)
        await rollbackStock()
        return { ok: false, reason: 'persist', message: orderError.message }
      }

      const items = (order.items || []).map((item) => ({
        order_id: order.id,
        product_id: item.productId || item.id,
        size_id: String(item.sizeId || '250'),
        product_name: item.name || item.productName || '',
        size_label: item.sizeLabel || String(item.sizeId || ''),
        unit_price_cents: Math.round(Number(item.priceValue ?? item.unitPrice ?? 0) * 100),
        qty: Number(item.qty) || 1,
        line_total_cents: Math.round(
          Number(item.lineTotal ?? (item.priceValue ?? item.unitPrice ?? 0) * (Number(item.qty) || 1)) *
            100,
        ),
      }))
      if (items.length) {
        const { error: itemsError } = await supabase.from('order_items').insert(items)
        if (itemsError) {
          console.warn('[OrderService] order_items insert failed', itemsError.message)
          await supabase.from('orders').delete().eq('id', order.id)
          await rollbackStock()
          return { ok: false, reason: 'persist', message: itemsError.message }
        }
      }

      await supabase.from('order_status_history').insert({
        order_id: order.id,
        status: order.status,
        note: 'created',
        created_by: session.userId,
      })
    }

    // Local cache only after remote success (or offline demo mode)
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
    const customerKey = order.customerKey || customerKeyFromSession(getSession()) || (order.userId ? `uid:${order.userId}` : null)
    if (customerKey) {
      updateDb((db) => {
        const list = Array.isArray(db.orders[customerKey]) ? db.orders[customerKey] : []
        const exists = list.some((item) => item.id === orderId)
        const nextList = exists
          ? list.map((item) => {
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
          : [
              {
                ...order,
                status: nextStatus,
                updatedAt: now,
                statusHistory: [
                  ...(order.statusHistory || []),
                  {
                    status: nextStatus,
                    at: now,
                    actor,
                    label: ORDER_STATUS_LABELS[nextStatus] || nextStatus,
                  },
                ],
              },
              ...list,
            ]
        if (!exists) {
          updated = nextList[0]
        }
        db.orders = { ...db.orders, [customerKey]: nextList }
        return db
      })
    }

    if (!updated) {
      updated = {
        ...order,
        status: nextStatus,
        updatedAt: now,
        statusHistory: [
          ...(order.statusHistory || []),
          {
            status: nextStatus,
            at: now,
            actor,
            label: ORDER_STATUS_LABELS[nextStatus] || nextStatus,
          },
        ],
      }
    }

    if (remoteEnabled()) {
      const { error } = await supabase
        .from('orders')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId)
      if (error) console.warn('[OrderService] status sync failed', error.message)
      else {
        await supabase.from('order_status_history').insert({
          order_id: orderId,
          status: nextStatus,
          note: String(actor || 'update'),
          created_by: getSession()?.userId || null,
        })
      }
    }

    if (nextStatus === ORDER_STATUS.CANCELLED || nextStatus === ORDER_STATUS.RETURNED) {
      const releaseRef =
        updated.inventoryReserveRefId ||
        updated.rewards?.inventoryReserveRefId ||
        orderId
      await InventoryService.release(
        (updated.items || []).map((item) => ({
          productId: item.productId || item.id,
          sizeId: item.sizeId,
          qty: item.qty,
        })),
        { refId: releaseRef },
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
