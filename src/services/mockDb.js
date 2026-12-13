/**
 * Central mock persistence. Pages should use services, not raw keys.
 * Ready to swap for Supabase tables later.
 */

import { getSession } from '../auth/mockAuth'

const DB_KEY = 'abu-kharma-platform-v1'
const EVENT = 'abu-kharma-platform-change'

const defaultDb = () => ({
  inventory: null,
  orders: {},
  commercialOrders: {},
  businessProfiles: {},
  businessRecommendations: {},
  businessInvoices: {},
  businessSamples: {},
  businessQuotations: {},
  supplyContracts: {},
  productionBatches: {},
  commercialShipments: {},
  loyalty: {},
  game: {},
  addresses: {},
  recipes: {},
  rewards: {},
  productCatalog: {},
  inventoryMovements: [],
  adminSettings: null,
  adminActivity: [],
  adminNotifications: [],
  companyNotes: {},
  b2cInvoices: {},
  customerNotifications: [],
  supplierNotifications: [],
  logisticsQuoteRequests: {},
  logisticsQuotations: {},
  commercialAgreements: {},
  paymentRecords: {},
  b2bCartonCapacities: {},
  meta: { version: 5 },
})

function readDb() {
  try {
    const raw = JSON.parse(localStorage.getItem(DB_KEY) || 'null')
    if (!raw || typeof raw !== 'object') return defaultDb()
    return { ...defaultDb(), ...raw }
  } catch {
    return defaultDb()
  }
}

function writeDb(next) {
  localStorage.setItem(DB_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(EVENT))
}

export function getDb() {
  return readDb()
}

export function updateDb(mutator) {
  const current = readDb()
  const next = mutator({ ...current }) || current
  writeDb(next)
  return next
}

export function subscribeDb(callback) {
  const handler = () => callback(getDb())
  window.addEventListener(EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

/** Account-aware customer key. B2C retail and B2B wholesale stay isolated. */
export function customerKeyFromSession(session = getSession()) {
  if (!session?.email) return null
  const email = String(session.email).toLowerCase()
  if (session.accountType === 'b2b') return `b2b:${email}`
  return `b2c:${email}`
}

export function businessKeyFromSession(session = getSession()) {
  if (!session?.email || session.accountType !== 'b2b') return null
  return `b2b:${String(session.email).toLowerCase()}`
}

export { DB_KEY, EVENT }
