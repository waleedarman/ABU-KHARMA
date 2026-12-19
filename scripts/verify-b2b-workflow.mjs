/**
 * Node verification of the shared B2B lifecycle (offline demo mode).
 * Uses an in-memory localStorage stub. Not a browser UI test.
 */

import { register } from 'node:module'
import { pathToFileURL } from 'node:url'

process.env.AK_TEST_MODE = '1'
register('./b2b-node-loader.mjs', pathToFileURL('./scripts/'))

const store = new Map()
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
}
globalThis.window = {
  dispatchEvent() {},
  addEventListener() {},
  removeEventListener() {},
}
globalThis.Event = class Event {
  constructor(type) {
    this.type = type
  }
}

const { CommercialOrderService } = await import('../src/services/CommercialOrderService.js')
const { AdminAuth } = await import('../src/services/AdminAuth.js')
const { InventoryService } = await import('../src/services/InventoryService.js')
const { NotificationService } = await import('../src/services/NotificationService.js')
const { __setTestSessionForScripts } = await import('../src/auth/mockAuth.js')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function futureDate(daysAhead) {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + daysAhead)
  return d.toISOString().slice(0, 10)
}

__setTestSessionForScripts({
  email: 'business@abukharma.demo',
  accountType: 'b2b',
  userId: '00000000-0000-4000-8000-0000000000b2',
  profile: {
    company_name: 'Nordlicht Naturprodukte GmbH',
    contact_name: 'Anna Weber',
  },
})

const stockBefore = await InventoryService.getStock('qizha-paste', '200g')

const created = await CommercialOrderService.create(
  {
    items: [
      { productId: 'qizha-paste', sizeId: '200g', units: 500 },
      { productId: 'black-seed-oil', sizeId: '250', units: 300 },
      { productId: 'gift-set', sizeId: 'set', units: 100 },
    ],
    deliveryAddress: { street: 'Hafenstraße', houseNumber: '12', postalCode: '20457', city: 'Hamburg' },
    preferredDeliveryDate: futureDate(60),
    notes: 'Demo commercial request',
    companyName: 'Nordlicht Naturprodukte GmbH',
    contactName: 'Anna Weber',
    businessEmail: 'business@abukharma.demo',
  },
  { idempotencyKey: 'demo-scenario-1' },
)
assert(created.ok, `create failed: ${created.reason}`)
assert(created.order.status === 'pending_review', 'status pending_review')
const qizhaLine = created.order.items.find((item) => item.productId === 'qizha-paste' && item.sizeId === '200g')
assert(qizhaLine.units === 500, 'requested units are not rounded up')
assert((await InventoryService.getStock('qizha-paste', '200g')) === stockBefore, 'inventory unchanged on request')

const dup = await CommercialOrderService.create(
  {
    items: [{ productId: 'qizha-paste', sizeId: '200g', units: 500 }],
    deliveryAddress: { street: 'Hafenstraße', postalCode: '20457', city: 'Hamburg' },
    companyName: 'Nordlicht',
    contactName: 'Anna',
    businessEmail: 'business@abukharma.demo',
  },
  { idempotencyKey: 'demo-scenario-1' },
)
assert(dup.ok && dup.duplicate && dup.order.id === created.order.id, 'duplicate submission prevented')

const bad = await CommercialOrderService.create({
  items: [{ productId: 'qizha-paste', sizeId: '200g', units: 2 }],
  deliveryAddress: { street: 'Hafenstraße', postalCode: '20457', city: 'Hamburg' },
  companyName: 'Nordlicht',
  contactName: 'Anna',
  businessEmail: 'business@abukharma.demo',
})
assert(!bad.ok && bad.reason === 'moq', 'invalid quantity rejected')

const id = created.order.id
assert(!(await CommercialOrderService.adminAcceptRequest(id)).ok, 'admin action blocked without admin session')

AdminAuth.__setTestAdminForScripts({
  email: 'admin@abukharma.test',
  role: 'superadmin',
})

const acceptedRequest = await CommercialOrderService.adminAcceptRequest(id)
assert(acceptedRequest.ok, `accept request ${acceptedRequest.reason}`)

const offerPayload = {
  lines: created.order.items.map((item) => ({
    productId: item.productId,
    sizeId: item.sizeId,
    units: item.units,
    unitCents: item.estimate.unitCents,
  })),
  packagingCents: 12000,
  shippingCents: 186000,
  shippingConfirmed: true,
  paymentTerms: 'net30-demo',
  productionTimeline: '14 Tage Demo',
  deliveryFrom: futureDate(40),
  deliveryTo: futureDate(50),
  validUntil: futureDate(20),
  terms: 'Demonstrationskonditionen',
}

const draft = await CommercialOrderService.adminSaveOffer(id, offerPayload, { send: false })
assert(draft.ok && draft.offer.status === 'draft', 'draft saved')

const sent = await CommercialOrderService.adminSaveOffer(id, offerPayload, { send: true })
assert(sent.ok && sent.order.status === 'offer_sent', 'offer sent')

const revision = await CommercialOrderService.requestOfferRevision(id, 'Bitte Liefertermin prüfen.')
assert(revision.ok && revision.order.status === 'revision_requested', 'revision requested')

const revisedPayload = {
  ...offerPayload,
  productionTimeline: '16 Tage Demo',
  deliveryFrom: futureDate(45),
  deliveryTo: futureDate(55),
  validUntil: futureDate(25),
  terms: 'Überarbeitete Demonstrationskonditionen',
}
const revised = await CommercialOrderService.adminSaveOffer(id, revisedPayload, { send: true })
assert(
  revised.ok && revised.order.offers.filter((offer) => offer.status !== 'draft').length >= 2,
  'offer versions preserved',
)

const accepted = await CommercialOrderService.acceptOffer(id)
assert(accepted.ok && accepted.order.status === 'awaiting_confirmation', 'offer accepted')
assert(accepted.order.agreement?.id, 'agreement generated on acceptance')
assert(accepted.order.agreement.approvals?.business?.at, 'business approval timestamp')

const { buildAgreementPdf } = await import('../src/pages/B2B/agreementPdf.js')
const pdf = buildAgreementPdf(accepted.order, accepted.order.agreement)
assert(pdf.startsWith('%PDF-1.4') && pdf.includes(accepted.order.reference), 'agreement pdf generated')

const confirmed = await CommercialOrderService.adminConfirmAgreement(id)
assert(confirmed.ok, `agreement confirmed: ${confirmed.reason}`)
assert(confirmed.order.agreement.status === 'accepted' && confirmed.order.agreement.locked, 'accepted contract locked')
assert(confirmed.order.agreement.approvals.admin?.at, 'admin approval timestamp')
assert(confirmed.order.invoiceId, 'invoice generated from agreed terms')
assert(['confirmed', 'in_production'].includes(confirmed.order.status), 'confirmation moved into preparation')

const allocated = Boolean(confirmed.order.inventoryAllocation?.allocatedAt)
const needsProduction = confirmed.order.inventoryAllocation?.status === 'awaiting-production'
assert(allocated || needsProduction, 'inventory reserved or production flagged during confirmation')

const stockAfter = await InventoryService.getStock('qizha-paste', '200g')
if (allocated) {
  assert(stockAfter < stockBefore, 'inventory reserved only after confirmation')
}

const againConfirm = await CommercialOrderService.adminConfirmAgreement(id)
assert(againConfirm.ok && againConfirm.duplicate, 'duplicate confirmation prevented')
const again = await CommercialOrderService.adminAllocateInventory(id)
assert(again.ok && (again.duplicate || again.needsProduction), 'duplicate/shortage inventory path handled')

if (!allocated) {
  const { updateDb } = await import('../src/services/mockDb.js')
  updateDb((db) => {
    const inv = { ...(db.inventory || {}) }
    inv['qizha-paste'] = { ...(inv['qizha-paste'] || {}), '200g': 5000, '400g': 5000 }
    inv['black-seed-oil'] = { ...(inv['black-seed-oil'] || {}), '250': 5000, '500': 5000 }
    inv['gift-set'] = { ...(inv['gift-set'] || {}), set: 5000 }
    db.inventory = inv
    return db
  })
  const forced = await CommercialOrderService.adminAllocateInventory(id)
  assert(
    forced.ok && (forced.order?.inventoryAllocation?.allocatedAt || forced.duplicate),
    `force allocate ${forced.reason || forced.needsProduction}`,
  )
}

await CommercialOrderService.adminUpdateProduction(id, { status: 'packaging', note: 'qc demo' })
const ready = await CommercialOrderService.adminMarkReady(id)
assert(ready.ok && ready.order.status === 'ready_for_pickup', `ready for pickup: ${ready.reason}`)

const assigned = await CommercialOrderService.adminAssignShipment(id, {
  pickupDate: futureDate(5),
})
assert(assigned.ok, `shipment assigned: ${assigned.reason}`)

const shipmentSteps = [
  'collected',
  'export_preparation',
  'in_transit',
  'customs_clearance',
  'arrived_in_germany',
  'out_for_delivery',
  'delivered',
]
for (const status of shipmentSteps) {
  const step = await CommercialOrderService.adminUpdateShipment(id, status, {
    trackingNumber: 'DEMO-TRACK-1',
    proof: status === 'delivered' ? 'Demo POD Hamburg' : '',
  })
  assert(step.ok, `${status} failed: ${step.reason}`)
}

const done = await CommercialOrderService.confirmReceipt(id)
assert(done.ok && done.order.status === 'completed', `completed: ${done.reason}`)

const capacityBlocked = await CommercialOrderService.adminSaveCartonCapacities('qizha-paste', {
  '200g': 0,
  '400g': 8,
})
assert(!capacityBlocked.ok, 'invalid carton capacity rejected')
const capacitySaved = await CommercialOrderService.adminSaveCartonCapacities('qizha-paste', {
  '200g': 10,
  '400g': 8,
})
assert(
  capacitySaved.ok && CommercialOrderService.getProduct('qizha-paste').rule.unitsPerCarton['200g'] === 10,
  'admin carton capacity saved',
)

const mixed = await CommercialOrderService.create({
  items: [
    { productId: 'qizha-paste', sizeId: '200g', orderingMethod: 'cartons', requestedQuantity: 3 },
    { productId: 'qizha-paste', sizeId: '400g', orderingMethod: 'units', requestedQuantity: 25 },
  ],
  deliveryAddress: { street: 'Hafenstraße', houseNumber: '12', postalCode: '20457', city: 'Hamburg' },
  companyName: 'Nordlicht Naturprodukte GmbH',
  contactName: 'Anna Weber',
  businessEmail: 'business@abukharma.demo',
})
assert(mixed.ok, `mixed sizes ${mixed.reason}`)
const cartonLine = mixed.order.items.find((item) => item.sizeId === '200g')
const unitLine = mixed.order.items.find((item) => item.sizeId === '400g')
assert(cartonLine.units === 30 && cartonLine.fullCartons === 3, 'carton order uses configured capacity')
assert(unitLine.units === 25, 'unit order keeps requested units')
assert(mixed.order.items.length === 2, 'multiple sizes of one product stay on one request')

const notes = NotificationService.listForBusiness(`uid:00000000-0000-4000-8000-0000000000b2`)
assert(
  notes.some((note) => note.type === 'offer-received' || note.type === 'offer-revised'),
  'business offer notification',
)
assert(notes.some((note) => note.type === 'order-confirmed'), 'confirmation notification')

const persisted = await CommercialOrderService.getById(id)
assert(persisted.status === 'completed', 'persisted after reads')

console.log('B2B workflow verification passed', id)
