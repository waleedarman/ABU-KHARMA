function pdfEscape(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function euro(cents) {
  return `EUR ${((Number(cents) || 0) / 100).toFixed(2)}`
}

function paymentLabel(value) {
  return {
    'prepaid-demo': 'Prepaid',
    'net15-demo': 'Payment within 15 days',
    'net30-demo': 'Payment within 30 days',
    'net60-demo': 'Payment within 60 days',
    'cod-demo': 'Payment on delivery',
  }[value] || 'Payment terms not stated'
}

function approvalLine(label, approval) {
  if (!approval?.at) return `${label}: pending`
  return `${label}: confirmed ${new Date(approval.at).toISOString().slice(0, 16).replace('T', ' ')}`
}

export function buildAgreementPdf(order, agreement) {
  const lines = [
    'ABU KHARMA electronic commercial agreement',
    `Reference: ${order.reference}`,
    `Agreement version: ${agreement.version || 1}  Offer version: ${agreement.offerVersion || '-'}`,
    'Seller: ABU KHARMA, Nablus, Palestine',
    `Buyer: ${order.companyName || ''}`,
    `Contact: ${order.contactName || ''}  ${order.businessEmail || order.email || ''}`,
    `Delivery address: ${order.deliveryAddress?.street || ''} ${order.deliveryAddress?.houseNumber || ''}, ${order.deliveryAddress?.postalCode || ''} ${order.deliveryAddress?.city || ''}`,
    `Merchandise: ${euro(agreement.merchandiseCents)}`,
    `Quantity discount: ${euro(agreement.quantityDiscountCents)}`,
    `Commercial discount: ${euro(agreement.commercialDiscountCents)}`,
    `Packaging: ${euro(agreement.packagingCents)}`,
    `Shipping: ${euro(agreement.shippingCents)}`,
    `Total: ${euro(agreement.totalCents)}`,
    `Payment terms: ${paymentLabel(agreement.paymentTerms)}`,
    `Delivery: ${agreement.deliveryFrom || agreement.deliveryDate || ''} to ${agreement.deliveryTo || agreement.deliveryDate || ''}`,
    `Conditions: ${agreement.terms || ''}`,
    approvalLine('ABU KHARMA approval', agreement.approvals?.admin),
    approvalLine('Business approval', agreement.approvals?.business),
    'Demonstration approval only. Not a certified legal signature.',
    ...(agreement.lines || []).map((line) => {
      const discount = line.quantityDiscountPercent ? `${line.quantityDiscountPercent}%` : '0%'
      return `${line.productId} ${line.sizeLabel || line.sizeId} qty ${line.units} rest ${line.remainingUnits ?? '-'} unit ${euro(line.unitCents)} discount ${discount} line ${euro(line.lineCents)}`
    }),
  ]
  const content = lines.map((line, index) => `BT /F1 10 Tf 40 ${790 - index * 16} Td (${pdfEscape(line)}) Tj ET`).join('\n')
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

export function downloadAgreementPdf(order, agreement) {
  const pdf = buildAgreementPdf(order, agreement)
  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${order.reference}-agreement.pdf`
  link.click()
  URL.revokeObjectURL(url)
}
