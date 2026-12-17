/** Default budget for remote reads — keep admin lists snappy (~1s feel). */
export const REMOTE_TIMEOUT_MS = 2000

/** Race a promise against a timeout; never hang the UI forever. */
export function withTimeout(promise, ms = REMOTE_TIMEOUT_MS, fallback = undefined) {
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms)
  })
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer))
}

/**
 * Debounce + single-flight wrapper for subscribe(load) loops.
 * In remote (Supabase) mode, mockDb chatter must not re-trigger full page loads —
 * pass `subscribe: () => () => {}` from the service, or rely on AdminService.subscribe
 * being a no-op when VITE_SUPABASE_URL is set.
 */
export function subscribeLoad(subscribe, load, debounceMs = 250) {
  let timer = null
  let running = false
  let queued = false
  let alive = true

  async function run() {
    if (!alive) return
    if (running) {
      queued = true
      return
    }
    running = true
    try {
      await load()
    } catch (err) {
      console.warn('[subscribeLoad]', err)
    } finally {
      running = false
      if (alive && queued) {
        queued = false
        run()
      }
    }
  }

  run()
  const unsub = typeof subscribe === 'function' ? subscribe(() => {
    if (!alive) return
    clearTimeout(timer)
    timer = setTimeout(run, debounceMs)
  }) : null

  return () => {
    alive = false
    clearTimeout(timer)
    unsub?.()
  }
}
