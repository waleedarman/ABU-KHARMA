import { PLATFORM } from './platformConfig'
import { getDb, subscribeDb, updateDb } from './mockDb'
import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/async'

const STOCK_CACHE_KEY = 'ak-inventory-trust-v2'

function ensureInventory(db) {
  if (db.inventory && typeof db.inventory === 'object') return db.inventory
  return structuredClone(PLATFORM.inventory)
}

async function useSupabase() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function readTrustCache() {
  try {
    return JSON.parse(localStorage.getItem(STOCK_CACHE_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

function writeTrustCache(productId, stockMap) {
  try {
    const all = readTrustCache()
    all[productId] = { stock: stockMap, at: Date.now() }
    localStorage.setItem(STOCK_CACHE_KEY, JSON.stringify(all))
  } catch {
    // ignore quota / private mode
  }
}

export const InventoryService = {
  usesRemote() {
    return Boolean(import.meta.env.VITE_SUPABASE_URL)
  },

  subscribe(callback) {
    if (!import.meta.env.VITE_SUPABASE_URL) return subscribeDb(callback)
    const channel = supabase
      .channel('inventory-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, () => callback())
      .subscribe()
    const unsubLocal = subscribeDb(callback)
    return () => {
      supabase.removeChannel(channel)
      unsubLocal()
    }
  },

  /** Last trusted remote/local confirmed quantities — safe for first paint. */
  getCachedStockMap(productId) {
    const hit = readTrustCache()[productId]
    if (!hit?.stock || typeof hit.stock !== 'object') return null
    return { ...hit.stock }
  },

  rememberStockMap(productId, stockMap) {
    if (!productId || !stockMap) return
    writeTrustCache(productId, { ...stockMap })
  },

  /** Instant local/seed snapshot — demo/offline only, not for remote-first UI. */
  getStockSync(productId, sizeId = '250') {
    const db = getDb()
    const inv = ensureInventory(db)
    const bySize = inv[productId] || PLATFORM.inventory[productId] || {}
    return Number(bySize[String(sizeId)] ?? PLATFORM.inventory?.[productId]?.[String(sizeId)] ?? 0)
  },

  getStockMapSync(productId, sizeIds = []) {
    const map = {}
    for (const sizeId of sizeIds) {
      map[String(sizeId)] = this.getStockSync(productId, sizeId)
    }
    return map
  },

  async getStock(productId, sizeId = '250') {
    if (await useSupabase()) {
      const { data, error } = await supabase
        .from('inventory')
        .select('quantity')
        .eq('product_id', productId)
        .eq('size_id', String(sizeId))
        .maybeSingle()
      if (!error && data) {
        const qty = Number(data.quantity || 0)
        const cached = this.getCachedStockMap(productId) || {}
        cached[String(sizeId)] = qty
        this.rememberStockMap(productId, cached)
        return qty
      }
      // Missing row or read failure: do not fall back to PLATFORM seed when remote is on
      if (!error && !data) return 0
      return 0
    }

    return this.getStockSync(productId, sizeId)
  },

  /** One round-trip for all sizes of a product. */
  async getStockMap(productId, sizeIds = []) {
    const ids = sizeIds.map(String)
    if (await useSupabase()) {
      const data = await withTimeout(
        (async () => {
          const { data: rows, error } = await supabase
            .from('inventory')
            .select('size_id, quantity')
            .eq('product_id', productId)
          if (error) {
            console.warn('[InventoryService] getStockMap failed', error.message)
            return null
          }
          return rows
        })(),
        8000,
        null,
      )
      if (Array.isArray(data)) {
        const map = {}
        for (const id of ids) map[id] = 0
        for (const row of data) {
          map[String(row.size_id)] = Number(row.quantity || 0)
        }
        this.rememberStockMap(productId, map)
        return map
      }
      // Remote mode: never cache PLATFORM seed as “trusted”
      const empty = {}
      for (const id of ids) empty[id] = 0
      return empty
    }
    const local = this.getStockMapSync(productId, ids)
    this.rememberStockMap(productId, local)
    return local
  },

  async getAvailability(productId, sizeId, qty) {
    const stock = await this.getStock(productId, sizeId)
    const need = Math.max(0, Math.floor(Number(qty) || 0))
    return {
      stock,
      requested: need,
      ok: need > 0 && need <= stock,
      remaining: Math.max(0, stock - need),
    }
  },

  async reserve(lines) {
    const grouped = new Map()
    for (const line of lines || []) {
      const size = String(line.sizeId || '250')
      const qty = Math.max(0, Math.floor(Number(line.qty) || 0))
      const key = `${line.productId}:${size}`
      const entry = grouped.get(key) || { productId: line.productId, sizeId: size, qty: 0 }
      entry.qty += qty
      grouped.set(key, entry)
    }

    if (await useSupabase()) {
      const items = [...grouped.values()].map((line) => ({
        product_id: line.productId,
        size_id: line.sizeId,
        qty: line.qty,
      }))
      const refId = `reserve-${Date.now()}`
      const { error } = await supabase.rpc('reserve_inventory', {
        p_items: items,
        p_ref_id: refId,
      })
      if (error) {
        return {
          ok: false,
          issues: [{ productId: 'stock', sizeId: '-', available: 0, requested: 0, message: error.message }],
        }
      }
      return { ok: true, issues: [], refId }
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
    return { ok: true, issues: [] }
  },

  async release(lines, { refId = null } = {}) {
    if (await useSupabase()) {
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

  async addStock(lines) {
    if (await useSupabase()) {
      const items = (lines || [])
        .map((line) => ({
          product_id: line.productId,
          size_id: String(line.sizeId || '250'),
          qty: Math.max(0, Math.floor(Number(line.qty) || 0)),
        }))
        .filter((line) => line.product_id && line.qty > 0)
      if (!items.length) return { ok: true }
      // Admin-only SECURITY DEFINER RPC — never use release_inventory for restock.
      const { error } = await supabase.rpc('admin_add_inventory', {
        p_items: items,
        p_ref_id: `restock-${Date.now()}`,
      })
      if (error) {
        console.warn('[InventoryService] admin_add_inventory failed', error.message)
        return { ok: false, error: error.message }
      }
      return { ok: true }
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
    return { ok: true }
  },
}

export default InventoryService
