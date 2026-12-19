import { INVENTORY_LOCATION, PLATFORM } from './platformConfig'
import { getDb, subscribeDb, updateDb } from './mockDb'
import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/async'

const STOCK_CACHE_KEY = 'ak-inventory-trust-v3'
const DEFAULT_LOCATION = INVENTORY_LOCATION.DE

function normalizeLocation(location) {
  const loc = String(location || DEFAULT_LOCATION).toLowerCase()
  return loc === INVENTORY_LOCATION.PS ? INVENTORY_LOCATION.PS : INVENTORY_LOCATION.DE
}

function cacheKey(productId, location) {
  return `${normalizeLocation(location)}:${productId}`
}

function ensureInventory(db) {
  if (db.inventory && typeof db.inventory === 'object') return db.inventory
  return structuredClone(PLATFORM.inventory)
}

function hasSupabaseConfig() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function readTrustCache() {
  try {
    return JSON.parse(localStorage.getItem(STOCK_CACHE_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

function writeTrustCache(productId, stockMap, location = DEFAULT_LOCATION) {
  try {
    const all = readTrustCache()
    all[cacheKey(productId, location)] = { stock: stockMap, at: Date.now() }
    localStorage.setItem(STOCK_CACHE_KEY, JSON.stringify(all))
  } catch {
    // ignore quota / private mode
  }
}

export const InventoryService = {
  LOCATION: INVENTORY_LOCATION,

  usesRemote() {
    return Boolean(import.meta.env.VITE_SUPABASE_URL)
  },

  subscribe(callback) {
    // Storefront must stay quiet — no Realtime flashes for shoppers.
    // Offline demo still uses mockDb; remote stock is read on page load / add-to-cart.
    if (!import.meta.env.VITE_SUPABASE_URL) return subscribeDb(callback)
    return () => {}
  },

  /** Last trusted remote/local confirmed quantities — safe for first paint. */
  getCachedStockMap(productId, location = DEFAULT_LOCATION) {
    const hit = readTrustCache()[cacheKey(productId, location)]
    if (!hit?.stock || typeof hit.stock !== 'object') return null
    return { ...hit.stock }
  },

  rememberStockMap(productId, stockMap, location = DEFAULT_LOCATION) {
    if (!productId || !stockMap) return
    writeTrustCache(productId, { ...stockMap }, location)
  },

  /** Instant local/seed snapshot — demo/offline only, not for remote-first UI. */
  getStockSync(productId, sizeId = '250', location = DEFAULT_LOCATION) {
    const db = getDb()
    const inv = ensureInventory(db)
    const loc = normalizeLocation(location)
    const byLoc = inv[loc] || inv
    const bySize = byLoc[productId] || PLATFORM.inventory[productId] || {}
    return Number(bySize[String(sizeId)] ?? PLATFORM.inventory?.[productId]?.[String(sizeId)] ?? 0)
  },

  getStockMapSync(productId, sizeIds = [], location = DEFAULT_LOCATION) {
    const map = {}
    for (const sizeId of sizeIds) {
      map[String(sizeId)] = this.getStockSync(productId, sizeId, location)
    }
    return map
  },

  async getStock(productId, sizeId = '250', location = DEFAULT_LOCATION) {
    const loc = normalizeLocation(location)
    if (hasSupabaseConfig()) {
      const { data, error } = await supabase
        .from('inventory')
        .select('quantity')
        .eq('product_id', productId)
        .eq('size_id', String(sizeId))
        .eq('location', loc)
        .maybeSingle()
      if (!error && data) {
        const qty = Number(data.quantity || 0)
        const cached = this.getCachedStockMap(productId, loc) || {}
        cached[String(sizeId)] = qty
        this.rememberStockMap(productId, cached, loc)
        return qty
      }
      if (!error && !data) return 0
      return 0
    }

    return this.getStockSync(productId, sizeId, loc)
  },

  /** One round-trip for all sizes of a product at a warehouse. */
  async getStockMap(productId, sizeIds = [], location = DEFAULT_LOCATION) {
    const ids = sizeIds.map(String)
    const loc = normalizeLocation(location)
    if (hasSupabaseConfig()) {
      const data = await withTimeout(
        (async () => {
          const { data: rows, error } = await supabase
            .from('inventory')
            .select('size_id, quantity')
            .eq('product_id', productId)
            .eq('location', loc)
          if (error) {
            console.warn('[InventoryService] getStockMap failed', error.message)
            return null
          }
          return rows
        })(),
        2000,
        null,
      )
      if (Array.isArray(data)) {
        const map = {}
        for (const id of ids) map[id] = 0
        for (const row of data) {
          map[String(row.size_id)] = Number(row.quantity || 0)
        }
        this.rememberStockMap(productId, map, loc)
        return map
      }
      const empty = {}
      for (const id of ids) empty[id] = 0
      return empty
    }
    const local = this.getStockMapSync(productId, ids, loc)
    this.rememberStockMap(productId, local, loc)
    return local
  },

  async getAvailability(productId, sizeId, qty, location = DEFAULT_LOCATION) {
    const stock = await this.getStock(productId, sizeId, location)
    const need = Math.max(0, Math.floor(Number(qty) || 0))
    return {
      stock,
      requested: need,
      ok: need > 0 && need <= stock,
      remaining: Math.max(0, stock - need),
      location: normalizeLocation(location),
    }
  },

  async reserve(lines, { location = DEFAULT_LOCATION, refId = null } = {}) {
    const loc = normalizeLocation(location)
    const grouped = new Map()
    for (const line of lines || []) {
      const size = String(line.sizeId || '250')
      const qty = Math.max(0, Math.floor(Number(line.qty) || 0))
      const key = `${line.productId}:${size}`
      const entry = grouped.get(key) || { productId: line.productId, sizeId: size, qty: 0 }
      entry.qty += qty
      grouped.set(key, entry)
    }

    if (hasSupabaseConfig()) {
      const items = [...grouped.values()].map((line) => ({
        product_id: line.productId,
        size_id: line.sizeId,
        qty: line.qty,
      }))
      const nextRef = refId || `reserve-${Date.now()}`
      const { error } = await supabase.rpc('reserve_inventory', {
        p_items: items,
        p_ref_id: nextRef,
        p_location: loc,
      })
      if (error) {
        return {
          ok: false,
          issues: [{ productId: 'stock', sizeId: '-', available: 0, requested: 0, message: error.message }],
        }
      }
      return { ok: true, issues: [], refId: nextRef, location: loc }
    }

    const issues = []
    updateDb((db) => {
      const inv = ensureInventory(db)
      for (const line of grouped.values()) {
        const available = Number(inv[line.productId]?.[line.sizeId] ?? 0)
        if (line.qty > available) {
          issues.push({ productId: line.productId, sizeId: line.sizeId, available, requested: line.qty })
        }
      }
      if (issues.length) return db
      for (const line of grouped.values()) {
        const available = Number(inv[line.productId]?.[line.sizeId] ?? 0)
        inv[line.productId] = inv[line.productId] || {}
        inv[line.productId][line.sizeId] = available - line.qty
      }
      db.inventory = inv
      return db
    })
    if (issues.length) return { ok: false, issues }
    return { ok: true, issues: [], location: loc }
  },

  async release(lines, { refId = null, location = DEFAULT_LOCATION } = {}) {
    const loc = normalizeLocation(location)
    if (hasSupabaseConfig()) {
      const items = (lines || [])
        .map((line) => ({
          product_id: line.productId,
          size_id: String(line.sizeId || '250'),
          qty: Math.max(0, Math.floor(Number(line.qty) || 0)),
        }))
        .filter((line) => line.product_id && line.qty > 0)
      if (!items.length) return { ok: true }
      const { error } = await supabase.rpc('release_inventory', {
        p_items: items,
        p_ref_id: refId || `release-${Date.now()}`,
        p_location: loc,
      })
      if (error) {
        console.warn('[InventoryService] release failed', error.message)
        return { ok: false, error: error.message }
      }
      return { ok: true }
    }

    updateDb((db) => {
      const inv = ensureInventory(db)
      for (const line of lines) {
        const size = String(line.sizeId || '250')
        const qty = Math.max(0, Math.floor(Number(line.qty) || 0))
        inv[line.productId] = inv[line.productId] || {}
        inv[line.productId][size] = Number(inv[line.productId][size] || 0) + qty
      }
      db.inventory = inv
      return db
    })
    return { ok: true }
  },

  async addStock(lines, { location = DEFAULT_LOCATION } = {}) {
    const loc = normalizeLocation(location)
    if (hasSupabaseConfig()) {
      const items = (lines || [])
        .map((line) => ({
          product_id: line.productId,
          size_id: String(line.sizeId || '250'),
          qty: Math.max(0, Math.floor(Number(line.qty) || 0)),
        }))
        .filter((line) => line.product_id && line.qty > 0)
      if (!items.length) return { ok: true }
      const { error } = await supabase.rpc('admin_add_inventory', {
        p_items: items,
        p_ref_id: `restock-${Date.now()}`,
        p_location: loc,
      })
      if (error) {
        console.warn('[InventoryService] admin_add_inventory failed', error.message)
        return { ok: false, error: error.message }
      }
      return { ok: true, location: loc }
    }

    updateDb((db) => {
      const inv = ensureInventory(db)
      for (const line of lines || []) {
        const size = String(line.sizeId || '250')
        const qty = Math.max(0, Math.floor(Number(line.qty) || 0))
        if (!line.productId || !qty) continue
        inv[line.productId] = inv[line.productId] || {}
        inv[line.productId][size] = Number(inv[line.productId][size] || 0) + qty
      }
      db.inventory = inv
      return db
    })
    return { ok: true, location: loc }
  },
}

export default InventoryService
