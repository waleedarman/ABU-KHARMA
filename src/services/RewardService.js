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
  }) {
    const applied = []
    let discountAmount = 0
    let freeBottleAmount = 0
    const freeSize =
      PRODUCT_SIZES.find((item) => item.id === PLATFORM.loyalty.freeBottleSizeId) || PRODUCT_SIZES[1]

    let welcome = Math.max(0, Number(welcomePercent) || 0)
    let loyalty = Math.max(0, Number(loyaltyDiscountPercent) || 0)

    if (welcome && loyalty && !PLATFORM.loyalty.allowCombineWelcomeAndLoyaltyDiscount) {
      if (welcome >= loyalty) loyalty = 0
      else welcome = 0
    }

    if (redeemFreeBottle && (welcome || loyalty) && !PLATFORM.loyalty.allowCombineDiscountAndFreeBottle) {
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

    if (redeemFreeBottle) {
      freeBottleAmount = freeSize.priceValue
      applied.push({
        type: 'loyalty-free-bottle',
        label: `Gratisflasche ${freeSize.label}`,
        amount: freeBottleAmount,
        sizeId: freeSize.id,
      })
    }

    return {
      applied,
      discountAmount,
      freeBottleAmount,
      welcomePercent: welcome,
      loyaltyDiscountPercent: loyalty,
      redeemFreeBottle: Boolean(redeemFreeBottle),
    }
  },
}

export default RewardService
