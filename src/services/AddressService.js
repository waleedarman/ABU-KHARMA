import { getSession } from '../auth/mockAuth'
import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'

function keyOrThrow() {
  const key = customerKeyFromSession(getSession())
  if (!key) throw new Error('AUTH_REQUIRED')
  return key
}

export function isValidGermanPostalCode(value) {
  return /^\d{5}$/.test(String(value || '').trim())
}

export const AddressService = {
  subscribe: subscribeDb,

  async list() {
    const key = customerKeyFromSession(getSession())
    if (!key) return []
    const list = getDb().addresses?.[key]
    return Array.isArray(list) ? list : []
  },

  async save(address) {
    const key = keyOrThrow()
    const entry = {
      id: address.id || `addr-${Date.now()}`,
      firstName: String(address.firstName || '').trim(),
      lastName: String(address.lastName || '').trim(),
      street: String(address.street || '').trim(),
      houseNumber: String(address.houseNumber || '').trim(),
      postalCode: String(address.postalCode || '').trim(),
      city: String(address.city || '').trim(),
      country: 'DE',
      phone: String(address.phone || '').trim(),
      isDefault: Boolean(address.isDefault),
      updatedAt: Date.now(),
    }
    if (!entry.firstName || !entry.lastName || !entry.street || !entry.houseNumber || !entry.city) {
      return { ok: false, reason: 'incomplete' }
    }
    if (!isValidGermanPostalCode(entry.postalCode)) {
      return { ok: false, reason: 'postal' }
    }

    updateDb((db) => {
      const list = Array.isArray(db.addresses[key]) ? [...db.addresses[key]] : []
      const idx = list.findIndex((item) => item.id === entry.id)
      let next = list
      if (entry.isDefault) next = next.map((item) => ({ ...item, isDefault: false }))
      if (idx >= 0) next[idx] = entry
      else next = [entry, ...next]
      if (!next.some((item) => item.isDefault) && next[0]) next[0].isDefault = true
      db.addresses = { ...db.addresses, [key]: next.slice(0, 12) }
      return db
    })
    return { ok: true, address: entry }
  },

  async remove(addressId) {
    const key = keyOrThrow()
    updateDb((db) => {
      const list = (db.addresses[key] || []).filter((item) => item.id !== addressId)
      db.addresses = { ...db.addresses, [key]: list }
      return db
    })
    return { ok: true }
  },
}

export default AddressService
