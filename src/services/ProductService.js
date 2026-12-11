import {
  getProductById,
  getProductBySlug,
  getSizesForProduct,
  PRODUCTS,
  PRODUCT_SIZES,
} from '../data/products'
import { InventoryService } from './InventoryService'
import { getDb } from './mockDb'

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

export const ProductService = {
  list() {
    return PRODUCTS.map((p) => withCatalogOverride(p)).filter(
      (p) => p.active !== false && p.listed !== false,
    )
  },
  listAllAdmin() {
    return PRODUCTS.map((p) => withCatalogOverride(p))
  },
  getById(id) {
    return withCatalogOverride(getProductById(id))
  },
  getBySlug(slug) {
    return withCatalogOverride(getProductBySlug(slug))
  },
  sizes: PRODUCT_SIZES,
  sizesFor(product) {
    return getSizesForProduct(product)
  },

  async withStock(productId) {
    const product = this.getById(productId)
    if (!product) return null
    const sizes = getSizesForProduct(product)
    const stock = {}
    for (const size of sizes) {
      stock[size.id] = await InventoryService.getStock(productId, size.id)
    }
    return { ...product, stock }
  },
}

export default ProductService
