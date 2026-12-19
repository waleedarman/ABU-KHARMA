import { customerKeyFromSession, getDb, subscribeDb, updateDb } from './mockDb'
import { getSession } from '../auth/mockAuth'
import { supabase } from '../lib/supabaseClient'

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

function resolveUserId(customerKey) {
  const session = getSession()
  if (session?.userId && customerKeyFromSession(session) === customerKey) return session.userId
  if (customerKey?.startsWith('uid:')) return customerKey.slice(4)
  return session?.userId || null
}

async function pushNote(customerKey, note) {
  if (!customerKey) return { ok: false, reason: 'customerKey' }
  const entry = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    customerKey,
    read: false,
    at: Date.now(),
    ...note,
  }

  const userId = resolveUserId(customerKey)
  const live = Boolean(userId && import.meta.env.VITE_SUPABASE_URL)
  if (live) {
    const audience =
      customerKey.startsWith('b2b:') || customerKey.startsWith('uid:') ? 'b2b' : 'customer'
    const { error } = await supabase.from('notifications').insert({
      user_id: userId,
      audience,
      title: entry.title || 'Notification',
      body: entry.text || '',
      read: false,
      meta: { type: entry.type, refId: entry.refId, href: entry.href || null, localId: entry.id },
    })
    if (error) {
      console.warn('[NotificationService] supabase insert failed', error.message)
      return { ok: false, reason: 'persist', message: error.message }
    }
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

  return { ok: true, entry }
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

  async listForCustomerAsync(customerKey = customerKeyFromSession(getSession())) {
    const userId = resolveUserId(customerKey)
    if (userId && import.meta.env.VITE_SUPABASE_URL) {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(80)
      if (!error && data) {
        return data.map((row) => ({
          id: row.id,
          customerKey,
          read: Boolean(row.read),
          at: Date.parse(row.created_at) || Date.now(),
          title: row.title,
          text: row.body,
          type: row.meta?.type || 'info',
          refId: row.meta?.refId || row.id,
          href: row.meta?.href || null,
        }))
      }
    }
    return this.listForCustomer(customerKey)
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
    if (import.meta.env.VITE_SUPABASE_URL && /^[0-9a-f-]{36}$/i.test(String(id || ''))) {
      supabase.from('notifications').update({ read: true }).eq('id', id).then(() => {})
    }
  },

  notifyOrderPlaced(order) {
    if (!order?.customerKey) return
    pushNote(order.customerKey, {
      type: 'order-placed',
      refId: order.id,
      title: 'Bestellung eingegangen',
      text: `Ihre Bestellung ${order.id} wurde aufgenommen.`,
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

  notifyWelcomeReward(customerKey, percent) {
    pushNote(customerKey, {
      type: 'welcome-reward',
      refId: `welcome-${percent}`,
      title: 'Willkommensrabatt',
      text: `${percent}% Rabatt für Ihre erste Bestellung.`,
    })
  },
}

export default NotificationService
