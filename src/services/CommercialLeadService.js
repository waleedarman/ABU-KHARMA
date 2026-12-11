/**
 * Sample requests & RFQs for B2B — separate from confirmed commercial orders.
 * Future Admin Dashboard reviews these via the same records.
 */

import { getSession } from '../auth/mockAuth'
import { businessKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'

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

export const CommercialLeadService = {
  STATUS: LEAD_STATUS,
  STATUS_LABELS: LEAD_STATUS_LABELS,
  subscribe: subscribeDb,

  async listSamples(businessKey = businessKeyFromSession(getSession())) {
    if (!businessKey) return []
    return [...listBucket('businessSamples', businessKey)].sort((a, b) => b.createdAt - a.createdAt)
  },

  async listQuotations(businessKey = businessKeyFromSession(getSession())) {
    if (!businessKey) return []
    return [...listBucket('businessQuotations', businessKey)].sort((a, b) => b.createdAt - a.createdAt)
  },

  async createSample(payload) {
    const key = businessKeyFromSession(getSession())
    if (!key) return { ok: false, reason: 'auth' }
    if (!payload?.variety || !payload?.companyName || !payload?.contactName || !payload?.email) {
      return { ok: false, reason: 'validation' }
    }
    const entry = {
      id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessKey: key,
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
    if (!key) return { ok: false, reason: 'auth' }
    if (!payload?.variety || !payload?.liters || !payload?.companyName) {
      return { ok: false, reason: 'validation' }
    }
    const entry = {
      id: `rfq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      businessKey: key,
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
    updateDb((db) => {
      db.businessQuotations = db.businessQuotations || {}
      const list = Array.isArray(db.businessQuotations[key]) ? db.businessQuotations[key] : []
      db.businessQuotations[key] = [entry, ...list].slice(0, 60)
      return db
    })
    return { ok: true, quotation: entry }
  },

  /** Admin-bound simulation helpers (not shown as customer actions). */
  async adminSetSampleStatus(id, status, { actor = 'admin' } = {}) {
    return patchLead('businessSamples', id, status, actor)
  },
  async adminSetQuotationStatus(id, status, { actor = 'admin' } = {}) {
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
