/**
 * Rich dummy data for Admin UI review / layout work.
 * Idempotent via meta.adminDemoSeedVersion.
 */

import { ORDER_STATUS, PLATFORM } from './platformConfig'
import { COMMERCIAL_STATUS } from './wholesaleConfig'
import { getDb, updateDb } from './mockDb'

export const ADMIN_DEMO_SEED_VERSION = 6

const DAY = 86400000

function daysAgo(n, hour = 12) {
  const d = new Date(Date.now() - n * DAY)
  d.setHours(hour, 15 + (n % 40), 0, 0)
  return d.getTime()
}

function euro(n) {
  return Number(n.toFixed(2))
}

function seedAuthUsers() {
  try {
    const key = 'abu-kharma-auth-mock'
    const raw = JSON.parse(localStorage.getItem(key) || '{}')
    const users = { ...(raw.users || {}) }
    const demoUsers = [
      {
        email: 'lena.mueller@example.de',
        password: 'Demo123!',
        name: 'Lena Müller',
        accountType: 'b2c',
        createdAt: daysAgo(40),
      },
      {
        email: 'jonas.klein@example.de',
        password: 'Demo123!',
        name: 'Jonas Klein',
        accountType: 'b2c',
        createdAt: daysAgo(28),
      },
      {
        email: 'sara.hadid@example.com',
        password: 'Demo123!',
        name: 'Sara Hadid',
        accountType: 'b2c',
        createdAt: daysAgo(16),
      },
      {
        email: 'einkauf@nordgastro.demo',
        password: 'Demo123!',
        name: 'NordGastro GmbH',
        accountType: 'b2b',
        companyName: 'NordGastro GmbH',
        createdAt: daysAgo(55),
      },
      {
        email: 'orders@berlinbowl.demo',
        password: 'Demo123!',
        name: 'Berlin Bowl Kitchen',
        accountType: 'b2b',
        companyName: 'Berlin Bowl Kitchen',
        createdAt: daysAgo(33),
      },
      {
        email: 'buyer@olivehaus.demo',
        password: 'Demo123!',
        name: 'Olive Haus Retail',
        accountType: 'b2b',
        companyName: 'Olive Haus Retail',
        createdAt: daysAgo(22),
      },
    ]
    demoUsers.forEach((u) => {
      const id = u.email.toLowerCase()
      users[id] = { ...users[id], ...u, email: id }
    })
    localStorage.setItem(key, JSON.stringify({ ...raw, users }))
  } catch {
    /* ignore */
  }
}

function makeB2COrder({ id, customerKey, email, name, createdAt, status, totalValue, productId, sizeId, qty }) {
  return {
    id,
    customerKey,
    email,
    customerName: name,
    createdAt,
    updatedAt: createdAt + DAY,
    status,
    statusHistory: [
      {
        status: ORDER_STATUS.RECEIVED,
        at: createdAt,
        actor: 'customer',
        label: 'Bestellung eingegangen',
      },
      {
        status,
        at: createdAt + DAY,
        actor: 'admin',
        label: status,
      },
    ],
    items: [
      {
        productId,
        id: productId,
        sizeId,
        qty,
        unitPrice: euro(totalValue / Math.max(1, qty)),
        name: productId,
      },
    ],
    totalValue: euro(totalValue),
    shipping: { method: 'standard', cost: 4.9 },
    payment: { method: 'card', status: status === ORDER_STATUS.CANCELLED ? 'refunded' : 'paid' },
  }
}

function makeB2BOrder({
  id,
  businessKey,
  companyName,
  email,
  createdAt,
  status,
  liters,
  totalCents,
  confirmedByAdmin,
  invoicePaid,
}) {
  return {
    id,
    businessKey,
    companyName,
    email,
    createdAt,
    updatedAt: createdAt + DAY * 2,
    status,
    variety: 'filtered',
    liters,
    packagingId: 'container-20l',
    packagingUnits: Math.ceil(liters / 20),
    merchandiseCents: Math.round(totalCents * 0.9),
    shippingCents: Math.round(totalCents * 0.1),
    totalCents,
    totalLabel: `€ ${(totalCents / 100).toFixed(2)}`,
    unitCents: Math.round(totalCents / Math.max(1, liters)),
    estimateOnly: !confirmedByAdmin,
    confirmedByAdmin: Boolean(confirmedByAdmin),
    invoicePaid: Boolean(invoicePaid),
    shippingAddress: {
      company: companyName,
      street: 'Demostraße 12',
      postalCode: '10115',
      city: 'Berlin',
      country: 'DE',
    },
    notes: 'Demo wholesale order for admin layout review.',
  }
}

export function ensureAdminDemoSeed({ force = false } = {}) {
  const db = getDb()
  if (!force && db.meta?.adminDemoSeedVersion === ADMIN_DEMO_SEED_VERSION) {
    return { ok: true, skipped: true }
  }

  seedAuthUsers()

  const b2cStatuses = [
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.SHIPPED,
    ORDER_STATUS.OUT_FOR_DELIVERY,
    ORDER_STATUS.PREPARING,
    ORDER_STATUS.CONFIRMED,
    ORDER_STATUS.RECEIVED,
    ORDER_STATUS.CANCELLED,
  ]

  const b2cCustomers = [
    { key: 'b2c:lena.mueller@example.de', email: 'lena.mueller@example.de', name: 'Lena Müller' },
    { key: 'b2c:jonas.klein@example.de', email: 'jonas.klein@example.de', name: 'Jonas Klein' },
    { key: 'b2c:sara.hadid@example.com', email: 'sara.hadid@example.com', name: 'Sara Hadid' },
  ]

  const products = [
    { productId: 'gefiltert', sizeId: '250', base: 18.9 },
    { productId: 'ungefiltert', sizeId: '500', base: 32.5 },
    { productId: 'qizha-paste', sizeId: '200g', base: 14.5 },
    { productId: 'gift-set', sizeId: 'set', base: 39.9 },
  ]

  const b2cByCustomer = {}
  for (let i = 0; i < 28; i += 1) {
    const customer = b2cCustomers[i % b2cCustomers.length]
    const product = products[i % products.length]
    const qty = 1 + (i % 3)
    const totalValue = euro(product.base * qty + 4.9)
    const createdAt = daysAgo(1 + (i % 26), 9 + (i % 8))
    const order = makeB2COrder({
      id: `ORD-${String(i + 1).padStart(2, '0')}`,
      customerKey: customer.key,
      email: customer.email,
      name: customer.name,
      createdAt,
      status: b2cStatuses[i % b2cStatuses.length],
      totalValue,
      productId: product.productId,
      sizeId: product.sizeId,
      qty,
    })
    b2cByCustomer[customer.key] = [order, ...(b2cByCustomer[customer.key] || [])]
  }

  // Extra high-volume days for a nicer chart curve
  ;[
    { day: 2, extra: 86.4 },
    { day: 5, extra: 124.2 },
    { day: 9, extra: 67.8 },
    { day: 12, extra: 154.5 },
    { day: 18, extra: 98.1 },
  ].forEach((spike, idx) => {
    const customer = b2cCustomers[idx % b2cCustomers.length]
    const order = makeB2COrder({
      id: `ORD-${String(29 + idx).padStart(2, '0')}`,
      customerKey: customer.key,
      email: customer.email,
      name: customer.name,
      createdAt: daysAgo(spike.day, 16),
      status: ORDER_STATUS.DELIVERED,
      totalValue: spike.extra,
      productId: 'gefiltert',
      sizeId: '500',
      qty: 3,
    })
    b2cByCustomer[customer.key] = [order, ...(b2cByCustomer[customer.key] || [])]
  })

  const b2bOrders = [
    makeB2BOrder({
      id: 'CO-30101',
      businessKey: 'b2b:einkauf@nordgastro.demo',
      companyName: 'NordGastro GmbH',
      email: 'einkauf@nordgastro.demo',
      createdAt: daysAgo(3),
      status: COMMERCIAL_STATUS.REVIEW,
      liters: 200,
      totalCents: 186000,
      confirmedByAdmin: false,
    }),
    makeB2BOrder({
      id: 'CO-30102',
      businessKey: 'b2b:orders@berlinbowl.demo',
      companyName: 'Berlin Bowl Kitchen',
      email: 'orders@berlinbowl.demo',
      createdAt: daysAgo(6),
      status: COMMERCIAL_STATUS.RECEIVED,
      liters: 120,
      totalCents: 112500,
      confirmedByAdmin: false,
    }),
    makeB2BOrder({
      id: 'CO-30103',
      businessKey: 'b2b:buyer@olivehaus.demo',
      companyName: 'Olive Haus Retail',
      email: 'buyer@olivehaus.demo',
      createdAt: daysAgo(10),
      status: COMMERCIAL_STATUS.PRODUCTION,
      liters: 400,
      totalCents: 348000,
      confirmedByAdmin: true,
      invoicePaid: false,
    }),
    makeB2BOrder({
      id: 'CO-30104',
      businessKey: 'b2b:einkauf@nordgastro.demo',
      companyName: 'NordGastro GmbH',
      email: 'einkauf@nordgastro.demo',
      createdAt: daysAgo(14),
      status: COMMERCIAL_STATUS.TRANSPORT,
      liters: 250,
      totalCents: 225000,
      confirmedByAdmin: true,
      invoicePaid: true,
    }),
    makeB2BOrder({
      id: 'CO-30105',
      businessKey: 'b2b:orders@berlinbowl.demo',
      companyName: 'Berlin Bowl Kitchen',
      email: 'orders@berlinbowl.demo',
      createdAt: daysAgo(20),
      status: COMMERCIAL_STATUS.DELIVERED,
      liters: 80,
      totalCents: 76000,
      confirmedByAdmin: true,
      invoicePaid: true,
    }),
    makeB2BOrder({
      id: 'CO-30106',
      businessKey: 'b2b:buyer@olivehaus.demo',
      companyName: 'Olive Haus Retail',
      email: 'buyer@olivehaus.demo',
      createdAt: daysAgo(8),
      status: COMMERCIAL_STATUS.CONFIRMED,
      liters: 160,
      totalCents: 148000,
      confirmedByAdmin: true,
      invoicePaid: false,
    }),
  ]

  const commercialByBusiness = {}
  b2bOrders.forEach((order) => {
    commercialByBusiness[order.businessKey] = [order, ...(commercialByBusiness[order.businessKey] || [])]
  })

  updateDb((next) => {
    // Replace seeded customer buckets so old demo IDs disappear after version bumps
    next.orders = { ...next.orders, ...b2cByCustomer }
    Object.keys(b2cByCustomer).forEach((key) => {
      next.orders[key] = b2cByCustomer[key]
    })
    next.commercialOrders = { ...next.commercialOrders, ...commercialByBusiness }
    Object.keys(commercialByBusiness).forEach((key) => {
      next.commercialOrders[key] = commercialByBusiness[key]
    })

    next.inventory = {
      ...(next.inventory || structuredClone(PLATFORM.inventory)),
      gefiltert: { 100: 48, 250: 80, 500: 32 },
      ungefiltert: { 100: 40, 250: 12, 500: 8 },
      'qizha-paste': { '200g': 4, '400g': 2 },
      'black-seed-oil': { 100: 48, 250: 80, 500: 32 },
      'gift-set': { set: 3 },
    }

    next.adminActivity = [
      {
        id: 'act-demo-1',
        type: 'order',
        message: 'تم تحديث الطلب ORD-01 إلى تم التسليم',
        at: daysAgo(0, 18),
      },
      {
        id: 'act-demo-2',
        type: 'b2b',
        message: 'طلب شركات CO-30101 بانتظار المراجعة',
        at: daysAgo(1, 11),
      },
      {
        id: 'act-demo-3',
        type: 'inventory',
        message: 'Niedriger Bestand: qizha-paste 200g',
        at: daysAgo(1, 15),
      },
      {
        id: 'act-demo-4',
        type: 'finance',
        message: 'Offene B2B-Rechnung für Olive Haus Retail',
        at: daysAgo(2, 10),
      },
      {
        id: 'act-demo-5',
        type: 'order',
        message: 'Neue Privatkunden-Bestellung eingegangen',
        at: daysAgo(3, 9),
      },
      {
        id: 'act-demo-6',
        type: 'settings',
        message: 'Demo-Daten für Admin-Layout geladen',
        at: daysAgo(0, 8),
      },
      ...(next.adminActivity || []),
    ].slice(0, 40)

    next.adminNotifications = [
      {
        id: 'note-demo-1',
        title: 'B2B-Prüfung nötig',
        text: '2 Unternehmensbestellungen warten auf Freigabe.',
        at: daysAgo(0, 17),
        read: false,
        href: '/admin/b2b-bestellungen',
      },
      {
        id: 'note-demo-2',
        title: 'Niedriger Lagerbestand',
        text: 'Qizha und Geschenkset unter Schwellenwert.',
        at: daysAgo(1, 12),
        read: false,
        href: '/admin/bestand',
      },
      {
        id: 'note-demo-3',
        title: 'Offene Zahlungen',
        text: 'Mehrere bestätigte B2B-Aufträge ohne Zahlungseingang.',
        at: daysAgo(2, 14),
        read: true,
        href: '/admin/finanzen',
      },
      ...(next.adminNotifications || []),
    ].slice(0, 30)

    const supplyContracts = {}
    b2bOrders
      .filter((o) => o.confirmedByAdmin)
      .slice(0, 3)
      .forEach((order, idx) => {
        const contract = {
          id: `CTR-${String(idx + 1).padStart(2, '0')}`,
          commercialOrderId: order.id,
          businessKey: order.businessKey,
          companyName: order.companyName,
          liters: order.liters,
          unitCents: order.unitCents,
          totalCents: order.totalCents,
          totalLabel: order.totalLabel,
          packagingId: order.packagingId,
          status: idx === 0 ? 'entwurf' : idx === 1 ? 'gesendet' : 'akzeptiert',
          terms: 'عقد توريد تجريبي · الدفع بعد التأكيد / صافي 30 يوماً',
          createdAt: order.createdAt,
          updatedAt: order.createdAt + DAY,
          acceptedAt: idx === 2 ? order.createdAt + DAY * 2 : null,
        }
        const list = supplyContracts[order.businessKey] || []
        supplyContracts[order.businessKey] = [contract, ...list]
      })
    next.supplyContracts = supplyContracts

    next.meta = {
      ...next.meta,
      adminDemoSeedVersion: ADMIN_DEMO_SEED_VERSION,
      adminDemoSeededAt: Date.now(),
    }
    return next
  })

  return { ok: true, seeded: true }
}
