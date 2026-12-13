/**
 * Node verification of the shared B2B lifecycle.
 * Uses an in-memory localStorage stub. Not a browser UI test.
 */

import { register } from 'node:module'
import { pathToFileURL } from 'node:url'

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
const { LogisticsAuth } = await import('../src/services/LogisticsAuth.js')
const { InventoryService } = await import('../src/services/InventoryService.js')
const { NotificationService } = await import('../src/services/NotificationService.js')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

localStorage.setItem(
  'abu-kharma-auth-mock',
  JSON.stringify({
    users: {
      'business@abukharma.demo': {
        accountType: 'b2b',
        email: 'business@abukharma.demo',
        companyName: 'Nordlicht Naturprodukte GmbH',
        contactName: 'Anna Weber',
      },
    },
    session: { email: 'business@abukharma.demo', accountType: 'b2b' },
  }),
)

const stockBefore = await InventoryService.getStock('qizha-paste', '200g')

const created = await CommercialOrderService.create(
  {
    items: [
      { productId: 'qizha-paste', sizeId: '200g', units: 500 },
      { productId: 'black-seed-oil', sizeId: '250', units: 300 },
      { productId: 'gift-set', sizeId: 'set', units: 100 },
    ],
    deliveryAddress: { street: 'Hafenstraße', houseNumber: '12', postalCode: '20457', city: 'Hamburg' },
    preferredDeliveryDate: '2027-03-15',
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
assert(qizhaLine.cartonCapacity === 12, 'carton capacity stored')
assert(qizhaLine.fullCartons === 41 && qizhaLine.remainingUnits === 8, 'full cartons and remainder calculated')
assert(qizhaLine.estimate.lineCents === qizhaLine.estimate.unitCents * 500, 'charge uses requested units only')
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
assert(dup.duplicate, 'duplicate submission prevented')

const bad = await CommercialOrderService.create({
  items: [{ productId: 'qizha-paste', sizeId: '200g', units: 2 }],
  deliveryAddress: { street: 'Hafenstraße', postalCode: '20457', city: 'Hamburg' },
})
assert(!bad.ok && bad.reason === 'moq', 'invalid quantity rejected')

const id = created.order.id
assert(!(await CommercialOrderService.adminRequestLogisticsQuote(id, {})).ok, 'admin action blocked without admin session')

await AdminAuth.signIn({ email: 'admin@abukharma.demo', password: 'Admin123!' })
const quoted = await CommercialOrderService.adminRequestLogisticsQuote(id, { pickupDate: '2027-02-20' })
assert(quoted.ok, `quote request ${quoted.reason}`)

LogisticsAuth.signInDemo()
const shipQuote = await CommercialOrderService.supplierSubmitQuote(id, {
  shippingCostCents: 186000,
  durationDays: 18,
  deliveryDate: '2027-03-12',
  method: 'See- und Landfracht (Demo)',
  conditions: 'Demo logistics conditions',
})
assert(shipQuote.ok, `supplier quote ${shipQuote.reason}`)

const draft = await CommercialOrderService.adminSaveOffer(
  id,
  {
    lines: created.order.items.map((item) => ({
      productId: item.productId,
      sizeId: item.sizeId,
      units: item.units,
      unitCents: item.estimate.unitCents,
    })),
    packagingCents: 12000,
    shippingCents: 186000,
    paymentTerms: 'net30-demo',
    productionTimeline: '14 Tage Demo',
    deliveryDate: '2027-03-12',
    validUntil: '2027-02-28',
    terms: 'Demonstrationskonditionen',
  },
  { send: false },
)
assert(draft.ok && draft.offer.status === 'draft', 'draft saved')

const sent = await CommercialOrderService.adminSaveOffer(
  id,
  {
    lines: draft.offer.lines,
    packagingCents: 12000,
    shippingCents: 186000,
    paymentTerms: 'net30-demo',
    productionTimeline: '14 Tage Demo',
    deliveryDate: '2027-03-12',
    validUntil: '2027-02-28',
    terms: 'Demonstrationskonditionen',
  },
  { send: true },
)
assert(sent.ok && sent.order.status === 'offer_sent', 'offer sent')
assert(sent.offer.lines.every((line) => line.cartonCapacity && line.units === line.fullCartons * line.cartonCapacity + line.remainingUnits), 'offer keeps packing details')

const revision = await CommercialOrderService.requestOfferRevision(id, 'Bitte Liefertermin prüfen.')
assert(revision.ok && revision.order.status === 'revision_requested', 'revision requested')

const revised = await CommercialOrderService.adminSaveOffer(
  id,
  {
    lines: draft.offer.lines,
    packagingCents: 12000,
    shippingCents: 186000,
    paymentTerms: 'net30-demo',
    productionTimeline: '16 Tage Demo',
    deliveryDate: '2027-03-18',
    validUntil: '2027-03-04',
    terms: 'Überarbeitete Demonstrationskonditionen',
  },
  { send: true },
)
assert(revised.ok && revised.order.offers.filter((offer) => offer.status !== 'draft').length >= 2, 'offer versions preserved')

const accepted = await CommercialOrderService.acceptOffer(id)
assert(accepted.ok && accepted.order.status === 'awaiting_confirmation', 'offer accepted')
assert(accepted.order.agreement?.id, 'agreement generated on acceptance')
assert(accepted.order.agreement.offerVersion === accepted.order.currentOfferVersion, 'agreement uses accepted offer')
assert(accepted.order.agreement.totalCents === accepted.order.offers.find((offer) => offer.version === accepted.order.currentOfferVersion).totalCents, 'agreement keeps agreed total')
assert(accepted.order.agreement.lines.some((line) => line.remainingUnits === 8), 'agreement keeps remaining units')

const { buildAgreementPdf } = await import('../src/pages/B2B/agreementPdf.js')
const pdf = buildAgreementPdf(accepted.order, accepted.order.agreement)
assert(pdf.startsWith('%PDF-1.4') && pdf.includes(accepted.order.reference) && pdf.includes('rest 8'), 'agreement pdf generated')

const blockedApprovals = await CommercialOrderService.adminConfirmAgreement(id)
assert(!blockedApprovals.ok && blockedApprovals.reason === 'approvals-required', 'confirmation blocked without both approvals')

const businessApproval = await CommercialOrderService.approveAgreement(id, 'business')
assert(businessApproval.ok && businessApproval.order.agreement.approvals.business.at, 'business approval timestamp')
const stillBlocked = await CommercialOrderService.adminConfirmAgreement(id)
assert(!stillBlocked.ok && stillBlocked.reason === 'approvals-required', 'admin approval still required')

const adminApproval = await CommercialOrderService.approveAgreement(id, 'admin')
assert(adminApproval.ok && adminApproval.order.agreement.approvals.admin.at, 'admin approval timestamp')
assert(adminApproval.order.agreement.status === 'approved', 'agreement approved by both parties')

const confirmed = await CommercialOrderService.adminConfirmAgreement(id)
assert(confirmed.ok, `deferred agreement confirmed: ${confirmed.reason}`)
assert(confirmed.order.agreement.status === 'accepted' && confirmed.order.agreement.locked, 'accepted contract version preserved')
assert(confirmed.order.agreement.approvals.business.at && confirmed.order.agreement.approvals.admin.at, 'approval timestamps preserved')
assert(confirmed.order.agreement.paymentTerms === 'net30-demo', 'accepted payment terms preserved')
assert(confirmed.order.paymentStatus === 'due_on_terms', 'deferred terms do not require immediate payment')
assert(confirmed.order.invoiceId, 'invoice generated from agreed terms')
assert(confirmed.order.inventoryAllocation?.allocatedAt, 'inventory reserved during confirmation')
assert(['confirmed', 'in_production'].includes(confirmed.order.status), 'confirmation moved the order into preparation')
const stockAfter = await InventoryService.getStock('qizha-paste', '200g')
assert(stockAfter < stockBefore, 'inventory reserved only after confirmation')
const againConfirm = await CommercialOrderService.adminConfirmAgreement(id)
assert(againConfirm.ok && againConfirm.duplicate, 'duplicate confirmation prevented')
const again = await CommercialOrderService.adminAllocateInventory(id)
assert(again.duplicate, 'duplicate inventory update prevented')
const invoices = (await import('../src/services/mockDb.js')).getDb().businessInvoices[confirmed.order.businessKey] || []
assert(invoices.filter((invoice) => invoice.id === confirmed.order.invoiceId).length === 1, 'invoice record is not duplicated')
assert(invoices.find((invoice) => invoice.id === confirmed.order.invoiceId)?.status === 'due-demo', 'deferred invoice stays due on terms')

await CommercialOrderService.adminUpdateProduction(id, { status: 'packaging', note: 'qc demo' })
const ready = await CommercialOrderService.adminMarkReady(id)
assert(ready.ok && ready.order.status === 'ready_for_pickup', 'ready for pickup')
const assigned = await CommercialOrderService.adminAssignShipment(id)
assert(assigned.ok, 'shipment assigned')

for (const action of ['accept', 'collect', 'export', 'transit', 'customs', 'arrived', 'out_for_delivery']) {
  const step = await CommercialOrderService.supplierUpdateShipment(id, action, { trackingNumber: 'DEMO-TRACK-1' })
  assert(step.ok, `${action} failed: ${step.reason}`)
}
const delivered = await CommercialOrderService.supplierUpdateShipment(id, 'deliver', { proof: 'Demo POD Hamburg' })
assert(delivered.ok && delivered.order.status === 'delivered', 'delivered')

const done = await CommercialOrderService.confirmReceipt(id)
assert(done.ok && done.order.status === 'completed', 'completed')

const capacityBlocked = await CommercialOrderService.adminSaveCartonCapacities('qizha-paste', { '200g': 0, '400g': 8 })
assert(!capacityBlocked.ok, 'invalid carton capacity rejected')
const capacitySaved = await CommercialOrderService.adminSaveCartonCapacities('qizha-paste', { '200g': 10, '400g': 8 })
assert(capacitySaved.ok && CommercialOrderService.getProduct('qizha-paste').rule.unitsPerCarton['200g'] === 10, 'admin carton capacity saved')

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
assert(cartonLine.units === 30 && cartonLine.fullCartons === 3 && cartonLine.remainingUnits === 0, 'carton order uses configured capacity')
assert(unitLine.units === 25 && unitLine.fullCartons === 3 && unitLine.remainingUnits === 1, 'unit order keeps remainder')
assert(mixed.order.items.length === 2, 'multiple sizes of one product stay on one request')

const notes = NotificationService.listForBusiness('b2b:business@abukharma.demo')
assert(notes.some((note) => note.type === 'offer-received' || note.type === 'offer-revised'), 'business offer notification')
assert(notes.some((note) => note.type === 'order-confirmed'), 'confirmation notification')

const persisted = await CommercialOrderService.getById(id)
assert(persisted.status === 'completed', 'persisted after reads')

console.log('B2B workflow verification passed', id)
