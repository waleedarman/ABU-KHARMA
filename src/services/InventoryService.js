import { PLATFORM } from './platformConfig'
import { getDb, subscribeDb, updateDb } from './mockDb'

function ensureInventory(db) {
  if (db.inventory && typeof db.inventory === 'object') return db.inventory
  return structuredClone(PLATFORM.inventory)
}

export const InventoryService = {
  subscribe(callback) {
    return subscribeDb(callback)
  },

  async getStock(productId, sizeId = '250') {
    const db = getDb()
    const inv = ensureInventory(db)
    const bySize = inv[productId] || PLATFORM.inventory[productId] || {}
    // Seed missing SKUs into persisted inventory without wiping existing stock
    if (!inv[productId] && PLATFORM.inventory[productId]) {
      updateDb((db) => {
        const next = ensureInventory(db)
        if (!next[productId]) {
          next[productId] = structuredClone(PLATFORM.inventory[productId])
          db.inventory = next
        }
        return db
      })
    }
    return Number(bySize[String(sizeId)] ?? 0)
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
    const issues = []
    updateDb((db) => {
      const inv = ensureInventory(db)
      const grouped = new Map()
      for (const line of lines || []) {
        const size = String(line.sizeId || '250')
        const qty = Math.max(0, Math.floor(Number(line.qty) || 0))
        const key = `${line.productId}:${size}`
        const entry = grouped.get(key) || { productId: line.productId, sizeId: size, qty: 0 }
        entry.qty += qty
        grouped.set(key, entry)
      }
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
    if (issues.length) {
      return { ok: false, issues }
    }
    return { ok: true, issues: [] }
  },

  async release(lines) {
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
