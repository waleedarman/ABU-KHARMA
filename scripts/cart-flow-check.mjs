import assert from 'node:assert/strict'
import { createServer } from 'vite'

const values = new Map()
const storage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
}
globalThis.localStorage = storage
globalThis.sessionStorage = storage
globalThis.window = new EventTarget()

const vite = await createServer({
  configFile: './vite.config.js',
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const { CartService } = await vite.ssrLoadModule('/src/services/CartService.js')
  const { ProductService } = await vite.ssrLoadModule('/src/services/ProductService.js')
  const { CheckoutService } = await vite.ssrLoadModule('/src/services/CheckoutService.js')
  const { AuthService } = await vite.ssrLoadModule('/src/services/AuthService.js')
  const { GameService } = await vite.ssrLoadModule('/src/services/GameService.js')

  CartService.clear()
  const empty = await CartService.getSummary({ deliveryOptionId: 'standard' })
  assert.equal(empty.lines.length, 0, 'empty-cart summary has no items')
  const recommendations = ProductService.list()
  assert.equal(recommendations.length, 3, 'empty cart recommends the three active products')
  assert.ok(recommendations.every((product) => product.photo && ProductService.sizesFor(product).length))

  const product = recommendations[0]
  const size = ProductService.sizesFor(product).find((item) => item.id === product.defaultSizeId)
  CartService.add(product.id, 1, size.id)
  let populated = await CartService.getSummary({ deliveryOptionId: 'standard' })
  assert.equal(populated.lines[0]?.qty, 1, 'populated cart shows its item')
  assert.equal(populated.shippingCost, 4.9, 'cart uses the configured standard shipping cost')
  assert.equal(populated.total, populated.subtotal + populated.shippingCost, 'summary total includes shipping')

  CartService.setQty(product.id, 2, size.id)
  populated = await CartService.getSummary({ deliveryOptionId: 'standard' })
  assert.equal(populated.lines[0]?.qty, 2, 'quantity changes update the summary')

  await AuthService.signUpB2C({
    email: 'cart.discount@example.com',
    password: 'SecurePass123',
    firstName: 'Cart',
    lastName: 'Customer',
  })
  assert.equal((await GameService.saveAttempt({ score: 90, discountPercent: 15 })).ok, true)
  populated = await CartService.getSummary({ deliveryOptionId: 'standard' })
  assert.ok(populated.discounts.some((discount) => discount.type === 'welcome-game'))
  assert.ok(populated.total < populated.subtotal + populated.shippingCost)

  CartService.remove(product.id, size.id)
  assert.equal((await CartService.getSummary({ deliveryOptionId: 'standard' })).lines.length, 0)
  assert.ok(CheckoutService.getDeliveryOptions().some((option) => option.id === 'standard'))
  console.log('Cart checks passed: empty/recommendations, populated totals, quantity, discount, removal.')
} finally {
  await vite.close()
}
