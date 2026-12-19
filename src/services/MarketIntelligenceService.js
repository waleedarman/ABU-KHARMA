/**
 * Market Intelligence — demo analytics layer + live DE inventory / transfers.
 * Demo sales never mutate operational stock or create sales documents.
 */
import { supabase } from '../lib/supabaseClient'
import { InventoryService } from './InventoryService'
import { StockTransferService, TRANSFER_STATUS } from './StockTransferService'
import { PRODUCTS, getSizesForProduct } from '../data/products'

const ANCHOR = '2026-12-18'
const LEAD_DAYS = 10
const SAFETY_DAYS = 7
const LOW_UNITS = 20
const CRITICAL_UNITS = 10

export const MI_CITIES = [
  { id: 'berlin', name: 'Berlin', weight: 1.35, offset: 1.0 },
  { id: 'hamburg', name: 'Hamburg', weight: 1.12, offset: 2.1 },
  { id: 'munich', name: 'Munich', weight: 1.22, offset: 3.2 },
  { id: 'frankfurt', name: 'Frankfurt', weight: 1.05, offset: 4.0 },
  { id: 'cologne', name: 'Cologne', weight: 0.98, offset: 5.1 },
  { id: 'stuttgart', name: 'Stuttgart', weight: 0.92, offset: 6.0 },
  { id: 'dusseldorf', name: 'Düsseldorf', weight: 0.88, offset: 7.2 },
  { id: 'leipzig', name: 'Leipzig', weight: 0.78, offset: 8.0 },
]

const SKUS = [
  { productId: 'black-seed-oil', sizeId: '250', unitCents: 1290, demand: 1.45, unitsPer: 1.2 },
  { productId: 'black-seed-oil', sizeId: '100', unitCents: 790, demand: 0.95, unitsPer: 1.0 },
  { productId: 'black-seed-oil', sizeId: '500', unitCents: 2290, demand: 0.72, unitsPer: 1.0 },
  { productId: 'gefiltert', sizeId: '250', unitCents: 1290, demand: 1.25, unitsPer: 1.15 },
  { productId: 'ungefiltert', sizeId: '250', unitCents: 1290, demand: 1.1, unitsPer: 1.1 },
  { productId: 'qizha-paste', sizeId: '200g', unitCents: 1490, demand: 0.85, unitsPer: 1.0 },
  { productId: 'gift-set', sizeId: 'set', unitCents: 3990, demand: 0.55, unitsPer: 1.0 },
]

function remoteEnabled() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function dayIso(d) {
  return d.toISOString().slice(0, 10)
}

function parseDay(iso) {
  return new Date(`${iso}T12:00:00`)
}

function addDays(iso, n) {
  const d = parseDay(iso)
  d.setDate(d.getDate() + n)
  return dayIso(d)
}

function clamp(n, a, b) {
  return Math.min(b, Math.max(a, n))
}

/** Deterministic local fallback matching SQL seed formulas. */
function generateLocalDaily() {
  const anchor = parseDay(ANCHOR)
  const rows = []
  for (let idx = 0; idx <= 89; idx += 1) {
    const d = new Date(anchor)
    d.setDate(d.getDate() - (89 - idx))
    const day = dayIso(d)
    for (const c of MI_CITIES) {
      for (const s of SKUS) {
        for (const [channel, chW] of [
          ['b2c', 1.0],
          ['b2b', 0.42],
        ]) {
          const wave = 1 + 0.18 * Math.sin((idx + c.offset) / 9)
          const week = 1 + 0.12 * (((idx % 7) - 3) / 3)
          const b2bBoost = channel === 'b2b' && idx % 5 === 0 ? 1.55 : channel === 'b2b' && idx % 5 === 0 ? 1.35 : 1
          const orderBoost = channel === 'b2b' && idx % 5 === 0 ? 1.35 : 1
          const base = c.weight * s.demand * chW * wave * week
          const orders = Math.max(0, Math.round(base * orderBoost))
          const units = Math.max(0, Math.round(base * s.unitsPer * b2bBoost))
          const revenue = Math.max(0, Math.round(units * s.unitCents))
          const newCustomers = Math.max(0, Math.round(c.weight * s.demand * chW * 0.45 * (1 + 0.1 * Math.sin((idx + c.offset) / 11))))
          const returning = Math.max(0, Math.round(c.weight * s.demand * chW * 0.55 * (1 + 0.08 * Math.cos((idx + c.offset) / 13))))
          rows.push({
            day,
            city: c.id,
            product_id: s.productId,
            size_id: s.sizeId,
            channel,
            orders_count: orders,
            units,
            revenue_cents: revenue,
            new_customers: newCustomers,
            returning_customers: returning,
          })
        }
      }
    }
  }
  return rows
}

function productLabel(productId) {
  return PRODUCTS.find((p) => p.id === productId)?.name || productId
}

function sizeLabel(productId, sizeId) {
  const product = PRODUCTS.find((p) => p.id === productId)
  const sizes = getSizesForProduct(product || { id: productId })
  return sizes.find((s) => String(s.id) === String(sizeId))?.label || String(sizeId)
}

function filterRange(rows, fromIso, toIso) {
  return rows.filter((r) => r.day >= fromIso && r.day <= toIso)
}

function sumField(rows, key) {
  return rows.reduce((s, r) => s + (Number(r[key]) || 0), 0)
}

function resolveRange(range, customFrom, customTo) {
  const to = ANCHOR
  if (range === 'custom' && customFrom && customTo) {
    return { from: customFrom, to: customTo <= to ? customTo : to, days: Math.max(1, Math.round((parseDay(customTo) - parseDay(customFrom)) / 86400000) + 1) }
  }
  const n = range === '7' ? 7 : range === '90' ? 90 : 30
  return { from: addDays(to, -(n - 1)), to, days: n }
}

function stockLevel({ available, daysCover }) {
  if (available <= CRITICAL_UNITS || (Number.isFinite(daysCover) && daysCover < 7)) return 'critical'
  if (available <= LOW_UNITS || (Number.isFinite(daysCover) && daysCover < 14)) return 'low'
  return 'healthy'
}

function mapCampaign(row) {
  if (!row) return null
  const budget = Number(row.budget_cents) || 0
  const revenue = Number(row.attributed_revenue_cents) || 0
  const conversions = Number(row.conversions) || 0
  const clicks = Number(row.clicks) || 0
  const impressions = Number(row.impressions) || 0
  const visits = Number(row.website_visits) || 0
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    influencer: row.influencer || '',
    budgetCents: budget,
    discountCode: row.discount_code || '',
    utmCampaign: row.utm_campaign || '',
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    status: row.status,
    impressions,
    clicks,
    websiteVisits: visits,
    conversions,
    attributedRevenueCents: revenue,
    isDemo: row.is_demo !== false,
    notes: row.notes || '',
    conversionRate: clicks > 0 ? conversions / clicks : 0,
    cac: conversions > 0 ? budget / conversions : null,
    roas: budget > 0 ? revenue / budget : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function loadDemoDaily(from, to) {
  if (!remoteEnabled()) return generateLocalDaily().filter((r) => r.day >= from && r.day <= to)
  const pageSize = 1000
  const all = []
  let offset = 0
  let errorMsg = null
  while (offset < 25000) {
    const { data, error } = await supabase
      .from('mi_demo_daily')
      .select('day,city,product_id,size_id,channel,orders_count,units,revenue_cents,new_customers,returning_customers')
      .gte('day', from)
      .lte('day', to)
      .order('day', { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (error) {
      errorMsg = error.message
      break
    }
    if (!data?.length) break
    all.push(...data)
    if (data.length < pageSize) break
    offset += pageSize
  }
  if (errorMsg || !all.length) {
    console.warn('[MI] demo daily fallback', errorMsg)
    return generateLocalDaily().filter((r) => r.day >= from && r.day <= to)
  }
  return all
}

async function loadLiveDaily(from, to) {
  if (!remoteEnabled()) return []
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id, created_at, total_cents, shipping_address, user_id, order_items(product_id, size_id, qty, line_total_cents)')
    .gte('created_at', `${from}T00:00:00`)
    .lte('created_at', `${to}T23:59:59`)
    .limit(500)
  if (error || !orders?.length) return []

  const cityMap = {
    berlin: 'berlin',
    hamburg: 'hamburg',
    münchen: 'munich',
    munich: 'munich',
    frankfurt: 'frankfurt',
    köln: 'cologne',
    cologne: 'cologne',
    stuttgart: 'stuttgart',
    düsseldorf: 'dusseldorf',
    dusseldorf: 'dusseldorf',
    leipzig: 'leipzig',
  }

  const byKey = new Map()
  for (const order of orders) {
    const day = String(order.created_at || '').slice(0, 10)
    const cityRaw = String(order.shipping_address?.city || order.shipping_address?.City || '').trim().toLowerCase()
    const city = cityMap[cityRaw] || 'berlin'
    const items = order.order_items || []
    for (const item of items) {
      const key = `${day}|${city}|${item.product_id}|${item.size_id}|b2c`
      const prev = byKey.get(key) || {
        day,
        city,
        product_id: item.product_id,
        size_id: String(item.size_id),
        channel: 'b2c',
        orders_count: 0,
        units: 0,
        revenue_cents: 0,
        new_customers: 0,
        returning_customers: 0,
      }
      prev.orders_count += 1
      prev.units += Number(item.qty) || 0
      prev.revenue_cents += Number(item.line_total_cents) || 0
      byKey.set(key, prev)
    }
  }
  return [...byKey.values()]
}

async function loadInventoryMaps() {
  const de = {}
  const ps = {}
  for (const product of PRODUCTS) {
    const sizes = getSizesForProduct(product)
    const ids = sizes.map((s) => s.id)
    const [deMap, psMap] = await Promise.all([
      InventoryService.getStockMap(product.id, ids, 'de'),
      InventoryService.getStockMap(product.id, ids, 'ps'),
    ])
    de[product.id] = deMap
    ps[product.id] = psMap
  }
  return { de, ps }
}

function incomingBySku(transfers) {
  const map = {}
  for (const tr of transfers || []) {
    if (![TRANSFER_STATUS.READY, TRANSFER_STATUS.TRANSIT].includes(tr.status)) continue
    for (const item of tr.items || []) {
      const key = `${item.product_id || item.productId}|${item.size_id || item.sizeId}`
      map[key] = (map[key] || 0) + (Number(item.qty) || 0)
    }
  }
  return map
}

function customerSessionsProxy(rows) {
  // Customers are city-day attributes, not per SKU — take max across products then sum.
  const byCityDay = new Map()
  for (const r of rows || []) {
    const key = `${r.city || ''}|${r.day || ''}`
    const prev = byCityDay.get(key) || { newC: 0, ret: 0 }
    prev.newC = Math.max(prev.newC, Number(r.new_customers) || 0)
    prev.ret = Math.max(prev.ret, Number(r.returning_customers) || 0)
    byCityDay.set(key, prev)
  }
  let customers = 0
  for (const v of byCityDay.values()) customers += v.newC + v.ret
  return customers
}

function computeKpis(rows, prevRows, inventory, demandRows) {
  const revenue = sumField(rows, 'revenue_cents') / 100
  const orders = sumField(rows, 'orders_count')
  const prevRevenue = sumField(prevRows, 'revenue_cents') / 100
  const growth = prevRevenue > 0 ? (revenue - prevRevenue) / prevRevenue : null
  // Session proxy: unique city-day customers × visits, floored so conversion stays realistic (<100%).
  const customers = customerSessionsProxy(rows)
  const sessionsProxy = Math.max(Math.round(customers * 4), Math.round(orders * 2.6), 1)
  const conversion = Math.min(1, orders / sessionsProxy)
  let deUnits = 0
  let atRisk = 0
  for (const row of demandRows) {
    deUnits += row.available
    if (row.level !== 'healthy') atRisk += 1
  }
  return {
    revenue,
    orders,
    growth,
    conversion,
    deUnits,
    atRiskSkus: atRisk,
  }
}

function computeDemand(rows, inventory, incoming, rangeDays) {
  const end = ANCHOR
  const recentFrom = addDays(end, -13)
  const midFrom = addDays(end, -6)
  const prevFrom = addDays(end, -13)
  const prevTo = addDays(end, -7)

  const skus = []
  for (const product of PRODUCTS) {
    for (const size of getSizesForProduct(product)) {
      const productId = product.id
      const sizeId = String(size.id)
      const key = `${productId}|${sizeId}`
      const skuRows = rows.filter((r) => r.product_id === productId && String(r.size_id) === sizeId)
      const recent = skuRows.filter((r) => r.day >= midFrom)
      const earlier = skuRows.filter((r) => r.day >= prevFrom && r.day <= prevTo)
      const units14 = sumField(
        skuRows.filter((r) => r.day >= recentFrom),
        'units',
      )
      const avgDaily = units14 / 14
      const avgRecent7 = sumField(recent, 'units') / 7
      const avgPrev7 = sumField(earlier, 'units') / 7
      const growth = avgPrev7 > 0 ? (avgRecent7 - avgPrev7) / avgPrev7 : 0
      const available = Number(inventory.de?.[productId]?.[sizeId] ?? 0)
      const reserved = 0
      const sellable = available
      const inbound = Number(incoming[key] || 0)
      const projectedDaily = Math.max(0.05, avgDaily * (1 + clamp(growth, -0.5, 0.8) * 0.5))
      const daysCover = projectedDaily > 0 ? sellable / projectedDaily : Infinity
      const stockoutDay =
        Number.isFinite(daysCover) && daysCover < 365 ? addDays(end, Math.floor(daysCover)) : null
      const suggested = Math.max(
        0,
        Math.ceil(projectedDaily * (LEAD_DAYS + SAFETY_DAYS) - sellable - inbound),
      )
      const level = stockLevel({ available: sellable, daysCover })
      const demandLevel = avgDaily >= 4 ? 'high' : avgDaily >= 1.5 ? 'medium' : 'low'

      // History + 30d forecast series (national)
      const history = []
      for (let i = 29; i >= 0; i -= 1) {
        const day = addDays(end, -i)
        const u = sumField(
          skuRows.filter((r) => r.day === day),
          'units',
        )
        history.push({ day, actual: u, forecast: null })
      }
      const forecast = []
      let cursor = sellable
      for (let i = 1; i <= 30; i += 1) {
        const day = addDays(end, i)
        const f = Math.round(projectedDaily * (1 + growth * 0.01 * i) * 10) / 10
        cursor = Math.max(0, cursor - f)
        if (i === LEAD_DAYS) cursor += inbound
        forecast.push({ day, actual: null, forecast: f, stock: cursor })
      }

      skus.push({
        productId,
        sizeId,
        name: productLabel(productId),
        sizeLabel: sizeLabel(productId, sizeId),
        available,
        reserved,
        sellable,
        avgDaily: Math.round(avgDaily * 100) / 100,
        inbound,
        daysCover: Number.isFinite(daysCover) ? Math.round(daysCover * 10) / 10 : null,
        stockoutDay,
        demandLevel,
        level,
        suggested,
        growth: Math.round(growth * 1000) / 1000,
        series: [...history, ...forecast],
      })
    }
  }

  skus.sort((a, b) => {
    const rank = { critical: 0, low: 1, healthy: 2 }
    return (rank[a.level] ?? 9) - (rank[b.level] ?? 9) || b.avgDaily - a.avgDaily
  })

  const recommendations = []
  for (const sku of skus.slice(0, 12)) {
    if (sku.growth > 0.12 && sku.avgDaily >= 1) {
      recommendations.push({
        id: `rise-${sku.productId}-${sku.sizeId}`,
        tone: 'info',
        productId: sku.productId,
        sizeId: sku.sizeId,
        qty: Math.max(sku.suggested, Math.ceil(sku.avgDaily * 14)),
        kind: 'rising',
        params: { name: sku.name, size: sku.sizeLabel, growth: Math.round(sku.growth * 100) },
      })
    }
    if (sku.inbound > 0 && sku.daysCover != null && sku.daysCover < LEAD_DAYS) {
      recommendations.push({
        id: `gap-${sku.productId}-${sku.sizeId}`,
        tone: 'warn',
        productId: sku.productId,
        sizeId: sku.sizeId,
        qty: sku.suggested || Math.ceil(sku.avgDaily * (LEAD_DAYS + SAFETY_DAYS)),
        kind: 'gap',
        params: { name: sku.name, size: sku.sizeLabel, days: sku.daysCover },
      })
    }
    if (sku.suggested > 0 && (sku.level === 'critical' || sku.level === 'low')) {
      recommendations.push({
        id: `repl-${sku.productId}-${sku.sizeId}`,
        tone: sku.level === 'critical' ? 'danger' : 'warn',
        productId: sku.productId,
        sizeId: sku.sizeId,
        qty: sku.suggested,
        kind: 'replenish',
        params: { name: sku.name, size: sku.sizeLabel, qty: sku.suggested },
      })
    }
  }

  return { skus, recommendations: recommendations.slice(0, 8), rangeDays }
}

function computeCityAnalytics(rows) {
  const maxRev = Math.max(1, ...MI_CITIES.map((c) => sumField(rows.filter((r) => r.city === c.id), 'revenue_cents')))
  const cities = MI_CITIES.map((c) => {
    const subset = rows.filter((r) => r.city === c.id)
    const orders = sumField(subset, 'orders_count')
    const revenue = sumField(subset, 'revenue_cents') / 100
    const newC = sumField(subset, 'new_customers')
    const ret = sumField(subset, 'returning_customers')
    const customers = newC + ret
    const bySku = {}
    for (const r of subset) {
      const k = `${r.product_id}|${r.size_id}`
      bySku[k] = (bySku[k] || 0) + (Number(r.units) || 0)
    }
    const top = Object.entries(bySku).sort((a, b) => b[1] - a[1])[0]
    const [topProductId, topSizeId] = top ? top[0].split('|') : ['', '']
    return {
      id: c.id,
      name: c.name,
      orders,
      customers,
      revenue,
      aov: orders > 0 ? revenue / orders : 0,
      topProductId,
      topSizeId,
      topProductLabel: topProductId ? `${productLabel(topProductId)} · ${sizeLabel(topProductId, topSizeId)}` : '—',
      repeatRate: customers > 0 ? ret / customers : 0,
      intensity: sumField(subset, 'revenue_cents') / maxRev,
      b2c: sumField(subset.filter((r) => r.channel === 'b2c'), 'revenue_cents') / 100,
      b2b: sumField(subset.filter((r) => r.channel === 'b2b'), 'revenue_cents') / 100,
    }
  }).sort((a, b) => b.revenue - a.revenue)

  const topProducts = {}
  for (const r of rows) {
    const k = `${r.product_id}|${r.size_id}`
    if (!topProducts[k]) {
      topProducts[k] = {
        productId: r.product_id,
        sizeId: r.size_id,
        label: `${productLabel(r.product_id)} · ${sizeLabel(r.product_id, r.size_id)}`,
        units: 0,
        revenue: 0,
      }
    }
    topProducts[k].units += Number(r.units) || 0
    topProducts[k].revenue += (Number(r.revenue_cents) || 0) / 100
  }

  const channel = {
    b2c: sumField(rows.filter((r) => r.channel === 'b2c'), 'revenue_cents') / 100,
    b2b: sumField(rows.filter((r) => r.channel === 'b2b'), 'revenue_cents') / 100,
  }
  // City-day unique customer mix (avoid SKU-row double counting)
  const custByDay = new Map()
  for (const r of rows) {
    const key = `${r.city || ''}|${r.day || ''}`
    const prev = custByDay.get(key) || { newC: 0, ret: 0 }
    prev.newC = Math.max(prev.newC, Number(r.new_customers) || 0)
    prev.ret = Math.max(prev.ret, Number(r.returning_customers) || 0)
    custByDay.set(key, prev)
  }
  let newCustomers = 0
  let returningCustomers = 0
  for (const v of custByDay.values()) {
    newCustomers += v.newC
    returningCustomers += v.ret
  }

  const marketingTips = []
  if (cities[0]) {
    marketingTips.push({ id: 'top-city', kind: 'topCity', params: { city: cities[0].name, revenue: cities[0].revenue } })
  }
  const weak = [...cities].sort((a, b) => a.revenue - b.revenue)[0]
  if (weak) {
    marketingTips.push({ id: 'grow-city', kind: 'growCity', params: { city: weak.name } })
  }
  if (channel.b2c > channel.b2b * 1.5) {
    marketingTips.push({ id: 'b2b-push', kind: 'b2bPush', params: {} })
  }
  if (returningCustomers > newCustomers) {
    marketingTips.push({ id: 'loyalty', kind: 'loyalty', params: {} })
  }

  return {
    cities,
    topProducts: Object.values(topProducts)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8),
    channel,
    newCustomers,
    returningCustomers,
    marketingTips,
  }
}

function computeCampaignInsights(campaigns) {
  const active = campaigns.filter((c) => c.status === 'active' || c.status === 'ended')
  const withRoas = active.filter((c) => c.roas != null)
  const best = [...withRoas].sort((a, b) => (b.roas || 0) - (a.roas || 0))[0]
  const worst = [...withRoas].sort((a, b) => (a.roas || 0) - (b.roas || 0))[0]
  const byPlatform = {}
  for (const c of campaigns) {
    if (!byPlatform[c.platform]) byPlatform[c.platform] = { platform: c.platform, spend: 0, revenue: 0, conversions: 0 }
    byPlatform[c.platform].spend += c.budgetCents / 100
    byPlatform[c.platform].revenue += c.attributedRevenueCents / 100
    byPlatform[c.platform].conversions += c.conversions
  }
  const tips = []
  if (best) tips.push({ id: 'best', kind: 'bestCampaign', params: { name: best.name, roas: best.roas } })
  if (worst && worst.id !== best?.id) tips.push({ id: 'improve', kind: 'improveCampaign', params: { name: worst.name, roas: worst.roas } })
  const draft = campaigns.find((c) => c.status === 'draft')
  if (draft) tips.push({ id: 'draft', kind: 'draftCampaign', params: { name: draft.name } })
  return {
    tips,
    byPlatform: Object.values(byPlatform),
    totals: {
      spend: campaigns.reduce((s, c) => s + c.budgetCents, 0) / 100,
      revenue: campaigns.reduce((s, c) => s + c.attributedRevenueCents, 0) / 100,
      conversions: campaigns.reduce((s, c) => s + c.conversions, 0),
    },
  }
}

function dailyRevenueSeries(rows, from, to) {
  const map = {}
  for (const r of rows) {
    if (!map[r.day]) map[r.day] = { day: r.day, b2c: 0, b2b: 0, total: 0 }
    const euro = (Number(r.revenue_cents) || 0) / 100
    map[r.day][r.channel] += euro
    map[r.day].total += euro
  }
  const out = []
  let cursor = from
  while (cursor <= to) {
    out.push(map[cursor] || { day: cursor, b2c: 0, b2b: 0, total: 0 })
    cursor = addDays(cursor, 1)
  }
  return out
}

export const MarketIntelligenceService = {
  CITIES: MI_CITIES,
  LEAD_DAYS,
  SAFETY_DAYS,

  async getDashboard({ range = '30', customFrom = null, customTo = null, mode = 'demo' } = {}) {
    const { from, to, days } = resolveRange(range, customFrom, customTo)
    const prevTo = addDays(from, -1)
    const prevFrom = addDays(prevTo, -(days - 1))

    const [demoRows, liveRows, inventory, transfers, campaigns] = await Promise.all([
      loadDemoDaily(prevFrom, to),
      mode === 'live' ? loadLiveDaily(prevFrom, to) : Promise.resolve([]),
      loadInventoryMaps(),
      StockTransferService.listAll(),
      this.listCampaigns(),
    ])

    const sourceRows = mode === 'live' && liveRows.length ? liveRows : demoRows
    const usingDemo = !(mode === 'live' && liveRows.length)
    const rows = filterRange(sourceRows, from, to)
    const prevRows = filterRange(sourceRows, prevFrom, prevTo)
    const inbound = incomingBySku(transfers)
    const demand = computeDemand(sourceRows.filter((r) => r.day >= addDays(to, -29) && r.day <= to), inventory, inbound, days)
    const kpis = computeKpis(rows, prevRows, inventory, demand.skus)
    const analytics = computeCityAnalytics(rows)
    const campaignInsights = computeCampaignInsights(campaigns)
    const chart = dailyRevenueSeries(rows, from, to)

    let growth = null
    try {
      const { data: growthRows } = await supabase
        .from('growth_demo_stats')
        .select('*')
        .gte('day', from)
        .lte('day', to)
      const g = growthRows || []
      growth = {
        referralRevenue: g.reduce((s, r) => s + (r.referral_revenue_cents || 0), 0) / 100,
        referralSuccess: g.reduce((s, r) => s + (r.referral_success || 0), 0),
        recoveredRevenue: g.reduce((s, r) => s + (r.recovered_revenue_cents || 0), 0) / 100,
        recoveredCount: g.reduce((s, r) => s + (r.recovered_count || 0), 0),
      }
    } catch {
      growth = null
    }

    return {
      mode: usingDemo ? 'demo' : 'live',
      liveAvailable: liveRows.length > 0,
      range: { from, to, days },
      kpis,
      chart,
      demand,
      analytics,
      campaigns,
      campaignInsights,
      growth,
    }
  },

  async listCampaigns() {
    if (!remoteEnabled()) return []
    const { data, error } = await supabase.from('mi_campaigns').select('*').order('starts_on', { ascending: false })
    if (error) {
      console.warn('[MI] campaigns', error.message)
      return []
    }
    return (data || []).map(mapCampaign)
  },

  async saveCampaign(payload) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const id = payload.id || `CMP-${Date.now().toString(36).toUpperCase()}`
    const row = {
      id,
      name: String(payload.name || '').trim(),
      platform: payload.platform || 'instagram',
      influencer: payload.influencer || null,
      budget_cents: Math.max(0, Math.round(Number(payload.budgetEuro || payload.budgetCents / 100 || 0) * 100)),
      discount_code: payload.discountCode || null,
      utm_campaign: payload.utmCampaign || null,
      starts_on: payload.startsOn || null,
      ends_on: payload.endsOn || null,
      status: payload.status || 'draft',
      impressions: Math.max(0, Math.floor(Number(payload.impressions) || 0)),
      clicks: Math.max(0, Math.floor(Number(payload.clicks) || 0)),
      website_visits: Math.max(0, Math.floor(Number(payload.websiteVisits) || 0)),
      conversions: Math.max(0, Math.floor(Number(payload.conversions) || 0)),
      attributed_revenue_cents: Math.max(0, Math.round(Number(payload.attributedRevenueEuro || 0) * 100)),
      is_demo: payload.isDemo !== false,
      notes: payload.notes || '',
      updated_at: new Date().toISOString(),
    }
    if (!row.name) return { ok: false, reason: 'name-required' }
    const { data, error } = await supabase.from('mi_campaigns').upsert(row).select('*').maybeSingle()
    if (error) return { ok: false, reason: error.message }
    return { ok: true, campaign: mapCampaign(data) }
  },

  async deleteCampaign(id) {
    if (!remoteEnabled()) return { ok: false, reason: 'remote-required' }
    const { error } = await supabase.from('mi_campaigns').delete().eq('id', id)
    if (error) return { ok: false, reason: error.message }
    return { ok: true }
  },
}

export default MarketIntelligenceService
