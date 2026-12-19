import { useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * CSS page enter (opacity + rise). Scrolls main content to top without
 * disturbing sidebar scroll position.
 */
export function PageTransition({ children, className = '' }) {
  const rootRef = useRef(null)
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    const adminMain = document.querySelector('.ak-admin__main')
    // Instant jump — perceived as snappy, not a floating smooth scroll.
    if (adminMain) adminMain.scrollTop = 0
    else window.scrollTo(0, 0)

    const el = rootRef.current
    if (!el || prefersReducedMotion()) return undefined

    // Retrigger CSS enter on every pathname change.
    el.classList.remove('ak-page-transition--run')
    // force reflow
    void el.offsetWidth
    el.classList.add('ak-page-transition--run')
    return undefined
  }, [pathname])

  return (
    <div ref={rootRef} className={`ak-page-transition ak-page-transition--run ${className}`.trim()}>
      {children}
    </div>
  )
}

/** Animate nested route pages without remounting parent chrome (nav/sidebar). */
export function AnimatedOutlet() {
  const { pathname } = useLocation()
  return (
    <PageTransition key={pathname}>
      <Outlet />
    </PageTransition>
  )
}

export default PageTransition
