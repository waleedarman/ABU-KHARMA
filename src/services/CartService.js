import { getSizeById, PRODUCT_SIZES } from '../data/products'
import * as cart from '../shop/cart'
import { PLATFORM } from './platformConfig'
import { InventoryService } from './InventoryService'
import { ProductService } from './ProductService'
import { GameService } from './GameService'
import { LoyaltyService } from './LoyaltyService'
import { RewardService } from './RewardService'

function sizeOf(product, sizeId) {
  if (product) return getSizeById(product, sizeId)
  return PRODUCT_SIZES.find((item) => item.id === sizeId) || PRODUCT_SIZES[1]
}

export const CartService = {
  getCart: cart.getCart,
  getCount: cart.getCartCount,
  subscribe: cart.subscribeCart,
  add: (productId, qty, sizeId) => cart.addToCart(productId, qty, sizeId),
  setQty: (productId, qty, sizeId) => cart.setCartQty(productId, qty, sizeId),
  remove: (productId, sizeId) => cart.removeFromCart(productId, sizeId),
  clear: () => cart.clearCart(),

  async getLines() {
    await ProductService.listAsync()
    const lines = []
    for (const item of cart.getCart()) {
      const product =
        (await ProductService.getByIdAsync(item.id)) ||
        ProductService.getTrustedById(item.id) ||
        ProductService.getById(item.id)
      if (!product) continue
      const size = sizeOf(product, item.sizeId)
      const availability = await InventoryService.getAvailability(product.id, size.id, item.qty)
      lines.push({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        variety: product.badge,
        photo: product.photo,
        sizeId: size.id,
        sizeLabel: size.label,
        unitPrice: size.priceValue,
        unitPriceLabel: size.price,
        qty: item.qty,
        lineTotal: size.priceValue * item.qty,
        stock: availability.stock,
        stockOk: availability.ok,
      })
    }
    return lines
  },

  async getSummary({ includeShippingEstimate = false, deliveryOptionId = null, redeemFreeBottle = false } = {}) {
    const lines = await this.getLines()
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0)
    const welcomePercent = await GameService.getApplicableDiscountPercent()
    const loyaltyDiscount = await LoyaltyService.getApplicableDiscountReward()
    const rewards = await RewardService.resolveCheckoutRewards({
      subtotal,
      welcomePercent,
      loyaltyDiscountPercent: loyaltyDiscount?.percent || 0,
      redeemFreeBottle,
    })

    let shippingCost = null
    let shippingLabel = 'Wird im Checkout berechnet'
    if (includeShippingEstimate || deliveryOptionId) {
      const option =
        PLATFORM.deliveryOptions.find((item) => item.id === deliveryOptionId) ||
        PLATFORM.deliveryOptions[0]
      shippingCost = option.cost
      shippingLabel = option.name
    }

    const total =
      Math.max(0, subtotal - rewards.discountAmount - rewards.freeBottleAmount) +
      (shippingCost == null ? 0 : shippingCost)

    return {
      lines,
      subtotal,
      subtotalLabel: formatEuro(subtotal),
      discounts: rewards.applied,
      discountAmount: rewards.discountAmount,
      discountAmountLabel: formatEuro(rewards.discountAmount),
      freeBottleAmount: rewards.freeBottleAmount,
      shippingCost,
      shippingLabel,
      shippingCostLabel: shippingCost == null ? shippingLabel : formatEuro(shippingCost),
      total: shippingCost == null ? Math.max(0, subtotal - rewards.discountAmount - rewards.freeBottleAmount) : total,
      totalLabel: formatEuro(
        shippingCost == null
          ? Math.max(0, subtotal - rewards.discountAmount - rewards.freeBottleAmount)
          : total,
      ),
      stockOk: lines.every((line) => line.stockOk),
      bottleCount: lines.reduce((n, line) => n + line.qty, 0),
    }
  },
}

export function formatEuro(value) {
  return `${Number(value || 0).toFixed(2).replace('.', ',')} €`
}

export default CartService
