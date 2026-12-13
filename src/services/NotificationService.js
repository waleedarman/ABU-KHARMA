import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { getSession } from '../auth/mockAuth'

const LS_KEY = 'abu-kharma-customer-notifications'

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function writeLocal(list) {
  localStorage.setItem(LS_KEY, JSON.stringify(list.slice(0, 80)))
}

function pushNote(customerKey, note) {
  if (!customerKey) return
  const entry = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    customerKey,
    read: false,
    at: Date.now(),
    ...note,
  }

  updateDb((db) => {
    const list = Array.isArray(db.customerNotifications) ? db.customerNotifications : []
    const exists = list.some(
      (item) =>
        item.customerKey === customerKey &&
        item.type === entry.type &&
        item.refId === entry.refId,
    )
    if (exists) return db
    db.customerNotifications = [entry, ...list].slice(0, 120)
    return db
  })

  const local = readLocal().filter(
    (item) => !(item.customerKey === customerKey && item.type === entry.type && item.refId === entry.refId),
  )
  writeLocal([entry, ...local])
  return entry
}

export const NotificationService = {
  subscribe: subscribeDb,
  LS_KEY,

  listForCustomer(customerKey = customerKeyFromSession(getSession())) {
    if (!customerKey) return []
    const fromDb = (getDb().customerNotifications || []).filter((n) => n.customerKey === customerKey)
    if (fromDb.length) return fromDb
    return readLocal().filter((n) => n.customerKey === customerKey)
  },

  markRead(id, customerKey = customerKeyFromSession(getSession())) {
    updateDb((db) => {
      db.customerNotifications = (db.customerNotifications || []).map((n) =>
        n.id === id && n.customerKey === customerKey ? { ...n, read: true } : n,
      )
      return db
    })
    writeLocal(
      readLocal().map((n) => (n.id === id && n.customerKey === customerKey ? { ...n, read: true } : n)),
    )
  },

  notifyOrderPlaced(order) {
    if (!order?.customerKey) return
    pushNote(order.customerKey, {
      type: 'order-placed',
      refId: order.id,
      title: 'Bestellung eingegangen',
      text: `Ihre Bestellung ${order.id} wurde aufgenommen (Demo).`,
    })
  },

  notifyOrderStatus(order) {
    if (!order?.customerKey) return
    pushNote(order.customerKey, {
      type: `order-status-${order.status}`,
      refId: `${order.id}:${order.status}`,
      title: 'Bestellstatus aktualisiert',
      text: `Bestellung ${order.id}: ${order.status}`,
    })
  },

  notifyLoyaltyReward(customerKey, title, text, refId) {
    pushNote(customerKey, {
      type: 'loyalty-reward',
      refId,
      title,
      text,
    })
  },

  notifyBusiness(businessKey, note) {
    if (!businessKey) return null
    return pushNote(businessKey, note)
  },

  listForBusiness(businessKey = customerKeyFromSession(getSession())) {
    return this.listForCustomer(businessKey)
  },

  notifySupplier(supplierId, note) {
    if (!supplierId) return null
    const entry = {
      id: `snote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      supplierId,
      read: false,
      at: Date.now(),
      ...note,
    }
    updateDb((db) => {
      const list = Array.isArray(db.supplierNotifications) ? db.supplierNotifications : []
      const exists = list.some(
        (item) => item.supplierId === supplierId && item.type === entry.type && item.refId === entry.refId,
      )
      if (exists) return db
      db.supplierNotifications = [entry, ...list].slice(0, 120)
      return db
    })
    return entry
  },

  listForSupplier(supplierId) {
    if (!supplierId) return []
    return (getDb().supplierNotifications || []).filter((item) => item.supplierId === supplierId)
  },

  markSupplierRead(id, supplierId) {
    updateDb((db) => {
      db.supplierNotifications = (db.supplierNotifications || []).map((item) =>
        item.id === id && item.supplierId === supplierId ? { ...item, read: true } : item,
      )
      return db
    })
  },

  notifyWelcomeReward(customerKey, percent) {
    pushNote(customerKey, {
      type: 'welcome-reward',
      refId: `welcome-${percent}`,
      title: 'Willkommensrabatt',
      text: `${percent}% Rabatt für Ihre erste Bestellung (Demo).`,
    })
  },
}

export default NotificationService
