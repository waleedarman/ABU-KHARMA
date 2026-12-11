import assert from 'node:assert/strict'
import { createServer } from 'vite'

const store = new Map()
const storage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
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
  const auth = await vite.ssrLoadModule('/src/auth/mockAuth.js')
  const { AuthService } = await vite.ssrLoadModule('/src/services/AuthService.js')
  const { CartService } = await vite.ssrLoadModule('/src/services/CartService.js')
  const { CheckoutService } = await vite.ssrLoadModule('/src/services/CheckoutService.js')
  const { GameService } = await vite.ssrLoadModule('/src/services/GameService.js')
  const { translations } = await vite.ssrLoadModule('/src/i18n/translations.js')

  CartService.add('gefiltert', 2, '250')
  const checkout = { fromCart: true }
  AuthService.setPendingIntent({ next: '/bestellung', checkout })
  await AuthService.signUpB2C({
    email: 'new.customer@example.com',
    password: 'SecurePass123',
    firstName: 'New',
    lastName: 'Customer',
  })
  assert.equal(auth.isB2CLoggedIn(), true, 'B2C registration signs in immediately')
  assert.deepEqual(AuthService.peekPendingIntent()?.checkout, checkout, 'checkout intent survives registration')
  const quote = await CheckoutService.quote({ intent: checkout, deliveryMethodId: 'standard' })
  assert.equal(quote.lines[0]?.qty, 2, 'cart remains intact after registration')

  const eligible = await GameService.isEligibleToPlay()
  assert.equal(eligible.ok, true, 'new B2C customer can play the welcome game')
  const attempt = await GameService.saveAttempt({ score: 90, discountPercent: 15 })
  assert.equal(attempt.ok, true, 'welcome game reward can be saved')
  assert.equal((await GameService.saveAttempt({ score: 90 })).ok, false, 'welcome game remains one-time')
  const discountedQuote = await CheckoutService.quote({ intent: checkout, deliveryMethodId: 'standard' })
  assert.ok(discountedQuote.rewards.welcomePercent > 0, 'welcome reward applies at checkout')

  await auth.signOut()
  await auth.mockAuth.signIn({ email: 'new.customer@example.com', password: 'SecurePass123' })
  assert.equal(auth.isB2CLoggedIn(), true, 'new B2C customer can sign in normally')

  auth.signOut()
  const business = await AuthService.signUpB2B({
    email: 'new.business@example.com',
    password: 'SecurePass123',
    companyName: 'Test Company',
    businessType: 'Retail',
    contactName: 'Test User',
    phone: '+49301234567',
    address: 'Teststrasse 1',
    city: 'Berlin',
    postalCode: '10115',
    country: 'DE',
  })
  assert.equal(auth.isB2BLoggedIn(), true, 'B2B registration signs in with the business role')
  assert.equal(business.next, '/unternehmen', 'B2B registration preserves its portal redirect')

  for (const lang of ['de', 'en', 'ar']) {
    assert.ok(translations[lang]?.loginTitle, `${lang} authentication translations exist`)
    assert.ok(translations[lang]?.registerB2CTitle, `${lang} B2C registration translations exist`)
  }
  console.log('Registration flow checks passed: B2C, checkout intent/cart, game, login, B2B, locales.')
} finally {
  await vite.close()
}
