const store = new Map()
const memoryStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
globalThis.localStorage = memoryStorage
globalThis.sessionStorage = memoryStorage
globalThis.window = {
  localStorage: memoryStorage,
  sessionStorage: memoryStorage,
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
}

const { CartService } = await import('../src/services/CartService.js')
const { CheckoutService } = await import('../src/services/CheckoutService.js')
const { isB2BLoggedIn, isB2CLoggedIn, mockAuth, signOut } = await import('../src/auth/mockAuth.js')
const { GameService } = await import('../src/services/GameService.js')
const { ProductService } = await import('../src/services/ProductService.js')
const { InventoryService } = await import('../src/services/InventoryService.js')
const { OrderService } = await import('../src/services/OrderService.js')
const { discountFromScoreConfig, PLATFORM } = await import('../src/services/platformConfig.js')
const { RewardService } = await import('../src/services/RewardService.js')

const results = []
const check = (n, ok, d = '') => {
  results.push({ n, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${n}${d ? ` — ${d}` : ''}`)
}

const products = ProductService.list()
check('catalog size 2', products.length === 2)
const stock = await ProductService.withStock('gefiltert')
check('stock loaded', (stock?.stock?.['250'] || 0) > 0)

CartService.clear()
CartService.add('gefiltert', 1, '250')
CartService.add('ungefiltert', 1, '100')
const guest = await CheckoutService.placeOrder({
  intent: { fromCart: true },
  address: {
    firstName: 'G',
    lastName: 'K',
    street: 'S',
    houseNumber: '1',
    postalCode: '10115',
    city: 'Berlin',
    country: 'DE',
  },
  deliveryMethodId: 'standard',
  paymentMethod: 'demo',
  guestEmail: 'guest2@example.com',
  termsAccepted: true,
  idempotencyKey: 'g2',
})
check('guest order', guest.ok, guest.reason)
const dup = await CheckoutService.placeOrder({
  intent: { fromCart: true },
  address: guest.order.shippingAddress,
  deliveryMethodId: 'standard',
  paymentMethod: 'demo',
  guestEmail: 'guest2@example.com',
  termsAccepted: true,
  idempotencyKey: 'g2',
})
check('guest idempotent', dup.duplicate === true)
const fail = await CheckoutService.placeOrder({
  intent: { fromCart: true },
  address: {
    firstName: 'G',
    lastName: 'K',
    street: 'S',
    houseNumber: '1',
    postalCode: '10115',
    city: 'Berlin',
    country: 'DE',
  },
  deliveryMethodId: 'standard',
  paymentMethod: 'demo',
  guestEmail: 'fail2@example.com',
  termsAccepted: true,
  simulateFailure: true,
  idempotencyKey: 'f2',
})
check('payment fail', fail.reason === 'payment-failed')

const email = `member${Date.now()}@ex.com`
await mockAuth.signUpB2C({
  email,
  password: 'Test1234!',
  firstName: 'M',
  lastName: 'U',
  acceptTerms: true,
})
check('registration authenticates immediately', isB2CLoggedIn())
check('eligible game', (await GameService.isEligibleToPlay()).ok)
await GameService.markInviteSkipped()
check('skip no reward', !(await GameService.getState())?.completed)
const att = await GameService.saveAttempt({ score: 92, discountPercent: 15 })
check('game save', att.ok)
check('game once', !(await GameService.saveAttempt({ score: 99 })).ok)
check('tier 90=15', discountFromScoreConfig(90) === 15)
check('cap', discountFromScoreConfig(999) === PLATFORM.game.maxDiscountPercent)
const stack = RewardService.resolveCheckoutRewards({
  subtotal: 50,
  welcomePercent: 15,
  loyaltyDiscountPercent: 10,
  redeemFreeBottle: false,
})
check('no stack welcome+loyalty', !(stack.welcomePercent > 0 && stack.loyaltyDiscountPercent > 0))

CartService.clear()
CartService.add('gefiltert', 1, '250')
const before = await InventoryService.getStock('gefiltert', '250')
const order = await CheckoutService.placeOrder({
  intent: { fromCart: true },
  address: {
    firstName: 'M',
    lastName: 'U',
    street: 'S',
    houseNumber: '1',
    postalCode: '80331',
    city: 'Muenchen',
    country: 'DE',
  },
  deliveryMethodId: 'standard',
  paymentMethod: 'demo',
  termsAccepted: true,
  idempotencyKey: 'm1',
})
check('member order', order.ok, order.reason)
check(
  'welcome discount applied',
  (order.quote?.rewards?.welcomePercent || 0) > 0 || (order.order?.discountAmount || 0) > 0,
  JSON.stringify(order.quote?.rewards),
)
const after = await InventoryService.getStock('gefiltert', '250')
check('stock reserved', after === before - 1, `${before}->${after}`)
let cur = order.order
for (let i = 0; i < 6; i++) {
  const s = await OrderService.advanceFulfillment(cur.id)
  if (!s.ok) break
  cur = s.order
}
check('delivered', cur.status === 'zugestellt')
check('stamp', cur.loyaltyStampIssued === true)

const cancelled = await CheckoutService.placeOrder({
  intent: {
    productId: 'ungefiltert',
    sizeId: '500',
    qty: 1,
  },
  address: {
    firstName: 'M',
    lastName: 'U',
    street: 'S',
    houseNumber: '1',
    postalCode: '80331',
    city: 'Muenchen',
    country: 'DE',
  },
  deliveryMethodId: 'pickup',
  paymentMethod: 'demo',
  termsAccepted: true,
  idempotencyKey: 'cancel1',
})
const stockA = await InventoryService.getStock('ungefiltert', '500')
await OrderService.transitionStatus(cancelled.order.id, 'storniert', { actor: 'audit' })
const stockB = await InventoryService.getStock('ungefiltert', '500')
check('cancel releases stock', stockB === stockA + 1, `${stockA}->${stockB}`)

signOut()
const business = await mockAuth.signUpB2B({
  email: `business${Date.now()}@ex.com`,
  password: 'Test1234!',
  companyName: 'Audit Company',
  businessType: 'retail',
  contactName: 'Audit User',
  phone: '+49301234567',
  address: 'Teststr. 1',
  city: 'Berlin',
  postalCode: '10115',
  country: 'DE',
})
check('business registration authenticates with B2B role', isB2BLoggedIn() && business.user.accountType === 'b2b')
check('business registration redirects to B2B portal', business.next === '/unternehmen')

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
