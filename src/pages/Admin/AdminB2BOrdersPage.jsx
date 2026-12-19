import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AdminService, CommercialOrderService, COMMERCIAL_STATUS } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { adminCacheGet, adminCacheSet } from './adminCache'
import { prefetchAdminCore } from './adminPrefetch'
import { adminCommercialStatusLabel, adminProductLabel, adminSizeLabel } from './adminLabels'

const B2B_CACHE_KEY = 'admin:b2b-orders'
import { DataTable, NoticeModal, PageHeader, PageSkeleton, Status, Tabs } from './AdminUi'
import { useAdminI18n } from './useAdminI18n'
import { downloadAgreementPdf } from '../B2B/agreementPdf'
import AdminB2BRequestModal from './AdminB2BRequestModal'

const TABS = [
  { id: '', key: 'adminB2bTabAll' },
  { id: COMMERCIAL_STATUS.PENDING_REVIEW, key: 'adminB2bTabReview' },
  { id: COMMERCIAL_STATUS.PREPARING_OFFER, key: 'adminB2bTabLogistics' },
  { id: COMMERCIAL_STATUS.REVISION_REQUESTED, key: 'adminB2bTabOffers' },
  { id: COMMERCIAL_STATUS.OFFER_SENT, key: 'adminB2bTabOffers' },
  { id: COMMERCIAL_STATUS.AWAITING_CONFIRMATION, key: 'adminB2bTabConfirmed' },
  { id: COMMERCIAL_STATUS.CONFIRMED, key: 'adminB2bTabConfirmed' },
  { id: COMMERCIAL_STATUS.IN_PRODUCTION, key: 'adminB2bTabConfirmed' },
  { id: COMMERCIAL_STATUS.READY_FOR_PICKUP, key: 'adminB2bTabTransit' },
  { id: COMMERCIAL_STATUS.IN_TRANSIT, key: 'adminB2bTabTransit' },
  { id: COMMERCIAL_STATUS.COMPLETED, key: 'adminB2bTabDone' },
]

function stamp(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function offerLines(order) {
  return (order.items || []).map((item) => ({
    productId: item.productId,
    sizeId: item.sizeId,
    units: item.units,
    orderingMethod: item.orderingMethod,
    cartonCapacity: item.cartonCapacity,
    fullCartons: item.fullCartons,
    remainingUnits: item.remainingUnits,
    unitCents: Math.max(0, Math.floor(Number(item.unitCents || item.estimate?.unitCents) || 0)),
  }))
}

function isoPlusDays(days) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + days)
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function demoOfferDefaults(order, currentOffer) {
  return {
    packagingCents: Math.max(0, Number(currentOffer?.packagingCents) || 0),
    taxCents: Math.max(0, Number(currentOffer?.taxCents) || 0),
    otherCents: Math.max(0, Number(currentOffer?.otherCents) || 0),
    commercialDiscountPercent: Number(currentOffer?.commercialDiscountPercent) || 0,
    paymentTerms: currentOffer?.paymentTerms || 'net30-demo',
    productionTimeline: currentOffer?.productionTimeline || '',
    deliveryFrom: currentOffer?.deliveryFrom || order?.agreement?.deliveryFrom || isoPlusDays(7),
    deliveryTo: currentOffer?.deliveryTo || order?.agreement?.deliveryTo || isoPlusDays(14),
    deliveryDate: currentOffer?.deliveryTo || currentOffer?.deliveryDate || isoPlusDays(14),
    validUntil: currentOffer?.validUntil || isoPlusDays(10),
    shippingCents: Math.max(0, Number(currentOffer?.shippingCents ?? 2500)),
    shippingConfirmed: currentOffer?.shippingConfirmed === true || !currentOffer,
    terms: currentOffer?.terms || '',
  }
}

function AdminB2BOrdersPage() {
  const { t } = useAdminI18n()
  const [params] = useSearchParams()
  const cached = adminCacheGet(B2B_CACHE_KEY)
  const [orders, setOrders] = useState(() => cached || [])
  const [tab, setTab] = useState('')
  const [selected, setSelected] = useState(null)
  const [inventory, setInventory] = useState(null)
  const [review, setReview] = useState(null)
  const [notice, setNotice] = useState(null)
  const [clarify, setClarify] = useState('')
  const [reason, setReason] = useState('')
  const [pickupDate, setPickupDate] = useState('')
  const [trackingNumber, setTrackingNumber] = useState('')
  const [deliveryProof, setDeliveryProof] = useState('')
  const [issueResolution, setIssueResolution] = useState('')
  const [offerForm, setOfferForm] = useState({
    packagingCents: 0,
    taxCents: 0,
    otherCents: 0,
    commercialDiscountPercent: 0,
    paymentTerms: 'net30-demo',
    productionTimeline: '',
    deliveryFrom: '',
    deliveryTo: '',
    deliveryDate: '',
    validUntil: '',
    shippingConfirmed: false,
    terms: '',
  })
  const [lines, setLines] = useState([])
  const [pay, setPay] = useState({ method: 'bank-transfer-demo', terms: 'net30-demo', status: 'simulated_paid' })

  async function refreshOrders({ keepSelected = true, openId = null } = {}) {
    const warm = adminCacheGet(B2B_CACHE_KEY)
    if (warm?.length) setOrders(warm)
    else await prefetchAdminCore()
    const list = await AdminService.listB2BOrders({ query: '', status: '' })
    adminCacheSet(B2B_CACHE_KEY, list)
    setOrders(list)
    const q = openId || params.get('q')
    if (q) {
      const found = list.find((order) => order.id === q || order.reference === q)
      if (found) {
        await openOrder(found)
        return list
      }
    }
    if (keepSelected && selected) {
      const fresh = list.find((order) => order.id === selected.id)
      if (fresh) await openOrder(fresh)
      else setSelected(null)
    }
    return list
  }

  const ready = useAdminPageLoad(
    () => refreshOrders({ keepSelected: true }),
    [],
    { initialReady: Array.isArray(cached) && cached.length > 0, live: true },
  )

  const rows = useMemo(() => (tab ? orders.filter((order) => order.status === tab) : orders), [orders, tab])

  async function openOrder(order) {
    setSelected(order)
    setClarify('')
    setReason('')
    setPickupDate('')
    setTrackingNumber(order.shipment?.trackingNumber || '')
    setDeliveryProof('')
    setIssueResolution('')
    const currentOffer =
      (order.offers || []).find((offer) => offer.status === 'draft')
      || (order.offers || []).find((offer) => offer.version === order.currentOfferVersion)
      || (order.offers || [])[(order.offers || []).length - 1]
      || null
    const fallbackLines = offerLines(order)
    const nextLines = (currentOffer?.lines || fallbackLines).map((line, index) => ({
      ...line,
      unitCents: Math.max(
        0,
        Math.floor(
          Number(
            currentOffer?.lines
              ? line.unitCents
              : line.unitCents || fallbackLines[index]?.unitCents || 0,
          ) || 0,
        ),
      ),
    }))
    setLines(nextLines)
    setOfferForm(demoOfferDefaults(order, currentOffer))
    setPay((current) => ({
      ...current,
      terms: order.agreement?.paymentTerms || order.payment?.terms || currentOffer?.paymentTerms || current.terms,
    }))
    setInventory(await CommercialOrderService.inspectInventory(order.id))
    setReview(await CommercialOrderService.inspectReview(order.id))
  }

  async function run(promise) {
    const result = await promise
    if (!result?.ok) {
      const reasonText = {
        'delivery-past': t.adminB2bDeliveryPast,
        'delivery-range': t.adminB2bDeliveryRangeError,
        'offer-fields': t.adminB2bOfferFields,
        'offer-lines': t.adminB2bOfferLines,
        'business-acceptance-required': t.adminB2bAwaitingBoth,
        'payment-required': t.adminB2bPrepaidRequired,
        inventory: t.adminB2bReserveFailed,
        'invalid-status': t.adminB2bInvalidStatus,
        'inventory-not-allocated': t.adminB2bInventoryMissing,
        'offer-expired': t.adminB2bOfferExpired,
        'shipping-unconfirmed': t.adminB2bShippingUnconfirmed,
        'proof-required': t.adminB2bProofRequired,
        'resolution-required': t.adminB2bResolutionRequired,
        'inventory-incomplete': t.adminB2bInventoryMissing,
        'delivery-issue-required': t.adminB2bActionFailed,
        'shipment-required': t.adminB2bActionFailed,
        'review-incomplete': t.adminB2bReviewIncompleteAction,
        'agreement-required': t.adminB2bActionFailed,
        offer: t.adminB2bOfferMissing,
        persist: t.adminB2bPersistFailed,
        auth: t.adminB2bAuthFailed,
        'admin-auth': t.adminB2bAuthFailed,
        'not-found': t.adminB2bNotFound,
        'supplier-owned': t.adminB2bSupplierOwnsRest,
      }[result?.reason]
      setNotice({
        title: t.adminNoticeError,
        text: reasonText || result?.message || t.adminB2bActionFailed,
        error: true,
      })
    } else {
      setNotice({ title: t.adminNoticeSuccess, text: t.adminB2bSaved })
      setClarify('')
      setReason('')
      if (result.order) await openOrder(result.order)
      else await refreshOrders({ keepSelected: true })
    }
  }

  if (!ready) {
    return <PageSkeleton variant="table" rows={8} columns={5} tabs={6} />
  }

  return (
    <div>
      <PageHeader title={t.adminB2BTitle} description={t.adminB2bLead} />
      <Tabs
        tabs={TABS.map((item) => ({
          id: item.id,
          label: t[item.key],
          count: item.id ? orders.filter((order) => order.status === item.id).length : orders.length,
        }))}
        value={tab}
        onChange={setTab}
      />
      <DataTable
        columns={[
          { key: 'reference', label: t.adminB2bRef, render: (row) => row.reference || row.id },
          { key: 'companyName', label: t.adminB2bCompany },
          { key: 'status', label: t.adminB2bStatus, render: (row) => <Status tone="neutral">{adminCommercialStatusLabel(row.status)}</Status> },
          { key: 'updatedAt', label: t.adminB2bUpdated, render: (row) => stamp(row.updatedAt) },
        ]}
        rows={rows}
        rowKey={(row) => row.id}
        searchable
        searchKeys={['id', 'reference', 'companyName', 'businessEmail']}
        searchPlaceholder={t.adminSearchPlaceholder}
        onRowClick={openOrder}
        emptyTitle={t.adminB2bEmpty}
      />

      <AdminB2BRequestModal
        key={selected?.id || 'closed'}
        order={selected}
        inventory={inventory}
        review={review}
        clarify={clarify}
        setClarify={setClarify}
        reason={reason}
        setReason={setReason}
        pickupDate={pickupDate}
        setPickupDate={setPickupDate}
        trackingNumber={trackingNumber}
        setTrackingNumber={setTrackingNumber}
        deliveryProof={deliveryProof}
        setDeliveryProof={setDeliveryProof}
        issueResolution={issueResolution}
        setIssueResolution={setIssueResolution}
        offerForm={offerForm}
        setOfferForm={setOfferForm}
        lines={lines}
        setLines={setLines}
        pay={pay}
        setPay={setPay}
        onClose={() => setSelected(null)}
        onAccept={() => {
          if (!review?.ok) {
            setNotice({ title: t.adminNoticeError, text: t.adminB2bReviewIncomplete, error: true })
            return
          }
          run(CommercialOrderService.adminAcceptRequest(selected.id))
        }}
        onClarify={() => run(CommercialOrderService.adminRequestClarification(selected.id, clarify))}
        onReject={() => run(CommercialOrderService.adminRejectOrder(selected.id, { reason }))}
        onDraft={() => {
          if (!lines.length || lines.some((line) => Number(line.unitCents) < 1)) {
            setNotice({ title: t.adminNoticeError, text: t.adminB2bOfferLines, error: true })
            return
          }
          run(CommercialOrderService.adminSaveOffer(selected.id, { ...offerForm, lines }, { send: false }))
        }}
        onSendOffer={() => {
          if (!lines.length || lines.some((line) => Number(line.unitCents) < 1)) {
            setNotice({ title: t.adminNoticeError, text: t.adminB2bOfferLines, error: true })
            return
          }
          if (!offerForm.paymentTerms || !offerForm.deliveryFrom || !offerForm.deliveryTo || !offerForm.validUntil || !offerForm.shippingConfirmed) {
            setNotice({ title: t.adminNoticeError, text: t.adminB2bOfferFields, error: true })
            return
          }
          if (offerForm.deliveryFrom > offerForm.deliveryTo) {
            setNotice({ title: t.adminNoticeError, text: t.adminB2bDeliveryRangeError, error: true })
            return
          }
          const today = new Date()
          const pad = (part) => String(part).padStart(2, '0')
          const todayIso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
          if (offerForm.deliveryFrom < todayIso || offerForm.deliveryTo < todayIso) {
            setNotice({ title: t.adminNoticeError, text: t.adminB2bDeliveryPast, error: true })
            return
          }
          run(CommercialOrderService.adminSaveOffer(selected.id, { ...offerForm, lines }, { send: true }))
        }}
        onPdf={() => downloadAgreementPdf(selected, selected.agreement)}
        onPayment={() => run(CommercialOrderService.adminRecordPayment(selected.id, { ...pay, terms: selected.agreement?.paymentTerms, status: 'simulated_paid' }))}
        onConfirm={() => run(CommercialOrderService.adminConfirmAgreement(selected.id))}
        onAllocate={() => run(CommercialOrderService.adminAllocateInventory(selected.id))}
        onCompleteProduction={() => run(CommercialOrderService.adminCompleteProduction(selected.id))}
        onPack={() => run(CommercialOrderService.adminUpdateProduction(selected.id, { status: 'packaging', note: 'Packaging started' }))}
        onReady={() => run(CommercialOrderService.adminMarkReady(selected.id))}
        onAssign={() => run(CommercialOrderService.adminAssignShipment(selected.id, { pickupDate }))}
        onShipmentUpdate={(nextStatus) => run(CommercialOrderService.adminUpdateShipment(selected.id, nextStatus, { trackingNumber, proof: deliveryProof, pickupDate }))}
        onResolveIssue={() => run(CommercialOrderService.adminResolveDeliveryIssue(selected.id, issueResolution))}
        onCancelOrder={() => run(CommercialOrderService.adminCancelOrder(selected.id, reason))}
        onInvoice={() => run(CommercialOrderService.adminIssueInvoice(selected.id))}
      />
      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />
    </div>
  )
}

export default AdminB2BOrdersPage
