/**
 * Headless B2C service audit (localStorage mock). Run: node scripts/b2c-service-audit.mjs
 */
import { pathToFileURL } from 'url'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

class MemoryStorage {
  constructor() {
    this.map = new Map()
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null
  }
  setItem(k, v) {
    this.map.set(String(k), String(v))
  }
  removeItem(k) {
    this.map.delete(k)
  }
  clear() {
    this.map.clear()
  }
}

globalThis.localStorage = new MemoryStorage()
globalThis.sessionStorage = new MemoryStorage()
globalThis.window = {
  localStorage,
  sessionStorage,
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {
    return true
  },
}

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main() {
  const { isB2CLoggedIn, mockAuth } = await import(pathToFileURL(path.join(root, 'src/auth/mockAuth.js')).href)
  const { CartService } = await import(pathToFileURL(path.join(root, 'src/services/CartService.js')).href)
  const { CheckoutService } = await import(pathToFileURL(path.join(root, 'src/services/CheckoutService.js')).href)
  const { OrderService } = await import(pathToFileURL(path.join(root, 'src/services/OrderService.js')).href)
  const { InventoryService } = await import(pathToFileURL(path.join(root, 'src/services/InventoryService.js')).href)
  const { LoyaltyService } = await import(pathToFileURL(path.join(root, 'src/services/LoyaltyService.js')).href)
  const { GameService } = await import(pathToFileURL(path.join(root, 'src/services/GameService.js')).href)
  const { ProductService } = await import(pathToFileURL(path.join(root, 'src/services/ProductService.js')).href)
  const { RewardService } = await import(pathToFileURL(path.join(root, 'src/services/RewardService.js')).href)
  const { discountFromScoreConfig, PLATFORM } = await import(
    pathToFileURL(path.join(root, 'src/services/platformConfig.js')).href
  )

  // Products / inventory
  const products = ProductService.list()
  check('Shop catalog has 2 products', products.length === 2, String(products.map((p) => p.id)))
  const stocked = await ProductService.withStock('gefiltert')
  check('Filtered product exposes size stock', Boolean(stocked?.stock?.['250'] > 0), JSON.stringify(stocked?.stock))

  // Guest cart + guest checkout
  CartService.clear()
  CartService.add('gefiltert', 1, '250')
  CartService.add('ungefiltert', 2, '100')
  const cart = await CartService.getSummary()
  check('Cart lines merge variants', cart.lines.length === 2, `lines=${cart.lines.length}`)
  check('Cart subtotal positive', cart.subtotal > 0, String(cart.subtotal))

  const guestOrder = await CheckoutService.placeOrder({
    intent: { fromCart: true },
    address: {
      firstName: 'Gast',
      lastName: 'Kunde',
      street: 'Musterstr.',
      houseNumber: '1',
      postalCode: '10115',
      city: 'Berlin',
      country: 'DE',
    },
    deliveryMethodId: 'standard',
    paymentMethod: 'demo',
    guestEmail: 'guest.audit@example.com',
    termsAccepted: true,
    idempotencyKey: 'guest-audit-1',
  })
  check('Guest checkout creates order', guestOrder.ok, guestOrder.reason || guestOrder.order?.id)
  check('Guest order marked isGuest', guestOrder.order?.isGuest === true)
  const guestDup = await CheckoutService.placeOrder({
    intent: { fromCart: true },
    address: guestOrder.order.shippingAddress,
    deliveryMethodId: 'standard',
    paymentMethod: 'demo',
    guestEmail: 'guest.audit@example.com',
    termsAccepted: true,
    idempotencyKey: 'guest-audit-1',
  })
  check('Guest idempotency prevents duplicate', guestDup.ok && guestDup.duplicate === true)

  const failPay = await CheckoutService.placeOrder({
    intent: { fromCart: true },
    address: {
      firstName: 'A',
      lastName: 'B',
      street: 'S',
      houseNumber: '2',
      postalCode: '10115',
      city: 'Berlin',
      country: 'DE',
    },
    deliveryMethodId: 'standard',
    paymentMethod: 'demo',
    guestEmail: 'fail@example.com',
    termsAccepted: true,
    simulateFailure: true,
    idempotencyKey: 'fail-1',
  })
  check('Simulated payment failure returns payment-failed', failPay.reason === 'payment-failed')

  // Member registration path (mock)
  const email = `b2c.audit.${Date.now()}@example.com`
  await mockAuth.signUpB2C({
    email,
    password: 'Test1234!',
    firstName: 'Audit',
    lastName: 'User',
    acceptTerms: true,
  })
  check('Registration authenticates immediately', isB2CLoggedIn())

  const eligible = await GameService.isEligibleToPlay()
  check('New member eligible for welcome game', eligible.ok, eligible.reason)

  const skip = await GameService.markInviteSkipped()
  check('Skip invite does not complete game', skip.ok && !(await GameService.getState())?.completed)

  const attempt = await GameService.saveAttempt({ score: 95, discountPercent: 15 })
  check('Game attempt saves once', attempt.ok, attempt.reason)
  const again = await GameService.saveAttempt({ score: 100, discountPercent: 15 })
  check('Second game attempt blocked', !again.ok, again.reason)

  check('Discount tiers: 0→0', discountFromScoreConfig(0) === 0)
  check('Discount tiers: 30→5', discountFromScoreConfig(30) === 5)
  check('Discount tiers: 60→10', discountFromScoreConfig(60) === 10)
  check('Discount tiers: 90→15', discountFromScoreConfig(90) === 15)
  check('Discount max capped', discountFromScoreConfig(200) === PLATFORM.game.maxDiscountPercent)

  CartService.clear()
  CartService.add('gefiltert', 1, '250')
  const memberOrder = await CheckoutService.placeOrder({
    intent: { fromCart: true },
    address: {
      firstName: 'Audit',
      lastName: 'User',
      street: 'Testweg',
      houseNumber: '9',
      postalCode: '80331',
      city: 'München',
      country: 'DE',
    },
    deliveryMethodId: 'standard',
    paymentMethod: 'demo',
    termsAccepted: true,
    idempotencyKey: 'member-audit-1',
  })
  check('Member checkout succeeds', memberOrder.ok, memberOrder.reason || memberOrder.order?.id)
  check(
    'Welcome discount applied on first order',
    (memberOrder.order?.discountAmount || 0) > 0 ||
      (memberOrder.quote?.rewards?.welcomePercent || 0) > 0,
    JSON.stringify(memberOrder.quote?.rewards),
  )

  const beforeStock = await InventoryService.getStock('gefiltert', '250')
  // Advance to delivered for loyalty
  let current = memberOrder.order
  for (let i = 0; i < 6; i++) {
    const adv = await OrderService.advanceFulfillment(current.id, { actor: 'audit' })
    if (!adv.ok) break
    current = adv.order
  }
  check('Order can reach delivered', current.status === 'zugestellt', current.status)
  check('Loyalty stamp issued on delivery', current.loyaltyStampIssued === true)

  const loyalty = LoyaltyService.getState()
  check('Loyalty stamps > 0 after delivery', loyalty.stamps > 0, String(loyalty.stamps))

  // Cancel releases inventory
  CartService.clear()
  CartService.add('ungefiltert', 1, '500')
  const cancelOrder = await CheckoutService.placeOrder({
    intent: { fromCart: true },
    address: {
      firstName: 'Audit',
      lastName: 'User',
      street: 'Testweg',
      houseNumber: '9',
      postalCode: '80331',
      city: 'München',
      country: 'DE',
    },
    deliveryMethodId: 'pickup',
    paymentMethod: 'demo',
    termsAccepted: true,
    idempotencyKey: 'cancel-audit-1',
  })
  const stockAfterReserve = await InventoryService.getStock('ungefiltert', '500')
  await OrderService.transitionStatus(cancelOrder.order.id, 'storniert', { actor: 'audit' })
  const stockAfterCancel = await InventoryService.getStock('ungefiltert', '500')
  check(
    'Cancel releases inventory',
    stockAfterCancel === stockAfterReserve + 1,
    `${stockAfterReserve} → ${stockAfterCancel}`,
  )

  // Address validation
  const bad = CheckoutService.validateAddress({ firstName: '', postalCode: '12', country: 'FR' })
  check('Address validation rejects incomplete DE address', !bad.ok)

  // Reward stacking policy
  const stacked = RewardService.resolveCheckoutRewards({
    subtotal: 40,
    welcomePercent: 15,
    loyaltyDiscountPercent: 10,
    redeemFreeBottle: false,
  })
  check(
    'Welcome + loyalty discount not stacked',
    !(stacked.welcomePercent > 0 && stacked.loyaltyDiscountPercent > 0),
    JSON.stringify(stacked),
  )

  check('Inventory still consistent after member order', beforeStock >= 0)

  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exitCode = 1
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
