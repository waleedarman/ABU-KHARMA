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
import { ProductService } from './ProductService'
import { supabase } from '../lib/supabaseClient'
import { mapOrderRow } from '../lib/supabaseMappers'
import { withTimeout } from '../lib/async'
import { getSizeById } from '../data/products'

async function repriceOrderItems(items = []) {
  const priced = []
  for (const item of items) {
    const productId = item.productId || item.id
    const product =
      (await ProductService.getByIdAsync(productId)) ||
      ProductService.getTrustedById(productId) ||
      ProductService.getById(productId)
    if (!product) {
      return { ok: false, reason: 'product', productId }
    }
    const sizeId = String(item.sizeId || product.defaultSizeId || '250')
    const size = getSizeById(product, sizeId)
    if (!size) {
      return { ok: false, reason: 'size', productId, sizeId }
    }
    const qty = Math.max(1, Number(item.qty) || 1)
    const isReward = Boolean(item.loyaltyReward || item.isFreeBottle)
    const unitPrice = isReward ? 0 : Number(size.priceValue) || 0
    priced.push({
      ...item,
      productId: product.id,
      id: product.id,
      name: product.name || item.name || item.productName || '',
      sizeId: size.id,
      sizeLabel: size.label || item.sizeLabel || sizeId,
      qty,
      unitPrice,
      priceValue: unitPrice,
      lineTotal: unitPrice * qty,
      loyaltyReward: isReward,
    })
  }
  return { ok: true, items: priced }
}

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

const REMOTE_TIMEOUT = Symbol('order-remote-timeout')

async function fetchRemoteOrders({ userId = null, orderId = null, light = false, ms = 2000 } = {}) {
  const result = await withTimeout(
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
    ms,
    REMOTE_TIMEOUT,
  )
  // Distinguish timeout from a real empty list so callers can keep cache.
  if (result === REMOTE_TIMEOUT) return null
  return result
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
  // Live Supabase: ignore mockDb chatter so account order lists don't clear on timeout races.
  subscribe: remoteEnabled() ? () => () => {} : subscribeDb,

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
    const key = customerKey || (session?.userId ? `uid:${session.userId}` : null)
    if (remoteEnabled() && session?.userId) {
      const remote = await fetchRemoteOrders({ userId: session.userId, ms: 8000 })
      if (remote == null) {
        // Timed out — keep showing local cache instead of wiping the UI.
        const cached = (key && allOrdersMap()[key]) || []
        return [...cached].sort((a, b) => b.createdAt - a.createdAt)
      }
      if (key) {
        updateDb((db) => {
          db.orders = { ...db.orders, [key]: remote }
          return db
        })
      }
      return remote
    }
    if (!key) return []
    const list = allOrdersMap()[key] || []
    return [...list].sort((a, b) => b.createdAt - a.createdAt)
  },

  async listAll({ light = true } = {}) {
    if (remoteEnabled()) {
      const remote = await fetchRemoteOrders({ light })
      return remote == null ? [] : remote
    }
    return flattenOrders().sort((a, b) => b.createdAt - a.createdAt)
  },

  async getById(orderId, { guestEmail = null } = {}) {
    if (remoteEnabled() && orderId) {
      // Detail needs line items
      const remote = await fetchRemoteOrders({ orderId, light: false, ms: 8000 })
      if (remote == null) {
        return flattenOrders().find((order) => order.id === orderId) || null
      }
      if (remote[0]) return remote[0]

      // Guest orders are not readable via RLS; look up by id + email.
      let email = guestEmail
      if (!email) {
        try {
          email = sessionStorage.getItem(`abu-kharma-guest-order:${orderId}`) || null
        } catch {
          email = null
        }
      }
      if (!email) {
        const local = flattenOrders().find((order) => order.id === orderId)
        if (local?.contactEmail || local?.shippingAddress?.email) {
          email = local.contactEmail || local.shippingAddress.email
        }
      }
      if (email) {
        const { data, error } = await supabase.rpc('get_b2c_guest_order', {
          p_order_id: orderId,
          p_guest_email: String(email).trim().toLowerCase(),
        })
        if (!error && data?.ok && data.order) {
          return mapOrderRow(data.order, data.items || [])
        }
      }
      return flattenOrders().find((order) => order.id === orderId) || null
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

    let customerKey = customerKeyFromSession(session)
    if (!customerKey && guestEmail) {
      const email = String(guestEmail).trim().toLowerCase()
      if (!email || !email.includes('@')) return { ok: false, reason: 'guest-email' }
      customerKey = `guest:${email}`
    }
    if (!customerKey && session?.userId) customerKey = `uid:${session.userId}`
    if (!customerKey) return { ok: false, reason: 'auth' }

    // Live guest checkout via dedicated RPC (no user_id → no referral credit).
    if (remote && !session?.userId && guestEmail) {
      const priced = await repriceOrderItems(orderInput.items || [])
      if (!priced.ok) return { ok: false, reason: priced.reason || 'product' }
      const deliveryOptionId =
        orderInput.deliveryMethodId || orderInput.deliveryOptionId || orderInput.deliveryOption || 'standard'
      const delivery = this.getDeliveryOption(deliveryOptionId)
      if (!delivery) return { ok: false, reason: 'delivery' }
      const discountCents = Math.round(Math.max(0, Number(orderInput.discountAmount ?? orderInput.discountValue ?? 0)) * 100)
      const rpcItems = priced.items.map((item) => ({
        product_id: item.productId || item.id,
        size_id: String(item.sizeId || '250'),
        qty: Number(item.qty) || 1,
        loyalty_reward: false,
      }))
      const shippingAddress = {
        ...(orderInput.shippingAddress || orderInput.address || {}),
        email: String(guestEmail).trim().toLowerCase(),
      }
      const { data: rpcData, error: rpcError } = await supabase.rpc('create_b2c_guest_order', {
        p_items: rpcItems,
        p_shipping_address: shippingAddress,
        p_delivery_option: delivery.id,
        p_discount_cents: discountCents,
        p_idempotency_key: idempotencyKey || null,
        p_notes: orderInput.notes || '',
        p_guest_email: String(guestEmail).trim().toLowerCase(),
      })
      if (!rpcError && rpcData?.ok && rpcData.order_id) {
        const guestEmailNorm = String(guestEmail).trim().toLowerCase()
        try {
          sessionStorage.setItem(`abu-kharma-guest-order:${rpcData.order_id}`, guestEmailNorm)
        } catch {
          // ignore
        }
        const createdRemote = (await this.getById(rpcData.order_id, { guestEmail: guestEmailNorm })) || {
          id: rpcData.order_id,
          reference: rpcData.order_id,
          customerKey,
          userId: null,
          isGuest: true,
          status: 'eingegangen',
          createdAt: Date.now(),
          items: priced.items,
          shippingAddress,
          contactEmail: guestEmailNorm,
          deliveryMethodId: delivery.id,
          deliveryMethodName: delivery.name,
          subtotal: priced.items.reduce((s, i) => s + i.lineTotal, 0),
          discountAmount: discountCents / 100,
          shippingCost: Number(delivery.cost) || 0,
          totalValue:
            Math.max(0, priced.items.reduce((s, i) => s + i.lineTotal, 0) - discountCents / 100) +
            (Number(delivery.cost) || 0),
          totalLabel: orderInput.totalLabel,
          paymentStatus: 'demo-bezahlt',
          fulfillment: rpcData.fulfillment || 'preorder',
        }
        updateDb((db) => {
          const list = Array.isArray(db.orders[customerKey]) ? db.orders[customerKey] : []
          db.orders = { ...db.orders, [customerKey]: [createdRemote, ...list].slice(0, 80) }
          return db
        })
        return {
          ok: true,
          duplicate: Boolean(rpcData.duplicate),
          order: createdRemote,
          pricedBy: 'guest-rpc',
        }
      }
      console.warn('[OrderService] create_b2c_guest_order failed', rpcError?.message || rpcData)
      return {
        ok: false,
        reason: 'persist',
        message: rpcError?.message || 'guest checkout rpc failed',
      }
    }

    if (remote && !session?.userId) {
      return { ok: false, reason: 'auth' }
    }

    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(idempotencyKey, { guestEmail })
      if (existing) return { ok: true, duplicate: true, order: existing }
    }

    const priced = await repriceOrderItems(orderInput.items || [])
    if (!priced.ok) return { ok: false, reason: priced.reason || 'product' }

    const deliveryOptionId =
      orderInput.deliveryMethodId || orderInput.deliveryOptionId || orderInput.deliveryOption || 'standard'
    const delivery = this.getDeliveryOption(deliveryOptionId)
    if (!delivery) return { ok: false, reason: 'delivery' }

    const catalogSubtotal = priced.items.reduce((sum, item) => sum + item.lineTotal, 0)
    const discountAmount = Math.max(0, Number(orderInput.discountAmount ?? orderInput.discountValue ?? 0))
    if (discountAmount > catalogSubtotal + 0.009) {
      return { ok: false, reason: 'discount' }
    }
    const shippingCost = orderInput.loyaltyReward || orderInput.isFreeBottle ? 0 : Number(delivery.cost) || 0
    const totalValue = Math.max(0, catalogSubtotal - discountAmount) + shippingCost

    const stockLines = priced.items.map((item) => ({
      productId: item.productId || item.id,
      sizeId: item.sizeId,
      qty: item.qty,
    }))

    // Prefer atomic server-priced checkout RPC when deployed; fall back to multi-step insert.
    if (remote && session?.userId) {
      const discountCents = Math.round(discountAmount * 100)
      const shippingAddress = orderInput.shippingAddress || orderInput.address || {}
      const rpcItems = priced.items.map((item) => ({
        product_id: item.productId || item.id,
        size_id: String(item.sizeId || '250'),
        qty: Number(item.qty) || 1,
        loyalty_reward: Boolean(item.loyaltyReward || item.isFreeBottle),
      }))
      const { data: rpcData, error: rpcError } = await supabase.rpc('create_b2c_demo_order', {
        p_items: rpcItems,
        p_shipping_address: shippingAddress,
        p_delivery_option: delivery.id,
        p_discount_cents: discountCents,
        p_idempotency_key: idempotencyKey || null,
        p_notes: orderInput.notes || '',
        p_rewards: {
          welcomeDiscount: orderInput.welcomeDiscount || 0,
          loyaltyDiscount: orderInput.loyaltyDiscount || 0,
          gameDiscount: orderInput.gameDiscount || 0,
          loyaltyReward: Boolean(orderInput.loyaltyReward),
          isFreeBottle: Boolean(orderInput.isFreeBottle),
          bottleCount: Number(orderInput.bottleCount || orderInput.qualifyingBottles || 0) || 1,
        },
      })

      if (!rpcError && rpcData?.ok && rpcData.order_id) {
        if (rpcData.duplicate) {
          const existing = await this.getById(rpcData.order_id)
          if (existing) return { ok: true, duplicate: true, order: existing }
        }
        const createdRemote = await this.getById(rpcData.order_id)
        if (createdRemote) {
          updateDb((db) => {
            const list = Array.isArray(db.orders[customerKey]) ? db.orders[customerKey] : []
            db.orders = { ...db.orders, [customerKey]: [createdRemote, ...list].slice(0, 80) }
            return db
          })
          return { ok: true, order: createdRemote, pricedBy: 'rpc' }
        }
        return { ok: false, reason: 'persist', message: 'order created but not readable' }
      }
      if (rpcError && /could not find|PGRST202|404|does not exist/i.test(rpcError.message || '')) {
        return {
          ok: false,
          reason: 'checkout-rpc-missing',
          message: 'Server checkout RPC is not deployed. Apply pending SQL 20260328120000 first.',
        }
      }
      console.warn('[OrderService] create_b2c_demo_order failed', rpcError?.message || rpcData)
      return {
        ok: false,
        reason: 'persist',
        message: rpcError?.message || 'checkout rpc failed',
      }
    }

    // Live mode never uses client-priced multi-step inserts (guests must sign in).
    if (remote) {
      return {
        ok: false,
        reason: 'auth',
        message: 'Login required for live checkout. Server RPC prices every order.',
      }
    }

    const reserve = await InventoryService.reserve(stockLines, { location: 'de' })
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
      items: priced.items,
      subtotal: catalogSubtotal,
      subtotalValue: catalogSubtotal,
      discountAmount,
      discountValue: discountAmount,
      shippingCost,
      totalValue,
      totalLabel: orderInput.totalLabel,
      deliveryMethodId: delivery.id,
      deliveryMethodName: delivery.name || orderInput.deliveryMethodName,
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

      const { error: historyError } = await supabase.from('order_status_history').insert({
        order_id: order.id,
        status: order.status,
        note: 'created',
        created_by: session.userId,
      })
      if (historyError) {
        console.warn('[OrderService] order_status_history insert failed', historyError.message)
        await supabase.from('order_items').delete().eq('order_id', order.id)
        await supabase.from('orders').delete().eq('id', order.id)
        await rollbackStock()
        return { ok: false, reason: 'persist', message: historyError.message }
      }
    }

    // Local cache only after remote success (or offline demo mode)
    updateDb((db) => {
      const list = Array.isArray(db.orders[customerKey]) ? db.orders[customerKey] : []
      db.orders = { ...db.orders, [customerKey]: [order, ...list].slice(0, 80) }
      return db
    })

    return { ok: true, order }
  },

  async cancel(orderId, note = '') {
    if (remoteEnabled()) {
      const { data, error } = await supabase.rpc('cancel_b2c_order', {
        p_order_id: orderId,
        p_note: note || null,
      })
      if (error) return { ok: false, reason: error.message }
      return { ok: true, order: mapOrderRow(data, data.order_items || []) }
    }
    return this.transitionStatus(orderId, ORDER_STATUS.CANCELLED, { actor: 'cancel' })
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
    const customerKey = order.customerKey || customerKeyFromSession(getSession()) || (order.userId ? `uid:${order.userId}` : null)

    if (remoteEnabled()) {
      const { error } = await supabase
        .from('orders')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', orderId)
      if (error) {
        console.warn('[OrderService] status sync failed', error.message)
        return { ok: false, reason: 'persist', message: error.message, order }
      }
      const { error: historyError } = await supabase.from('order_status_history').insert({
        order_id: orderId,
        status: nextStatus,
        note: String(actor || 'update'),
        created_by: getSession()?.userId || null,
      })
      if (historyError) {
        console.warn('[OrderService] status history sync failed', historyError.message)
        return { ok: false, reason: 'persist', message: historyError.message, order }
      }
    }

    let updated = {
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

    if (customerKey) {
      updateDb((db) => {
        const list = Array.isArray(db.orders[customerKey]) ? db.orders[customerKey] : []
        const exists = list.some((item) => item.id === orderId)
        db.orders = {
          ...db.orders,
          [customerKey]: exists
            ? list.map((item) => (item.id === orderId ? updated : item))
            : [updated, ...list],
        }
        return db
      })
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
