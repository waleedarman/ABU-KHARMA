/**
 * Sample requests & RFQs for B2B — separate from confirmed commercial orders.
 * Persisted to public.commercial_leads when Supabase is configured.
 */

import { getSession } from '../auth/mockAuth'
import { businessKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { supabase } from '../lib/supabaseClient'

export const LEAD_STATUS = {
  RECEIVED: 'eingegangen',
  REVIEW: 'in_pruefung',
  APPROVED: 'freigegeben',
  FULFILLED: 'erledigt',
  DECLINED: 'abgelehnt',
}

export const LEAD_STATUS_LABELS = {
  [LEAD_STATUS.RECEIVED]: 'Eingegangen',
  [LEAD_STATUS.REVIEW]: 'In Prüfung',
  [LEAD_STATUS.APPROVED]: 'Freigegeben',
  [LEAD_STATUS.FULFILLED]: 'Erledigt',
  [LEAD_STATUS.DECLINED]: 'Abgelehnt',
}

function listBucket(bucket, key) {
  const map = getDb()[bucket] || {}
  return Array.isArray(map[key]) ? map[key] : []
}

function userIdOf() {
  return getSession()?.userId || null
}

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && userIdOf())
}

function mapLeadRow(row) {
  if (!row) return null
  const payload = row.payload || {}
  return {
    ...payload,
    id: row.id,
    businessKey: row.user_id ? `uid:${row.user_id}` : payload.businessKey,
    userId: row.user_id,
    type: row.lead_type,
    status: row.status,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  }
}

async function fetchLeads(leadType) {
  const userId = userIdOf()
  if (!userId) return []
  const { data, error } = await supabase
    .from('commercial_leads')
    .select('*')
    .eq('lead_type', leadType)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) {
    console.warn('[CommercialLeadService] fetch failed', error.message)
    return []
  }
  return (data || []).map(mapLeadRow)
}

async function insertLead(leadType, entry) {
  const userId = userIdOf()
  if (!userId) return { ok: false, reason: 'auth' }
  const { data, error } = await supabase
    .from('commercial_leads')
    .insert({
      id: entry.id,
      user_id: userId,
      lead_type: leadType,
      status: entry.status || LEAD_STATUS.RECEIVED,
      payload: { ...entry, userId },
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .maybeSingle()
  if (error) return { ok: false, reason: error.message }
  return { ok: true, item: mapLeadRow(data) }
}

async function updateLeadStatus(id, status, actor) {
  const { data: existing, error: readError } = await supabase
    .from('commercial_leads')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (readError || !existing) return { ok: false, reason: readError?.message || 'not-found' }

  const nextPayload = {
    ...(existing.payload || {}),
    status,
    lastActor: actor,
    updatedAt: Date.now(),
  }
  const { data, error } = await supabase
    .from('commercial_leads')
    .update({
      status,
      payload: nextPayload,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .maybeSingle()
  if (error) return { ok: false, reason: error.message }
  return { ok: true, item: mapLeadRow(data) }
}

export const CommercialLeadService = {
  STATUS: LEAD_STATUS,
  STATUS_LABELS: LEAD_STATUS_LABELS,
  subscribe: subscribeDb,

  async listSamples(businessKey = businessKeyFromSession(getSession())) {
    if (remoteEnabled()) {
      const remote = await fetchLeads('sample')
      if (remote.length || import.meta.env.VITE_SUPABASE_URL) return remote
    }
    if (!businessKey) return []
    return [...listBucket('businessSamples', businessKey)].sort((a, b) => b.createdAt - a.createdAt)
  },

  async listQuotations(businessKey = businessKeyFromSession(getSession())) {
    if (remoteEnabled()) {
      const remote = await fetchLeads('quotation')
      if (remote.length || import.meta.env.VITE_SUPABASE_URL) return remote
    }
    if (!businessKey) return []
    return [...listBucket('businessQuotations', businessKey)].sort((a, b) => b.createdAt - a.createdAt)
  },

  async createSample(payload) {
    const key = businessKeyFromSession(getSession())
    if (!key && !userIdOf()) return { ok: false, reason: 'auth' }
    if (!payload?.variety || !payload?.companyName || !payload?.contactName || !payload?.email) {
      return { ok: false, reason: 'validation' }
    }
    const entry = {
      id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessKey: key || `uid:${userIdOf()}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: LEAD_STATUS.RECEIVED,
      type: 'sample',
      variety: payload.variety,
      volumeMl: Number(payload.volumeMl) || 250,
      application: payload.application || '',
      notes: payload.notes || '',
      companyName: payload.companyName,
      contactName: payload.contactName,
      email: payload.email,
      phone: payload.phone || '',
      address: payload.address || null,
      estimateOnly: true,
    }

    if (remoteEnabled()) {
      const remote = await insertLead('sample', entry)
      if (!remote.ok) return remote
      return { ok: true, sample: remote.item }
    }

    updateDb((db) => {
      db.businessSamples = db.businessSamples || {}
      const list = Array.isArray(db.businessSamples[key]) ? db.businessSamples[key] : []
      db.businessSamples[key] = [entry, ...list].slice(0, 60)
      return db
    })
    return { ok: true, sample: entry }
  },

  async createQuotation(payload) {
    const key = businessKeyFromSession(getSession())
    if (!key && !userIdOf()) return { ok: false, reason: 'auth' }
    if (!payload?.variety || !payload?.liters || !payload?.companyName) {
      return { ok: false, reason: 'validation' }
    }
    const entry = {
      id: `rfq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessKey: key || `uid:${userIdOf()}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: LEAD_STATUS.RECEIVED,
      type: 'quotation',
      variety: payload.variety,
      liters: Number(payload.liters),
      packagingId: payload.packagingId || null,
      application: payload.application || '',
      preferredDeliveryDate: payload.preferredDeliveryDate || null,
      notes: payload.notes || '',
      companyName: payload.companyName,
      contactName: payload.contactName || '',
      email: payload.email || '',
      phone: payload.phone || '',
      estimatedTotalLabel: payload.estimatedTotalLabel || null,
      estimateOnly: true,
    }

    if (remoteEnabled()) {
      const remote = await insertLead('quotation', entry)
      if (!remote.ok) return remote
      return { ok: true, quotation: remote.item }
    }

    updateDb((db) => {
      db.businessQuotations = db.businessQuotations || {}
      const list = Array.isArray(db.businessQuotations[key]) ? db.businessQuotations[key] : []
      db.businessQuotations[key] = [entry, ...list].slice(0, 60)
      return db
    })
    return { ok: true, quotation: entry }
  },

  async adminSetSampleStatus(id, status, { actor = 'admin' } = {}) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const result = await updateLeadStatus(id, status, actor)
      if (result.ok) return result
    }
    return patchLead('businessSamples', id, status, actor)
  },

  async adminSetQuotationStatus(id, status, { actor = 'admin' } = {}) {
    if (import.meta.env.VITE_SUPABASE_URL) {
      const result = await updateLeadStatus(id, status, actor)
      if (result.ok) return result
    }
    return patchLead('businessQuotations', id, status, actor)
  },
}

function patchLead(bucket, id, status, actor) {
  let updated = null
  updateDb((db) => {
    db[bucket] = db[bucket] || {}
    for (const key of Object.keys(db[bucket])) {
      db[bucket][key] = (db[bucket][key] || []).map((item) => {
        if (item.id !== id) return item
        updated = { ...item, status, updatedAt: Date.now(), lastActor: actor }
        return updated
      })
    }
    return db
  })
  return updated ? { ok: true, item: updated } : { ok: false, reason: 'not-found' }
}

export default CommercialLeadService
