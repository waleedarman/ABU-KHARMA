/**
 * Headless verification of shared B2C services (localStorage polyfill).
 */
import { register } from 'node:module'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

process.env.AK_TEST_MODE = '1'
register('./b2b-node-loader.mjs', pathToFileURL('./scripts/'))

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const toUrl = (rel) => pathToFileURL(path.join(root, rel)).href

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
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
}

const results = []
function assert(name, cond) {
  results.push({ name, ok: Boolean(cond) })
  console.log(`${cond ? 'PASS' : 'FAIL'} · ${name}`)
}

const { ORDER_STATUS, PLATFORM, FULFILLMENT_FLOW } = await import(toUrl('src/services/platformConfig.js'))
const { OrderService } = await import(toUrl('src/services/OrderService.js'))
const { LoyaltyService } = await import(toUrl('src/services/LoyaltyService.js'))
const { GameService } = await import(toUrl('src/services/GameService.js'))
const { isValidGermanPostalCode } = await import(toUrl('src/services/AddressService.js'))
const { AuthService } = await import(toUrl('src/services/AuthService.js'))
const { __setTestSessionForScripts } = await import(toUrl('src/auth/mockAuth.js'))

__setTestSessionForScripts({
  email: 'demo@abukharma.test',
  accountType: 'b2c',
  profile: { first_name: 'Demo', last_name: 'Kunde', phone: '01511234567' },
})

assert('logged in as demo B2C', AuthService.isB2CLoggedIn())
assert('DE postal valid', isValidGermanPostalCode('10115'))
assert('DE postal invalid', !isValidGermanPostalCode('1011'))
assert('timed stages enabled', PLATFORM.game.enforceTimeLimit === true)
assert('discount milestone 5', PLATFORM.loyalty.discountMilestone === 5)
assert('free bottle milestone 8', PLATFORM.loyalty.freeBottleMilestone === 8)

const created = await OrderService.create({
  items: [
    {
      productId: 'gefiltert',
      id: 'gefiltert',
      name: 'Testöl',
      qty: 1,
      sizeId: '250',
      sizeLabel: '250 ml',
      unitPrice: 12.9,
      lineTotal: 12.9,
    },
  ],
  shippingAddress: {
    firstName: 'Demo',
    lastName: 'Kunde',
    street: 'Teststr.',
    houseNumber: '1',
    postalCode: '10115',
    city: 'Berlin',
    country: 'DE',
  },
  deliveryMethodId: 'standard',
  deliveryMethodName: 'Standard',
  deliveryEtaLabel: '2–4 Werktage',
  subtotal: 12.9,
  discountSnapshot: [],
  discountAmount: 0,
  shippingCost: 4.9,
  totalValue: 17.8,
  totalLabel: '17,80 €',
  bottleCount: 1,
  qualifyingBottles: 1,
  paymentMethod: 'demo',
  paymentStatus: 'demo-bezahlt',
  loyaltyReward: false,
  isFreeBottle: false,
}, { idempotencyKey: 'test-order-1' })

assert('order created', created.ok)
assert('initial status eingegangen', created.order.status === ORDER_STATUS.RECEIVED)

const dup = await OrderService.create({ ...created.order, items: created.order.items }, { idempotencyKey: 'test-order-1' })
assert('idempotent create', dup.ok && dup.duplicate && dup.order.id === created.order.id)

let stampsBefore = LoyaltyService.getState().stamps
assert('no stamp before delivery', stampsBefore === 0)

let current = created.order
// FULFILLMENT_FLOW is eingegangen → vorbereitung → zustellung → zugestellt (3 advances).
const advanceCount = FULFILLMENT_FLOW.length - 1
assert('fulfillment flow length matches DE happy path', advanceCount === 3)
for (let i = 0; i < advanceCount; i += 1) {
  const step = await OrderService.advanceFulfillment(current.id)
  assert(`advance ${i + 1} ok (${FULFILLMENT_FLOW[i]} → ${FULFILLMENT_FLOW[i + 1]})`, step.ok)
  if (!step.ok) {
    console.error('advance failure detail', step)
    break
  }
  current = step.order
  assert(`status after advance ${i + 1}`, current.status === FULFILLMENT_FLOW[i + 1])
}
// Extra advance must fail honestly (already terminal / cannot advance)
const blocked = await OrderService.advanceFulfillment(current.id)
assert('extra advance after delivered is blocked', !blocked.ok)

assert('delivered', current.status === ORDER_STATUS.DELIVERED)
assert('stamp issued flag', current.loyaltyStampIssued === true)
assert('exactly one stamp after delivery', LoyaltyService.getState().stamps === 1)

const again = await OrderService.transitionStatus(current.id, ORDER_STATUS.DELIVERED, { actor: 'logistics' })
assert('duplicate deliver blocked or no extra stamp', LoyaltyService.getState().stamps === 1)

const gameEligible = await GameService.isEligibleToPlay()
assert('game blocked after first purchase OR playable if purchase counted', gameEligible.reason === 'already-purchased' || gameEligible.ok === false)

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length) {
  failed.forEach((f) => console.error(' -', f.name))
  process.exit(1)
}
