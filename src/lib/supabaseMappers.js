/** Map Supabase rows ↔ frontend domain shapes. */

export function mapOrderRow(row, items = []) {
  if (!row) return null
  const rewards = row.rewards || {}
  return {
    id: row.id,
    customerKey: row.user_id ? `uid:${row.user_id}` : null,
    userId: row.user_id,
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

export function mapCommercialRow(row) {
  if (!row) return null
  const createdAt = Date.parse(row.created_at) || Date.now()
  const updatedAt = Date.parse(row.updated_at) || createdAt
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
    offers: Array.isArray(row.offers) ? row.offers : [],
    agreement: row.agreement && Object.keys(row.agreement).length ? row.agreement : null,
    payment: row.payment || {},
    paymentStatus: row.payment?.status || 'unpaid',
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
    ...(typeof row.items?.[0] === 'object' && row.items[0]?.__meta ? row.items[0].__meta : {}),
  }
}

export function commercialToRow(order, userId) {
  return {
    id: order.id || order.reference,
    user_id: userId || order.userId,
    status: order.status || order.commercialStatus,
    company_name: order.companyName || '',
    contact_name: order.contactName || '',
    contact_email: order.businessEmail || order.email || '',
    items: order.items || [],
    offers: order.offers || [],
    agreement: order.agreement || {},
    payment: order.payment || {},
    shipment: order.shipment || {},
    inventory_allocation: order.inventoryAllocation || {},
    activity: order.activity || order.statusHistory || [],
    notes: order.notes || '',
    total_cents: Number(order.totalCents) || 0,
    currency: order.currency || 'EUR',
    updated_at: new Date().toISOString(),
  }
}
