import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Package,
  X,
} from 'lucide-react'
import { CommercialOrderService, commercialStageIndex } from '../../services'
import { downloadOfferPdf } from '../B2B/offerPdf'
import { adminCommercialStatusLabel, adminProductLabel, adminSizeLabel } from './adminLabels'
import { useAdminI18n } from './useAdminI18n'
import './AdminB2BRequestModal.css'

const IMAGES = {
  'qizha-paste': '/images/collection-redesign/qizha.webp',
  'black-seed-oil': '/images/collection-redesign/black-seed-oil.webp',
  'gift-set': '/images/collection-redesign/qizha-gift-set.webp',
}

const STAGES = [
  'مراجعة الطلب',
  'العرض التجاري',
  'تأكيد الاتفاق',
  'التجهيز والتنسيق',
  'الشحن والتسليم',
]

const ACTIONS = {
  request_submitted: 'قيد المراجعة',
  request_accepted: 'قُبل الطلب لإعداد العرض',
  clarification_requested: 'طُلب استيضاح',
  clarification_replied: 'رد الشركة',
  offer_draft_saved: 'حُفظت مسودة العرض',
  offer_sent: 'أُرسل العرض التجاري',
  revision_requested: 'طُلب تعديل العرض',
  offer_accepted: 'قُبل العرض',
  offer_rejected: 'رُفض العرض',
  agreement_approved: 'اعتُمدت الاتفاقية',
  payment_recorded: 'سُجّل الدفع',
  agreement_confirmed: 'أُكدت الاتفاقية',
  inventory_allocated: 'خُصص المخزون',
  production_updated: 'حُدث التجهيز',
  ready_for_pickup: 'جاهز للاستلام',
  shipment_assigned: 'عُينت الشحنة',
  logistics_quote_submitted: 'أكد المورّد الشحن',
  logistics_change_approved: 'وافق العميل على تعديل الشحن',
  logistics_change_rejected: 'رفض العميل تعديل الشحن',
  shipment_accept: 'قُبلت الشحنة',
  shipment_pickup_date: 'تأكيد موعد الاستلام',
  shipment_collect: 'تم الاستلام من أبو خارما',
  shipment_transit: 'قيد النقل',
  shipment_customs: 'التخليص الجمركي',
  shipment_out_for_delivery: 'قيد التوصيل',
  shipment_deliver: 'تم التسليم',
  receipt_confirmed: 'أكد العميل الاستلام',
  delivery_issue: 'مشكلة في التسليم',
  request_rejected: 'رُفض الطلب',
  invoice_issued: 'صدرت الفاتورة',
}

function stamp(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function euro(cents) {
  return `${((Number(cents) || 0) / 100).toFixed(2)} €`
}

function centsToEuroInput(cents) {
  return ((Number(cents) || 0) / 100).toFixed(2)
}

function euroInputToCents(value) {
  const normalized = String(value ?? '')
    .replace(',', '.')
    .trim()
  if (!normalized) return 0
  const euros = Number(normalized)
  if (!Number.isFinite(euros)) return 0
  return Math.max(0, Math.round(euros * 100))
}

const PAYMENT_OPTIONS = [
  { id: 'prepaid-demo', label: 'دفع مقدّم' },
  { id: 'net15-demo', label: 'صافي 15 يوماً' },
  { id: 'net30-demo', label: 'صافي 30 يوماً' },
  { id: 'net60-demo', label: 'صافي 60 يوماً' },
  { id: 'cod-demo', label: 'الدفع عند الاستلام' },
]

function offerStatus(status) {
  return {
    draft: 'مسودة',
    sent: 'مرسل',
    superseded: 'مستبدل',
    accepted: 'مقبول',
    rejected: 'مرفوض',
  }[status] || status
}

function paymentTermsLabel(value) {
  return PAYMENT_OPTIONS.find((item) => item.id === value)?.label || value || '—'
}

function deliveryRange(offer) {
  if (!offer) return '—'
  if (offer.deliveryFrom && offer.deliveryTo) return `${offer.deliveryFrom} — ${offer.deliveryTo}`
  return offer.deliveryDate || '—'
}

function todayIso() {
  const date = new Date()
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function deliveryDatesInvalid(form) {
  if (!form.deliveryFrom || !form.deliveryTo) return ''
  if (form.deliveryFrom > form.deliveryTo) return 'range'
  const today = todayIso()
  if (form.deliveryFrom < today || form.deliveryTo < today) return 'past'
  return ''
}

function AdminB2BRequestModal({
  order,
  inventory,
  clarify,
  setClarify,
  reason,
  setReason,
  pickupDate,
  setPickupDate,
  trackingNumber,
  setTrackingNumber,
  deliveryProof,
  setDeliveryProof,
  issueResolution,
  setIssueResolution,
  review,
  offerForm,
  setOfferForm,
  lines,
  setLines,
  onClose,
  onAccept,
  onClarify,
  onReject,
  onDraft,
  onSendOffer,
  onPdf,
  onPayment,
  onConfirm,
  onAllocate,
  onCompleteProduction,
  onPack,
  onReady,
  onAssign,
  onShipmentUpdate,
  onResolveIssue,
  onCancelOrder,
  onInvoice,
}) {
  const { t } = useAdminI18n()
  const [dialog, setDialog] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [reviseOffer, setReviseOffer] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [companyOpen, setCompanyOpen] = useState(() => commercialStageIndex(order?.status) !== 1)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [internalOpen, setInternalOpen] = useState(false)
  const [priceDrafts, setPriceDrafts] = useState(() => (lines || []).map((line) => centsToEuroInput(line.unitCents)))
  const [packDraft, setPackDraft] = useState(() => centsToEuroInput(offerForm.packagingCents))

  useEffect(() => {
    if (!order) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (previewOpen) {
        setPreviewOpen(false)
        return
      }
      if (dialog) {
        setDialog('')
        setDialogError('')
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [order, onClose, dialog, previewOpen])

  useEffect(() => {
    const offerEditable = ['preparing_commercial_offer', 'revision_requested'].includes(order?.status)
      || (order?.status === 'offer_sent' && reviseOffer)
    if (offerEditable) setCompanyOpen(false)
  }, [order?.status, reviseOffer])

  useEffect(() => {
    if (!order) return
    setReviseOffer(false)
    setPreviewOpen(false)
  }, [order?.status, order?.currentOfferVersion])

  if (!order) return null

  const current = commercialStageIndex(order.status)
  const closed = order.status === 'rejected' || order.status === 'cancelled'
  const address = order.deliveryAddress || order.shippingAddress || {}
  const totals = (order.items || []).reduce(
    (sum, item) => ({
      units: sum.units + (Number(item.units) || 0),
      cartons: sum.cartons + (Number(item.handlingCartons ?? item.fullCartons ?? item.cartons) || 0),
    }),
    { units: 0, cartons: 0 },
  )
  const versions = (order.offers || []).filter((offer) => offer.status !== 'draft')
  const preview = CommercialOrderService.previewOffer(order, { ...offerForm, lines })
  const productionNeeded = Boolean(inventory?.productionNeeded || inventory?.shortageUnits > 0)
  const offerEditable = ['preparing_commercial_offer', 'revision_requested'].includes(order.status) || (order.status === 'offer_sent' && reviseOffer)
  const currentOffer = versions.find((offer) => offer.version === order.currentOfferVersion) || versions[versions.length - 1]
  const previousOffers = versions.filter((offer) => offer.version !== currentOffer?.version)
  const offerStage = current === 1
  const sentOfferView = order.status === 'offer_sent' && !reviseOffer && Boolean(currentOffer)
  const dateProblem = deliveryDatesInvalid(offerForm)
  const showProductAside = current >= 3
  const nextOwner = (() => {
    if (order.status === 'pending_review') return t.adminB2bNextAdminReview
    if (order.status === 'awaiting_clarification') return t.adminB2bNextCompanyReply
    if (order.status === 'preparing_commercial_offer' || order.status === 'revision_requested') return t.adminB2bNextAdminOffer
    if (order.status === 'offer_sent') return t.adminB2bNextCompanyOffer
    if (order.status === 'awaiting_confirmation' || order.status === 'offer_accepted') {
      if (!order.agreement?.approvals?.business?.at) return t.adminB2bNextCompanyApproval
      return t.adminB2bNextConfirm
    }
    if (order.status === 'ready_for_pickup' && !order.shipment?.assignedAt) return t.adminB2bNextAssign
    if (['confirmed', 'in_production', 'packaging'].includes(order.status)) return t.adminB2bNextPrep
    if (['collected', 'in_transit', 'customs_clearance', 'out_for_delivery', 'ready_for_pickup'].includes(order.status)) return t.adminB2bNextShip
    if (order.status === 'delivered') return t.adminB2bNextReceipt
    return adminCommercialStatusLabel(order.status)
  })()

  function startRevision() {
    const offer = currentOffer
    if (offer) {
      const nextLines = (offer.lines || []).map((line) => ({
        productId: line.productId,
        sizeId: line.sizeId,
        units: line.units,
        orderingMethod: line.orderingMethod,
        cartonCapacity: line.cartonCapacity,
        fullCartons: line.fullCartons,
        remainingUnits: line.remainingUnits,
        handlingCartons: line.handlingCartons,
        unitCents: line.unitCents,
      }))
      setLines(nextLines)
      setPriceDrafts(nextLines.map((line) => centsToEuroInput(line.unitCents)))
      setPackDraft(centsToEuroInput(offer.packagingCents))
      setOfferForm({
        ...offerForm,
        packagingCents: offer.packagingCents || 0,
        shippingCents: offer.shippingCents,
        commercialDiscountPercent: offer.commercialDiscountPercent || 0,
        paymentTerms: offer.paymentTerms || 'net30-demo',
        deliveryFrom: offer.deliveryFrom || offer.deliveryDate || '',
        deliveryTo: offer.deliveryTo || offer.deliveryDate || '',
        validUntil: offer.validUntil || '',
        terms: offer.terms || '',
      })
    }
    setReviseOffer(true)
  }

  function updateUnitPrice(index, value) {
    setPriceDrafts((currentDrafts) => currentDrafts.map((item, i) => (i === index ? value : item)))
    setLines((currentLines) => currentLines.map((row, i) => (i === index ? { ...row, unitCents: euroInputToCents(value) } : row)))
  }

  function commitUnitPrice(index) {
    const cents = euroInputToCents(priceDrafts[index])
    setPriceDrafts((currentDrafts) => currentDrafts.map((item, i) => (i === index ? centsToEuroInput(cents) : item)))
    setLines((currentLines) => currentLines.map((row, i) => (i === index ? { ...row, unitCents: cents } : row)))
  }

  function updatePackaging(value) {
    setPackDraft(value)
    setOfferForm({ ...offerForm, packagingCents: euroInputToCents(value) })
  }

  function commitPackaging() {
    const cents = euroInputToCents(packDraft)
    setPackDraft(centsToEuroInput(cents))
    setOfferForm({ ...offerForm, packagingCents: cents })
  }

  function updateShipping(value) {
    setOfferForm({ ...offerForm, shippingCents: euroInputToCents(value) })
  }

  return createPortal(
    <div className="ak-b2b-modal" dir="rtl" lang="ar">
      <button type="button" className="ak-b2b-modal__scrim" aria-label={t.adminClose} onClick={onClose} />
      <section className={`ak-b2b-modal__panel${offerEditable ? ' has-offer-bar' : ''}${sentOfferView ? ' is-sent-offer' : ''}`} role="dialog" aria-modal="true" aria-label={order.reference}>
        <header className="ak-b2b-modal__head">
          <div className="ak-b2b-modal__identity">
            <span className="ak-b2b-modal__status"><Clock3 size={14} strokeWidth={1.8} /> {adminCommercialStatusLabel(order.status)}</span>
            <strong>{order.reference}</strong>
            <button
              type="button"
              className="ak-b2b-modal__icon"
              aria-label={t.adminB2bCopy}
              onClick={() => navigator.clipboard?.writeText(order.reference)}
            >
              <Copy size={15} strokeWidth={1.7} />
            </button>
          </div>
          <button type="button" className="ak-b2b-modal__close" aria-label={t.adminClose} onClick={onClose}>
            <X size={18} strokeWidth={1.8} />
          </button>
        </header>

        <div className="ak-b2b-modal__body">
          <div className={`ak-b2b-modal__layout${offerStage ? ' is-offer' : ''}${sentOfferView ? ' is-sent' : ''}`}>
            <div className="ak-b2b-modal__main">
              <ol className="ak-b2b-modal__steps">
                {STAGES.map((label, index) => {
                  const done = !closed && index < current
                  const active = index === current
                  return (
                    <li key={label} className={active ? 'is-current' : done ? 'is-done' : undefined}>
                      <span>{done ? <Check size={14} strokeWidth={2.2} /> : index + 1}</span>
                      <em>{label}</em>
                    </li>
                  )
                })}
              </ol>

              <p className="ak-b2b-modal__next"><span>{t.adminB2bNextOwner}</span>{nextOwner}</p>

              {current === 0 ? (
                <section className="ak-b2b-modal__block">
                  <h3><Package size={15} strokeWidth={1.7} /> {t.adminB2bInventoryStatus}</h3>
                  <table className="ak-b2b-modal__table">
                    <thead>
                      <tr>
                        <th>{t.adminB2bProduct}</th>
                        <th>{t.adminB2bSize}</th>
                        <th>{t.adminB2bRequested}</th>
                        <th>{t.adminB2bAvailable}</th>
                        <th>{t.adminB2bShortage}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(inventory?.lines || []).map((line) => (
                        <tr key={`${line.productId}-${line.sizeId}`}>
                          <td>{adminProductLabel(line.productId)}</td>
                          <td dir="ltr">{adminSizeLabel(line.sizeId)}</td>
                          <td>{line.requested}</td>
                          <td>{line.available}</td>
                          <td>{line.shortage}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="ak-b2b-modal__times">
                    <p>{productionNeeded ? `${t.adminB2bProdDays}: ${inventory?.estimatedProductionDays ?? '—'} ${t.adminB2bDays}` : t.adminB2bNoProduction}</p>
                    <p>{t.adminB2bPackDays}: {inventory?.estimatedPackagingDays ?? '—'} {t.adminB2bDays}</p>
                  </div>
                  {order.notes ? <p className="ak-b2b-modal__note">{t.adminB2bNotes}: {order.notes}</p> : null}
                  {order.migrationNeedsQuantityConfirmation ? <p className="ak-b2b-modal__warn">{t.adminB2bLegacyQuantityConfirmation}</p> : null}
                  {order.clarification ? (
                    <p className="ak-b2b-modal__note">{order.clarification.question}{order.clarification.reply ? ` · ${order.clarification.reply}` : ''}</p>
                  ) : null}
                </section>
              ) : null}

              {order.status === 'pending_review' ? (
                <section className="ak-b2b-modal__decision">
                  <h3>{t.adminB2bDecision}</h3>
                  {review && !review.ok ? <p className="ak-b2b-modal__warn">{t.adminB2bReviewIncomplete}</p> : null}
                  <div className="ak-b2b-modal__buttons">
                    <button type="button" className="ak-b2b-modal__btn" disabled={!review?.ok} onClick={onAccept}>
                      {t.adminB2bAcceptOffer}
                    </button>
                    <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={() => { setDialog('clarify'); setDialogError('') }}>
                      <CircleHelp size={15} strokeWidth={1.8} />
                      {t.adminB2bAskClarify}
                    </button>
                    <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--reject" onClick={() => { setDialog('reject'); setDialogError('') }}>
                      {t.adminB2bReject}
                    </button>
                  </div>
                </section>
              ) : null}

              {current === 1 ? (
                <section className="ak-b2b-modal__offer">
                  {sentOfferView ? (
                    <article className="ak-b2b-modal__quote">
                      <header className="ak-b2b-modal__quote-head">
                        <div>
                          <p className="ak-b2b-modal__quote-kicker">{t.adminB2bSentOffer}</p>
                          <h2>{t.adminB2bAwaitingCompany}</h2>
                          <p>{order.reference} · {t.adminB2bVersion} {currentOffer.version}</p>
                        </div>
                        <div className="ak-b2b-modal__quote-actions">
                          <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={() => downloadOfferPdf(order, currentOffer)}>
                            {t.adminB2bOfferPdf}
                          </button>
                          <button type="button" className="ak-b2b-modal__btn" onClick={startRevision}>
                            {t.adminB2bResendOffer}
                          </button>
                        </div>
                      </header>

                      <details className="ak-b2b-modal__fold">
                        <summary>{t.adminB2bCompanyDetails}</summary>
                        <dl className="ak-b2b-modal__company">
                          <div><dt>{t.adminB2bCompanyName}</dt><dd>{order.companyName || '—'}</dd></div>
                          <div><dt>{t.adminB2bContact}</dt><dd>{order.contactName || '—'}</dd></div>
                          <div><dt>{t.adminB2bEmail}</dt><dd>{order.businessEmail || order.email || '—'}</dd></div>
                          <div><dt>{t.adminB2bPhone}</dt><dd dir="ltr">{order.phone || '—'}</dd></div>
                          <div><dt>{t.adminB2bAddress}</dt><dd>{[address.street, address.houseNumber].filter(Boolean).join(' ')}، {address.postalCode} {address.city}</dd></div>
                        </dl>
                      </details>

                      <section className="ak-b2b-modal__quote-table">
                        <h3>{t.adminB2bPriceSection}</h3>
                        <div className="ak-b2b-modal__price-wrap">
                          <table className="ak-b2b-modal__table ak-b2b-modal__price-table">
                            <thead>
                              <tr>
                                <th>{t.adminB2bProduct}</th>
                                <th>{t.adminB2bSize}</th>
                                <th>{t.adminB2bQty}</th>
                                <th>{t.adminB2bUnitPrice}</th>
                                <th>{t.adminB2bQtyDiscount}</th>
                                <th>{t.adminB2bLineTotal}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(currentOffer.lines || []).map((line) => (
                                <tr key={`${line.productId}-${line.sizeId}`}>
                                  <td>
                                    <span className="ak-b2b-modal__product">
                                      <img src={IMAGES[line.productId] || ''} alt="" />
                                      <span>{adminProductLabel(line.productId)}</span>
                                    </span>
                                  </td>
                                  <td dir="ltr">{adminSizeLabel(line.sizeId)}</td>
                                  <td>{line.units}</td>
                                  <td dir="ltr">{euro(line.unitCents)}</td>
                                  <td>{line.quantityDiscountPercent || 0}%</td>
                                  <td dir="ltr">{euro(line.lineCents)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>

                      <div className="ak-b2b-modal__quote-foot">
                        <section>
                          <h3>{t.adminB2bTermsSection}</h3>
                          <dl className="ak-b2b-modal__quote-terms">
                            <div><dt>{t.adminB2bEta}</dt><dd dir="ltr">{deliveryRange(currentOffer)}</dd></div>
                            <div><dt>{t.adminB2bPayOffer}</dt><dd>{paymentTermsLabel(currentOffer.paymentTerms)}</dd></div>
                            <div><dt>{t.adminB2bValid}</dt><dd dir="ltr">{currentOffer.validUntil || '—'}</dd></div>
                          </dl>
                          {currentOffer.terms ? <p className="ak-b2b-modal__note">{currentOffer.terms}</p> : null}
                        </section>
                        <section className="ak-b2b-modal__quote-total">
                          <h3>{t.adminB2bSummarySection}</h3>
                          <dl>
                            <div><dt>{t.adminB2bMerchandise}</dt><dd dir="ltr">{euro(currentOffer.merchandiseCents)}</dd></div>
                            <div><dt>{t.adminB2bQtyDiscount}</dt><dd dir="ltr">− {euro(currentOffer.quantityDiscountCents)}</dd></div>
                            <div><dt>{t.adminB2bSpecialDiscount}</dt><dd dir="ltr">− {euro(currentOffer.commercialDiscountCents)}</dd></div>
                            {currentOffer.packagingCents ? <div><dt>{t.adminB2bPackCost}</dt><dd dir="ltr">{euro(currentOffer.packagingCents)}</dd></div> : null}
                            <div><dt>{t.adminB2bShipEstimate}</dt><dd dir="ltr">{euro(currentOffer.shippingCents)}</dd></div>
                            <div className="is-total"><dt>{t.adminB2bOffer}</dt><dd dir="ltr">{euro(currentOffer.totalCents)}</dd></div>
                          </dl>
                        </section>
                      </div>

                      <section className="ak-b2b-modal__internal ak-b2b-modal__internal--fold">
                        <button type="button" className="ak-b2b-modal__company-toggle" aria-expanded={internalOpen} onClick={() => setInternalOpen((open) => !open)}>
                          <span>{t.adminB2bInternalOnly}</span>
                          <ChevronDown size={16} strokeWidth={1.8} className={internalOpen ? 'is-open' : undefined} />
                        </button>
                        {internalOpen ? (
                          <dl>
                            <div><dt>{t.adminB2bCost}</dt><dd dir="ltr">{euro(currentOffer.internal?.costCents)}</dd></div>
                            <div><dt>{t.adminB2bProfit}</dt><dd dir="ltr">{euro(currentOffer.internal?.profitCents)}</dd></div>
                            <div><dt>{t.adminB2bMargin}</dt><dd>{currentOffer.internal?.marginPercent ?? '—'}%</dd></div>
                          </dl>
                        ) : null}
                      </section>
                    </article>
                  ) : null}
                  {offerEditable ? (
                    <>
                      <section className="ak-b2b-modal__offer-section">
                        <h3>{t.adminB2bPriceSection}</h3>
                        <div className="ak-b2b-modal__price-wrap">
                          <table className="ak-b2b-modal__table ak-b2b-modal__price-table">
                            <thead>
                              <tr>
                                <th>{t.adminB2bProduct}</th>
                                <th>{t.adminB2bSize}</th>
                                <th>{t.adminB2bQty}</th>
                                <th>{t.adminB2bCartons}</th>
                                <th>{t.adminB2bUnitPrice}</th>
                                <th>{t.adminB2bQtyDiscount}</th>
                                <th>{t.adminB2bLineTotal}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {lines.map((line, index) => {
                                const priced = preview.lines?.[index]
                                return (
                                  <tr key={`${line.productId}-${line.sizeId}`}>
                                    <td>
                                      <span className="ak-b2b-modal__product">
                                        <img src={IMAGES[line.productId] || ''} alt="" />
                                        <span>{adminProductLabel(line.productId)}</span>
                                      </span>
                                    </td>
                                    <td dir="ltr">{adminSizeLabel(line.sizeId)}</td>
                                    <td>{line.units}</td>
                                    <td>{line.fullCartons ?? line.handlingCartons ?? '—'}</td>
                                    <td>
                                      <label className="ak-b2b-modal__money">
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          dir="ltr"
                                          value={priceDrafts[index] ?? centsToEuroInput(line.unitCents)}
                                          onChange={(event) => updateUnitPrice(index, event.target.value)}
                                          onBlur={() => commitUnitPrice(index)}
                                          aria-label={`${t.adminB2bUnitPrice} ${adminProductLabel(line.productId)}`}
                                        />
                                        <span>€</span>
                                      </label>
                                    </td>
                                    <td>{priced?.quantityDiscountPercent || 0}%</td>
                                    <td dir="ltr">{euro(priced?.lineCents)}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="ak-b2b-modal__offer-grid">
                          <label>
                            {t.adminB2bShippingCost}
                            <span className="ak-b2b-modal__money">
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={centsToEuroInput(offerForm.shippingCents)}
                                onChange={(event) => updateShipping(event.target.value)}
                              />
                              <span>€</span>
                            </span>
                          </label>
                          <label>
                            {t.adminB2bSpecialDiscount}
                            <input type="number" min="0" max="40" value={offerForm.commercialDiscountPercent} onChange={(event) => setOfferForm({ ...offerForm, commercialDiscountPercent: event.target.value })} />
                          </label>
                          <label>
                            {t.adminB2bPackCost}
                            <span className="ak-b2b-modal__money">
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={packDraft}
                                onChange={(event) => updatePackaging(event.target.value)}
                                onBlur={commitPackaging}
                              />
                              <span>€</span>
                            </span>
                          </label>
                        </div>
                      </section>

                      <section className="ak-b2b-modal__offer-section">
                        <h3>{t.adminB2bTermsSection}</h3>
                        <div className="ak-b2b-modal__offer-grid">
                          <label>
                            {t.adminB2bDeliveryFrom}
                            <input type="date" min={todayIso()} value={offerForm.deliveryFrom} onChange={(event) => setOfferForm({ ...offerForm, deliveryFrom: event.target.value })} />
                          </label>
                          <label>
                            {t.adminB2bDeliveryTo}
                            <input type="date" min={todayIso()} value={offerForm.deliveryTo} onChange={(event) => setOfferForm({ ...offerForm, deliveryTo: event.target.value })} />
                          </label>
                          <label>
                            {t.adminB2bValid}
                            <input type="date" value={offerForm.validUntil} onChange={(event) => setOfferForm({ ...offerForm, validUntil: event.target.value })} />
                          </label>
                          <label>
                            {t.adminB2bPayOffer}
                            <select value={offerForm.paymentTerms} onChange={(event) => setOfferForm({ ...offerForm, paymentTerms: event.target.value })}>
                              {PAYMENT_OPTIONS.map((item) => (
                                <option key={item.id} value={item.id}>{item.label}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <label className="ak-b2b-modal__carrier-confirm">
                          <input
                            type="checkbox"
                            checked={Boolean(offerForm.shippingConfirmed)}
                            onChange={(event) => setOfferForm({ ...offerForm, shippingConfirmed: event.target.checked })}
                          />
                          <span>{t.adminB2bShippingConfirmed}</span>
                        </label>
                        <label>
                          {t.adminB2bTerms}
                          <textarea value={offerForm.terms} onChange={(event) => setOfferForm({ ...offerForm, terms: event.target.value })} placeholder={t.adminB2bTerms} rows={2} />
                        </label>
                      </section>
                    </>
                  ) : null}
                  {sentOfferView || previousOffers.length ? (
                    <section className="ak-b2b-modal__offer-history">
                      <button type="button" className="ak-b2b-modal__company-toggle" aria-expanded={historyOpen} onClick={() => setHistoryOpen((open) => !open)}>
                        <span>{t.adminB2bOfferHistory}</span>
                        <ChevronDown size={16} strokeWidth={1.8} className={historyOpen ? 'is-open' : undefined} />
                      </button>
                      {historyOpen ? (
                        previousOffers.length ? (
                          <ol className="ak-b2b-modal__history ak-b2b-modal__history--quiet">
                            {previousOffers.map((offer) => (
                              <li key={offer.version}>
                                <strong>{t.adminB2bVersion} {offer.version} · {offerStatus(offer.status)}</strong>
                                <span dir="ltr">{euro(offer.totalCents)} · {paymentTermsLabel(offer.paymentTerms)} · {deliveryRange(offer)}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="ak-b2b-modal__note">{t.adminB2bNoPreviousOffers}</p>
                        )
                      ) : null}
                    </section>
                  ) : null}
                  {(order.negotiation || []).length ? (
                    <details className="ak-b2b-modal__fold">
                      <summary>{t.adminB2bOfferHistory}</summary>
                      {(order.negotiation || []).map((item) => <p key={item.at} className="ak-b2b-modal__note">{item.comments}</p>)}
                    </details>
                  ) : null}
                </section>
              ) : null}

              {current === 2 && order.agreement ? (
                <section className="ak-b2b-agree" dir="rtl">
                  <header className="ak-b2b-agree__head">
                    <div>
                      <p>{t.adminB2bApprovals}</p>
                      <h3>{t.adminB2bAgreementSummary}</h3>
                    </div>
                    <div className="ak-b2b-agree__ref">
                      <strong>{order.reference}</strong>
                      <span>{t.adminB2bVersion} {order.agreement.version || 1}</span>
                    </div>
                  </header>

                  <div className="ak-b2b-agree__table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t.adminB2bProduct}</th>
                          <th>{t.adminB2bQty}</th>
                          <th>{t.adminB2bUnitPrice}</th>
                          <th>{t.adminB2bDiscount}</th>
                          <th>{t.adminB2bLineTotal}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(order.agreement.lines || []).map((line) => (
                          <tr key={`${line.productId}-${line.sizeId}`}>
                            <td>
                              <strong>{adminProductLabel(line.productId)}</strong>
                              <span>{adminSizeLabel(line.sizeId)}</span>
                            </td>
                            <td>{line.units}</td>
                            <td dir="ltr">{euro(line.unitCents)}</td>
                            <td>{line.quantityDiscountPercent ? `${line.quantityDiscountPercent}%` : '—'}</td>
                            <td dir="ltr">{euro(line.lineCents ?? line.units * (line.discountedUnitCents ?? line.unitCents))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <dl className="ak-b2b-agree__totals">
                    <div><dt>{t.adminB2bMerchandise}</dt><dd dir="ltr">{euro(order.agreement.merchandiseCents)}</dd></div>
                    {order.agreement.quantityDiscountCents ? <div><dt>{t.adminB2bQtyDiscount}</dt><dd dir="ltr">− {euro(order.agreement.quantityDiscountCents)}</dd></div> : null}
                    {order.agreement.commercialDiscountCents ? <div><dt>{t.adminB2bSpecialDiscount}</dt><dd dir="ltr">− {euro(order.agreement.commercialDiscountCents)}</dd></div> : null}
                    {order.agreement.packagingCents ? <div><dt>{t.adminB2bPackCost}</dt><dd dir="ltr">{euro(order.agreement.packagingCents)}</dd></div> : null}
                    <div><dt>{t.adminB2bShipEstimate}</dt><dd dir="ltr">{euro(order.agreement.shippingCents)}</dd></div>
                    <div className="is-total"><dt>{t.adminB2bAgreementTotal}</dt><dd dir="ltr">{euro(order.agreement.totalCents)}</dd></div>
                  </dl>

                  <dl className="ak-b2b-agree__facts">
                    <div><dt>{t.adminB2bDeliveryRange}</dt><dd dir="ltr">{deliveryRange(order.agreement)}</dd></div>
                    <div><dt>{t.adminB2bPayOffer}</dt><dd>{paymentTermsLabel(order.agreement.paymentTerms)}</dd></div>
                  </dl>

                  <div className="ak-b2b-agree__approvals">
                    <div className={order.agreement.approvals?.business?.at ? 'is-confirmed' : undefined}>
                      <p>{t.adminB2bBusinessApproval}</p>
                      <strong>{order.agreement.approvals?.business?.at ? t.adminB2bApprovalConfirmed : t.adminB2bApprovalPending}</strong>
                      <span dir="ltr">{order.agreement.approvals?.business?.at ? stamp(order.agreement.approvals.business.at) : t.adminB2bApprovalWaiting}</span>
                    </div>
                    <div className={order.confirmedByAdmin ? 'is-confirmed' : undefined}>
                      <p>{t.adminB2bAdminApproval}</p>
                      <strong>{order.confirmedByAdmin ? t.adminB2bApprovalConfirmed : t.adminB2bApprovalWaiting}</strong>
                      <span dir="ltr">{order.agreement.approvals?.admin?.at ? stamp(order.agreement.approvals.admin.at) : t.adminB2bConfirmProceed}</span>
                    </div>
                  </div>
                  <p className="ak-b2b-modal__note">{t.adminB2bDemoNote}</p>

                  {order.agreement.paymentTerms === 'prepaid-demo' ? (
                    <div className="ak-b2b-agree__pay">
                      <p>{t.adminB2bPrepaidNote}</p>
                      <strong>{order.paymentStatus === 'simulated_paid' ? t.adminB2bPayPaid : t.adminB2bPrepaidRequired}</strong>
                      {order.status === 'awaiting_confirmation' && order.paymentStatus !== 'simulated_paid' ? (
                        <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={onPayment}>{t.adminB2bConfirmPrepaid}</button>
                      ) : null}
                    </div>
                  ) : (
                    <p className="ak-b2b-modal__note">{t.adminB2bDeferredNote}</p>
                  )}

                  <div className="ak-b2b-agree__actions">
                    <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={onPdf}>{t.adminB2bPdf}</button>
                    {order.status === 'awaiting_confirmation' ? (
                      <button
                        type="button"
                        className="ak-b2b-modal__btn"
                        onClick={onConfirm}
                        disabled={
                          !order.agreement.approvals?.business?.at
                          || (order.agreement.paymentTerms === 'prepaid-demo' && order.paymentStatus !== 'simulated_paid')
                          || deliveryDatesInvalid({
                            deliveryFrom: order.agreement.deliveryFrom || order.agreement.deliveryDate,
                            deliveryTo: order.agreement.deliveryTo || order.agreement.deliveryDate,
                          }) !== ''
                        }
                      >
                        {t.adminB2bConfirmProceed}
                      </button>
                    ) : null}
                  </div>
                  {order.status === 'awaiting_confirmation' && !order.agreement.approvals?.business?.at ? (
                    <p className="ak-b2b-modal__note">{t.adminB2bAwaitingBoth}</p>
                  ) : null}
                </section>
              ) : null}

              {current === 3 ? (
                <section className="ak-b2b-modal__block ak-b2b-modal__form">
                  <h3>{STAGES[3]}</h3>
                  {order.inventoryAllocation?.allocatedAt ? (
                    <p className="ak-b2b-modal__note">{t.adminB2bReserved}</p>
                  ) : order.status === 'confirmed' ? (
                    <button type="button" className="ak-b2b-modal__btn" onClick={onAllocate}>{t.adminB2bAllocate}</button>
                  ) : null}
                  {order.status === 'in_production' && productionNeeded ? (
                    <div>
                      <p className="ak-b2b-modal__note">{t.adminB2bProductionNeeded}: {inventory?.shortageUnits || 0}</p>
                      <button type="button" className="ak-b2b-modal__btn" onClick={onCompleteProduction}>{t.adminB2bCompleteProduction}</button>
                    </div>
                  ) : order.status === 'in_production' && order.inventoryAllocation?.allocatedAt ? (
                    <button type="button" className="ak-b2b-modal__btn" onClick={onPack}>{t.adminB2bPack}</button>
                  ) : null}
                  {order.status === 'packaging' ? (
                    <button type="button" className="ak-b2b-modal__btn" onClick={onReady}>{t.adminB2bReady}</button>
                  ) : null}
                  {order.status === 'ready_for_pickup' && !order.shipment?.assignedAt ? (
                    <div className="ak-b2b-modal__accept">
                      <p>{t.adminB2bExternalCarrier}</p>
                      <label>
                        <span>{t.adminB2bPickup}</span>
                        <input type="date" value={pickupDate} onChange={(event) => setPickupDate(event.target.value)} />
                      </label>
                      <button type="button" className="ak-b2b-modal__btn" onClick={onAssign}>{t.adminB2bCreateShipment}</button>
                    </div>
                  ) : null}
                  {order.shipment?.assignedAt ? (
                    <div className="ak-b2b-modal__ship-update">
                      <p>{order.shipment.cartons} ? {order.shipment.weightKg} kg ? {order.shipment.origin} ? {order.shipment.destination}</p>
                      <p>{t.adminB2bExternalCarrier}: {t.adminB2bWhatsApp}</p>
                      <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={() => navigator.clipboard?.writeText([
                        order.reference,
                        order.shipment.destination,
                        (order.items || []).map((item) => item.productId + ' ' + item.sizeId + ' ? ' + item.units).join('\n'),
                        t.adminB2bTracking + ': ' + (trackingNumber || order.shipment.trackingNumber || '?'),
                      ].join('\n'))}>{t.adminB2bCopyWhatsApp}</button>
                    </div>
                  ) : null}

                </section>
              ) : null}

              {current >= 3 && order.shipment?.assignedAt ? (
                <section className="ak-b2b-modal__block">
                  <h3>{t.adminB2bShipment}</h3>
                  <p>{t.adminB2bTracking}: {order.shipment?.trackingNumber || '?'}</p>
                  <p>{adminCommercialStatusLabel(order.status)}</p>
                  {order.shipment?.pickupDate ? <p>{t.adminB2bPickup}: {order.shipment.pickupDate}</p> : null}
                  {order.shipment?.assignedAt && order.status !== 'delivered' ? (
                    <div className="ak-b2b-modal__ship-update">
                      <label>
                        <span>{t.adminB2bTracking}</span>
                        <input type="text" dir="ltr" value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} />
                      </label>
                      {order.status === 'out_for_delivery' ? (
                        <label>
                          <span>{t.adminB2bDeliveryProof}</span>
                          <textarea value={deliveryProof} onChange={(event) => setDeliveryProof(event.target.value)} rows={2} />
                        </label>
                      ) : null}
                      <button type="button" className="ak-b2b-modal__btn" onClick={() => onShipmentUpdate(({ ready_for_pickup: 'collected', collected: 'export_preparation', export_preparation: 'in_transit', in_transit: 'customs_clearance', customs_clearance: 'arrived_in_germany', arrived_in_germany: 'out_for_delivery', out_for_delivery: 'delivered' })[order.status])}>
                        {t.adminB2bUpdateShipment}: {adminCommercialStatusLabel(({ ready_for_pickup: 'collected', collected: 'export_preparation', export_preparation: 'in_transit', in_transit: 'customs_clearance', customs_clearance: 'arrived_in_germany', arrived_in_germany: 'out_for_delivery', out_for_delivery: 'delivered' })[order.status])}
                      </button>
                    </div>
                  ) : null}
                  {order.receipt?.status === 'issue_reported' ? (
                    <div className="ak-b2b-modal__ship-update">
                      <p>{order.receipt.issue}</p>
                      <label>
                        <span>{t.adminB2bResolution}</span>
                        <textarea value={issueResolution} onChange={(event) => setIssueResolution(event.target.value)} rows={2} />
                      </label>
                      <button type="button" className="ak-b2b-modal__btn" onClick={onResolveIssue}>{t.adminB2bResolveIssue}</button>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {order.invoiceId && current >= 2 ? (
                <p className="ak-b2b-modal__note">{t.adminB2bInvoiceAuto}</p>
              ) : order.agreement && order.confirmedByAdmin && current >= 2 ? (
                <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={onInvoice}>{t.adminB2bInvoice}</button>
              ) : null}
              {order.rejectionReason ? <p className="ak-b2b-modal__note">{t.adminB2bRejectReason}: {order.rejectionReason}</p> : null}

              {!closed && !['collected', 'export_preparation', 'in_transit', 'customs_clearance', 'arrived_in_germany', 'out_for_delivery', 'delivered', 'completed'].includes(order.status) ? (
                <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--reject" onClick={onCancelOrder}>{t.adminB2bCancelOrder}</button>
              ) : null}

              <details className="ak-b2b-modal__fold">
                <summary>{t.adminB2bHistory}</summary>
                <ol className="ak-b2b-modal__timeline">
                  {(order.activity || []).map((event, index) => (
                    <li key={`${event.at}-${index}`}>
                      <strong>{ACTIONS[event.action] || adminCommercialStatusLabel(event.status)}</strong>
                      <span dir="ltr">{stamp(event.at)}</span>
                    </li>
                  ))}
                </ol>
              </details>
            </div>

            {sentOfferView ? null : (
            <aside className="ak-b2b-modal__side">
              {sentOfferView ? null : offerStage && offerEditable ? (
                <section className="ak-b2b-modal__summary">
                  <h2>{t.adminB2bSummarySection}</h2>
                  <dl>
                    <div><dt>{t.adminB2bMerchandise}</dt><dd dir="ltr">{euro(preview.merchandiseCents)}</dd></div>
                    <div><dt>{t.adminB2bQtyDiscount}</dt><dd dir="ltr">− {euro(preview.quantityDiscountCents)}</dd></div>
                    <div><dt>{t.adminB2bSpecialDiscount}</dt><dd dir="ltr">− {euro(preview.commercialDiscountCents)}</dd></div>
                    <div><dt>{t.adminB2bNet}</dt><dd dir="ltr">{euro(preview.merchandiseCents - preview.quantityDiscountCents - preview.commercialDiscountCents)}</dd></div>
                    <div><dt>{t.adminB2bPackCost}</dt><dd dir="ltr">{euro(preview.packagingCents)}</dd></div>
                    <div><dt>{t.adminB2bShipEstimate}</dt><dd dir="ltr">{euro(preview.shippingCents)}</dd></div>
                    <div className="is-total"><dt>{t.adminB2bOffer}</dt><dd dir="ltr">{euro(preview.totalCents)}</dd></div>
                  </dl>
                  <details className="ak-b2b-modal__fold">
                    <summary>{t.adminB2bInternalOnly}</summary>
                    <dl>
                      <div><dt>{t.adminB2bCost}</dt><dd dir="ltr">{euro(preview.internal.costCents)}</dd></div>
                      <div><dt>{t.adminB2bProfit}</dt><dd dir="ltr">{euro(preview.internal.profitCents)}</dd></div>
                      <div><dt>{t.adminB2bMargin}</dt><dd>{preview.internal.marginPercent}%</dd></div>
                    </dl>
                  </details>
                </section>
              ) : showProductAside ? (
              <section className="ak-b2b-modal__card">
                <h2><Package size={16} strokeWidth={1.7} /> {t.adminB2bProducts}</h2>
                <table className="ak-b2b-modal__table">
                  <thead>
                    <tr>
                      <th>{t.adminB2bProduct}</th>
                      <th>{t.adminB2bSize}</th>
                      <th>{t.adminB2bQty}</th>
                      <th>{t.adminB2bPack}</th>
                      <th>{t.adminB2bCartons}</th>
                      <th>{t.adminB2bLoose}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.items || []).map((item) => (
                      <tr key={`${item.productId}-${item.sizeId}`}>
                        <td>
                          <span className="ak-b2b-modal__product">
                            <img src={IMAGES[item.productId] || ''} alt="" />
                            <span>{adminProductLabel(item.productId)}</span>
                          </span>
                        </td>
                        <td dir="ltr">{adminSizeLabel(item.sizeId)}</td>
                        <td>{item.units}</td>
                        <td>{item.cartonCapacity || '—'}</td>
                        <td>{item.fullCartons ?? item.cartons ?? '—'}</td>
                        <td>{item.remainingUnits ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="ak-b2b-modal__totals">
                  <div><span>{t.adminB2bTotalUnits}</span><strong>{totals.units}</strong></div>
                  <div><span>{t.adminB2bTotalCartons}</span><strong>{totals.cartons}</strong></div>
                </div>
              </section>
              ) : null}

              {sentOfferView ? null : (
              <section className="ak-b2b-modal__card ak-b2b-modal__company-card">
                <button
                  type="button"
                  className="ak-b2b-modal__company-toggle"
                  aria-expanded={companyOpen}
                  onClick={() => setCompanyOpen((open) => !open)}
                >
                  <span><Building2 size={16} strokeWidth={1.7} /> {t.adminB2bCompanyDetails}</span>
                  <ChevronDown size={16} strokeWidth={1.8} className={companyOpen ? 'is-open' : undefined} />
                </button>
                {companyOpen ? (
                  <dl className="ak-b2b-modal__company">
                    <div><dt>{t.adminB2bCompanyName}</dt><dd>{order.companyName || '—'}</dd></div>
                    <div><dt>{t.adminB2bContact}</dt><dd>{order.contactName || '—'}</dd></div>
                    <div><dt>{t.adminB2bEmail}</dt><dd>{order.businessEmail || order.email || '—'}</dd></div>
                    <div><dt>{t.adminB2bPhone}</dt><dd dir="ltr">{order.phone || '—'}</dd></div>
                    <div><dt>{t.adminB2bAddress}</dt><dd>{[address.street, address.houseNumber].filter(Boolean).join(' ')}، {address.postalCode} {address.city}</dd></div>
                    <div><dt>{t.adminB2bCountry}</dt><dd>{address.country === 'DE' || !address.country ? t.adminB2bGermany : address.country}</dd></div>
                  </dl>
                ) : (
                  <p className="ak-b2b-modal__company-brief">{order.companyName || '—'} · {order.contactName || '—'}</p>
                )}
              </section>
              )}
            </aside>
            )}
          </div>
        </div>

        {offerEditable ? (
          <footer className="ak-b2b-modal__offer-bar">
            <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={onDraft}>{t.adminB2bDraft}</button>
            <button type="button" className="ak-b2b-modal__btn" onClick={() => setPreviewOpen(true)}>{t.adminB2bSendOffer}</button>
          </footer>
        ) : null}
      </section>

      {previewOpen ? (
        <div className="ak-b2b-modal__dialog-root" role="presentation">
          <button type="button" className="ak-b2b-modal__dialog-scrim" aria-label={t.adminClose} onClick={() => setPreviewOpen(false)} />
          <section className="ak-b2b-modal__dialog ak-b2b-modal__preview" role="dialog" aria-modal="true" aria-label={t.adminB2bPreviewTitle}>
            <h3>{t.adminB2bPreviewTitle}</h3>
            <p>{order.companyName || '—'} · {order.reference}</p>
            <ul>
              {(preview.lines || []).map((line) => (
                <li key={`${line.productId}-${line.sizeId}`}>
                  <span>{adminProductLabel(line.productId)} · {adminSizeLabel(line.sizeId)} · {line.units}</span>
                  <strong dir="ltr">{euro(line.lineCents)}</strong>
                </li>
              ))}
            </ul>
            <dl>
              <div><dt>{t.adminB2bQtyDiscount}</dt><dd dir="ltr">{euro(preview.quantityDiscountCents)}</dd></div>
              <div><dt>{t.adminB2bSpecialDiscount}</dt><dd dir="ltr">{euro(preview.commercialDiscountCents)}</dd></div>
              <div><dt>{t.adminB2bShipEstimate}</dt><dd dir="ltr">{euro(preview.shippingCents)}</dd></div>
              <div><dt>{t.adminB2bPayOffer}</dt><dd>{paymentTermsLabel(offerForm.paymentTerms)}</dd></div>
              <div><dt>{t.adminB2bEta}</dt><dd dir="ltr">{offerForm.deliveryFrom || '—'} — {offerForm.deliveryTo || '—'}</dd></div>
              <div><dt>{t.adminB2bValid}</dt><dd dir="ltr">{offerForm.validUntil || '—'}</dd></div>
              <div className="is-total"><dt>{t.adminB2bOffer}</dt><dd dir="ltr">{euro(preview.totalCents)}</dd></div>
            </dl>
            {dateProblem ? <p className="ak-b2b-modal__warn">{dateProblem === 'past' ? t.adminB2bDeliveryPast : t.adminB2bDeliveryRangeError}</p> : null}
            <div className="ak-b2b-modal__buttons">
              <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={() => setPreviewOpen(false)}>{t.adminCancel}</button>
              <button
                type="button"
                className="ak-b2b-modal__btn"
                disabled={Boolean(dateProblem)}
                onClick={() => {
                  if (dateProblem) return
                  setPreviewOpen(false)
                  onSendOffer()
                }}
              >
                {t.adminB2bConfirmSend}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {dialog ? (
        <div className="ak-b2b-modal__dialog-root" role="presentation">
          <button
            type="button"
            className="ak-b2b-modal__dialog-scrim"
            aria-label={t.adminClose}
            onClick={() => { setDialog(''); setDialogError('') }}
          />
          <section className="ak-b2b-modal__dialog" role="dialog" aria-modal="true" aria-label={dialog === 'clarify' ? t.adminB2bClarifyTitle : t.adminB2bRejectTitle}>
            <h3>{dialog === 'clarify' ? t.adminB2bClarifyTitle : t.adminB2bRejectTitle}</h3>
            <textarea
              value={dialog === 'clarify' ? clarify : reason}
              onChange={(event) => {
                setDialogError('')
                if (dialog === 'clarify') setClarify(event.target.value)
                else setReason(event.target.value)
              }}
              placeholder={dialog === 'clarify' ? t.adminB2bClarify : t.adminB2bRejectReason}
              rows={3}
            />
            {dialogError ? <p className="ak-b2b-modal__warn">{dialogError}</p> : null}
            <div className="ak-b2b-modal__buttons">
              <button type="button" className="ak-b2b-modal__btn ak-b2b-modal__btn--ghost" onClick={() => { setDialog(''); setDialogError('') }}>
                {t.adminCancel}
              </button>
              <button
                type="button"
                className={`ak-b2b-modal__btn${dialog === 'reject' ? ' ak-b2b-modal__btn--reject' : ''}`}
                onClick={() => {
                  const message = dialog === 'clarify' ? clarify : reason
                  if (!String(message || '').trim()) {
                    setDialogError(t.adminB2bMessageRequired)
                    return
                  }
                  if (dialog === 'clarify') onClarify()
                  else onReject()
                  setDialog('')
                  setDialogError('')
                }}
              >
                {t.adminB2bConfirmAction}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>,
    document.body,
  )
}

export default AdminB2BRequestModal
