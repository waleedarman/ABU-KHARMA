/** Race a promise against a timeout; never hang the UI forever. */
export function withTimeout(promise, ms = 10000, fallback = undefined) {
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Debounce + single-flight wrapper for subscribe(load) loops. */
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
  const unsub = subscribe(() => {
    if (!alive) return
    clearTimeout(timer)
    timer = setTimeout(run, debounceMs)
  })

  return () => {
    alive = false
    clearTimeout(timer)
    unsub?.()
  }
}
