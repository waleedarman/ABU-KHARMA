/**
 * B2C abandoned cart recovery — syncs local cart snapshots to Supabase when possible.
 */
import { supabase } from '../lib/supabaseClient'
import { getCart, getCartLastActivity, subscribeCart } from '../shop/cart'
import { CartService } from './CartService'
import { AuthService } from './AuthService'
import { ReferralService } from './ReferralService'

const GUEST_KEY = 'abu-kharma-cart-guest'
const DISMISS_KEY = 'abu-kharma-cart-reminder-dismiss'
const CART_ID_KEY = 'abu-kharma-cart-remote-id'

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function guestKey() {
  try {
    let key = localStorage.getItem(GUEST_KEY)
    if (!key) {
      key = `g_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
      localStorage.setItem(GUEST_KEY, key)
    }
    return key
  } catch {
    return null
  }
}

function mapCart(row) {
  if (!row) return null
  return {
    id: row.id,
    userId: row.user_id,
    guestKey: row.guest_key,
    items: Array.isArray(row.items) ? row.items : [],
    subtotalCents: Number(row.subtotal_cents) || 0,
    status: row.status,
    lastActivityAt: row.last_activity_at,
    abandonedAt: row.abandoned_at,
    recoveredAt: row.recovered_at,
    recoveredOrderId: row.recovered_order_id,
    isDemo: Boolean(row.is_demo),
    meta: row.meta || {},
  }
}

let syncTimer = null
let started = false

export const AbandonedCartService = {
  getLocalCartId() {
    try {
      return localStorage.getItem(CART_ID_KEY) || null
    } catch {
      return null
    }
  },

  setLocalCartId(id) {
    try {
      if (id) localStorage.setItem(CART_ID_KEY, id)
      else localStorage.removeItem(CART_ID_KEY)
    } catch {
      // ignore
    }
  },

  dismissReminder(hours = 6) {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + hours * 3600000))
    } catch {
      // ignore
    }
  },

  isReminderDismissed() {
    try {
      const until = Number(localStorage.getItem(DISMISS_KEY) || 0)
      return until > Date.now()
    } catch {
      return false
    }
  },

  clearDismiss() {
    try {
      localStorage.removeItem(DISMISS_KEY)
    } catch {
      // ignore
    }
  },

  async syncNow() {
    if (!remoteEnabled()) return null
    const raw = getCart()
    const summary = await CartService.getSummary()
    const items = (summary.lines || raw || []).map((line) => ({
      product_id: line.productId || line.id,
      size_id: String(line.sizeId || '250'),
      qty: Math.max(0, Math.floor(Number(line.qty) || 0)),
      name: line.name || '',
      unit_price: Number(line.unitPrice) || 0,
    }))
    const subtotalCents = Math.round(Number(summary.subtotal || 0) * 100)
    const loggedIn = AuthService.isB2CLoggedIn()
    const { data, error } = await supabase.rpc('cart_upsert_snapshot', {
      p_items: items.filter((i) => i.qty > 0),
      p_subtotal_cents: subtotalCents,
      p_guest_key: loggedIn ? null : guestKey(),
      p_cart_id: this.getLocalCartId(),
    })
    if (error) {
      console.warn('[AbandonedCart] sync failed', error.message)
      return null
    }
    if (data?.id) this.setLocalCartId(data.id)
    return mapCart(data)
  },

  startAutoSync() {
    if (started || typeof window === 'undefined') return () => {}
    started = true
    const schedule = () => {
      clearTimeout(syncTimer)
      syncTimer = setTimeout(() => {
        this.syncNow().catch(() => {})
      }, 800)
    }
    schedule()
    const unsub = subscribeCart(schedule)
    return () => {
      started = false
      clearTimeout(syncTimer)
      unsub?.()
    }
  },

  async getReminderState() {
    const settings = await ReferralService.getSettings()
    if (!settings.cartRecoveryEnabled) return { show: false }
    if (this.isReminderDismissed()) return { show: false }

    const local = getCart()
    if (!local.length) return { show: false }

    await supabase.rpc('cart_mark_abandoned').catch(() => {})

    let remote = null
    if (remoteEnabled()) {
      const loggedIn = AuthService.isB2CLoggedIn()
      if (loggedIn) {
        const { data } = await supabase
          .from('abandoned_carts')
          .select('*')
          .eq('status', 'abandoned')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        remote = mapCart(data)
      } else {
        const gk = guestKey()
        const { data } = await supabase
          .from('abandoned_carts')
          .select('*')
          .eq('guest_key', gk)
          .eq('status', 'abandoned')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        remote = mapCart(data)
      }
    }

    const summary = await CartService.getSummary()
    const idleMs = Math.max(1, settings.cartAbandonMinutes) * 60 * 1000
    const last = getCartLastActivity()
    const locallyAbandoned = local.length > 0 && last > 0 && Date.now() - last >= idleMs
    const show = Boolean(remote) || locallyAbandoned
    if (!show) return { show: false }

    return {
      show: true,
      remote,
      lines: summary.lines,
      subtotal: summary.subtotal,
      subtotalLabel: summary.subtotalLabel,
      settings,
      recoveryCouponEnabled: settings.recoveryCouponEnabled,
      recoveryPercent: settings.recoveryCouponPercent,
    }
  },

  async markRecovered(orderId) {
    const cartId = this.getLocalCartId()
    if (!remoteEnabled() || !cartId || !orderId) return { ok: false }
    const { data, error } = await supabase.rpc('cart_mark_recovered', {
      p_cart_id: cartId,
      p_order_id: orderId,
    })
    if (error) return { ok: false, reason: error.message }
    this.clearDismiss()
    return { ok: true, cart: mapCart(data) }
  },

  async claimRecoveryCoupon() {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    if (!AuthService.isB2CLoggedIn()) return { ok: false, reason: 'auth' }
    const { data, error } = await supabase.rpc('create_recovery_coupon')
    if (error) return { ok: false, reason: error.message }
    return data || { ok: false }
  },

  async adminList({ status } = {}) {
    if (!remoteEnabled()) return []
    try {
      await supabase.rpc('cart_mark_abandoned')
    } catch {
      // ignore — mark-abandoned is best-effort before listing
    }
    let q = supabase.from('abandoned_carts').select('*').order('updated_at', { ascending: false }).limit(80)
    if (status && status !== 'all') q = q.eq('status', status)
    const { data, error } = await q
    if (error) {
      console.warn('[AbandonedCart] admin list', error.message)
      return []
    }
    return (data || []).map(mapCart)
  },

  async adminStats({ from, to } = {}) {
    if (!remoteEnabled()) return null
    let q = supabase.from('growth_demo_stats').select('*').order('day', { ascending: true })
    if (from) q = q.gte('day', from)
    if (to) q = q.lte('day', to)
    const { data: demo } = await q
    const carts = await this.adminList()
    const demoRows = demo || []
    const abandoned = carts.filter((c) => c.status === 'abandoned')
    const recovered = carts.filter((c) => c.status === 'recovered')
    const productFreq = {}
    for (const cart of abandoned) {
      for (const item of cart.items || []) {
        const key = `${item.product_id || item.productId}|${item.size_id || item.sizeId}`
        productFreq[key] = (productFreq[key] || 0) + (Number(item.qty) || 1)
      }
    }
    return {
      demo: demoRows,
      totals: {
        abandoned: demoRows.reduce((s, r) => s + (r.abandoned_count || 0), 0),
        abandonedValue: demoRows.reduce((s, r) => s + (r.abandoned_value_cents || 0), 0) / 100,
        recovered: demoRows.reduce((s, r) => s + (r.recovered_count || 0), 0),
        recoveredRevenue: demoRows.reduce((s, r) => s + (r.recovered_revenue_cents || 0), 0) / 100,
        liveAbandoned: abandoned.length,
        liveRecovered: recovered.length,
        liveAbandonedValue: abandoned.reduce((s, c) => s + c.subtotalCents, 0) / 100,
        liveRecoveredRevenue: recovered.reduce((s, c) => s + c.subtotalCents, 0) / 100,
      },
      recoveryRate: (() => {
        const a = demoRows.reduce((s, r) => s + (r.abandoned_count || 0), 0)
        const r = demoRows.reduce((s, r) => s + (r.recovered_count || 0), 0)
        return a > 0 ? r / a : 0
      })(),
      topProducts: Object.entries(productFreq)
        .map(([k, qty]) => {
          const [productId, sizeId] = k.split('|')
          return { productId, sizeId, qty }
        })
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 8),
      carts,
    }
  },
}

export default AbandonedCartService
