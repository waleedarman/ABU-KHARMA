/**
 * Demo AI Business Innovation Advisor.
 * Deterministic quantity estimates; mock recommendation copy (no live AI API).
 */

import { getSession } from '../auth/mockAuth'
import { businessKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'

const SECTOR_COPY = {
  food: {
    conceptKey: 'b2bAiFoodConcept',
    roleKey: 'b2bAiFoodRole',
    opportunityKey: 'b2bAiFoodOpportunity',
    considerKey: 'b2bAiFoodConsider',
    variety: 'filtered',
    inclusionDefault: 3,
  },
  cosmetics: {
    conceptKey: 'b2bAiCosmeticsConcept',
    roleKey: 'b2bAiCosmeticsRole',
    opportunityKey: 'b2bAiCosmeticsOpportunity',
    considerKey: 'b2bAiCosmeticsConsider',
    variety: 'ungefiltert',
    inclusionDefault: 5,
  },
  haircare: {
    conceptKey: 'b2bAiHairConcept',
    roleKey: 'b2bAiHairRole',
    opportunityKey: 'b2bAiHairOpportunity',
    considerKey: 'b2bAiHairConsider',
    variety: 'ungefiltert',
    inclusionDefault: 4,
  },
  personalcare: {
    conceptKey: 'b2bAiPersonalConcept',
    roleKey: 'b2bAiPersonalRole',
    opportunityKey: 'b2bAiPersonalOpportunity',
    considerKey: 'b2bAiPersonalConsider',
    variety: 'filtered',
    inclusionDefault: 2,
  },
  other: {
    conceptKey: 'b2bAiOtherConcept',
    roleKey: 'b2bAiOtherRole',
    opportunityKey: 'b2bAiOtherOpportunity',
    considerKey: 'b2bAiOtherConsider',
    variety: 'filtered',
    inclusionDefault: 3,
  },
}

function estimateRequiredLiters({ productionVolumeLiters, inclusionPercent }) {
  const volume = Math.max(0, Number(productionVolumeLiters) || 0)
  const inclusion = Math.max(0, Math.min(100, Number(inclusionPercent) || 0))
  if (!volume || !inclusion) return null
  // Simple mass-balance style estimate for demo: oil share of finished volume.
  return Math.max(20, Math.ceil((volume * inclusion) / 100))
}

export const AIBusinessService = {
  subscribe: subscribeDb,

  async generateRecommendation(input) {
    await new Promise((resolve) => setTimeout(resolve, 450))
    const industry = SECTOR_COPY[input.industry] ? input.industry : 'other'
    const sector = SECTOR_COPY[industry]
    const inclusion = Number(input.inclusionPercent) || sector.inclusionDefault
    const requiredLiters = estimateRequiredLiters({
      productionVolumeLiters: input.productionVolumeLiters,
      inclusionPercent: inclusion,
    })

    const varietySlug = sector.variety === 'ungefiltert' ? 'ungefiltert' : 'gefiltert'

    return {
      id: `ai-rec-${Date.now()}`,
      createdAt: Date.now(),
      industry,
      productCategory: input.productCategory || '',
      application: input.application || '',
      objective: input.objective || '',
      productionVolumeLiters: Number(input.productionVolumeLiters) || null,
      inclusionPercent: inclusion,
      conceptKey: sector.conceptKey,
      roleKey: sector.roleKey,
      opportunityKey: sector.opportunityKey,
      considerKey: sector.considerKey,
      suggestedVarietySlug: varietySlug,
      suggestedLiters: requiredLiters,
      disclaimerKey: 'b2bAiDisclaimer',
      orderPrefill: requiredLiters
        ? {
            slug: varietySlug,
            liters: requiredLiters,
            packagingId: requiredLiters % 20 === 0 ? 'container-20l' : 'canister-5l',
          }
        : {
            slug: varietySlug,
            liters: 100,
            packagingId: 'container-20l',
          },
    }
  },

  async saveRecommendation(recommendation) {
    const key = businessKeyFromSession(getSession())
    if (!key) return { ok: false, reason: 'auth' }
    const entry = { ...recommendation, savedAt: Date.now(), businessKey: key }
    updateDb((db) => {
      const list = Array.isArray(db.businessRecommendations[key])
        ? db.businessRecommendations[key]
        : []
      db.businessRecommendations = {
        ...db.businessRecommendations,
        [key]: [entry, ...list].slice(0, 40),
      }
      return db
    })
    return { ok: true, recommendation: entry }
  },

  async listSaved() {
    const key = businessKeyFromSession(getSession())
    if (!key) return []
    return getDb().businessRecommendations?.[key] || []
  },

  async remove(id) {
    const key = businessKeyFromSession(getSession())
    if (!key) return { ok: false }
    updateDb((db) => {
      db.businessRecommendations = {
        ...db.businessRecommendations,
        [key]: (db.businessRecommendations[key] || []).filter((item) => item.id !== id),
      }
      return db
    })
    return { ok: true }
  },
}

export default AIBusinessService
