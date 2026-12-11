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
      for (const line of lines) {
        const size = String(line.sizeId || '250')
        const qty = Math.max(0, Math.floor(Number(line.qty) || 0))
        const available = Number(inv[line.productId]?.[size] ?? 0)
        if (qty > available) {
          issues.push({ productId: line.productId, sizeId: size, available, requested: qty })
          continue
        }
        inv[line.productId] = inv[line.productId] || {}
        inv[line.productId][size] = available - qty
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
}

export default InventoryService
