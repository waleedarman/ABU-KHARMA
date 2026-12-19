/** Map Supabase rows ↔ frontend domain shapes. */

export function mapOrderRow(row, items = []) {
  if (!row) return null
  const rewards = row.rewards || {}
  return {
    id: row.id,
    customerKey: row.user_id
      ? `uid:${row.user_id}`
      : rewards.isGuest || rewards.guestEmail
        ? `guest:${String(rewards.guestEmail || row.shipping_address?.email || '').toLowerCase()}`
        : null,
    userId: row.user_id,
    isGuest: Boolean(rewards.isGuest) || (!row.user_id && Boolean(rewards.guestEmail || row.shipping_address?.email)),
    contactEmail: rewards.guestEmail || row.shipping_address?.email || null,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
    status: row.status,
    statusHistory: [],
    paymentStatus: 'demo-bezahlt',
    items: (items || []).map((item) => ({
      productId: item.product_id,
      id: item.product_id,
      name: item.product_name,
      sizeId: item.size_id,
      sizeLabel: item.size_label,
      qty: item.qty,
      unitPrice: (item.unit_price_cents || 0) / 100,
      priceValue: (item.unit_price_cents || 0) / 100,
      lineTotal: (item.line_total_cents || 0) / 100,
    })),
    shippingAddress: row.shipping_address || {},
    address: row.shipping_address || {},
    deliveryMethodId: row.delivery_option,
    deliveryOptionId: row.delivery_option,
    subtotal: (row.subtotal_cents || 0) / 100,
    subtotalValue: (row.subtotal_cents || 0) / 100,
    shippingCost: (row.shipping_cents || 0) / 100,
    discountAmount: (row.discount_cents || 0) / 100,
    discountValue: (row.discount_cents || 0) / 100,
    totalValue: (row.total_cents || 0) / 100,
    notes: row.notes || '',
    welcomeDiscount: rewards.welcomeDiscount || 0,
    loyaltyDiscount: rewards.loyaltyDiscount || 0,
    gameDiscount: rewards.gameDiscount || 0,
    idempotencyKey: rewards.idempotencyKey || null,
    inventoryReserveRefId: rewards.inventoryReserveRefId || null,
    loyaltyStampIssued: Boolean(rewards.loyaltyStampIssued),
    loyaltyReward: Boolean(rewards.loyaltyReward),
    isFreeBottle: Boolean(rewards.isFreeBottle),
    bottleCount: Number(rewards.bottleCount || 0) || undefined,
    invoice: rewards.invoice || null,
    invoiceId: rewards.invoice?.id || rewards.invoiceId || null,
    logisticsPartnerId: row.logistics_partner_id || rewards.logisticsPartnerId || null,
    logisticsMeta: row.logistics_meta || rewards.logisticsMeta || {},
  }
}

export function mapLoyaltyRow(row) {
  if (!row) {
    return {
      stamps: 0,
      cycle: 1,
      stampedOrderIds: [],
      rewards: {
        discountUnlocked: false,
        discountRedeemed: false,
        freeBottleAvailable: false,
        freeBottleReserved: false,
      },
      updatedAt: Date.now(),
    }
  }
  return {
    stamps: Number(row.stamps) || 0,
    cycle: Number(row.cycle) || 1,
    stampedOrderIds: Array.isArray(row.stamped_order_ids) ? row.stamped_order_ids : [],
    rewards: {
      discountUnlocked: Boolean(row.discount_unlocked),
      discountRedeemed: Boolean(row.discount_redeemed),
      freeBottleAvailable: Boolean(row.free_bottle_available),
      freeBottleReserved: Boolean(row.free_bottle_reserved),
    },
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  }
}

export function loyaltyToRow(state, userId) {
  return {
    user_id: userId,
    stamps: state.stamps || 0,
    cycle: state.cycle || 1,
    stamped_order_ids: state.stampedOrderIds || [],
    discount_unlocked: Boolean(state.rewards?.discountUnlocked),
    discount_redeemed: Boolean(state.rewards?.discountRedeemed),
    free_bottle_available: Boolean(state.rewards?.freeBottleAvailable),
    free_bottle_reserved: Boolean(state.rewards?.freeBottleReserved),
    updated_at: new Date().toISOString(),
  }
}

export function mapGameRow(row) {
  if (!row) return null
  const scores = row.level_scores
  return {
    completed: Boolean(row.completed),
    score: Number(row.score) || 0,
    levelScores: Array.isArray(scores) ? scores : Array.isArray(scores?.scores) ? scores.scores : [],
    highestCompletedLevel: Number(row.highest_completed_level) || 0,
    discountPercent: Number(row.discount_percent) || 0,
    rewardStatus: row.reward_status || 'none',
    completedAt: row.completed_at ? Date.parse(row.completed_at) : null,
    attemptId: `game-${row.user_id}`,
    appliedToOrderId: row.applied_to_order_id || null,
    skippedInvite: Boolean(row.skipped_invite),
  }
}

export function mapAddressRow(row) {
  if (!row) return null
  const street = String(row.street || '')
  const houseMatch = street.match(/^(.*)\s+(\S+)$/)
  return {
    id: row.id,
    label: row.label || 'home',
    firstName: row.first_name || '',
    lastName: row.last_name || '',
    street: houseMatch ? houseMatch[1] : street,
    houseNumber: houseMatch ? houseMatch[2] : '',
    postalCode: row.postal_code || '',
    city: row.city || '',
    country: row.country || 'DE',
    phone: row.phone || '',
    isDefault: Boolean(row.is_default),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  }
}

function isFormalAgreement(value) {
  if (!value || typeof value !== 'object') return false
  return Boolean(
    value.id
    || value.offerVersion
    || value.approvals
    || Array.isArray(value.lines)
    || value.totalCents
    || value.paymentTerms
    || value.deliveryFrom
    || value.deliveryTo,
  )
}

function resolveCurrentOfferVersion(offers = [], explicit) {
  const version = Number(explicit) || 0
  if (version > 0) return version
  const list = Array.isArray(offers) ? offers : []
  const active = [...list].reverse().find((item) => ['sent', 'accepted'].includes(item?.status))
  if (Number(active?.version) > 0) return Number(active.version)
  return list.reduce((max, item) => Math.max(max, Number(item?.version) || 0), 0)
}

export function mapCommercialRow(row) {
  if (!row) return null
  const createdAt = Date.parse(row.created_at) || Date.now()
  const updatedAt = Date.parse(row.updated_at) || createdAt
  const rawAgreement = row.agreement && Object.keys(row.agreement).length ? row.agreement : null
  const payment = row.payment || {}
  const legacyMeta =
    typeof row.items?.[0] === 'object' && row.items[0]?.__meta ? row.items[0].__meta : {}
  const requestMeta = rawAgreement?.requestMeta && typeof rawAgreement.requestMeta === 'object'
    ? rawAgreement.requestMeta
    : {}
  const deliveryAddress =
    requestMeta.deliveryAddress
    || legacyMeta.deliveryAddress
    || rawAgreement?.deliveryAddress
    || null
  const agreement = isFormalAgreement(rawAgreement) ? rawAgreement : null
  const offers = Array.isArray(row.offers) ? row.offers : []
  const currentOfferVersion = resolveCurrentOfferVersion(
    offers,
    legacyMeta.currentOfferVersion || requestMeta.currentOfferVersion,
  )
  const receipt =
    (payment.receipt && typeof payment.receipt === 'object' ? payment.receipt : null)
    || (rawAgreement?.receipt && typeof rawAgreement.receipt === 'object' ? rawAgreement.receipt : null)
    || legacyMeta.receipt
    || null
  return {
    id: row.id,
    reference: row.id,
    businessKey: row.user_id ? `uid:${row.user_id}` : null,
    userId: row.user_id,
    status: row.status,
    commercialStatus: row.status,
    companyName: row.company_name || '',
    contactName: row.contact_name || '',
    businessEmail: row.contact_email || '',
    items: Array.isArray(row.items) ? row.items : [],
    offers,
    currentOfferVersion,
    agreement,
    payment,
    paymentStatus: payment.status || legacyMeta.paymentStatus || 'unpaid',
    invoiceId: payment.invoiceId || payment.invoice?.id || legacyMeta.invoiceId || null,
    invoice: payment.invoice || legacyMeta.invoice || null,
    confirmedByAdmin: Boolean(
      agreement?.confirmedByAdmin || agreement?.approvals?.admin?.at || legacyMeta.confirmedByAdmin,
    ),
    shipment: row.shipment && Object.keys(row.shipment).length ? row.shipment : null,
    inventoryAllocation: row.inventory_allocation && Object.keys(row.inventory_allocation).length
      ? row.inventory_allocation
      : null,
    activity: Array.isArray(row.activity) ? row.activity : [],
    notes: row.notes || '',
    totalCents: Number(row.total_cents) || 0,
    currency: row.currency || 'EUR',
    createdAt,
    updatedAt,
    ...legacyMeta,
    phone: requestMeta.phone || legacyMeta.phone || '',
    vatId: requestMeta.vatId || legacyMeta.vatId || '',
    preferredDeliveryDate: requestMeta.preferredDeliveryDate || legacyMeta.preferredDeliveryDate || null,
    packagingNotes: requestMeta.packagingNotes || legacyMeta.packagingNotes || '',
    deliveryAddress: deliveryAddress || legacyMeta.deliveryAddress || null,
    shippingAddress: deliveryAddress || legacyMeta.shippingAddress || null,
    requestMeta,
    receipt: receipt || legacyMeta.receipt || null,
  }
}

export function commercialToRow(order, userId) {
  const payment = {
    ...(order.payment || {}),
    status: order.paymentStatus || order.payment?.status || 'unpaid',
  }
  if (order.invoiceId || order.invoice) {
    payment.invoiceId = order.invoiceId || order.invoice?.id || payment.invoiceId || null
    if (order.invoice) payment.invoice = order.invoice
  }
  if (order.receipt && typeof order.receipt === 'object') {
    payment.receipt = order.receipt
  }
  const deliveryAddress = order.deliveryAddress || order.shippingAddress || null
  const requestMeta = {
    ...(order.requestMeta || {}),
    ...(order.agreement?.requestMeta || {}),
    ...(deliveryAddress ? { deliveryAddress } : {}),
    ...(order.phone ? { phone: order.phone } : {}),
    ...(order.vatId ? { vatId: order.vatId } : {}),
    ...(order.preferredDeliveryDate ? { preferredDeliveryDate: order.preferredDeliveryDate } : {}),
    ...(order.packagingNotes ? { packagingNotes: order.packagingNotes } : {}),
    ...(Number(order.currentOfferVersion) > 0 ? { currentOfferVersion: Number(order.currentOfferVersion) } : {}),
  }
  const baseAgreement = isFormalAgreement(order.agreement) ? { ...order.agreement } : {}
  const agreement = {
    ...baseAgreement,
    ...(isFormalAgreement(order.agreement)
      ? { confirmedByAdmin: Boolean(order.confirmedByAdmin ?? order.agreement?.confirmedByAdmin) }
      : {}),
    ...(Object.keys(requestMeta).length ? { requestMeta } : {}),
    ...(order.receipt && typeof order.receipt === 'object' ? { receipt: order.receipt } : {}),
  }
  return {
    id: order.id || order.reference,
    user_id: userId || order.userId,
    status: order.status || order.commercialStatus,
    company_name: order.companyName || '',
    contact_name: order.contactName || '',
    contact_email: order.businessEmail || order.email || '',
    items: order.items || [],
    offers: order.offers || [],
    agreement,
    payment,
    shipment: order.shipment || {},
    inventory_allocation: order.inventoryAllocation || {},
    activity: order.activity || order.statusHistory || [],
    notes: order.notes || '',
    total_cents: Number(order.totalCents) || 0,
    currency: order.currency || 'EUR',
    updated_at: new Date().toISOString(),
  }
}
