function pdfEscape(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function euro(cents) {
  return `${((Number(cents) || 0) / 100).toFixed(2)} EUR`
}

export function buildOfferPdf(order, offer) {
  const address = order.deliveryAddress || order.shippingAddress || {}
  const lines = [
    'ABU KHARMA commercial quotation',
    `Reference: ${order.reference}`,
    `Offer version: ${offer.version}`,
    `Status: awaiting company response`,
    `Company: ${order.companyName || ''}`,
    `Contact: ${order.contactName || ''}`,
    `Email: ${order.businessEmail || order.email || ''}`,
    `Phone: ${order.phone || ''}`,
    `Delivery address: ${address.street || ''} ${address.houseNumber || ''}, ${address.postalCode || ''} ${address.city || ''}, ${address.country || 'DE'}`,
    'Products',
    ...(offer.lines || []).map(
      (line) =>
        `${line.productId} ${line.sizeId} qty ${line.units} unit ${euro(line.unitCents)} discount ${line.quantityDiscountPercent || 0}% line ${euro(line.lineCents)}`,
    ),
    `Merchandise: ${euro(offer.merchandiseCents)}`,
    `Quantity discount: ${euro(offer.quantityDiscountCents)}`,
    `Commercial discount: ${euro(offer.commercialDiscountCents)}`,
    `Packaging: ${euro(offer.packagingCents)}`,
    `Confirmed shipping cost: ${euro(offer.shippingCents)}`,
    `Total: ${euro(offer.totalCents)}`,
    `Payment terms: ${offer.paymentTerms || ''}`,
    `Delivery: ${offer.deliveryFrom || ''} - ${offer.deliveryTo || offer.deliveryDate || ''}`,
    `Valid until: ${offer.validUntil || ''}`,
    `Conditions: ${offer.terms || ''}`,
    'This quotation is a demonstration document.',
  ]
  const content = lines.map((line, index) => `BT /F1 10 Tf 42 ${790 - index * 16} Td (${pdfEscape(line)}) Tj ET`).join('\n')
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object) => {
    offsets.push(pdf.length)
    pdf += `${object}\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  })
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return pdf
}

export function downloadOfferPdf(order, offer) {
  if (!order || !offer) return
  const pdf = buildOfferPdf(order, offer)
  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${order.reference}-offer-v${offer.version}.pdf`
  link.click()
  URL.revokeObjectURL(url)
}
