import {
  getProductById,
  getProductBySlug,
  getSizesForProduct,
  PRODUCTS,
  PRODUCT_SIZES,
} from '../data/products'
import { InventoryService } from './InventoryService'
import { getDb } from './mockDb'
import { supabase } from '../lib/supabaseClient'
import { withTimeout } from '../lib/async'

let catalogCache = null
let catalogCachedAt = 0
const CATALOG_TTL_MS = 30_000
const CATALOG_TRUST_KEY = 'ak-catalog-trust-v1'

function usesRemote() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL)
}

function formatEuroFromCents(cents) {
  return `${(Number(cents || 0) / 100).toFixed(2).replace('.', ',')} €`
}

function withCatalogOverride(product) {
  if (!product) return null
  const override = getDb().productCatalog?.[product.id] || {}
  const active = override.active !== false
  return {
    ...product,
    ...override,
    sizes: override.sizes || product.sizes,
    listed: override.listed ?? product.listed,
    inStock: active ? (override.inStock ?? product.inStock) : false,
    active,
  }
}

function remoteToLocalProduct(row, sizes) {
  const local = PRODUCTS.find((p) => p.id === row.id) || {}
  const mappedSizes =
    Array.isArray(sizes) && sizes.length
      ? sizes.map((s) => ({
          id: String(s.size_id),
          label: s.label,
          priceValue: Number(s.price_cents || 0) / 100,
          price: formatEuroFromCents(s.price_cents),
        }))
      : local.sizes || PRODUCT_SIZES

  const fromCents =
    row.price_from_cents != null
      ? Number(row.price_from_cents)
      : Math.round(Math.min(...mappedSizes.map((s) => s.priceValue)) * 100)

  return {
    ...local,
    id: row.id,
    slug: row.slug,
    listed: row.listed,
    badge: row.badge || local.badge || '',
    variant: row.variant || local.variant || 'burgundy',
    category: row.category || local.category || '',
    name: row.name || local.name,
    nameKey: local.nameKey || row.name_key,
    shortDesc: row.short_desc || local.shortDesc || '',
    shortDescKey: local.shortDescKey || row.short_desc_key,
    blurb: row.blurb || local.blurb || '',
    details: row.details || local.details || '',
    highlights: Array.isArray(row.highlights) && row.highlights.length ? row.highlights : local.highlights || [],
    ingredients: row.ingredients || local.ingredients || '',
    usage: row.usage_text || local.usage || '',
    storage: row.storage_text || local.storage || '',
    delivery: row.delivery_text || local.delivery || '',
    defaultSizeId: row.default_size_id || local.defaultSizeId,
    priceValue: fromCents / 100,
    priceFrom: formatEuroFromCents(fromCents),
    sizes: mappedSizes,
    photoPath: row.photo_path || null,
    photo: row.photo_path || local.photo,
    gallery: row.photo_path ? [row.photo_path, ...(local.gallery || []).slice(1)] : local.gallery,
    inStock: row.listed !== false,
    active: row.listed !== false,
    listed: row.listed !== false,
  }
}

function readCatalogTrust() {
  try {
    const raw = JSON.parse(localStorage.getItem(CATALOG_TRUST_KEY) || 'null')
    if (!raw?.products?.length) return null
    return raw.products
  } catch {
    return null
  }
}

function writeCatalogTrust(products) {
  try {
    localStorage.setItem(
      CATALOG_TRUST_KEY,
      JSON.stringify({ at: Date.now(), products: products.map((p) => ({ ...p })) }),
    )
  } catch {
    // ignore quota / private mode
  }
}

function filterListed(list) {
  return list
    .map((p) => withCatalogOverride(p))
    .filter((p) => p.active !== false && p.listed !== false)
}

async function loadRemoteCatalog(includeUnlisted = false) {
  const now = Date.now()
  if (!includeUnlisted && catalogCache && now - catalogCachedAt < CATALOG_TTL_MS) {
    return catalogCache
  }
  if (!usesRemote()) return null

  let query = supabase.from('products').select('*, product_sizes(*)').order('sort_order')
  if (!includeUnlisted) query = query.eq('listed', true)

  const result = await withTimeout(Promise.resolve(query), 2000, null)
  if (!result) {
    console.warn('[ProductService] remote catalog timed out')
    return null
  }
  const { data, error } = result
  if (error || !data) {
    console.warn('[ProductService] remote catalog failed', error?.message)
    return null
  }

  const mapped = data.map((row) => remoteToLocalProduct(row, row.product_sizes))
  if (!includeUnlisted) {
    catalogCache = mapped
    catalogCachedAt = now
    writeCatalogTrust(mapped)
  }
  return mapped
}

export const ProductService = {
  usesRemote,

  invalidateCatalogCache() {
    catalogCache = null
    catalogCachedAt = 0
  },

  /** Last successful server catalog — never PLATFORM seed when remote is on. */
  listTrusted() {
    if (usesRemote()) {
      const trusted = readCatalogTrust()
      if (trusted?.length) return filterListed(trusted)
      return []
    }
    return this.list()
  },

  getTrustedBySlug(slug) {
    if (!slug) return null
    const hit = this.listTrusted().find((p) => p.slug === slug)
    if (hit) return hit
    if (!usesRemote()) return this.getBySlug(slug)
    return null
  },

  getTrustedById(id) {
    if (!id) return null
    const hit = this.listTrusted().find((p) => p.id === id)
    if (hit) return hit
    if (!usesRemote()) return this.getById(id)
    return null
  },

  list() {
    return filterListed(PRODUCTS)
  },

  async listAsync() {
    const remote = await loadRemoteCatalog(false)
    if (remote?.length) return filterListed(remote)
    if (usesRemote()) {
      // Live mode: never inject PLATFORM seed when the remote catalog is down.
      const trusted = this.listTrusted()
      return trusted.length ? trusted : []
    }
    return this.list()
  },

  listAllAdmin() {
    return PRODUCTS.map((p) => withCatalogOverride(p))
  },

  async listAllAdminAsync() {
    const remote = await loadRemoteCatalog(true)
    if (remote?.length) return remote.map((p) => withCatalogOverride(p))
    if (usesRemote()) return []
    return this.listAllAdmin()
  },

  getById(id) {
    return withCatalogOverride(getProductById(id))
  },

  async getByIdAsync(id) {
    const remote = await loadRemoteCatalog(true)
    const hit = remote?.find((p) => p.id === id)
    if (hit) return withCatalogOverride(hit)
    if (usesRemote()) return this.getTrustedById(id)
    return this.getById(id)
  },

  getBySlug(slug) {
    return withCatalogOverride(getProductBySlug(slug))
  },

  async getBySlugAsync(slug) {
    const remote = await loadRemoteCatalog(true)
    const hit = remote?.find((p) => p.slug === slug)
    if (hit) return withCatalogOverride(hit)
    if (usesRemote()) return this.getTrustedBySlug(slug)
    return this.getBySlug(slug)
  },

  sizes: PRODUCT_SIZES,
  sizesFor(product) {
    return getSizesForProduct(product)
  },

  withStockSync(productId) {
    const product = this.getTrustedById(productId) || (!usesRemote() ? this.getById(productId) : null)
    if (!product) return null
    const sizes = getSizesForProduct(product)
    const cached = InventoryService.getCachedStockMap(productId)
    const stock =
      cached ||
      (!usesRemote()
        ? InventoryService.getStockMapSync(
            productId,
            sizes.map((size) => size.id),
          )
        : {})
    return { ...product, stock }
  },

  async withStock(productId) {
    const product = (await this.getByIdAsync(productId)) || this.getTrustedById(productId)
    if (!product) return null
    const sizes = getSizesForProduct(product)
    const stock = await InventoryService.getStockMap(
      productId,
      sizes.map((size) => size.id),
    )
    return { ...product, stock }
  },

  /** Prefetch catalog + inventory so shop/PDP paint trusted server data. */
  async ensureWarm() {
    const list = await this.listAsync()
    await Promise.all(
      list.map(async (product) => {
        const sizes = getSizesForProduct(product)
        await InventoryService.getStockMap(
          product.id,
          sizes.map((size) => size.id),
        )
      }),
    )
    return list
  },
}

export default ProductService
