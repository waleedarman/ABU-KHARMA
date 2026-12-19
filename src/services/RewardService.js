import { PLATFORM } from './platformConfig'
import { PRODUCT_SIZES } from '../data/products'

export const RewardService = {
  /**
   * Combination rules are configurable in PLATFORM.loyalty.
   */
  resolveCheckoutRewards({
    subtotal,
    welcomePercent = 0,
    loyaltyDiscountPercent = 0,
    redeemFreeBottle = false,
    promoCoupon = null,
    /** Referral % coupons apply to one eligible bottle unit, not the whole cart. */
    promoUnitPrice = null,
  }) {
    const applied = []
    let discountAmount = 0
    let freeBottleAmount = 0
    const freeSize =
      PRODUCT_SIZES.find((item) => item.id === PLATFORM.loyalty.freeBottleSizeId) || PRODUCT_SIZES[1]

    let welcome = Math.max(0, Number(welcomePercent) || 0)
    let loyalty = Math.max(0, Number(loyaltyDiscountPercent) || 0)
    const promoPercent = promoCoupon?.kind === 'percent' ? Math.max(0, Number(promoCoupon.percent) || 0) : 0
    const promoFree = promoCoupon?.kind === 'free_product'
    const referralPercent =
      promoPercent > 0 && String(promoCoupon?.source || '') === 'referral'
    const promoBase = referralPercent
      ? Math.max(0, Number(promoUnitPrice) || 0) || Number(subtotal) || 0
      : Number(subtotal) || 0

    if (welcome && loyalty && !PLATFORM.loyalty.allowCombineWelcomeAndLoyaltyDiscount) {
      if (welcome >= loyalty) loyalty = 0
      else welcome = 0
    }

    if (redeemFreeBottle && (welcome || loyalty) && !PLATFORM.loyalty.allowCombineDiscountAndFreeBottle) {
      welcome = 0
      loyalty = 0
    }

    // Promo coupons stack after loyalty/game but replace overlapping % if higher
    if (promoPercent > 0 && promoPercent >= Math.max(welcome, loyalty)) {
      welcome = 0
      loyalty = 0
    }

    if (welcome > 0) {
      const amount = (subtotal * welcome) / 100
      discountAmount += amount
      applied.push({ type: 'welcome-game', label: `Willkommensrabatt ${welcome} %`, percent: welcome, amount })
    }

    if (loyalty > 0) {
      const amount = (subtotal * loyalty) / 100
      discountAmount += amount
      applied.push({
        type: 'loyalty-discount',
        label: `Treuerabatt ${loyalty} %`,
        percent: loyalty,
        amount,
      })
    }

    if (promoPercent > 0) {
      const amount = (promoBase * promoPercent) / 100
      discountAmount += amount
      applied.push({
        type: 'promo-coupon',
        label: `Gutschein ${promoCoupon.code} (${promoPercent}%)`,
        percent: promoPercent,
        amount,
        code: promoCoupon.code,
        source: promoCoupon.source,
        unitOnly: referralPercent,
      })
    }

    if (redeemFreeBottle) {
      freeBottleAmount = freeSize.priceValue
      applied.push({
        type: 'loyalty-free-bottle',
        label: `Gratisflasche ${freeSize.label}`,
        amount: freeBottleAmount,
        sizeId: freeSize.id,
      })
    }

    if (promoFree && promoCoupon?.product_id) {
      const size =
        PRODUCT_SIZES.find((item) => item.id === String(promoCoupon.size_id || '250')) || freeSize
      freeBottleAmount += size.priceValue
      applied.push({
        type: 'referral-free-product',
        label: `Gratisprodukt ${promoCoupon.code}`,
        amount: size.priceValue,
        sizeId: size.id,
        productId: promoCoupon.product_id,
        code: promoCoupon.code,
      })
    }

    return {
      applied,
      discountAmount,
      freeBottleAmount,
      welcomePercent: welcome,
      loyaltyDiscountPercent: loyalty,
      redeemFreeBottle: Boolean(redeemFreeBottle),
      promoCoupon: promoCoupon || null,
    }
  },
}

export default RewardService
