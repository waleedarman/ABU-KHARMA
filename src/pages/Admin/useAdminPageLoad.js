import { useEffect, useState } from 'react'
import { subscribeLoad } from '../../lib/async'
import { AdminService } from '../../services'

/**
 * Admin page load helper.
 * - If we already have cached/prefetched data → ready immediately (show real rows)
 * - Otherwise keep skeleton until the fetch finishes — never flash an empty table
 *   and pretend the page is "done".
 */
export function useAdminPageLoad(load, deps = [], { initialReady = false } = {}) {
  const [ready, setReady] = useState(initialReady)

  useEffect(() => {
    let alive = true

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
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls deps
  }, deps)

  return ready
}

export default useAdminPageLoad
