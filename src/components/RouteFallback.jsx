/** Layout-shaped route suspense fallback — not a centered spinner. */
export default function RouteFallback() {
  return (
    <div className="ak-route-skel" aria-busy="true" aria-live="polite">
      <div className="ak-route-skel__hero" />
      <div className="ak-route-skel__grid">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="ak-route-skel__row" />
      <div className="ak-route-skel__row" />
      <div className="ak-route-skel__row" />
    </div>
  )
}
