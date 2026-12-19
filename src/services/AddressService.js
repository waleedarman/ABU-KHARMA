import { getSession } from '../auth/mockAuth'
import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { supabase } from '../lib/supabaseClient'
import { mapAddressRow } from '../lib/supabaseMappers'

function keyOrThrow() {
  const key = customerKeyFromSession(getSession())
  if (!key) throw new Error('AUTH_REQUIRED')
  return key
}

function userIdOf() {
  return getSession()?.userId || null
}

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && userIdOf())
}

export function isValidGermanPostalCode(value) {
  return /^\d{5}$/.test(String(value || '').trim())
}

function streetLine(address) {
  return [address.street, address.houseNumber].filter(Boolean).join(' ').trim()
}

export const AddressService = {
  subscribe: subscribeDb,

  async list() {
    const key = customerKeyFromSession(getSession())
    const userId = userIdOf()
    if (!key && !userId) return []

    if (remoteEnabled()) {
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
      if (error) {
        console.warn('[AddressService] list failed', error.message)
        return []
      }
      const mapped = (data || []).map(mapAddressRow)
      updateDb((db) => {
        db.addresses = { ...db.addresses, [key || `uid:${userId}`]: mapped }
        return db
      })
      return mapped
    }

    const list = getDb().addresses?.[key]
    return Array.isArray(list) ? list : []
  },

  async save(address) {
    const key = keyOrThrow()
    const userId = userIdOf()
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
    if (!entry.firstName || !entry.lastName || !entry.street || !entry.houseNumber || !entry.city || !entry.phone) {
      return { ok: false, reason: 'incomplete' }
    }
    if (!isValidGermanPostalCode(entry.postalCode)) {
      return { ok: false, reason: 'postal' }
    }

    if (remoteEnabled()) {
      if (entry.isDefault) {
        await supabase.from('addresses').update({ is_default: false }).eq('user_id', userId)
      }
      const row = {
        user_id: userId,
        label: address.label || 'home',
        first_name: entry.firstName,
        last_name: entry.lastName,
        street: streetLine(entry),
        postal_code: entry.postalCode,
        city: entry.city,
        country: 'DE',
        phone: entry.phone,
        is_default: entry.isDefault,
        updated_at: new Date().toISOString(),
      }
      const isUuid = /^[0-9a-f-]{36}$/i.test(String(address.id || ''))
      let data
      let error
      if (isUuid) {
        ;({ data, error } = await supabase
          .from('addresses')
          .update(row)
          .eq('id', address.id)
          .eq('user_id', userId)
          .select('*')
          .maybeSingle())
      } else {
        ;({ data, error } = await supabase.from('addresses').insert(row).select('*').maybeSingle())
      }
      if (error) return { ok: false, reason: error.message }
      const mapped = mapAddressRow(data)
      updateDb((db) => {
        const list = Array.isArray(db.addresses[key]) ? [...db.addresses[key]] : []
        const idx = list.findIndex((item) => item.id === mapped.id)
        let next = list
        if (mapped.isDefault) next = next.map((item) => ({ ...item, isDefault: false }))
        if (idx >= 0) next[idx] = mapped
        else next = [mapped, ...next]
        if (!next.some((item) => item.isDefault) && next[0]) next[0].isDefault = true
        db.addresses = { ...db.addresses, [key]: next.slice(0, 12) }
        return db
      })
      return { ok: true, address: mapped }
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
    const userId = userIdOf()
    if (remoteEnabled() && /^[0-9a-f-]{36}$/i.test(String(addressId || ''))) {
      const { error } = await supabase.from('addresses').delete().eq('id', addressId).eq('user_id', userId)
      if (error) return { ok: false, reason: error.message }
    }
    updateDb((db) => {
      const list = (db.addresses[key] || []).filter((item) => item.id !== addressId)
      db.addresses = { ...db.addresses, [key]: list }
      return db
    })
    return { ok: true }
  },
}

export default AddressService
