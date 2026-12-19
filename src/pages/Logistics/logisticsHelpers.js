import { LOGISTICS_SUPPLIER } from '../../services'
import { b2cLane, b2bLane, logisticsStatusLabel, LOGISTICS_LANE } from '../../services/LogisticsService'

export { b2cLane, b2bLane, logisticsStatusLabel, LOGISTICS_LANE }

export function destinationOf(kind, order) {
  if (kind === 'b2b') return order.shipment?.destination || order.companyName || '—'
  const a = order.shippingAddress || order.address || {}
  return [a.postalCode, a.city, a.street, a.houseNumber].filter(Boolean).join(' ') || '—'
}

export function qtyOf(kind, order) {
  if (kind === 'b2b') {
    const units = (order.items || []).reduce((n, i) => n + (Number(i.units) || 0), 0)
    const cartons = order.shipment?.cartons
    return cartons ? `${units} u · ${cartons} ct` : `${units}`
  }
  return (order.items || []).reduce((n, i) => n + (Number(i.qty) || 0), 0)
}

export function etaOf(order) {
  if (order.shipment?.pickupDate) return order.shipment.pickupDate
  if (order.deliveryEtaLabel) return order.deliveryEtaLabel
  return '—'
}

export function shipmentIdOf(kind, order) {
  return order.shipment?.id || order.id
}

export function pickupAddressOf(kind, order, warehouseLabel) {
  if (kind === 'b2b') return order.shipment?.origin || LOGISTICS_SUPPLIER.pickupAddress || '—'
  return warehouseLabel || 'DE / Abu Kharma Lager'
}

export function contactOf(order) {
  return order.contactName || order.businessEmail || order.shippingAddress?.phone || order.email || '—'
}

export function laneTone(lane) {
  if (lane === LOGISTICS_LANE.ISSUE) return 'danger'
  if (lane === LOGISTICS_LANE.DELIVERED) return 'ok'
  if (lane === LOGISTICS_LANE.NEW || lane === LOGISTICS_LANE.WAITING) return 'warn'
  return undefined
}

export function toShipmentRow(kind, order) {
  return {
    kind,
    order,
    id: shipmentIdOf(kind, order),
    lane: kind === 'b2c' ? b2cLane(order) : b2bLane(order),
  }
}
