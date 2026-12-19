import { useEffect, useState } from 'react'
import { subscribeLoad } from '../../lib/async'
import { AdminService } from '../../services'

/**
 * Admin page load helper.
 * - If we already have cached/prefetched data → ready immediately (show real rows)
 * - Otherwise keep skeleton until the fetch finishes — never flash an empty table
 *   and pretend the page is "done".
 * - `live: true` → silent soft refresh only when an order event arrives (admin only).
 *   Default is off so other admin pages / the storefront stay quiet.
 */
export function useAdminPageLoad(load, deps = [], { initialReady = false, live = false } = {}) {
  const [ready, setReady] = useState(initialReady)

  useEffect(() => {
    let alive = true

    const stop = subscribeLoad(
      (cb) => {
        if (import.meta.env.VITE_SUPABASE_URL) {
          return live ? AdminService.subscribeLive(cb) : () => {}
        }
        return AdminService.subscribe(cb)
      },
      async () => {
        try {
          await load()
        } finally {
          if (alive) setReady(true)
        }
      },
      live ? 600 : 250,
    )

    return () => {
      alive = false
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls deps
  }, deps)

  return ready
}

export default useAdminPageLoad
