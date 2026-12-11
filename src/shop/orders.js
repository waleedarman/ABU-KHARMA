/**
 * Frontend order history. Swap with a server API later.
 */

import { getSession } from '../auth/mockAuth'

const KEY = 'abu-kharma-orders-v1'
const EVENT = 'abu-kharma-orders-change'

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

function writeAll(data) {
  localStorage.setItem(KEY, JSON.stringify(data))
  window.dispatchEvent(new Event(EVENT))
}

export function getOrdersCustomerKey() {
  const session = getSession()
  if (session?.email) return `b2c:${String(session.email).toLowerCase()}`
  return 'guest:local'
}

export function getOrders(customerKey = getOrdersCustomerKey()) {
  const all = readAll()
  const list = all[customerKey]
  return Array.isArray(list) ? list : []
}

export function saveOrder(order, customerKey = getOrdersCustomerKey()) {
  const all = readAll()
  const list = Array.isArray(all[customerKey]) ? all[customerKey] : []
  const next = [order, ...list].slice(0, 40)
  all[customerKey] = next
  writeAll(all)
  return next
}

export function subscribeOrders(callback) {
  const handler = () => callback()
  window.addEventListener(EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

export function formatOrderDate(ts) {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts))
  } catch {
    return String(ts)
  }
}
