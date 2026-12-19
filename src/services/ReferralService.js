/**
 * B2C Refer-a-Friend — points ledger separate from loyalty stamps.
 * Pending invite codes persist 30 days (localStorage) across browse/signup/login.
 * Rewards bind to Supabase user id only — never guest checkout.
 * Pending points appear for the referrer once the referee places an eligible order;
 * balance unlocks after delivery via referral_credit_on_delivery.
 */
import { supabase } from '../lib/supabaseClient'

const REF_STORAGE = 'abu-kharma-referral-code'
const OPEN_SHARE_KEY = 'abu-kharma-open-refer-share'
const TOAST_SESSION_KEY = 'abu-kharma-referral-toasted'
const REF_TTL_MS = 30 * 24 * 60 * 60 * 1000

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function mapAccount(row) {
  if (!row) return null
  return {
    userId: row.user_id,
    code: row.code,
    pointsBalance: Number(row.points_balance) || 0,
    pointsEarned: Number(row.points_earned) || 0,
    pointsRedeemed: Number(row.points_redeemed) || 0,
    invitesSent: Number(row.invites_sent) || 0,
    signupsCount: Number(row.signups_count) || 0,
    successfulCount: Number(row.successful_count) || 0,
  }
}

function mapSettings(row) {
  const r = row || {}
  const coupon10 = Number(r.reward_coupon_10_points) || Number(r.reward_coupon_points) || 300
  return {
    referralEnabled: r.referral_enabled !== false,
    pointsPerReferral: Number(r.points_per_referral) || 100,
    rewardCouponPoints: coupon10,
    rewardCouponPercent: Number(r.reward_coupon_percent) || 10,
    rewardCoupon10Points: coupon10,
    rewardCoupon20Points: Number(r.reward_coupon_20_points) || 600,
    rewardCoupon50Points: Number(r.reward_coupon_50_points) || 1000,
    rewardFreeProductPoints: Number(r.reward_free_product_points) || 500,
    freeProductId: r.free_product_id || 'black-seed-oil',
    freeSizeId: r.free_size_id || '250',
    cartAbandonMinutes: Number(r.cart_abandon_minutes) || 30,
    cartRecoveryEnabled: r.cart_recovery_enabled !== false,
    recoveryCouponEnabled: Boolean(r.recovery_coupon_enabled),
    recoveryCouponPercent: Number(r.recovery_coupon_percent) || 5,
    recoveryCouponCodePrefix: r.recovery_coupon_code_prefix || 'COMEBACK',
  }
}

function mapAttribution(row, pointsPerReferral) {
  const rewarded = Boolean(row.rewarded_at)
  const hasPendingOrder = Boolean(row.pending_order_id)
  let status = 'awaiting_order'
  if (rewarded) status = 'rewarded'
  else if (hasPendingOrder) status = 'pending_delivery'

  return {
    refereeUserId: row.referee_user_id,
    code: row.code,
    createdAt: row.created_at,
    rewardedAt: row.rewarded_at,
    rewardedOrderId: row.rewarded_order_id,
    pendingOrderId: row.pending_order_id || null,
    pendingAt: row.pending_at || null,
    status,
    // Pending points only after an eligible member order — redeemable after delivery.
    pendingPoints: rewarded || !hasPendingOrder ? 0 : Number(pointsPerReferral) || 100,
  }
}

function inviteUrl(code) {
  const q = `ref=${encodeURIComponent(code)}`
  if (typeof window === 'undefined') return `/?${q}`
  return `${window.location.origin}/?${q}`
}

function readStoredInvite() {
  try {
    const raw = localStorage.getItem(REF_STORAGE)
    if (raw) {
      if (raw.startsWith('{')) {
        const parsed = JSON.parse(raw)
        const code = String(parsed?.code || '').trim().toUpperCase()
        const expiresAt = Number(parsed?.expiresAt) || 0
        if (!code) return null
        if (expiresAt && Date.now() > expiresAt) {
          localStorage.removeItem(REF_STORAGE)
          return null
        }
        return {
          code,
          expiresAt: expiresAt || Date.now() + REF_TTL_MS,
          firstName: String(parsed?.firstName || '').trim() || '',
        }
      }
      const code = String(raw).trim().toUpperCase()
      return code ? { code, expiresAt: Date.now() + REF_TTL_MS, firstName: '' } : null
    }
  } catch {
    // ignore
  }
  try {
    const legacy = sessionStorage.getItem(REF_STORAGE)
    if (legacy) {
      const code = String(legacy).trim().toUpperCase()
      if (code) {
        const invite = { code, expiresAt: Date.now() + REF_TTL_MS, firstName: '' }
        try {
          localStorage.setItem(REF_STORAGE, JSON.stringify(invite))
        } catch {
          // ignore
        }
        return invite
      }
    }
  } catch {
    // ignore
  }
  return null
}

function writeStoredInvite({ code, firstName = '', expiresAt } = {}) {
  const clean = String(code || '').trim().toUpperCase()
  if (!clean) return null
  const invite = {
    code: clean,
    expiresAt: Number(expiresAt) || Date.now() + REF_TTL_MS,
    firstName: String(firstName || '').trim(),
  }
  try {
    localStorage.setItem(REF_STORAGE, JSON.stringify(invite))
  } catch {
    // ignore
  }
  try {
    sessionStorage.setItem(REF_STORAGE, clean)
  } catch {
    // ignore
  }
  return invite
}

function fill(template, vars = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''))
}

export const ReferralService = {
  rememberPendingCode(code, meta = {}) {
    const existing = readStoredInvite()
    const clean = String(code || '').trim().toUpperCase()
    if (!clean) return null
    return writeStoredInvite({
      code: clean,
      firstName: meta.firstName ?? existing?.firstName ?? '',
      expiresAt: Date.now() + REF_TTL_MS,
    })
  },

  peekPendingCode() {
    return readStoredInvite()?.code || ''
  },

  peekPendingInvite() {
    return readStoredInvite()
  },

  hasPendingCode() {
    return Boolean(this.peekPendingCode())
  },

  clearPendingCode() {
    try {
      localStorage.removeItem(REF_STORAGE)
    } catch {
      // ignore
    }
    try {
      sessionStorage.removeItem(REF_STORAGE)
    } catch {
      // ignore
    }
  },

  /** Capture ?ref= / ?referral= from any route (browse without forcing signup). */
  captureFromSearch(search) {
    try {
      const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''))
      const ref = params.get('ref') || params.get('referral')
      if (!ref) return { captured: false, code: '' }
      const prev = this.peekPendingCode()
      const clean = String(ref).trim().toUpperCase()
      this.rememberPendingCode(clean)
      return { captured: true, code: clean, isNew: prev !== clean }
    } catch {
      return { captured: false, code: '' }
    }
  },

  async lookupInvite(code) {
    const clean = String(code || '').trim().toUpperCase()
    if (!clean) return { ok: false, reason: 'empty' }
    if (!remoteEnabled()) {
      return { ok: true, code: clean, firstName: '' }
    }
    const { data, error } = await supabase.rpc('referral_lookup_invite', { p_code: clean })
    if (error) return { ok: false, reason: error.message }
    return data || { ok: false }
  },

  /**
   * Persist invite from URL, validate, store first name, and decide if a toast should show.
   * Does not force signup — browsing continues with a 30-day stored code.
   */
  async captureInviteFromSearch(search) {
    const captured = this.captureFromSearch(search)
    if (!captured.captured || !captured.code) {
      return { ok: false, showToast: false }
    }

    const lookup = await this.lookupInvite(captured.code)
    if (!lookup?.ok) {
      // Keep raw code so checkout can still try apply; no toast for invalid.
      return { ok: false, code: captured.code, reason: lookup?.reason || 'invalid', showToast: false }
    }

    this.rememberPendingCode(lookup.code || captured.code, { firstName: lookup.firstName || '' })

    let showToast = false
    try {
      const toasted = sessionStorage.getItem(TOAST_SESSION_KEY)
      if (toasted !== lookup.code) {
        sessionStorage.setItem(TOAST_SESSION_KEY, lookup.code)
        showToast = true
      }
    } catch {
      showToast = true
    }

    return {
      ok: true,
      code: lookup.code,
      firstName: lookup.firstName || '',
      showToast,
    }
  },

  markOpenShareAfterAuth() {
    try {
      sessionStorage.setItem(OPEN_SHARE_KEY, '1')
    } catch {
      // ignore
    }
  },

  consumeOpenShareAfterAuth() {
    try {
      const v = sessionStorage.getItem(OPEN_SHARE_KEY)
      sessionStorage.removeItem(OPEN_SHARE_KEY)
      return v === '1'
    } catch {
      return false
    }
  },

  inviteLoginNext() {
    return '/konto?tab=refer&share=1'
  },

  formatInviteActiveMessage(template, namedTemplate, firstName) {
    const name = String(firstName || '').trim()
    if (name && namedTemplate) return fill(namedTemplate, { name })
    return template || ''
  },

  async getSettings() {
    if (!remoteEnabled()) {
      return mapSettings({})
    }
    const { data } = await supabase.from('growth_settings').select('*').eq('id', 'default').maybeSingle()
    return mapSettings(data)
  },

  async ensureAccount() {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { data, error } = await supabase.rpc('referral_ensure_account')
    if (error) return { ok: false, reason: error.message }
    return { ok: true, account: mapAccount(data) }
  },

  async getDashboard() {
    const settings = await this.getSettings()
    if (!remoteEnabled()) {
      return {
        settings,
        account: null,
        ledger: [],
        coupons: [],
        attributions: [],
        inviteUrl: '',
        pendingPoints: 0,
      }
    }
    const ensured = await this.ensureAccount()
    const account = ensured.account
    if (!ensured.ok) {
      return {
        settings,
        account: null,
        ledger: [],
        coupons: [],
        attributions: [],
        inviteUrl: '',
        pendingPoints: 0,
        ensureError: ensured.reason,
      }
    }
    const [{ data: ledger }, { data: coupons }, { data: attributions }] = await Promise.all([
      supabase.from('referral_ledger').select('*').order('created_at', { ascending: false }).limit(40),
      supabase.from('promo_coupons').select('*').eq('source', 'referral').order('created_at', { ascending: false }).limit(20),
      supabase
        .from('referral_attributions')
        .select('referee_user_id, code, created_at, rewarded_at, rewarded_order_id, pending_order_id, pending_at')
        .eq('referrer_user_id', account?.userId || '00000000-0000-0000-0000-000000000000')
        .order('created_at', { ascending: false })
        .limit(40),
    ])
    const mappedAttrs = (attributions || []).map((a) => mapAttribution(a, settings.pointsPerReferral))
    const pendingPoints = mappedAttrs.reduce((s, a) => s + (a.pendingPoints || 0), 0)
    return {
      settings,
      account,
      ledger: ledger || [],
      coupons: (coupons || []).map((c) => ({
        id: c.id,
        code: c.code,
        kind: c.kind,
        percent: c.percent,
        productId: c.product_id,
        sizeId: c.size_id,
        status: c.status,
        usedAt: c.used_at,
        createdAt: c.created_at,
      })),
      attributions: mappedAttrs,
      pendingPoints,
      inviteUrl: account?.code ? inviteUrl(account.code) : '',
    }
  },

  /** Referee-side: whether current user already has an attribution (invite active). */
  async getMyAttribution() {
    if (!remoteEnabled()) return null
    const { data: sessionData } = await supabase.auth.getSession()
    const uid = sessionData?.session?.user?.id
    if (!uid) return null
    const { data } = await supabase
      .from('referral_attributions')
      .select('referee_user_id, referrer_user_id, code, created_at, rewarded_at, rewarded_order_id, pending_order_id')
      .eq('referee_user_id', uid)
      .maybeSingle()
    if (!data) return null
    return {
      code: data.code,
      createdAt: data.created_at,
      rewardedAt: data.rewarded_at,
      pendingOrderId: data.pending_order_id || null,
      status: data.rewarded_at ? 'rewarded' : 'active',
    }
  },

  async applyPendingCode() {
    const code = this.peekPendingCode()
    if (!code || !remoteEnabled()) return { ok: false, reason: 'none' }
    const { data, error } = await supabase.rpc('referral_apply_code', { p_code: code })
    if (error) return { ok: false, reason: error.message }
    // Keep code until successfully attributed so guest→login still works within 30 days.
    if (data?.ok) this.clearPendingCode()
    if (data?.reason === 'already_attributed' || data?.reason === 'self_referral') {
      this.clearPendingCode()
    }
    return data || { ok: false }
  },

  async applyCode(code) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { data, error } = await supabase.rpc('referral_apply_code', { p_code: code })
    if (error) return { ok: false, reason: error.message }
    return data || { ok: false }
  },

  async redeem(kind) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { data, error } = await supabase.rpc('referral_redeem_reward', { p_kind: kind })
    if (error) return { ok: false, reason: error.message }
    return data || { ok: false }
  },

  async validateCoupon(code) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { data, error } = await supabase.rpc('promo_validate_coupon', { p_code: code })
    if (error) return { ok: false, reason: error.message }
    return data || { ok: false }
  },

  async markCouponUsed(code, orderId) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { data, error } = await supabase.rpc('promo_mark_used', { p_code: code, p_order_id: orderId })
    if (error) return { ok: false, reason: error.message }
    return data || { ok: false }
  },

  async adminStats({ from, to } = {}) {
    if (!remoteEnabled()) return null
    let q = supabase.from('growth_demo_stats').select('*').order('day', { ascending: true })
    if (from) q = q.gte('day', from)
    if (to) q = q.lte('day', to)
    const { data: demo } = await q
    const [{ data: accounts }, { data: coupons }, { data: attrs }] = await Promise.all([
      supabase.from('referral_accounts').select('*').order('successful_count', { ascending: false }).limit(20),
      supabase.from('promo_coupons').select('*').eq('source', 'referral').limit(50),
      supabase.from('referral_attributions').select('*').limit(100),
    ])
    const demoRows = demo || []
    const liveSuccess = (attrs || []).filter((a) => a.rewarded_at).length
    const liveSignups = (attrs || []).length
    const livePointsIssued = (accounts || []).reduce((s, a) => s + (Number(a.points_earned) || 0), 0)
    const livePointsRedeemed = (accounts || []).reduce((s, a) => s + (Number(a.points_redeemed) || 0), 0)
    const demoInvites = demoRows.reduce((s, r) => s + (r.referral_invites || 0), 0)
    const demoSignups = demoRows.reduce((s, r) => s + (r.referral_signups || 0), 0)
    const demoSuccess = demoRows.reduce((s, r) => s + (r.referral_success || 0), 0)
    const demoPointsIssued = demoRows.reduce((s, r) => s + (r.referral_points_issued || 0), 0)
    const demoPointsRedeemed = demoRows.reduce((s, r) => s + (r.referral_points_redeemed || 0), 0)
    return {
      demo: demoRows,
      totals: {
        invites: Math.max(demoInvites, liveSignups),
        signups: Math.max(demoSignups, liveSignups),
        success: Math.max(demoSuccess, liveSuccess),
        revenue: demoRows.reduce((s, r) => s + (r.referral_revenue_cents || 0), 0) / 100,
        pointsIssued: Math.max(demoPointsIssued, livePointsIssued),
        pointsRedeemed: Math.max(demoPointsRedeemed, livePointsRedeemed),
        liveAccounts: accounts?.length || 0,
        liveSuccess,
        couponsUsed: (coupons || []).filter((c) => c.status === 'used').length,
      },
      leaders: (accounts || []).map(mapAccount),
      coupons: coupons || [],
    }
  },

  async adminUpdateSettings(patch) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { data, error } = await supabase.rpc('admin_update_growth_settings', { p_patch: patch })
    if (error) return { ok: false, reason: error.message }
    return { ok: true, settings: mapSettings(data) }
  },
}

export default ReferralService
