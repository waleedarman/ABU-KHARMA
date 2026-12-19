/**
 * Tiny in-memory cache + single-flight for repeated reads.
 * Does not change API contracts — only perceived performance.
 */

const store = new Map()
const inflight = new Map()

export function debounce(fn, wait = 220) {
  let timer = 0
  function debounced(...args) {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => fn(...args), wait)
  }
  debounced.cancel = () => window.clearTimeout(timer)
  return debounced
}

/**
 * @template T
 * @param {string} key
 * @param {() => Promise<T>} loader
 * @param {{ ttlMs?: number }} [opts]
 * @returns {Promise<T>}
 */
export async function cachedRequest(key, loader, opts = {}) {
  const ttlMs = opts.ttlMs ?? 20_000
  const hit = store.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.value

  if (inflight.has(key)) return inflight.get(key)

  const pending = Promise.resolve()
    .then(loader)
    .then((value) => {
      store.set(key, { at: Date.now(), value })
      inflight.delete(key)
      return value
    })
    .catch((err) => {
      inflight.delete(key)
      throw err
    })

  inflight.set(key, pending)
  return pending
}

export function invalidateCache(prefix = '') {
  if (!prefix) {
    store.clear()
    return
  }
  for (const key of [...store.keys()]) {
    if (String(key).startsWith(prefix)) store.delete(key)
  }
}
