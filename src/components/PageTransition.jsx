import { useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP)

function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Light fade + rise when a route page opens.
 */
export function PageTransition({ children, className = '' }) {
  const rootRef = useRef(null)

  useGSAP(
    () => {
      const el = rootRef.current
      if (!el) return

      if (typeof window !== 'undefined') {
        const adminMain = document.querySelector('.ak-admin__main')
        const reduced = prefersReducedMotion()
        if (adminMain) {
          adminMain.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' })
        } else {
          window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' })
        }
      }

      if (prefersReducedMotion()) {
        gsap.set(el, { clearProps: 'opacity,transform,filter' })
        return
      }

      gsap.fromTo(
        el,
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.38,
          ease: 'power2.out',
        },
      )
    },
    { scope: rootRef },
  )

  return (
    <div ref={rootRef} className={`ak-page-transition ${className}`.trim()}>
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
