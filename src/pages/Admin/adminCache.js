/** In-memory admin list cache for instant first paint. */
const mem = new Map()

export function adminCacheGet(key, maxAgeMs = 60_000) {
  const hit = mem.get(key)
  if (!hit) return null
  if (Date.now() - hit.at > maxAgeMs) return null
  return hit.value
}

export function adminCacheSet(key, value) {
  mem.set(key, { at: Date.now(), value })
  return value
}

export function adminCachePeek(key) {
  return mem.get(key)?.value ?? null
}
