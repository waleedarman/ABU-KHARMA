/**
 * Central Admin Dashboard service.
 * Aggregates B2C/B2B data from mockDb + mockAuth. Ready for Supabase swap.
 */

import { PRODUCTS, PRODUCT_SIZES, getSizesForProduct } from '../data/products'
import { AdminAuth } from './AdminAuth'
import { CommercialOrderService } from './CommercialOrderService'
import { GameService } from './GameService'
import { InventoryService } from './InventoryService'
import { LoyaltyService } from './LoyaltyService'
import { getDb, subscribeDb, updateDb } from './mockDb'
import { OrderService } from './OrderService'
import { ProductService } from './ProductService'
import { PLATFORM, ORDER_STATUS, ORDER_STATUS_LABELS } from './platformConfig'
import { supabase } from '../lib/supabaseClient'
import { REMOTE_TIMEOUT_MS, withTimeout } from '../lib/async'
import {
  COMMERCIAL_STATUS,
  COMMERCIAL_STATUS_LABELS,
  PRICE_TIERS_CENTS_PER_LITER,
  centsToEuroLabel,
} from './wholesaleConfig'

function actorName() {
  return AdminAuth.getAdmin()?.email || 'admin'
}

/** Demo frontend gate — not real backend security. */
function requireAdmin() {
  if (!AdminAuth.isLoggedIn()) {
    return { ok: false, reason: 'admin-auth' }
  }
  return { ok: true }
}

function logActivity(db, entry) {
  const list = Array.isArray(db.adminActivity) ? db.adminActivity : []
  db.adminActivity = [
    {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: Date.now(),
      actor: actorName(),
      ...entry,
    },
    ...list,
  ].slice(0, 200)
}

async function persistActivityRemote(entry) {
  if (!import.meta.env.VITE_SUPABASE_URL) return
  try {
    await supabase.from('admin_activity').insert({
      actor_id: AdminAuth.getAdmin()?.userId || null,
      action: entry.type || entry.message || 'action',
      entity_type: entry.entityType || entry.type || 'general',
      entity_id: entry.entityId || null,
      detail: { message: entry.message, actor: entry.actor || actorName(), ...entry },
    })
  } catch (err) {
    console.warn('[AdminService] admin_activity insert failed', err?.message || err)
  }
}

function pushNotification(db, entry) {
  const list = Array.isArray(db.adminNotifications) ? db.adminNotifications : []
  db.adminNotifications = [
    {
      id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: Date.now(),
      read: false,
      ...entry,
    },
    ...list,
  ].slice(0, 100)
}

function ensureAdminShape(db) {
  db.adminSettings = db.adminSettings || {
    loyalty: { ...PLATFORM.loyalty },
    game: { ...PLATFORM.game, enabled: true },
    store: {
      name: 'Abu Kharma',
      country: 'DE',
      currency: 'EUR',
      supportEmail: 'business@abukharma.demo',
    },
    lowStockThreshold: 15,
    seasonal: { activeTheme: 'default' },
  }
  if (!db.adminSettings.seasonal) db.adminSettings.seasonal = { activeTheme: 'default' }
  if (!db.adminSettings.loyalty) db.adminSettings.loyalty = { ...PLATFORM.loyalty }
  if (!db.adminSettings.game) db.adminSettings.game = { ...PLATFORM.game, enabled: true }
  db.productCatalog = db.productCatalog || {}
  db.inventoryMovements = db.inventoryMovements || []
  db.supplyContracts = db.supplyContracts || {}
  db.b2cInvoices = db.b2cInvoices || {}
  db.adminActivity = db.adminActivity || []
  db.adminNotifications = db.adminNotifications || []
  db.companyNotes = db.companyNotes || {}
  return db
}

function authUsers() {
  try {
    // Prefer direct localStorage auth store
    const raw = JSON.parse(localStorage.getItem('abu-kharma-auth-mock') || '{}')
    return raw.users || {}
  } catch {
    return {}
  }
}

async function resolveCompanyProfileId(businessKey) {
  const key = String(businessKey || '')
  if (key.startsWith('uid:')) return key.slice(4)
  if (/^[0-9a-f-]{36}$/i.test(key)) return key
  const email = key.replace(/^b2b:/i, '').trim().toLowerCase()
  if (!email) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('email', email)
    .eq('account_type', 'b2b')
    .maybeSingle()
  if (error) {
    console.warn('[AdminService] resolveCompanyProfileId failed', error.message)
    return null
  }
  return data?.id || null
}

function inRange(ts, from, to) {
  if (from && ts < from) return false
  if (to && ts > to) return false
  return true
}

export function getAdminSettings() {
  const db = ensureAdminShape(getDb())
  return db.adminSettings
}

function formatEuroPrice(value) {
  return `${Number(value).toFixed(2).replace('.', ',')} €`
}

export function getCatalogProduct(id) {
  const base = PRODUCTS.find((p) => p.id === id)
  if (!base) return null
  const override = getDb().productCatalog?.[id] || {}
  const sizes = getSizesForProduct(base).map((size) => {
    const sizeOverride = override.sizes?.[size.id] || {}
    const priceValue =
      sizeOverride.priceValue != null ? Number(sizeOverride.priceValue) : Number(size.priceValue)
    return {
      ...size,
      ...sizeOverride,
      priceValue,
      price: sizeOverride.price || (Number.isFinite(priceValue) ? formatEuroPrice(priceValue) : size.price),
    }
  })
  const priceValues = sizes.map((s) => Number(s.priceValue)).filter((n) => Number.isFinite(n))
  const minPrice = priceValues.length ? Math.min(...priceValues) : Number(base.priceValue) || 0
  return {
    ...base,
    ...override,
    sizes,
    priceValue: override.priceValue != null ? Number(override.priceValue) : minPrice,
    priceFrom: override.priceFrom || formatEuroPrice(minPrice),
  }
}

export const AdminService = {
  /**
   * Local/offline admin chatter only (settings cache, mockDb).
   * Never opens Supabase Realtime — storefront visitors must not get order sockets.
   */
  subscribe(callback) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      return () => {}
    }
    let timer = null
    return subscribeDb(() => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        try {
          callback()
        } catch (err) {
          console.warn('[AdminService.subscribe]', err)
        }
      }, 300)
    })
  },

  /**
   * Opt-in admin live updates: fires only when an order row actually changes.
   * Silent soft refresh for admin order pages — not for the public shop.
   */
  subscribeLive(callback, { tables = ['orders', 'commercial_orders'] } = {}) {
    if (!import.meta.env.VITE_SUPABASE_URL) {
      return this.subscribe(callback)
    }

    let timer = null
    const fire = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        try {
          callback()
        } catch (err) {
          console.warn('[AdminService.subscribeLive]', err)
        }
      }, 600)
    }

    const channelName = `admin-orders-live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    let channel = supabase.channel(channelName)
    for (const table of tables) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, fire)
    }
    channel.subscribe()

    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  },

  getSettings: getAdminSettings,

  async updateSettings(patch) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    let next = null
    updateDb((db) => {
      ensureAdminShape(db)
      db.adminSettings = { ...db.adminSettings, ...patch }
      logActivity(db, { type: 'settings', message: 'Admin-Einstellungen aktualisiert' })
      next = db.adminSettings
      return db
    })
    if (import.meta.env.VITE_SUPABASE_URL && next) {
      // Prefer UPDATE — platform_settings has no INSERT policy for upserts.
      const payload = {
        store: next.store || {},
        loyalty: next.loyalty || {},
        game: next.game || {},
        seasonal: next.seasonal || {},
        low_stock_threshold: Number(next.lowStockThreshold) || 15,
        updated_at: new Date().toISOString(),
        updated_by: AdminAuth.getAdmin()?.userId || null,
      }
      let { error } = await supabase.from('platform_settings').update(payload).eq('id', 'default')
      if (error) {
        const retry = await supabase.from('platform_settings').upsert({ id: 'default', ...payload })
        error = retry.error
      }
      if (error) {
        console.warn('[AdminService] settings sync failed', error.message)
        return { ok: false, reason: 'persist', message: error.message, settings: next }
      }
      await supabase.from('admin_activity').insert({
        actor_id: AdminAuth.getAdmin()?.userId || null,
        action: 'settings_updated',
        entity_type: 'platform_settings',
        entity_id: 'default',
        detail: patch,
      })
    }
    if (patch?.seasonal) {
      try {
        window.dispatchEvent(new Event('abu-kharma-seasonal-change'))
      } catch {
        // SSR / non-browser
      }
    }
    return { ok: true, settings: next }
  },

  async loadRemoteSettings() {
    if (!import.meta.env.VITE_SUPABASE_URL) return getAdminSettings()
    const { data, error } = await withTimeout(
      Promise.resolve(supabase.from('platform_settings').select('*').eq('id', 'default').maybeSingle()),
      REMOTE_TIMEOUT_MS,
      { data: null, error: { message: 'settings timeout' } },
    )
    if (error || !data) return getAdminSettings()
    let next = null
    let seasonalChanged = false
    updateDb((db) => {
      ensureAdminShape(db)
      const prevTheme = db.adminSettings?.seasonal?.activeTheme
      db.adminSettings = {
        ...db.adminSettings,
        store: { ...db.adminSettings.store, ...(data.store || {}) },
        loyalty: { ...db.adminSettings.loyalty, ...(data.loyalty || {}) },
        game: { ...db.adminSettings.game, ...(data.game || {}) },
        seasonal: { ...db.adminSettings.seasonal, ...(data.seasonal || {}) },
        lowStockThreshold: data.low_stock_threshold ?? db.adminSettings.lowStockThreshold,
      }
      if (data.store?.b2bCartonCapacities) {
        db.b2bCartonCapacities = {
          ...(db.b2bCartonCapacities || {}),
          ...data.store.b2bCartonCapacities,
        }
      }
      next = db.adminSettings
      seasonalChanged = prevTheme !== next?.seasonal?.activeTheme
      return db
    })
    if (seasonalChanged) {
      try {
        window.dispatchEvent(new Event('abu-kharma-seasonal-change'))
      } catch {
        // ignore
      }
    }
    return next
  },

  async updateLoyaltyConfig(patch) {
    return this.updateSettings({
      loyalty: { ...getAdminSettings().loyalty, ...patch },
    })
  },

  async updateGameConfig(patch) {
    return this.updateSettings({
      game: { ...getAdminSettings().game, ...patch },
    })
  },

  async updateSeasonalTheme(activeTheme) {
    if (!['default', 'christmas'].includes(activeTheme)) {
      return { ok: false, reason: 'invalid-theme' }
    }
    return this.updateSettings({ seasonal: { activeTheme } })
  },

  /* ---------- Overview ---------- */
  async getOverview({ from = null, to = null } = {}) {
    const remote = Boolean(import.meta.env.VITE_SUPABASE_URL)
    const [b2cAll, b2bAll, profilesRes, invRes] = await Promise.all([
      OrderService.listAll(),
      CommercialOrderService.listAll(),
      remote
        ? withTimeout(
            Promise.resolve(supabase.from('profiles').select('id, account_type, email')),
            REMOTE_TIMEOUT_MS,
            { data: [] },
          )
        : Promise.resolve({ data: null }),
      remote
        ? withTimeout(
            Promise.resolve(supabase.from('inventory').select('product_id, size_id, quantity')),
            REMOTE_TIMEOUT_MS,
            { data: [] },
          )
        : Promise.resolve({ data: null }),
    ])

    const b2c = (b2cAll || []).filter((o) => inRange(o.createdAt, from, to))
    const b2b = (b2bAll || []).filter((o) => inRange(o.createdAt, from, to))

    let customers = []
    let companies = []
    if (remote) {
      customers = (profilesRes?.data || []).filter((u) => u.account_type === 'b2c')
      companies = (profilesRes?.data || []).filter((u) => u.account_type === 'b2b')
    } else {
      const users = authUsers()
      customers = Object.values(users).filter((u) => u.accountType === 'b2c')
      companies = Object.values(users).filter((u) => u.accountType === 'b2b')
    }

    const b2cRevenue = b2c
      .filter((o) => o.status !== ORDER_STATUS.CANCELLED)
      .reduce((sum, o) => sum + Number(o.totalValue || 0), 0)
    const b2bRevenue = b2b
      .filter((o) => o.status !== COMMERCIAL_STATUS.CANCELLED && o.status !== COMMERCIAL_STATUS.REJECTED)
      .reduce((sum, o) => sum + Number(o.totalCents || 0) / 100, 0)

    const pendingB2B = b2b.filter(
      (o) => o.status === COMMERCIAL_STATUS.RECEIVED || o.status === COMMERCIAL_STATUS.REVIEW,
    ).length

    let units = 0
    let inv = getDb().inventory || PLATFORM.inventory
    if (remote) {
      inv = {}
      for (const row of invRes?.data || []) {
        const pid = row.product_id
        const size = String(row.size_id)
        inv[pid] = inv[pid] || {}
        inv[pid][size] = Number(row.quantity) || 0
        units += Number(row.quantity) || 0
      }
    } else {
      Object.values(inv || {}).forEach((sizes) => {
        Object.values(sizes || {}).forEach((n) => {
          units += Number(n) || 0
        })
      })
    }

    const sizeCounts = {}
    const variantCounts = {}
    b2c.forEach((order) => {
      ;(order.items || []).forEach((item) => {
        const pid = item.productId || item.id
        const size = String(item.sizeId || '250')
        const qty = Number(item.qty) || 0
        variantCounts[pid] = (variantCounts[pid] || 0) + qty
        sizeCounts[size] = (sizeCounts[size] || 0) + qty
      })
    })
    const bestVariant = Object.entries(variantCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'gefiltert'
    const bestSize = Object.entries(sizeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '250'

    const threshold = getAdminSettings().lowStockThreshold || 15
    const lowStock = []
    for (const product of PRODUCTS) {
      for (const size of PRODUCT_SIZES) {
        const stock = Number(inv?.[product.id]?.[size.id] ?? 0)
        if (stock <= threshold) {
          lowStock.push({ productId: product.id, sizeId: size.id, stock, threshold })
        }
      }
    }

    const endMs = to ? Number(to) : Date.now()
    const startMs = from ? Number(from) : endMs - 13 * 86400000
    const dayBuckets = {}
    const cursor = new Date(startMs)
    cursor.setHours(0, 0, 0, 0)
    const endDay = new Date(endMs)
    endDay.setHours(0, 0, 0, 0)
    while (cursor <= endDay) {
      const day = cursor.toISOString().slice(0, 10)
      dayBuckets[day] = { day, b2c: 0, b2b: 0 }
      cursor.setDate(cursor.getDate() + 1)
    }
    b2c.forEach((order) => {
      if (order.status === ORDER_STATUS.CANCELLED) return
      const day = new Date(order.createdAt).toISOString().slice(0, 10)
      if (!dayBuckets[day]) dayBuckets[day] = { day, b2c: 0, b2b: 0 }
      dayBuckets[day].b2c += Number(order.totalValue || 0)
    })
    b2b.forEach((order) => {
      if (order.status === COMMERCIAL_STATUS.CANCELLED || order.status === COMMERCIAL_STATUS.REJECTED) return
      const day = new Date(order.createdAt).toISOString().slice(0, 10)
      if (!dayBuckets[day]) dayBuckets[day] = { day, b2c: 0, b2b: 0 }
      dayBuckets[day].b2b += Number(order.totalCents || 0) / 100
    })
    const chart = Object.values(dayBuckets).sort((a, b) => a.day.localeCompare(b.day)).slice(-30)

    const unpaidB2B = b2b.filter((o) => o.confirmedByAdmin && o.estimateOnly === false && !o.invoicePaid).length

    return {
      revenueTotal: b2cRevenue + b2bRevenue,
      revenueB2C: b2cRevenue,
      revenueB2B: b2bRevenue,
      ordersTotal: b2c.length + b2b.length,
      ordersB2C: b2c.length,
      ordersB2B: b2b.length,
      pendingB2B,
      customers: customers.length,
      companies: companies.length,
      inventoryUnits: units,
      outstandingPayments: unpaidB2B,
      bestVariant,
      bestSize,
      lowStock,
      chart,
      recentOrders: [...b2c.slice(0, 6).map((o) => ({ ...o, channel: 'b2c' })), ...b2b.slice(0, 6).map((o) => ({ ...o, channel: 'b2b' }))]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 8),
      activity: await this.listActivity(10),
    }
  },

  async listActivity(limit = 20) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data, error } = await withTimeout(
        Promise.resolve(
          supabase
            .from('admin_activity')
            .select('id, action, entity_type, entity_id, detail, created_at')
            .order('created_at', { ascending: false })
            .limit(limit),
        ),
        REMOTE_TIMEOUT_MS,
        { data: null, error: { message: 'activity timeout' } },
      )
      if (!error && Array.isArray(data) && data.length) {
        return data.map((row) => ({
          id: row.id,
          at: Date.parse(row.created_at) || Date.now(),
          type: row.entity_type || row.action,
          message: row.detail?.message || row.action,
          actor: row.detail?.actor || 'admin',
        }))
      }
    }
    return (getDb().adminActivity || []).slice(0, limit)
  },

  /* ---------- Notifications ---------- */
  async listNotifications() {
    ensureAdminShape(getDb())
    const derived = []
    const pending = await CommercialOrderService.listAllPending()
    pending.forEach((o) =>
      derived.push({
        id: `pending-${o.id}`,
        at: o.createdAt,
        read: false,
        type: 'b2b-order',
        title: 'Ausstehende B2B-Bestellung',
        text: o.id,
      }),
    )
    const overview = await this.getOverview()
    overview.lowStock.slice(0, 5).forEach((item) =>
      derived.push({
        id: `low-${item.productId}-${item.sizeId}`,
        at: Date.now(),
        read: false,
        type: 'low-stock',
        title: 'Niedriger Bestand',
        text: `${item.productId} ${item.sizeId} ml · ${item.stock}`,
      }),
    )
    let stored = getDb().adminNotifications || []
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data } = await withTimeout(
        Promise.resolve(
          supabase
            .from('notifications')
            .select('id, title, body, read, created_at, meta')
            .eq('audience', 'admin')
            .order('created_at', { ascending: false })
            .limit(40),
        ),
        REMOTE_TIMEOUT_MS,
        { data: [] },
      )
      if (Array.isArray(data) && data.length) {
        stored = data.map((row) => ({
          id: row.id,
          at: Date.parse(row.created_at) || Date.now(),
          read: Boolean(row.read),
          type: row.meta?.type || 'admin',
          title: row.title || '',
          text: row.body || row.meta?.refId || '',
        }))
      }
    }
    return [...stored, ...derived].sort((a, b) => b.at - a.at).slice(0, 40)
  },

  async markNotificationRead(id) {
    if (import.meta.env.VITE_SUPABASE_URL && /^[0-9a-f-]{36}$/i.test(String(id || ''))) {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id)
      if (error) return { ok: false, reason: 'persist', message: error.message }
    }
    updateDb((db) => {
      ensureAdminShape(db)
      db.adminNotifications = (db.adminNotifications || []).map((n) =>
        n.id === id ? { ...n, read: true } : n,
      )
      return db
    })
    return { ok: true }
  },

  /* ---------- B2C Orders ---------- */
  async listB2COrders({ query = '', status = '', from = null, to = null } = {}) {
    let list = await OrderService.listAll({ light: true })
    if (status) list = list.filter((o) => o.status === status)
    list = list.filter((o) => inRange(o.createdAt, from, to))
    if (query) {
      const q = query.toLowerCase()
      list = list.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          String(o.customerKey || '').toLowerCase().includes(q) ||
          String(o.email || o.customerEmail || '').toLowerCase().includes(q) ||
          String(o.shippingAddress?.email || '').toLowerCase().includes(q),
      )
    }
    return list
  },

  async getB2COrder(id) {
    return OrderService.getById(id)
  },

  async setB2COrderStatus(orderId, status) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const result = await OrderService.transitionStatus(orderId, status, { actor: 'admin' })
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, {
          type: 'b2c-order',
          message: `B2C-Status ${orderId} → ${ORDER_STATUS_LABELS[status] || status}`,
        })
        return db
      })
    }
    return result
  },

  async advanceB2COrder(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const result = await OrderService.advanceFulfillment(orderId, { actor: 'admin' })
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2c-order', message: `B2C fortgeschritten: ${orderId}` })
        return db
      })
    }
    return result
  },

  async cancelB2COrder(orderId, note = '') {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data, error } = await supabase.rpc('cancel_b2c_order', {
        p_order_id: orderId,
        p_note: note || null,
      })
      if (error) return { ok: false, reason: error.message }
      return { ok: true, order: data }
    }
    return this.setB2COrderStatus(orderId, ORDER_STATUS.CANCELLED)
  },

  async assignB2CLogistics(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const { LogisticsService } = await import('./LogisticsService')
    const result = await LogisticsService.adminAssignB2C(orderId)
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2c-order', message: `B2C dem Logistikpartner zugewiesen: ${orderId}` })
        return db
      })
    }
    return result
  },

  async createB2CInvoice(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await OrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const invoice = {
      id: order.invoiceId || `inv-b2c-${Date.now()}`,
      orderId,
      customerKey: order.customerKey,
      totalValue: order.totalValue,
      status: 'bezahlt-demo',
      createdAt: Date.now(),
      lines: order.items || [],
    }
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data: existing, error: readError } = await supabase
        .from('orders')
        .select('rewards')
        .eq('id', orderId)
        .maybeSingle()
      if (readError) return { ok: false, reason: 'persist', message: readError.message }
      const rewards = { ...(existing?.rewards || {}), invoice, invoiceId: invoice.id }
      const { error } = await supabase.from('orders').update({ rewards }).eq('id', orderId)
      if (error) return { ok: false, reason: 'persist', message: error.message }
      await persistActivityRemote({
        type: 'invoice',
        entityType: 'order',
        entityId: orderId,
        message: `B2C-Rechnung ${invoice.id}`,
      })
    }
    updateDb((db) => {
      ensureAdminShape(db)
      db.b2cInvoices[orderId] = invoice
      logActivity(db, { type: 'invoice', message: `B2C-Rechnung ${invoice.id}`, entityId: orderId })
      return db
    })
    return { ok: true, invoice }
  },

  /* ---------- B2B Orders ---------- */
  async listB2BOrders({ query = '', status = '' } = {}) {
    let list = await CommercialOrderService.listAll()
    if (status) list = list.filter((o) => o.status === status)
    if (query) {
      const q = query.toLowerCase()
      list = list.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          String(o.companyName || '').toLowerCase().includes(q) ||
          String(o.businessEmail || '').toLowerCase().includes(q),
      )
    }
    return list
  },

  async getB2BOrder(id) {
    return CommercialOrderService.getById(id)
  },

  async confirmB2BOrder(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const result = await CommercialOrderService.adminConfirmAgreement(orderId)
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2b-order', message: `B2B bestätigt: ${orderId}` })
        pushNotification(db, {
          type: 'b2b-confirmed',
          title: 'B2B-Auftrag bestätigt',
          text: orderId,
        })
        return db
      })
    }
    return result
  },

  async rejectB2BOrder(orderId, reason = '') {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const result = await CommercialOrderService.adminRejectOrder(orderId, {
      reason,
      actor: actorName(),
    })
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2b-order', message: `B2B abgelehnt: ${orderId}` })
        return db
      })
    }
    return result
  },

  async requestB2BModification(orderId, note) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const result = await CommercialOrderService.adminSetStatus(orderId, COMMERCIAL_STATUS.REVIEW, {
      actor: actorName(),
      patch: { modificationRequest: note || '', estimateOnly: true },
    })
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2b-order', message: `Änderung angefordert: ${orderId}` })
        return db
      })
    }
    return result
  },

  async adjustB2BPricing(orderId, unitCents) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await CommercialOrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const liters = Number(order.liters) || 0
    const unit = Math.max(1, Math.floor(Number(unitCents) || 0))
    const merchandiseCents = unit * liters
    const shippingCents = Number(order.shippingCents) || 0
    const totalCents = merchandiseCents + shippingCents
    const result = await CommercialOrderService.adminSetStatus(orderId, order.status, {
      actor: actorName(),
      patch: {
        unitCents: unit,
        merchandiseCents,
        totalCents,
        totalLabel: centsToEuroLabel(totalCents),
        estimateOnly: true,
        priceAdjustedAt: Date.now(),
      },
    })
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2b-order', message: `Preis angepasst: ${orderId}` })
        return db
      })
    }
    return result
  },

  async sendB2BOffer(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await CommercialOrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const result = await CommercialOrderService.adminSetStatus(orderId, COMMERCIAL_STATUS.REVIEW, {
      actor: actorName(),
      patch: {
        offerSentAt: Date.now(),
        offerStatus: 'gesendet',
        estimateOnly: true,
      },
    })
    if (result.ok) {
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'b2b-offer', message: `Angebot gesendet: ${orderId}` })
        pushNotification(db, { type: 'offer', title: 'Angebot gesendet', text: orderId })
        return db
      })
    }
    return result
  },

  async advanceB2BOrder(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    return CommercialOrderService.adminAdvanceSupply(orderId, { actor: actorName() })
  },

  getPriceTiers() {
    return PRICE_TIERS_CENTS_PER_LITER
  },

  /* ---------- Products ---------- */
  async listProducts() {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const remote = await ProductService.listAllAdminAsync()
      // Live mode: never fall back to local seed catalog.
      return Array.isArray(remote) ? remote : []
    }
    return PRODUCTS.map((p) => getCatalogProduct(p.id))
  },

  async createProduct(payload = {}) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const name = String(payload.name || '').trim()
    if (!name) return { ok: false, reason: 'name' }
    const sizesInput = Array.isArray(payload.sizes) ? payload.sizes : []
    const sizes = sizesInput
      .map((size) => ({
        id: String(size.id || size.sizeId || '').trim(),
        label: String(size.label || size.id || '').trim(),
        priceValue: Number(size.priceValue ?? size.price ?? 0),
      }))
      .filter((size) => size.id && Number.isFinite(size.priceValue) && size.priceValue >= 0)
    if (!sizes.length) return { ok: false, reason: 'sizes' }

    const slugBase = String(payload.id || payload.slug || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
    const productId = slugBase || `product-${Date.now()}`
    const listed = payload.active !== false && payload.listed !== false
    const priceValues = sizes.map((size) => size.priceValue)
    const minPrice = Math.min(...priceValues)
    const defaultSizeId = String(payload.defaultSizeId || sizes[0].id)

    if (import.meta.env.VITE_SUPABASE_URL) {
      const row = {
        id: productId,
        slug: productId,
        name,
        short_desc: String(payload.shortDesc || '').trim(),
        details: String(payload.details || '').trim(),
        blurb: String(payload.blurb || payload.shortDesc || '').trim(),
        badge: String(payload.badge || '').trim() || null,
        variant: String(payload.variant || 'burgundy'),
        category: String(payload.category || 'custom'),
        listed,
        default_size_id: defaultSizeId,
        price_from_cents: Math.round(minPrice * 100),
        sort_order: Number(payload.sortOrder) || 100,
        updated_at: new Date().toISOString(),
      }
      const { error: productError } = await supabase.from('products').insert(row)
      if (productError) {
        console.warn('[AdminService] product create failed', productError.message)
        return { ok: false, reason: 'persist', message: productError.message }
      }
      const sizeRows = sizes.map((size) => ({
        product_id: productId,
        size_id: size.id,
        label: size.label || size.id,
        price_cents: Math.round(size.priceValue * 100),
      }))
      const { error: sizeError } = await supabase.from('product_sizes').insert(sizeRows)
      if (sizeError) {
        console.warn('[AdminService] product sizes create failed', sizeError.message)
        await supabase.from('products').delete().eq('id', productId)
        return { ok: false, reason: 'persist', message: sizeError.message }
      }
      ProductService.invalidateCatalogCache()
      await persistActivityRemote({
        type: 'product',
        entityType: 'product',
        entityId: productId,
        message: `Produkt angelegt: ${productId}`,
      })
      const list = await ProductService.listAllAdminAsync()
      const product = list.find((item) => item.id === productId) || null
      return { ok: Boolean(product), product, productId }
    }

    let product = null
    updateDb((db) => {
      ensureAdminShape(db)
      db.productCatalog[productId] = {
        id: productId,
        slug: productId,
        name,
        shortDesc: String(payload.shortDesc || '').trim(),
        details: String(payload.details || '').trim(),
        listed,
        active: listed,
        inStock: listed,
        category: String(payload.category || 'custom'),
        defaultSizeId,
        priceValue: minPrice,
        priceFrom: formatEuroPrice(minPrice),
        sizes: sizes.map((size) => ({
          id: size.id,
          label: size.label || size.id,
          priceValue: size.priceValue,
          price: formatEuroPrice(size.priceValue),
        })),
        updatedAt: Date.now(),
      }
      product = getCatalogProduct(productId)
      logActivity(db, { type: 'product', message: `Produkt angelegt: ${productId}` })
      return db
    })
    return { ok: Boolean(product), product, productId }
  },

  async updateProduct(productId, patch) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const { sizes: sizePatch, ...rest } = patch || {}

    if (import.meta.env.VITE_SUPABASE_URL) {
      const listed = rest.active === false ? false : rest.listed !== false
      const priceValues = Object.values(sizePatch || {})
        .map((s) => Number(s?.priceValue))
        .filter((n) => Number.isFinite(n))
      const minPrice = priceValues.length
        ? Math.min(...priceValues)
        : Number(rest.priceValue) || 0
      const { error: productError } = await supabase
        .from('products')
        .update({
          name: rest.name,
          short_desc: rest.shortDesc,
          details: rest.details,
          listed,
          price_from_cents: Math.round(minPrice * 100),
          updated_at: new Date().toISOString(),
        })
        .eq('id', productId)
      if (productError) {
        console.warn('[AdminService] product update failed', productError.message)
        return { ok: false, reason: 'persist', message: productError.message }
      }
      if (sizePatch && typeof sizePatch === 'object') {
        for (const [sizeId, sizeData] of Object.entries(sizePatch)) {
          const priceValue = Number(sizeData?.priceValue)
          if (!Number.isFinite(priceValue) || priceValue < 0) continue
          const { error: sizeError } = await supabase
            .from('product_sizes')
            .update({ price_cents: Math.round(priceValue * 100) })
            .eq('product_id', productId)
            .eq('size_id', String(sizeId))
          if (sizeError) {
            console.warn('[AdminService] product size update failed', sizeError.message)
            return { ok: false, reason: 'persist', message: sizeError.message }
          }
        }
      }
      if (rest.photoPath != null || rest.photo_path != null) {
        const photoPath = rest.photoPath ?? rest.photo_path
        const { error: photoError } = await supabase
          .from('products')
          .update({ photo_path: photoPath, updated_at: new Date().toISOString() })
          .eq('id', productId)
        if (photoError) {
          return { ok: false, reason: 'persist', message: photoError.message }
        }
      }
      ProductService.invalidateCatalogCache()
      const list = await ProductService.listAllAdminAsync()
      const product = list.find((p) => p.id === productId) || null
      updateDb((db) => {
        ensureAdminShape(db)
        logActivity(db, { type: 'product', message: `Produkt aktualisiert (live): ${productId}` })
        return db
      })
      await persistActivityRemote({
        type: 'product',
        entityType: 'product',
        entityId: productId,
        message: `Produkt aktualisiert (live): ${productId}`,
      })
      return { ok: Boolean(product), product }
    }

    let product = null
    updateDb((db) => {
      ensureAdminShape(db)
      const prev = db.productCatalog[productId] || {}
      const nextSizes = { ...(prev.sizes || {}) }
      if (sizePatch && typeof sizePatch === 'object') {
        Object.entries(sizePatch).forEach(([sizeId, sizeData]) => {
          const prevSize = nextSizes[sizeId] || {}
          const priceValue = sizeData?.priceValue != null ? Number(sizeData.priceValue) : prevSize.priceValue
          nextSizes[sizeId] = {
            ...prevSize,
            ...sizeData,
            priceValue,
            price: Number.isFinite(priceValue) ? formatEuroPrice(priceValue) : sizeData?.price || prevSize.price,
          }
        })
      }
      const priceValues = Object.values(nextSizes)
        .map((s) => Number(s?.priceValue))
        .filter((n) => Number.isFinite(n))
      const minPrice = priceValues.length ? Math.min(...priceValues) : Number(rest.priceValue ?? prev.priceValue) || 0
      db.productCatalog[productId] = {
        ...prev,
        ...rest,
        sizes: nextSizes,
        priceValue: minPrice,
        priceFrom: formatEuroPrice(minPrice),
        updatedAt: Date.now(),
      }
      product = getCatalogProduct(productId)
      logActivity(db, { type: 'product', message: `Produkt aktualisiert: ${productId}` })
      return db
    })
    return { ok: Boolean(product), product }
  },

  /* ---------- Inventory ---------- */
  async getInventory() {
    const threshold = getAdminSettings().lowStockThreshold || 15
    const stockByLoc = { de: {}, ps: {} }

    if (import.meta.env.VITE_SUPABASE_URL) {
      const invRows = await withTimeout(
        (async () => {
          const { data, error } = await supabase.from('inventory').select('product_id, size_id, quantity, location')
          if (error) {
            console.warn('[AdminService] inventory fetch failed', error.message)
            return []
          }
          return data || []
        })(),
        REMOTE_TIMEOUT_MS,
        [],
      )
      for (const row of invRows) {
        const loc = row.location === 'ps' ? 'ps' : 'de'
        const pid = row.product_id
        stockByLoc[loc][pid] = stockByLoc[loc][pid] || {}
        stockByLoc[loc][pid][String(row.size_id)] = Number(row.quantity) || 0
      }
    } else {
      for (const product of PRODUCTS) {
        const sizes = getSizesForProduct(product)
        stockByLoc.de[product.id] = InventoryService.getStockMapSync(
          product.id,
          sizes.map((s) => s.id),
          'de',
        )
        stockByLoc.ps[product.id] = InventoryService.getStockMapSync(
          product.id,
          sizes.map((s) => s.id),
          'ps',
        )
      }
    }

    const rows = []
    for (const location of ['de', 'ps']) {
      for (const product of PRODUCTS) {
        for (const size of getSizesForProduct(product)) {
          const available = Number(stockByLoc[location][product.id]?.[String(size.id)] ?? 0)
          rows.push({
            productId: product.id,
            name: product.name,
            sizeId: size.id,
            sizeLabel: size.label,
            location,
            available,
            reserved: 0,
            low: available <= threshold,
          })
        }
      }
    }
    let movements = (getDb().inventoryMovements || []).slice(0, 50)
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data: movRows } = await withTimeout(
        Promise.resolve(
          supabase
            .from('inventory_movements')
            .select('id, product_id, size_id, delta, reason, ref_id, created_at, created_by, location')
            .order('created_at', { ascending: false })
            .limit(50),
        ),
        REMOTE_TIMEOUT_MS,
        { data: [] },
      )
      if (Array.isArray(movRows) && movRows.length) {
        movements = movRows.map((row) => ({
          id: row.id,
          at: Date.parse(row.created_at) || Date.now(),
          productId: row.product_id,
          sizeId: row.size_id,
          location: row.location || 'ps',
          delta: Number(row.delta) || 0,
          note: row.reason || row.ref_id || '',
          actor: row.created_by || 'system',
        }))
      }
    }
    return {
      rows,
      movements,
      threshold,
    }
  },

  async addInventoryStock(productId, sizeId, qty, note = '', location = 'de') {
    const amount = Math.abs(Math.floor(Number(qty) || 0))
    if (!productId || !sizeId || amount < 1) return { ok: false, reason: 'delta' }
    return this.adjustInventory(productId, sizeId, amount, note || 'admin restock', location)
  },

  async adjustInventory(productId, sizeId, delta, note = '', location = 'de') {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const size = String(sizeId)
    const loc = location === 'ps' ? 'ps' : 'de'
    const change = Math.floor(Number(delta) || 0)
    if (!change) return { ok: false, reason: 'delta' }
    let nextStock = 0

    if (import.meta.env.VITE_SUPABASE_URL) {
      const current = await InventoryService.getStock(productId, size, loc)
      nextStock = Math.max(0, current + change)
      const applied = nextStock - current
      if (!applied) return { ok: false, reason: 'delta' }
      if (applied > 0) {
        const result = await InventoryService.addStock(
          [{ productId, sizeId: size, qty: applied }],
          { location: loc },
        )
        if (!result.ok) return { ok: false, reason: result.error || 'stock' }
      } else {
        const result = await InventoryService.reserve(
          [{ productId, sizeId: size, qty: Math.abs(applied) }],
          { location: loc },
        )
        if (!result.ok) return { ok: false, reason: 'stock', issues: result.issues }
      }
      updateDb((db) => {
        ensureAdminShape(db)
        db.inventoryMovements = [
          {
            id: `mov-${Date.now()}`,
            at: Date.now(),
            productId,
            sizeId: size,
            delta: applied,
            resultingStock: nextStock,
            note,
            actor: actorName(),
          },
          ...(db.inventoryMovements || []),
        ].slice(0, 200)
        logActivity(db, {
          type: 'inventory',
          message: `Bestand ${productId}/${size}: ${applied > 0 ? '+' : ''}${applied}`,
        })
        if (nextStock <= (db.adminSettings.lowStockThreshold || 15)) {
          pushNotification(db, {
            type: 'low-stock',
            title: 'Niedriger Bestand',
            text: `${productId} ${size} ml → ${nextStock}`,
          })
        }
        return db
      })
      return { ok: true, stock: nextStock }
    }

    updateDb((db) => {
      ensureAdminShape(db)
      const inv = db.inventory || structuredClone(PLATFORM.inventory)
      inv[productId] = inv[productId] || {}
      const current = Number(inv[productId][size] || 0)
      nextStock = Math.max(0, current + change)
      inv[productId][size] = nextStock
      db.inventory = inv
      db.inventoryMovements = [
        {
          id: `mov-${Date.now()}`,
          at: Date.now(),
          productId,
          sizeId: size,
          delta: change,
          resultingStock: nextStock,
          note,
          actor: actorName(),
        },
        ...(db.inventoryMovements || []),
      ].slice(0, 200)
      logActivity(db, {
        type: 'inventory',
        message: `Bestand ${productId}/${size}: ${change > 0 ? '+' : ''}${change}`,
      })
      if (nextStock <= (db.adminSettings.lowStockThreshold || 15)) {
        pushNotification(db, {
          type: 'low-stock',
          title: 'Niedriger Bestand',
          text: `${productId} ${size} ml → ${nextStock}`,
        })
      }
      return db
    })
    return { ok: true, stock: nextStock }
  },

  /* ---------- Customers / Companies ---------- */
  async listCustomers({ query = '' } = {}) {
    let users = []
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data: profiles } = await withTimeout(
        Promise.resolve(
          supabase
            .from('profiles')
            .select('id, email, first_name, last_name, phone, account_type, created_at')
            .eq('account_type', 'b2c'),
        ),
        REMOTE_TIMEOUT_MS,
        { data: [] },
      )
      users = (profiles || []).map((p) => ({
        id: p.id,
        email: p.email,
        firstName: p.first_name,
        lastName: p.last_name,
        phone: p.phone,
        createdAt: p.created_at ? new Date(p.created_at).getTime() : 0,
        accountType: 'b2c',
      }))
    } else {
      users = Object.values(authUsers()).filter((u) => u.accountType === 'b2c')
    }
    const orders = await OrderService.listAll()
    let loyaltyByUser = {}
    let gameByUser = {}
    if (import.meta.env.VITE_SUPABASE_URL) {
      const ids = users.map((u) => u.id).filter(Boolean)
      if (ids.length) {
        const [{ data: loyaltyRows }, { data: gameRows }] = await Promise.all([
          withTimeout(
            Promise.resolve(
              supabase
                .from('loyalty_accounts')
                .select(
                  'user_id, stamps, cycle, discount_unlocked, discount_redeemed, free_bottle_available, free_bottle_reserved',
                )
                .in('user_id', ids),
            ),
            REMOTE_TIMEOUT_MS,
            { data: [] },
          ),
          withTimeout(
            Promise.resolve(
              supabase
                .from('game_attempts')
                .select('user_id, completed, score, discount_percent, applied_to_order_id, completed_at')
                .in('user_id', ids),
            ),
            REMOTE_TIMEOUT_MS,
            { data: [] },
          ),
        ])
        for (const row of loyaltyRows || []) {
          loyaltyByUser[row.user_id] = {
            stamps: Number(row.stamps) || 0,
            cycle: Number(row.cycle) || 1,
            rewards: {
              discountUnlocked: Boolean(row.discount_unlocked),
              discountRedeemed: Boolean(row.discount_redeemed),
              freeBottleAvailable: Boolean(row.free_bottle_available),
              freeBottleReserved: Boolean(row.free_bottle_reserved),
            },
          }
        }
        for (const row of gameRows || []) {
          gameByUser[row.user_id] = {
            completed: Boolean(row.completed),
            score: Number(row.score) || 0,
            discountPercent: Number(row.discount_percent) || 0,
            appliedToOrderId: row.applied_to_order_id || null,
            completedAt: row.completed_at ? Date.parse(row.completed_at) : null,
          }
        }
      }
    }
    let rows = users.map((u) => {
      const emailKey = `b2c:${String(u.email).toLowerCase()}`
      const uidKey = u.id ? `uid:${u.id}` : null
      const key = uidKey || emailKey
      const theirs = orders.filter(
        (o) => o.customerKey === emailKey || (uidKey && o.customerKey === uidKey),
      )
      const spent = theirs
        .filter((o) => o.status !== ORDER_STATUS.CANCELLED)
        .reduce((s, o) => s + Number(o.totalValue || 0), 0)
      const loyalty =
        (u.id && loyaltyByUser[u.id]) ||
        LoyaltyService.getState(key) ||
        (uidKey ? LoyaltyService.getState(emailKey) : null) ||
        LoyaltyService.getState(emailKey)
      const game =
        (u.id && gameByUser[u.id]) ||
        getDb().game?.[key] ||
        getDb().game?.[emailKey] ||
        null
      return {
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        createdAt: u.createdAt,
        customerKey: key,
        orders: theirs.length,
        spent,
        loyalty,
        game,
        status: 'aktiv',
      }
    })
    if (query) {
      const q = query.toLowerCase()
      rows = rows.filter(
        (r) =>
          r.email.toLowerCase().includes(q) ||
          `${r.firstName} ${r.lastName}`.toLowerCase().includes(q),
      )
    }
    return rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  },

  async listCompanies({ query = '' } = {}) {
    let users = []
    if (import.meta.env.VITE_SUPABASE_URL) {
      const companySelect =
        'id, email, company_name, contact_name, business_type, phone, address, city, postal_code, vat_id, account_type, created_at, admin_meta'
      let profilesRes = await withTimeout(
        Promise.resolve(
          supabase.from('profiles').select(companySelect).eq('account_type', 'b2b'),
        ),
        REMOTE_TIMEOUT_MS,
        { data: [], error: null },
      )
      if (profilesRes?.error && /admin_meta/i.test(profilesRes.error.message || '')) {
        profilesRes = await withTimeout(
          Promise.resolve(
            supabase
              .from('profiles')
              .select(
                'id, email, company_name, contact_name, business_type, phone, address, city, postal_code, vat_id, account_type, created_at',
              )
              .eq('account_type', 'b2b'),
          ),
          REMOTE_TIMEOUT_MS,
          { data: [] },
        )
      }
      const profiles = profilesRes?.data
      users = (profiles || []).map((p) => ({
        id: p.id,
        email: p.email,
        adminMeta: p.admin_meta || {},
        companyName: p.company_name,
        contactName: p.contact_name,
        businessType: p.business_type,
        phone: p.phone,
        address: p.address,
        city: p.city,
        postalCode: p.postal_code,
        vatId: p.vat_id,
        createdAt: p.created_at ? new Date(p.created_at).getTime() : 0,
        accountStatus: 'aktiv',
        accountType: 'b2b',
      }))
    } else {
      users = Object.values(authUsers()).filter((u) => u.accountType === 'b2b')
    }
    const orders = await CommercialOrderService.listAll()
    let rows = users.map((u) => {
      const emailKey = `b2b:${String(u.email).toLowerCase()}`
      const uidKey = u.id ? `uid:${u.id}` : null
      const key = uidKey || emailKey
      const theirs = orders.filter(
        (o) => o.businessKey === emailKey || (uidKey && o.businessKey === uidKey),
      )
      const notes =
        (Array.isArray(u.adminMeta?.notes) && u.adminMeta.notes) ||
        getDb().companyNotes?.[key] ||
        getDb().companyNotes?.[emailKey] ||
        []
      return {
        email: u.email,
        companyName: u.companyName,
        contactName: u.contactName,
        businessType: u.businessType,
        phone: u.phone,
        address: u.address,
        city: u.city,
        postalCode: u.postalCode,
        vatId: u.vatId,
        createdAt: u.createdAt,
        businessKey: key,
        orders: theirs.length,
        status: u.adminMeta?.accountStatus || u.accountStatus || 'aktiv',
        notes,
        history: theirs,
      }
    })
    if (query) {
      const q = query.toLowerCase()
      rows = rows.filter(
        (r) =>
          r.email.toLowerCase().includes(q) ||
          String(r.companyName || '').toLowerCase().includes(q),
      )
    }
    return rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  },

  async setCompanyStatus(businessKey, status) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const profileId = await resolveCompanyProfileId(businessKey)
    if (import.meta.env.VITE_SUPABASE_URL) {
      if (!profileId) return { ok: false, reason: 'not-found' }
      const { data, error: readError } = await supabase
        .from('profiles')
        .select('admin_meta')
        .eq('id', profileId)
        .maybeSingle()
      if (readError) return { ok: false, reason: 'persist', message: readError.message }
      const adminMeta = { ...(data?.admin_meta || {}), accountStatus: status }
      const { error } = await supabase.from('profiles').update({ admin_meta: adminMeta }).eq('id', profileId)
      if (error) {
        if (/admin_meta/i.test(error.message || '')) {
          return {
            ok: false,
            reason: 'schema',
            message: 'Apply pending SQL 20260328140000_profiles_admin_meta.sql first.',
          }
        }
        return { ok: false, reason: 'persist', message: error.message }
      }
      await persistActivityRemote({
        type: 'company',
        entityType: 'profile',
        entityId: profileId,
        message: `Status ${businessKey} → ${status}`,
      })
    } else {
      const email = String(businessKey || '').replace(/^b2b:/, '').replace(/^uid:/, '')
      try {
        const raw = JSON.parse(localStorage.getItem('abu-kharma-auth-mock') || '{}')
        if (raw.users?.[email.toLowerCase()]) {
          raw.users[email.toLowerCase()].accountStatus = status
          localStorage.setItem('abu-kharma-auth-mock', JSON.stringify(raw))
        }
      } catch {
        // ignore
      }
    }
    updateDb((db) => {
      ensureAdminShape(db)
      logActivity(db, { type: 'company', message: `Status ${businessKey} → ${status}` })
      return db
    })
    return { ok: true }
  },

  async addCompanyNote(businessKey, text) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const note = { id: `note-${Date.now()}`, at: Date.now(), text, actor: actorName() }
    if (import.meta.env.VITE_SUPABASE_URL) {
      const profileId = await resolveCompanyProfileId(businessKey)
      if (!profileId) return { ok: false, reason: 'not-found' }
      const { data, error: readError } = await supabase
        .from('profiles')
        .select('admin_meta')
        .eq('id', profileId)
        .maybeSingle()
      if (readError) return { ok: false, reason: 'persist', message: readError.message }
      const prev = Array.isArray(data?.admin_meta?.notes) ? data.admin_meta.notes : []
      const adminMeta = {
        ...(data?.admin_meta || {}),
        notes: [note, ...prev].slice(0, 40),
      }
      const { error } = await supabase.from('profiles').update({ admin_meta: adminMeta }).eq('id', profileId)
      if (error) {
        if (/admin_meta/i.test(error.message || '')) {
          return {
            ok: false,
            reason: 'schema',
            message: 'Apply pending SQL 20260328140000_profiles_admin_meta.sql first.',
          }
        }
        return { ok: false, reason: 'persist', message: error.message }
      }
    }
    updateDb((db) => {
      ensureAdminShape(db)
      const list = db.companyNotes[businessKey] || []
      db.companyNotes[businessKey] = [note, ...list].slice(0, 40)
      return db
    })
    return { ok: true }
  },

  /* ---------- Contracts ---------- */
  async listContracts() {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const orders = await CommercialOrderService.listAll()
      return orders
        .filter((o) => o.agreement?.id || o.agreement?.contractStatus)
        .map((o) => ({
          id: o.agreement.id || `CTR-${o.id}`,
          commercialOrderId: o.id,
          businessKey: o.businessKey,
          companyName: o.companyName,
          totalCents: o.agreement.totalCents ?? o.totalCents,
          totalLabel: o.agreement.totalLabel || centsToEuroLabel(o.agreement.totalCents ?? o.totalCents),
          status: o.agreement.contractStatus || o.agreement.status || 'entwurf',
          terms: o.agreement.terms || 'Demo-Liefervertrag',
          createdAt: o.agreement.createdAt || o.createdAt,
          updatedAt: o.agreement.updatedAt || o.updatedAt,
          acceptedAt: o.agreement.acceptedAt || null,
        }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    }
    const map = getDb().supplyContracts || {}
    return Object.values(map).flat().sort((a, b) => b.createdAt - a.createdAt)
  },

  async createContractFromOrder(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await CommercialOrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    if (!order.confirmedByAdmin) return { ok: false, reason: 'not-confirmed' }
    const contract = {
      id: order.agreement?.id || `CTR-${String(Date.now()).slice(-4)}`,
      commercialOrderId: orderId,
      businessKey: order.businessKey,
      companyName: order.companyName,
      liters: order.liters,
      unitCents: order.unitCents,
      totalCents: order.totalCents,
      totalLabel: order.totalLabel,
      packagingId: order.packagingId,
      status: 'entwurf',
      terms: 'Demo-Liefervertrag · Zahlung nach Bestätigung / Netto 30',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      acceptedAt: null,
    }
    if (import.meta.env.VITE_SUPABASE_URL) {
      const result = await CommercialOrderService.adminAttachContract(orderId, contract)
      if (!result.ok) return result
      await persistActivityRemote({
        type: 'contract',
        entityType: 'commercial_order',
        entityId: orderId,
        message: `Vertrag erstellt: ${contract.id}`,
      })
      return { ok: true, contract }
    }
    updateDb((db) => {
      ensureAdminShape(db)
      const key = order.businessKey
      const list = Array.isArray(db.supplyContracts[key]) ? db.supplyContracts[key] : []
      db.supplyContracts[key] = [contract, ...list]
      logActivity(db, { type: 'contract', message: `Vertrag erstellt: ${contract.id}` })
      return db
    })
    return { ok: true, contract }
  },

  async setContractStatus(contractId, status) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    if (import.meta.env.VITE_SUPABASE_URL) {
      const orders = await CommercialOrderService.listAll()
      const order = orders.find(
        (o) => o.agreement?.id === contractId || `CTR-${o.id}` === contractId,
      )
      if (!order) return { ok: false, reason: 'not-found' }
      const result = await CommercialOrderService.adminSetContractStatus(order.id, status)
      if (!result.ok) return result
      await persistActivityRemote({
        type: 'contract',
        entityType: 'commercial_order',
        entityId: order.id,
        message: `Vertrag ${contractId} → ${status}`,
      })
      return {
        ok: true,
        contract: {
          id: contractId,
          status,
          commercialOrderId: order.id,
          updatedAt: Date.now(),
          acceptedAt: status === 'akzeptiert' ? Date.now() : null,
        },
      }
    }
    let updated = null
    updateDb((db) => {
      ensureAdminShape(db)
      Object.keys(db.supplyContracts || {}).forEach((key) => {
        db.supplyContracts[key] = (db.supplyContracts[key] || []).map((c) => {
          if (c.id !== contractId) return c
          updated = {
            ...c,
            status,
            updatedAt: Date.now(),
            acceptedAt: status === 'akzeptiert' ? Date.now() : c.acceptedAt,
          }
          return updated
        })
      })
      if (updated) logActivity(db, { type: 'contract', message: `Vertrag ${contractId} → ${status}` })
      return db
    })
    return updated ? { ok: true, contract: updated } : { ok: false, reason: 'not-found' }
  },

  /* ---------- Finance ---------- */
  async getFinance({ from = null, to = null } = {}) {
    const overview = await this.getOverview({ from, to })
    let b2cInvoices = Object.values(getDb().b2cInvoices || {})
    let businessInvoiceList = Object.values(getDb().businessInvoices || {}).flatMap((v) =>
      Array.isArray(v) ? v : [],
    )
    if (import.meta.env.VITE_SUPABASE_URL) {
      const [b2cOrders, b2bInvoices] = await Promise.all([
        OrderService.listAll(),
        CommercialOrderService.listInvoicesForBusiness(null),
      ])
      b2cInvoices = (b2cOrders || [])
        .filter((o) => o.invoice || o.invoiceId)
        .map((o) => o.invoice || { id: o.invoiceId, orderId: o.id, totalValue: o.totalValue, status: 'bezahlt-demo' })
      businessInvoiceList = b2bInvoices
    }
    return {
      ...overview,
      b2cInvoices,
      b2bInvoices: businessInvoiceList,
      discounts: (await OrderService.listAll())
        .filter((o) => o.discountPercent || o.loyaltyDiscount || o.gameDiscount || o.discountAmount)
        .slice(0, 30),
    }
  },

  async issueB2BInvoice(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const result = await CommercialOrderService.adminIssueInvoice(orderId)
    if (result.ok) {
      await persistActivityRemote({
        type: 'invoice',
        entityType: 'commercial_order',
        entityId: orderId,
        message: `B2B-Rechnung ${result.order?.invoiceId || orderId}`,
      })
    }
    return result
  },

  async markInvoicePaid(invoiceId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    if (import.meta.env.VITE_SUPABASE_URL) {
      const b2bOrders = await CommercialOrderService.listAll()
      const b2b = b2bOrders.find((o) => o.invoiceId === invoiceId || o.payment?.invoiceId === invoiceId)
      if (b2b) {
        const invoice = {
          ...(b2b.invoice || b2b.payment?.invoice || {}),
          id: invoiceId,
          status: 'bezahlt',
          paidAt: Date.now(),
        }
        const result = await CommercialOrderService.adminMarkInvoicePaid(b2b.id, invoice)
        if (!result.ok) return result
        await persistActivityRemote({
          type: 'invoice',
          entityType: 'commercial_order',
          entityId: b2b.id,
          message: `Rechnung bezahlt: ${invoiceId}`,
        })
        return { ok: true }
      }
      const b2cOrders = await OrderService.listAll()
      const b2c = b2cOrders.find((o) => o.invoiceId === invoiceId || o.invoice?.id === invoiceId)
      if (b2c) {
        const { data, error: readError } = await supabase
          .from('orders')
          .select('rewards')
          .eq('id', b2c.id)
          .maybeSingle()
        if (readError) return { ok: false, reason: 'persist', message: readError.message }
        const invoice = { ...(data?.rewards?.invoice || b2c.invoice || {}), id: invoiceId, status: 'bezahlt', paidAt: Date.now() }
        const rewards = { ...(data?.rewards || {}), invoice, invoiceId }
        const { error } = await supabase.from('orders').update({ rewards }).eq('id', b2c.id)
        if (error) return { ok: false, reason: 'persist', message: error.message }
        await persistActivityRemote({
          type: 'invoice',
          entityType: 'order',
          entityId: b2c.id,
          message: `Rechnung bezahlt: ${invoiceId}`,
        })
        return { ok: true }
      }
      return { ok: false, reason: 'not-found' }
    }
    updateDb((db) => {
      ensureAdminShape(db)
      Object.keys(db.businessInvoices || {}).forEach((key) => {
        db.businessInvoices[key] = (db.businessInvoices[key] || []).map((inv) =>
          inv.id === invoiceId ? { ...inv, status: 'bezahlt', paidAt: Date.now() } : inv,
        )
      })
      Object.keys(db.b2cInvoices || {}).forEach((key) => {
        if (db.b2cInvoices[key]?.id === invoiceId) {
          db.b2cInvoices[key] = { ...db.b2cInvoices[key], status: 'bezahlt', paidAt: Date.now() }
        }
      })
      logActivity(db, { type: 'invoice', message: `Rechnung bezahlt: ${invoiceId}` })
      return db
    })
    return { ok: true }
  },

  /* ---------- Loyalty / Game ---------- */
  async getLoyaltyAdmin() {
    const config = getAdminSettings().loyalty
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data, error } = await withTimeout(
        Promise.resolve(
          supabase
            .from('loyalty_accounts')
            .select('user_id, stamps, cycle, discount_unlocked, discount_redeemed, free_bottle_available')
            .gt('stamps', 0)
            .order('stamps', { ascending: false })
            .limit(100),
        ),
        REMOTE_TIMEOUT_MS,
        { data: null, error: { message: 'loyalty timeout' } },
      )
      if (!error && Array.isArray(data)) {
        const ids = data.map((row) => row.user_id).filter(Boolean)
        const { data: profiles } = ids.length
          ? await supabase.from('profiles').select('id, email, first_name, last_name').in('id', ids)
          : { data: [] }
        const byId = Object.fromEntries((profiles || []).map((p) => [p.id, p]))
        const customers = data.map((row) => ({
          email: byId[row.user_id]?.email || row.user_id,
          firstName: byId[row.user_id]?.first_name || '',
          lastName: byId[row.user_id]?.last_name || '',
          loyalty: {
            stamps: Number(row.stamps) || 0,
            cycle: Number(row.cycle) || 1,
            rewards: {
              discountUnlocked: Boolean(row.discount_unlocked),
              discountRedeemed: Boolean(row.discount_redeemed),
              freeBottleAvailable: Boolean(row.free_bottle_available),
            },
          },
        }))
        return { config, customers, milestone: config.freeBottleMilestone }
      }
    }
    const customers = await this.listCustomers()
    const withProgress = customers.filter((c) => (c.loyalty?.stamps || 0) > 0)
    return { config, customers: withProgress, milestone: config.freeBottleMilestone }
  },

  async getGameAdmin() {
    const config = getAdminSettings().game
    if (import.meta.env.VITE_SUPABASE_URL) {
      const { data, error } = await withTimeout(
        Promise.resolve(
          supabase
            .from('game_attempts')
            .select('user_id, completed, score, discount_percent, applied_to_order_id, completed_at')
            .eq('completed', true)
            .order('completed_at', { ascending: false })
            .limit(100),
        ),
        REMOTE_TIMEOUT_MS,
        { data: null, error: { message: 'game timeout' } },
      )
      if (!error && Array.isArray(data)) {
        const ids = data.map((row) => row.user_id).filter(Boolean)
        const { data: profiles } = ids.length
          ? await supabase.from('profiles').select('id, email').in('id', ids)
          : { data: [] }
        const byId = Object.fromEntries((profiles || []).map((p) => [p.id, p]))
        const issued = data.map((row) => ({
          customerKey: row.user_id ? `uid:${row.user_id}` : byId[row.user_id]?.email,
          email: byId[row.user_id]?.email || '',
          completed: true,
          score: Number(row.score) || 0,
          discountPercent: Number(row.discount_percent) || 0,
          appliedToOrderId: row.applied_to_order_id || null,
          completedAt: row.completed_at ? Date.parse(row.completed_at) : null,
        }))
        const redeemed = issued.filter((p) => p.appliedToOrderId)
        const avgDiscount =
          issued.length === 0
            ? 0
            : issued.reduce((s, p) => s + Number(p.discountPercent || 0), 0) / issued.length
        return {
          config,
          participations: issued,
          stats: {
            attempts: issued.length,
            redeemed: redeemed.length,
            conversion: issued.length ? redeemed.length / issued.length : 0,
            avgDiscount,
          },
        }
      }
    }
    const gameMap = getDb().game || {}
    const participations = Object.entries(gameMap).map(([key, state]) => ({
      customerKey: key,
      ...state,
    }))
    const issued = participations.filter((p) => p.completed)
    const redeemed = issued.filter((p) => p.appliedToOrderId)
    const avgDiscount =
      issued.length === 0
        ? 0
        : issued.reduce((s, p) => s + Number(p.discountPercent || 0), 0) / issued.length
    return {
      config,
      participations: issued.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)),
      stats: {
        attempts: issued.length,
        redeemed: redeemed.length,
        conversion: issued.length ? redeemed.length / issued.length : 0,
        avgDiscount,
      },
    }
  },

  async uploadProductImage(productId, file) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    if (!import.meta.env.VITE_SUPABASE_URL) {
      return { ok: false, reason: 'offline', message: 'Image upload requires live Supabase Storage.' }
    }
    if (!file || !productId) return { ok: false, reason: 'invalid' }
    const ext = String(file.name || 'jpg').split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${productId}/${Date.now()}.${ext}`
    const { error: uploadError } = await supabase.storage.from('product-images').upload(path, file, {
      upsert: true,
      contentType: file.type || 'image/jpeg',
    })
    if (uploadError) {
      if (/bucket|not found|404/i.test(uploadError.message || '')) {
        return {
          ok: false,
          reason: 'bucket-missing',
          message: 'Apply pending SQL 20260328130000_product_images_bucket.sql first.',
        }
      }
      return { ok: false, reason: 'persist', message: uploadError.message }
    }
    const { data: publicData } = supabase.storage.from('product-images').getPublicUrl(path)
    const photoPath = publicData?.publicUrl || path
    const { error } = await supabase
      .from('products')
      .update({ photo_path: photoPath, updated_at: new Date().toISOString() })
      .eq('id', productId)
    if (error) return { ok: false, reason: 'persist', message: error.message }
    ProductService.invalidateCatalogCache()
    await persistActivityRemote({
      type: 'product',
      entityType: 'product',
      entityId: productId,
      message: `Product image uploaded: ${productId}`,
    })
    return { ok: true, photoPath }
  },

  /* ---------- AI Intelligence (overview for admin AI page) ---------- */
  async getIntelligence() {
    const overview = await this.getOverview()
    return { overview }
  },

  /** @deprecated Admin AI uses getGroqReply (mode: admin) on the client */
  async askIntelligence() {
    return {
      ok: false,
      answer: 'استخدم مساعد الإدارة عبر Groq.',
      disclaimer: 'Deprecated — frontend Groq chat.',
    }
  },

  STATUS: { ORDER_STATUS, ORDER_STATUS_LABELS, COMMERCIAL_STATUS, COMMERCIAL_STATUS_LABELS },
}

export default AdminService
