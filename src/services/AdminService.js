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
  /** Debounced mockDb subscription — avoids reload storms while a page is fetching. */
  subscribe(callback) {
    // Live Supabase: local mockDb updates (settings cache, activity log, etc.)
    // must NOT re-trigger every admin page's full remote fetch — that was the
    // main reason pages sat on skeletons for many seconds.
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
      const { error } = await supabase
        .from('platform_settings')
        .upsert({
          id: 'default',
          store: next.store || {},
          loyalty: next.loyalty || {},
          game: next.game || {},
          seasonal: next.seasonal || {},
          low_stock_threshold: Number(next.lowStockThreshold) || 15,
          updated_at: new Date().toISOString(),
          updated_by: AdminAuth.getAdmin()?.userId || null,
        })
      if (error) console.warn('[AdminService] settings sync failed', error.message)
      else {
        await supabase.from('admin_activity').insert({
          actor_id: AdminAuth.getAdmin()?.userId || null,
          action: 'settings_updated',
          entity_type: 'platform_settings',
          entity_id: 'default',
          detail: patch,
        })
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
    updateDb((db) => {
      ensureAdminShape(db)
      db.adminSettings = {
        ...db.adminSettings,
        store: { ...db.adminSettings.store, ...(data.store || {}) },
        loyalty: { ...db.adminSettings.loyalty, ...(data.loyalty || {}) },
        game: { ...db.adminSettings.game, ...(data.game || {}) },
        seasonal: { ...db.adminSettings.seasonal, ...(data.seasonal || {}) },
        lowStockThreshold: data.low_stock_threshold ?? db.adminSettings.lowStockThreshold,
      }
      next = db.adminSettings
      return db
    })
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
      activity: (getDb().adminActivity || []).slice(0, 10),
    }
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
    const stored = getDb().adminNotifications || []
    return [...stored, ...derived].sort((a, b) => b.at - a.at).slice(0, 40)
  },

  async markNotificationRead(id) {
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

  async createB2CInvoice(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await OrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const invoice = {
      id: `inv-b2c-${Date.now()}`,
      orderId,
      customerKey: order.customerKey,
      totalValue: order.totalValue,
      status: 'bezahlt-demo',
      createdAt: Date.now(),
      lines: order.items || [],
    }
    updateDb((db) => {
      ensureAdminShape(db)
      db.b2cInvoices[orderId] = invoice
      logActivity(db, { type: 'invoice', message: `B2C-Rechnung ${invoice.id}` })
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
    return PRODUCTS.map((p) => getCatalogProduct(p.id))
  },

  async updateProduct(productId, patch) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    let product = null
    updateDb((db) => {
      ensureAdminShape(db)
      const prev = db.productCatalog[productId] || {}
      const { sizes: sizePatch, ...rest } = patch || {}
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
    const stockByProduct = {}

    if (import.meta.env.VITE_SUPABASE_URL) {
      const invRows = await withTimeout(
        (async () => {
          const { data, error } = await supabase.from('inventory').select('product_id, size_id, quantity')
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
        const pid = row.product_id
        stockByProduct[pid] = stockByProduct[pid] || {}
        stockByProduct[pid][String(row.size_id)] = Number(row.quantity) || 0
      }
    } else {
      for (const product of PRODUCTS) {
        const sizes = getSizesForProduct(product)
        stockByProduct[product.id] = InventoryService.getStockMapSync(
          product.id,
          sizes.map((s) => s.id),
        )
      }
    }

    const rows = []
    for (const product of PRODUCTS) {
      for (const size of getSizesForProduct(product)) {
        const available = Number(stockByProduct[product.id]?.[String(size.id)] ?? 0)
        rows.push({
          productId: product.id,
          name: product.name,
          sizeId: size.id,
          sizeLabel: size.label,
          available,
          reserved: 0,
          low: available <= threshold,
        })
      }
    }
    return {
      rows,
      movements: (getDb().inventoryMovements || []).slice(0, 50),
      threshold,
    }
  },

  async adjustInventory(productId, sizeId, delta, note = '') {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const size = String(sizeId)
    const change = Math.floor(Number(delta) || 0)
    if (!change) return { ok: false, reason: 'delta' }
    let nextStock = 0

    if (import.meta.env.VITE_SUPABASE_URL) {
      const current = await InventoryService.getStock(productId, size)
      nextStock = Math.max(0, current + change)
      const applied = nextStock - current
      if (!applied) return { ok: false, reason: 'delta' }
      if (applied > 0) {
        const result = await InventoryService.addStock([
          { productId, sizeId: size, qty: applied },
        ])
        if (!result.ok) return { ok: false, reason: result.error || 'stock' }
      } else {
        const result = await InventoryService.reserve([
          { productId, sizeId: size, qty: Math.abs(applied) },
        ])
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
        LoyaltyService.getState(key) ||
        (uidKey ? LoyaltyService.getState(emailKey) : null) ||
        LoyaltyService.getState(emailKey)
      const game = getDb().game?.[key] || getDb().game?.[emailKey] || null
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
      const { data: profiles } = await withTimeout(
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
      users = (profiles || []).map((p) => ({
        id: p.id,
        email: p.email,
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
      const notes = getDb().companyNotes?.[key] || getDb().companyNotes?.[emailKey] || []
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
        status: u.accountStatus || 'aktiv',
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
    const email = String(businessKey || '').replace(/^b2b:/, '')
    try {
      const raw = JSON.parse(localStorage.getItem('abu-kharma-auth-mock') || '{}')
      if (raw.users?.[email.toLowerCase()]) {
        raw.users[email.toLowerCase()].accountStatus = status
        localStorage.setItem('abu-kharma-auth-mock', JSON.stringify(raw))
      }
    } catch {
      // ignore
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
    updateDb((db) => {
      ensureAdminShape(db)
      const list = db.companyNotes[businessKey] || []
      db.companyNotes[businessKey] = [
        { id: `note-${Date.now()}`, at: Date.now(), text, actor: actorName() },
        ...list,
      ].slice(0, 40)
      return db
    })
    return { ok: true }
  },

  /* ---------- Contracts ---------- */
  async listContracts() {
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
      id: `CTR-${String(Date.now()).slice(-4)}`,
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
    const b2cInvoices = Object.values(getDb().b2cInvoices || {})
    const b2bInvoices = Object.values(getDb().businessInvoices || {}).flatMap((v) =>
      Array.isArray(v) ? v : Object.values(v || {}),
    )
    // Flatten if map-of-arrays
    const flatB2b = Array.isArray(b2bInvoices) ? b2bInvoices : []
    const nested = getDb().businessInvoices || {}
    const businessInvoiceList = Object.values(nested).flatMap((v) => (Array.isArray(v) ? v : []))

    return {
      ...overview,
      b2cInvoices,
      b2bInvoices: businessInvoiceList.length ? businessInvoiceList : flatB2b,
      discounts: (await OrderService.listAll())
        .filter((o) => o.discountPercent || o.loyaltyDiscount || o.gameDiscount)
        .slice(0, 30),
    }
  },

  async issueB2BInvoice(orderId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
    const order = await CommercialOrderService.getById(orderId)
    if (!order) return { ok: false, reason: 'not-found' }
    const invoice = {
      id: `inv-b2b-${Date.now()}`,
      commercialOrderId: orderId,
      businessKey: order.businessKey,
      companyName: order.companyName,
      totalCents: order.totalCents,
      totalLabel: order.totalLabel,
      status: 'offen',
      createdAt: Date.now(),
    }
    updateDb((db) => {
      ensureAdminShape(db)
      const key = order.businessKey
      const list = Array.isArray(db.businessInvoices[key]) ? db.businessInvoices[key] : []
      db.businessInvoices[key] = [invoice, ...list]
      logActivity(db, { type: 'invoice', message: `B2B-Rechnung ${invoice.id}` })
      return db
    })
    return { ok: true, invoice }
  },

  async markInvoicePaid(invoiceId) {
    const gate = requireAdmin()
    if (!gate.ok) return gate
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
    const customers = await this.listCustomers()
    const withProgress = customers.filter((c) => (c.loyalty?.stamps || 0) > 0)
    return { config, customers: withProgress, milestone: config.freeBottleMilestone }
  },

  async getGameAdmin() {
    const config = getAdminSettings().game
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
