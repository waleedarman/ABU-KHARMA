const KEY = 'abu-kharma-b2b-request-draft'
const DONE_KEY = 'abu-kharma-b2b-request-done'

const emptyState = () => ({
  items: [],
  step: 1,
  addressMode: 'account',
  addressId: 'account',
  address: { street: '', houseNumber: '', postalCode: '', city: '', country: 'DE' },
  preferredDeliveryDate: '',
  notes: '',
  packagingNotes: '',
  updatedAt: 0,
})

export function readRequestState() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    if (!raw || typeof raw !== 'object') return emptyState()
    return {
      ...emptyState(),
      ...raw,
      items: Array.isArray(raw.items) ? raw.items : [],
      address: { ...emptyState().address, ...(raw.address || {}), country: 'DE' },
      step: [1, 2, 3].includes(Number(raw.step)) ? Number(raw.step) : 1,
    }
  } catch {
    return emptyState()
  }
}

export function writeRequestState(state) {
  sessionStorage.setItem(KEY, JSON.stringify({ ...emptyState(), ...state, updatedAt: Date.now() }))
  window.dispatchEvent(new Event('abu-kharma-b2b-request'))
}

export function readRequestDraft() {
  return readRequestState().items
}

export function writeRequestDraft(items) {
  writeRequestState({ ...readRequestState(), items })
}

export function addRequestLine(line) {
  const items = readRequestDraft()
  const index = items.findIndex((item) => item.productId === line.productId && item.sizeId === line.sizeId)
  const next = index < 0 ? [...items, line] : items.map((item, i) => (i === index ? line : item))
  writeRequestDraft(next)
  return next
}

export function clearRequestDraft() {
  sessionStorage.removeItem(KEY)
  window.dispatchEvent(new Event('abu-kharma-b2b-request'))
}

export function readSubmittedRequest() {
  try {
    return JSON.parse(sessionStorage.getItem(DONE_KEY) || 'null')
  } catch {
    return null
  }
}

export function writeSubmittedRequest(order) {
  sessionStorage.setItem(DONE_KEY, JSON.stringify({ id: order.id, reference: order.reference, at: Date.now() }))
}

export function clearSubmittedRequest() {
  sessionStorage.removeItem(DONE_KEY)
}
