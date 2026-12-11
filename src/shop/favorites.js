const KEY = 'abu-kharma-favorites'

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function write(ids) {
  localStorage.setItem(KEY, JSON.stringify(ids))
}

export function getFavorites() {
  return read()
}

export function isFavorite(productId) {
  return read().includes(productId)
}

export function toggleFavorite(productId) {
  const current = read()
  const next = current.includes(productId)
    ? current.filter((id) => id !== productId)
    : [...current, productId]
  write(next)
  return next.includes(productId)
}
