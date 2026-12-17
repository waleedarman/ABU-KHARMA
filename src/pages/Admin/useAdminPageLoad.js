import { useEffect, useState } from 'react'
import { subscribeLoad } from '../../lib/async'
import { AdminService } from '../../services'

/**
 * Instant admin page open: ready from the first paint when cache/seed exists.
 * Remote fetch runs in the background; optional onFailsafe only if still empty.
 */
export function useAdminPageLoad(load, deps = [], { onFailsafe, initialReady = false } = {}) {
  const [ready, setReady] = useState(initialReady)

  useEffect(() => {
    let alive = true
    let failsafe = null

    if (!initialReady) {
      failsafe = setTimeout(() => {
        if (!alive) return
        try {
          onFailsafe?.()
        } catch (err) {
          console.warn('[useAdminPageLoad] failsafe', err)
        }
        setReady(true)
      }, 400)
    }

    const stop = subscribeLoad(
      (cb) => AdminService.subscribe(cb),
      async () => {
        try {
          await load()
        } finally {
          if (alive) setReady(true)
        }
      },
    )

    return () => {
      alive = false
      if (failsafe) clearTimeout(failsafe)
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls deps
  }, deps)

  return ready
}

export default useAdminPageLoad
