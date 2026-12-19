/**
 * Internal Palestine → Germany stock replenishment (not a sale).
 */
import { supabase } from '../lib/supabaseClient'
import { LOGISTICS_SUPPLIER } from './wholesaleConfig'

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

export const TRANSFER_STATUS = {
  READY: 'ready_for_pickup',
  TRANSIT: 'in_transit',
  ARRIVED: 'arrived',
  CANCELLED: 'cancelled',
}

export function transferStatusLabel(status, lang = 'ar') {
  const map = {
    ar: {
      ready_for_pickup: 'جاهزة للاستلام',
      in_transit: 'قيد النقل',
      arrived: 'وصلت إلى مخزون ألمانيا',
      cancelled: 'ملغاة',
    },
    de: {
      ready_for_pickup: 'Abholbereit',
      in_transit: 'Unterwegs',
      arrived: 'Im DE-Lager angekommen',
      cancelled: 'Storniert',
    },
    en: {
      ready_for_pickup: 'Ready for pickup',
      in_transit: 'In transit',
      arrived: 'Arrived in Germany stock',
      cancelled: 'Cancelled',
    },
  }
  return (map[lang] || map.ar)[status] || status
}

function mapRow(row) {
  if (!row) return null
  return {
    id: row.id,
    status: row.status,
    originLocation: row.origin_location || 'ps',
    destinationLocation: row.destination_location || 'de',
    logisticsPartnerId: row.logistics_partner_id,
    expectedArrival: row.expected_arrival,
    items: Array.isArray(row.items) ? row.items : [],
    notes: row.notes || '',
    reserveRef: row.reserve_ref,
    deCreditedAt: row.de_credited_at ? Date.parse(row.de_credited_at) || row.de_credited_at : null,
    createdBy: row.created_by,
    createdAt: row.created_at ? Date.parse(row.created_at) || Date.now() : Date.now(),
    updatedAt: row.updated_at ? Date.parse(row.updated_at) || Date.now() : Date.now(),
    meta: row.meta || {},
  }
}

export const StockTransferService = {
  STATUS: TRANSFER_STATUS,

  async listAll() {
    if (!remoteEnabled()) return []
    const { data, error } = await supabase
      .from('stock_transfers')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) {
      console.warn('[StockTransferService] list failed', error.message)
      return []
    }
    return (data || []).map(mapRow)
  },

  async listAssigned() {
    if (!remoteEnabled()) return []
    const { data, error } = await supabase
      .from('stock_transfers')
      .select('*')
      .in('status', [TRANSFER_STATUS.READY, TRANSFER_STATUS.TRANSIT, TRANSFER_STATUS.ARRIVED])
      .order('created_at', { ascending: false })
      .limit(80)
    if (error) {
      console.warn('[StockTransferService] assigned list failed', error.message)
      return []
    }
    return (data || []).map(mapRow)
  },

  async create({ items, partnerId = LOGISTICS_SUPPLIER.id, expectedArrival = null, notes = '' } = {}) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const payload = (items || [])
      .map((item) => ({
        product_id: item.productId || item.product_id,
        size_id: String(item.sizeId || item.size_id || '250'),
        qty: Math.max(0, Math.floor(Number(item.qty) || 0)),
      }))
      .filter((item) => item.product_id && item.qty > 0)
    if (!payload.length) return { ok: false, reason: 'empty-items' }

    const { data, error } = await supabase.rpc('admin_create_stock_transfer', {
      p_items: payload,
      p_partner_id: partnerId || null,
      p_expected_arrival: expectedArrival || null,
      p_notes: notes || null,
    })
    if (error) return { ok: false, reason: error.message }
    return { ok: true, transfer: mapRow(data) }
  },

  async confirmPickup(transferId, note = '') {
    const { data, error } = await supabase.rpc('logistics_stock_transfer_transition', {
      p_transfer_id: transferId,
      p_action: 'confirm_pickup',
      p_note: note || null,
    })
    if (error) return { ok: false, reason: error.message }
    return { ok: true, transfer: mapRow(data) }
  },

  async confirmArrival(transferId, note = '') {
    const { data, error } = await supabase.rpc('logistics_stock_transfer_transition', {
      p_transfer_id: transferId,
      p_action: 'confirm_arrival',
      p_note: note || null,
    })
    if (error) return { ok: false, reason: error.message }
    return { ok: true, transfer: mapRow(data) }
  },

  async cancel(transferId, note = '') {
    const { data, error } = await supabase.rpc('admin_cancel_stock_transfer', {
      p_transfer_id: transferId,
      p_note: note || null,
    })
    if (error) return { ok: false, reason: error.message }
    return { ok: true, transfer: mapRow(data) }
  },
}

export default StockTransferService
