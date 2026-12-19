const KEY = 'abu-kharma-cart'
const EVENT = 'abu-kharma-cart-change'
const ACTIVITY_KEY = 'abu-kharma-cart-activity'

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function write(items) {
  localStorage.setItem(KEY, JSON.stringify(items))
  try {
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT))
}

export function getCartLastActivity() {
  try {
    return Number(localStorage.getItem(ACTIVITY_KEY) || 0)
  } catch {
    return 0
  }
}

function lineKey(productId, sizeId = '250') {
  return `${productId}::${sizeId}`
}

export function getCart() {
  return read()
}

export function getCartCount() {
  return read().reduce((sum, item) => sum + (item.qty || 0), 0)
}

export function addToCart(productId, qty = 1, sizeId = '250') {
  const amount = Math.max(1, Number(qty) || 1)
  const size = sizeId || '250'
  const items = read()
  const existing = items.find((item) => item.id === productId && (item.sizeId || '250') === size)
  if (existing) {
    existing.qty += amount
    existing.sizeId = size
  } else {
    items.push({ id: productId, qty: amount, sizeId: size })
  }
  write(items)
  return items
}

export function setCartQty(productId, qty, sizeId = '250') {
  const size = sizeId || '250'
  const nextQty = Math.max(0, Math.min(99, Math.floor(Number(qty) || 0)))
  let items = read()
  if (nextQty <= 0) {
    items = items.filter((item) => !(item.id === productId && (item.sizeId || '250') === size))
  } else {
    const existing = items.find((item) => item.id === productId && (item.sizeId || '250') === size)
    if (existing) existing.qty = nextQty
    else items.push({ id: productId, qty: nextQty, sizeId: size })
  }
  write(items)
  return items
}

export function removeFromCart(productId, sizeId = '250') {
  const size = sizeId || '250'
  const items = read().filter((item) => !(item.id === productId && (item.sizeId || '250') === size))
  write(items)
  return items
}

export function clearCart() {
  write([])
  return []
}

export function subscribeCart(callback) {
  const handler = () => callback()
  window.addEventListener(EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

export { lineKey }
