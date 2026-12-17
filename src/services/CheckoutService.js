import { PLATFORM } from './platformConfig'
import { isValidGermanPostalCode } from './AddressService'
import { CartService, formatEuro } from './CartService'
import { GameService } from './GameService'
import { InventoryService } from './InventoryService'
import { LoyaltyService } from './LoyaltyService'
import { OrderService } from './OrderService'
import { RewardService } from './RewardService'
import { getSizeById, PRODUCT_SIZES } from '../data/products'
import { AuthService } from './AuthService'
import { ProductService } from './ProductService'

function sizeOf(product, sizeId) {
  if (product) return getSizeById(product, sizeId)
  return PRODUCT_SIZES.find((item) => item.id === sizeId) || PRODUCT_SIZES[1]
}

async function resolveProduct(productId) {
  return (
    (await ProductService.getByIdAsync(productId)) ||
    ProductService.getTrustedById(productId) ||
    ProductService.getById(productId)
  )
}

export const CheckoutService = {
  getDeliveryOptions() {
    return PLATFORM.deliveryOptions
  },

  validateAddress(address) {
    const errors = {}
    if (!address?.firstName?.trim()) errors.firstName = 'required'
    if (!address?.lastName?.trim()) errors.lastName = 'required'
    if (!address?.street?.trim()) errors.street = 'required'
    // House number may be embedded in street (simplified DE checkout)
    if (!address?.city?.trim()) errors.city = 'required'
    if (!isValidGermanPostalCode(address?.postalCode)) errors.postalCode = 'postal'
    if (address?.country && address.country !== 'DE') errors.country = 'country'
    return { ok: Object.keys(errors).length === 0, errors }
  },

  async buildLinesFromIntent(intent) {
    if (intent?.fromCart) {
      return CartService.getLines()
    }
    if (intent?.loyaltyReward) {
      const product = await resolveProduct(intent.productId || 'gefiltert')
      if (!product) return []
      const size = sizeOf(product, PLATFORM.loyalty.freeBottleSizeId)
      return [
        {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          variety: product.badge,
          photo: product.photo,
          sizeId: size.id,
          sizeLabel: size.label,
          unitPrice: 0,
          unitPriceLabel: '0,00 €',
          qty: 1,
          lineTotal: 0,
          stockOk: true,
          loyaltyReward: true,
        },
      ]
    }
    if (intent?.productId) {
      const product = await resolveProduct(intent.productId)
      if (!product) return []
      const size = sizeOf(product, intent.sizeId || product.defaultSizeId || '250')
      const qty = Math.max(1, Number(intent.qty) || 1)
      const availability = await InventoryService.getAvailability(product.id, size.id, qty)
      return [
        {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          variety: product.badge,
          photo: product.photo,
          sizeId: size.id,
          sizeLabel: size.label,
          unitPrice: size.priceValue,
          unitPriceLabel: size.price,
          qty,
          lineTotal: size.priceValue * qty,
          stockOk: availability.ok,
          stock: availability.stock,
        },
      ]
    }
    return []
  },

  async quote({ intent, deliveryMethodId, redeemFreeBottle = false }) {
    const lines = await this.buildLinesFromIntent(intent)
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0)
    const welcomePercent = intent?.loyaltyReward ? 0 : await GameService.getApplicableDiscountPercent()
    const loyaltyDiscount = intent?.loyaltyReward ? null : await LoyaltyService.getApplicableDiscountReward()
    const rewards = RewardService.resolveCheckoutRewards({
      subtotal,
      welcomePercent,
      loyaltyDiscountPercent: loyaltyDiscount?.percent || 0,
      redeemFreeBottle: Boolean(redeemFreeBottle || intent?.loyaltyReward),
    })
    const delivery = OrderService.getDeliveryOption(deliveryMethodId || 'standard')
    const shippingCost = intent?.loyaltyReward ? 0 : delivery.cost
    const merchandise = Math.max(0, subtotal - rewards.discountAmount - (intent?.loyaltyReward ? 0 : rewards.freeBottleAmount))
    const total = merchandise + shippingCost

    return {
      lines,
      subtotal,
      subtotalLabel: formatEuro(subtotal),
      rewards,
      delivery,
      shippingCost,
      shippingCostLabel: formatEuro(shippingCost),
      total,
      totalLabel: formatEuro(total),
      stockOk: lines.every((line) => line.stockOk !== false),
      bottleCount: lines.reduce((n, line) => n + (line.loyaltyReward ? 0 : line.qty), 0),
    }
  },

  async placeOrder({
    intent,
    address,
    deliveryMethodId,
    paymentMethod = 'demo',
    redeemFreeBottle = false,
    idempotencyKey,
    guestEmail = null,
    termsAccepted = true,
    simulateFailure = false,
  }) {
    const isMember = AuthService.isB2CLoggedIn()
    const remoteShop = Boolean(import.meta.env.VITE_SUPABASE_URL)
    // Live Supabase shop: guests cannot place orders (must persist under auth.uid()).
    const guest = !remoteShop && !isMember && Boolean(guestEmail)

    if (!isMember && !guest) return { ok: false, reason: 'auth' }
    if (guest && (intent?.loyaltyReward || redeemFreeBottle)) {
      return { ok: false, reason: 'auth' }
    }
    if (!termsAccepted) return { ok: false, reason: 'terms' }

    if (idempotencyKey) {
      const existing = await OrderService.findByIdempotencyKey(idempotencyKey, {
        guestEmail: guest ? guestEmail : null,
      })
      if (existing) return { ok: true, duplicate: true, order: existing }
    }

    const addressCheck = this.validateAddress(address)
    if (!addressCheck.ok) return { ok: false, reason: 'address', errors: addressCheck.errors }

    const delivery = OrderService.getDeliveryOption(deliveryMethodId)
    if (!delivery) return { ok: false, reason: 'delivery' }

    if (paymentMethod === 'demo-fail' || simulateFailure) return { ok: false, reason: 'payment-failed' }
    if (paymentMethod !== 'demo') return { ok: false, reason: 'payment' }

    const quote = await this.quote({ intent, deliveryMethodId, redeemFreeBottle })
    if (!quote.lines.length) return { ok: false, reason: 'empty' }
    if (!quote.stockOk) return { ok: false, reason: 'inventory' }

    if (isMember && (intent?.loyaltyReward || redeemFreeBottle)) {
      const reserved = await LoyaltyService.reserveFreeBottle()
      if (!reserved.ok && !reserved.already) return { ok: false, reason: 'reward' }
    }

    const orderPayload = {
      items: quote.lines.map((line) => ({
        productId: line.productId,
        id: line.productId,
        name: line.name,
        variety: line.variety,
        qty: line.qty,
        sizeId: line.sizeId,
        sizeLabel: line.sizeLabel,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        photo: line.photo,
        loyaltyReward: Boolean(line.loyaltyReward),
      })),
      shippingAddress: {
        ...address,
        country: 'DE',
        email: isMember ? AuthService.getCurrentUser()?.email || '' : String(guestEmail).trim().toLowerCase(),
      },
      contactEmail: isMember
        ? AuthService.getCurrentUser()?.email || ''
        : String(guestEmail).trim().toLowerCase(),
      isGuest: guest,
      deliveryMethodId: delivery.id,
      deliveryMethodName: delivery.name,
      deliveryEtaLabel: delivery.etaLabel,
      subtotal: quote.subtotal,
      discountSnapshot: quote.rewards.applied,
      discountAmount: quote.rewards.discountAmount,
      shippingCost: quote.shippingCost,
      totalValue: quote.total,
      totalLabel: quote.totalLabel,
      bottleCount: quote.bottleCount,
      qualifyingBottles: quote.bottleCount,
      paymentMethod: 'demo',
      paymentStatus: 'demo-bezahlt',
      loyaltyReward: Boolean(intent?.loyaltyReward || redeemFreeBottle),
      isFreeBottle: Boolean(intent?.loyaltyReward || redeemFreeBottle),
    }

    const created = await OrderService.create(orderPayload, {
      idempotencyKey,
      guestEmail: guest ? guestEmail : null,
    })
    if (!created.ok) {
      if (isMember && (intent?.loyaltyReward || redeemFreeBottle)) {
        await LoyaltyService.releaseFreeBottleReservation()
      }
      return created
    }

    if (created.duplicate) return created

    if (isMember && quote.rewards.welcomePercent > 0) {
      await GameService.markDiscountApplied(created.order.id)
    }
    if (isMember && quote.rewards.loyaltyDiscountPercent > 0) {
      await LoyaltyService.markDiscountRedeemed(created.order.id)
    }
    if (isMember && (intent?.loyaltyReward || redeemFreeBottle)) {
      await LoyaltyService.confirmFreeBottleRedemption(created.order.id)
    }
    if (intent?.fromCart) {
      CartService.clear()
    }

    try {
      const { NotificationService } = await import('./NotificationService')
      NotificationService.notifyOrderPlaced(created.order)
    } catch {
      // optional
    }

    return { ok: true, order: created.order, quote }
  },
}

export default CheckoutService
