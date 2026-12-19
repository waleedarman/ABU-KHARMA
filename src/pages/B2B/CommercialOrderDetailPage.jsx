import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Box, ChevronRight, Clock3, FileText, Handshake, Home, Info, Package } from 'lucide-react'
import { AuthService, CommercialOrderService, commercialStageIndex } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatDay, money, statusLabel } from './b2bFormat'
import AgreementPreview, { offerStatusLabel, paymentTermLabel } from './AgreementPreview'
import { downloadAgreementPdf } from './agreementPdf'
import './CommercialOrderDetail.css'

const images = {
  'qizha-paste': '/images/collection-redesign/qizha.webp',
  'black-seed-oil': '/images/collection-redesign/black-seed-oil.webp',
  'gift-set': '/images/collection-redesign/qizha-gift-set.webp',
}

const PRODUCTION = ['confirmed', 'in_production', 'packaging', 'ready_for_pickup']
const TRANSIT = ['collected', 'export_preparation', 'in_transit', 'customs_clearance', 'arrived_in_germany', 'out_for_delivery']

function currentOffer(order) {
  const offers = order.offers || []
  const version = Number(order.currentOfferVersion) || 0
  const match = offers.find((item) => item.version === version && ['sent', 'accepted'].includes(item.status))
  if (match) return match
  return [...offers].reverse().find((item) => ['sent', 'accepted'].includes(item.status)) || null
}

function shipActionLabel(action, t) {
  const labels = {
    ready_for_pickup: t.b2bShipReady,
    collected: t.b2bShipCollect,
    export_preparation: t.b2bShipExport,
    in_transit: t.b2bShipTransit,
    customs_clearance: t.b2bShipCustoms,
    arrived_in_germany: t.b2bShipArrived,
    out_for_delivery: t.b2bShipOut,
    delivered: t.b2bShipDeliver,
  }
  return labels[action] || action
}

function stageOf(order) {
  if (order.status === 'rejected' || order.status === 'cancelled') return 'closed'
  if (order.status === 'completed') return 'completed'
  if (order.status === 'delivered') return 'receipt'
  if (TRANSIT.includes(order.status)) return 'shipping'
  if (PRODUCTION.includes(order.status)) return 'production'
  // Formal agreement only — requestMeta stored in agreement JSON must not skip the offer stage.
  const hasContract = Boolean(
    order.agreement
    && (order.agreement.id || order.agreement.offerVersion || order.agreement.approvals || Array.isArray(order.agreement.lines)),
  )
  if (hasContract || order.status === 'awaiting_confirmation' || order.status === 'offer_accepted') return 'contract'
  if (['preparing_commercial_offer', 'offer_sent', 'revision_requested'].includes(order.status)) return 'offer'
  return 'review'
}

function CommercialOrderDetailPage() {
  const { orderId } = useParams()
  const { t, lang, isRtl } = useLanguage()
  const navigate = useNavigate()
  const products = useMemo(() => CommercialOrderService.getProducts(), [])
  const [order, setOrder] = useState(null)
  const [reply, setReply] = useState('')
  const [comment, setComment] = useState('')
  const [issue, setIssue] = useState('')
  const [message, setMessage] = useState('')
  const [offerAction, setOfferAction] = useState('')
  const [issueOpen, setIssueOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [editItems, setEditItems] = useState([])
  const [editAddress, setEditAddress] = useState({})

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    async function load() {
      const found = await CommercialOrderService.getById(orderId)
      if (!found) {
        setOrder(null)
        setMessage('')
        return
      }
      const session = AuthService.getSession?.() || null
      const user = AuthService.getCurrentUser?.() || null
      const email = String(user?.email || session?.email || '').toLowerCase()
      const userId = session?.userId || user?.id || null
      const owns =
        (userId && (found.userId === userId || found.businessKey === `uid:${userId}`)) ||
        (email && found.businessKey === `b2b:${email}`) ||
        (email && String(found.businessEmail || '').toLowerCase() === email)
      if (!owns) {
        setOrder(null)
        setMessage('forbidden')
        return
      }
      setMessage('')
      setOrder(found)
      setEditItems((found?.items || []).map((item) => ({ ...item })))
      setEditAddress({ ...(found?.deliveryAddress || found?.shippingAddress || {}) })
    }
    load()
    return CommercialOrderService.subscribe(() => load())
  }, [orderId])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/konto-auswaehlen" replace state={{ next: `/unternehmen/auftraege/${orderId}` }} />
  }

  if (message === 'forbidden') return <main className="ak-req"><p className="ak-req__error">{t.b2bForbidden}</p></main>
  if (!order) return <main className="ak-req"><p>{t.b2bLoading}</p></main>

  const offer = currentOffer(order)
  const stage = stageOf(order)
  const versions = (order.offers || []).filter((item) => item.status !== 'draft')
  const totals = order.items.reduce(
    (sum, item) => ({
      units: sum.units + (Number(item.units) || 0),
      cartons: sum.cartons + (Number(item.handlingCartons ?? item.fullCartons ?? item.cartons) || 0),
      loose: sum.loose + (Number(item.remainingUnits) || 0),
    }),
    { units: 0, cartons: 0, loose: 0 },
  )
  const methods = [...new Set(order.items.map((item) => (item.orderingMethod === 'cartons' ? 'cartons' : 'units')))]
  const methodLabel = methods.length > 1
    ? `${t.b2bOrderByCartons} · ${t.b2bOrderByUnits}`
    : methods[0] === 'cartons' ? t.b2bOrderByCartons : t.b2bOrderByUnits
  const capacityLabel = order.items
    .map((item) => `${item.cartonCapacity || '—'} ${t.b2bFieldUnits.toLowerCase()} (${item.sizeId === 'set' ? t.b2bSizeSet : item.sizeLabel || item.sizeId})`)
    .join(' · ')

  const stageIndex = commercialStageIndex(order.status)
  const showProduction = PRODUCTION.includes(order.status) || TRANSIT.includes(order.status) || ['delivered', 'completed'].includes(order.status)
  const showShipment = Boolean(order.shipment?.assignedAt)
  const canEditRequest = !order.agreement && ['pending_review', 'awaiting_clarification', 'preparing_commercial_offer', 'offer_sent', 'revision_requested'].includes(order.status)
  const canCancelRequest = ['pending_review', 'awaiting_clarification', 'preparing_commercial_offer', 'offer_sent', 'revision_requested', 'awaiting_confirmation', 'confirmed', 'in_production', 'packaging', 'ready_for_pickup'].includes(order.status)

  function productName(item) {
    const product = products.find((entry) => entry.id === item.productId)
    return t[product?.nameKey] || item.productId
  }

  function sizeLabel(item) {
    return item.sizeId === 'set' ? t.b2bSizeSet : item.sizeLabel || item.sizeId
  }

  function paymentText() {
    if (order.paymentStatus === 'simulated_paid') return t.b2bPaidDemo
    if (order.paymentStatus === 'terms_recorded') return t.b2bTermsRecorded
    if (order.paymentStatus === 'due_on_terms') return t.b2bDueOnTerms
    return t.b2bUnpaid
  }

  function actionError(result) {
    const mapped = {
      'delivery-past': t.b2bDeliveryPast,
      'delivery-range': t.b2bDeliveryRangeInvalid,
      'offer-fields': t.b2bDeliveryMissing,
      'offer-expired': t.b2bOfferExpired,
      message: t.b2bMessageRequired,
      'invalid-status': t.b2bInvalidStatus,
      address: t.b2bErrAddress,
      postal: t.b2bErrAddress,
      moq: t.b2bErrMoq,
      'delivery-issue-open': t.b2bIssueWaiting,
      forbidden: t.b2bForbidden,
      offer: t.b2bWaitingOffer,
      persist: t.b2bErrSubmit,
      auth: t.b2bForbidden,
      'not-found': t.b2bErrSubmit,
    }[result?.reason]
    return mapped || t.b2bErrSubmit
  }

  function nextStepText() {
    if (order.status === 'pending_review') return t.b2bNextAdminReview
    if (order.status === 'awaiting_clarification') return t.b2bNextCompanyReply
    if (order.status === 'preparing_commercial_offer' || order.status === 'revision_requested') return t.b2bNextAdminOffer
    if (order.status === 'offer_sent') return t.b2bNextCompanyOffer
    if (order.status === 'awaiting_confirmation' || order.status === 'offer_accepted') {
      if (!order.agreement?.approvals?.business?.at) return t.b2bNextCompanyApproval
      if (!order.agreement?.approvals?.admin?.at) return t.b2bNextAdminApproval
      return t.b2bNextAdminConfirm
    }
    if (['confirmed', 'in_production', 'packaging', 'ready_for_pickup'].includes(order.status)) return t.b2bNextPrep
    if (TRANSIT.includes(order.status)) return t.b2bNextShip
    if (order.status === 'delivered') return t.b2bNextReceipt
    return statusLabel(order.status, lang)
  }

  function waitingText() {
    if (order.status === 'awaiting_clarification') return t.b2bWaitingReply
    if (order.status === 'preparing_commercial_offer') return t.b2bPreparingOffer
    return t.b2bWaitingOffer
  }

  async function act(kind) {
    let result
    if (kind === 'accept') result = await CommercialOrderService.acceptOffer(order.id)
    if (kind === 'reject') result = await CommercialOrderService.rejectOffer(order.id, comment || t.b2bOfferRejectedDefault)
    if (kind === 'revise') result = await CommercialOrderService.requestOfferRevision(order.id, comment)
    setMessage(result?.ok ? t.b2bActionSaved : actionError(result))
    if (result?.ok) {
      setComment('')
      if (result.order) setOrder(result.order)
      else {
        const fresh = await CommercialOrderService.getById(order.id)
        if (fresh) setOrder(fresh)
      }
    }
  }

  async function reorder() {
    const result = await CommercialOrderService.reorder(order.id)
    if (result.ok) navigate('/unternehmen/anfrage', { state: { reorder: result.draft } })
  }

  async function saveRequestChanges() {
    const result = await CommercialOrderService.customerUpdateRequest(order.id, {
      items: editItems,
      deliveryAddress: editAddress,
    })
    setMessage(result.ok ? t.b2bActionSaved : actionError(result))
    if (result.ok) setEditOpen(false)
  }

  async function cancelRequest() {
    const result = await CommercialOrderService.customerCancelOrder(order.id)
    setMessage(result.ok ? t.b2bActionSaved : actionError(result))
  }

  return (
    <main className="ak-req" dir={isRtl ? 'rtl' : 'ltr'}>
      <nav className="ak-req__crumb" aria-label={t.b2bRequestDetails}>
        <Link to="/unternehmen" aria-label={t.b2bNavHome}><Home size={15} strokeWidth={1.7} /></Link>
        <ChevronRight size={14} aria-hidden="true" />
        <Link to="/unternehmen/auftraege">{t.b2bCommercialRequests}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{order.reference}</span>
      </nav>

      <header className="ak-req__head">
        <div>
          <h1>{t.b2bRequestDetails}</h1>
          <p>{t.b2bReferenceLabel} {order.reference}</p>
        </div>
        <div className="ak-req__meta">
          <span className="ak-req__status"><Clock3 size={14} strokeWidth={1.8} /> {order.status === 'pending_review' ? t.b2bUnderReview : statusLabel(order.status, lang)}</span>
          <span>{t.b2bSubmittedOn} {formatDay(order.createdAt, lang)}</span>
        </div>
      </header>

      {canCancelRequest ? (
        <div className="ak-req__actions ak-req__actions--row">
          {cancelConfirm ? (
            <>
              <span>{t.b2bCancelConfirm}</span>
              <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={cancelRequest}>{t.b2bCancelRequest}</button>
              <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={() => setCancelConfirm(false)}>{t.b2bKeepRequest}</button>
            </>
          ) : (
            <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={() => setCancelConfirm(true)}>{t.b2bCancelRequest}</button>
          )}
        </div>
      ) : null}

      <div className="ak-req__layout">
        <div className="ak-req__main">
          <p className="ak-req__next"><span>{t.b2bNextStep}</span>{nextStepText()}</p>
          {stage === 'offer' && offer || stage === 'contract' ? null : (
          <section className="ak-req__card ak-req__products">
            <h2>{t.b2bWizardProducts} ({order.items.length})</h2>
            <table>
              <thead>
                <tr>
                  <th>{t.b2bColProduct}</th>
                  <th>{t.b2bFieldSize}</th>
                  <th>{t.b2bUnitsPerCartonCol}</th>
                  <th>{t.b2bTotalUnits}</th>
                  <th>{t.b2bFullCartonsCol}</th>
                  <th>{t.b2bLooseUnitsCol}</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={`${item.productId}-${item.sizeId}`}>
                    <td>
                      <img src={images[item.productId] || ''} alt="" />
                      <span>
                        <strong>{productName(item)}</strong>
                        <small>{sizeLabel(item)}</small>
                      </span>
                    </td>
                    <td>{sizeLabel(item)}</td>
                    <td>{item.cartonCapacity || '—'} {t.b2bFieldUnits.toLowerCase()}</td>
                    <td>{item.units}</td>
                    <td>{item.fullCartons ?? item.cartons ?? '—'}</td>
                    <td>{item.remainingUnits ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ak-req__totals">
              <div><Box size={18} strokeWidth={1.6} /><span>{t.b2bTotalUnits}</span><strong>{totals.units}</strong></div>
              <div><Package size={18} strokeWidth={1.6} /><span>{t.b2bTotalCartons}</span><strong>{totals.cartons}</strong></div>
              <div><Box size={18} strokeWidth={1.6} /><span>{t.b2bLooseUnitsCol}</span><strong>{totals.loose}</strong></div>
            </div>
            {order.migrationNeedsQuantityConfirmation ? <p className="ak-req__error">{t.b2bLegacyQuantityConfirmation}</p> : null}
          </section>
          )}

          {canEditRequest ? (
            <details className="ak-req__fold" open={editOpen} onToggle={(event) => setEditOpen(event.currentTarget.open)}>
              <summary>{t.b2bEditRequest}</summary>
              <div className="ak-req__stack">
                {editItems.map((item, index) => (
                  <label key={`${item.productId}-${item.sizeId}`}>
                    {productName(item)} · {sizeLabel(item)}
                    <input
                      type="number"
                      min={products.find((product) => product.id === item.productId)?.rule?.minUnits || 1}
                      value={item.units}
                      onChange={(event) => setEditItems((current) => current.map((line, lineIndex) => lineIndex === index
                        ? { ...line, orderingMethod: 'units', requestedQuantity: Number(event.target.value), units: Number(event.target.value) }
                        : line))}
                    />
                  </label>
                ))}
                <label>{t.b2bStreet}<input value={editAddress.street || ''} onChange={(event) => setEditAddress((current) => ({ ...current, street: event.target.value }))} /></label>
                <label>{t.b2bHouseNumber}<input value={editAddress.houseNumber || ''} onChange={(event) => setEditAddress((current) => ({ ...current, houseNumber: event.target.value }))} /></label>
                <label>{t.b2bPostalCode}<input inputMode="numeric" value={editAddress.postalCode || ''} onChange={(event) => setEditAddress((current) => ({ ...current, postalCode: event.target.value.replace(/\D/g, '') }))} /></label>
                <label>{t.b2bCity}<input value={editAddress.city || ''} onChange={(event) => setEditAddress((current) => ({ ...current, city: event.target.value }))} /></label>
                <button type="button" className="ak-req__btn" onClick={saveRequestChanges}>{t.b2bSaveRequest}</button>
              </div>
            </details>
          ) : null}

          {stage === 'offer' && offer || stage === 'contract' ? null : (
          <details className="ak-req__fold">
            <summary>{t.b2bOrderingFold}</summary>
            <p>{t.b2bOrderMethod}: {methodLabel}</p>
            <p>{t.b2bCartonCapacity}: {capacityLabel}</p>
          </details>
          )}

          {stage === 'review' ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{order.status === 'awaiting_clarification' ? t.b2bClarification : t.b2bStageReview}</h2>
              <p className="ak-req__lead">{waitingText()}</p>
              {order.clarification ? (
                <>
                  <p>{order.clarification.question}</p>
                  {order.status === 'awaiting_clarification' ? (
                    <div className="ak-req__stack">
                      <textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={3} />
                      <button type="button" className="ak-req__btn" onClick={async () => {
                        const result = await CommercialOrderService.customerReplyClarification(order.id, reply)
                        setMessage(result.ok ? t.b2bActionSaved : t.b2bErrSubmit)
                      }}>{t.b2bSendReply}</button>
                    </div>
                  ) : <p>{order.clarification.reply}</p>}
                </>
              ) : null}
            </section>
          ) : null}

          {stage === 'offer' && !offer ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{t.b2bStageOffer}</h2>
              <p className="ak-req__lead">{waitingText()}</p>
            </section>
          ) : null}

          {stage === 'offer' && offer ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{t.b2bNavOffers} · v{offer.version}</h2>
              {order.status === 'revision_requested' ? <p className="ak-req__lead">{t.b2bRevisionWaiting}</p> : <p className="ak-req__lead">{t.b2bOfferReviewLead}</p>}
              <table>
                <thead>
                  <tr>
                    <th>{t.b2bColProduct}</th>
                    <th>{t.b2bTotalUnits}</th>
                    <th>{t.b2bOfferUnit}</th>
                    <th>{t.b2bOfferTotal}</th>
                  </tr>
                </thead>
                <tbody>
                  {offer.lines.map((line) => (
                    <tr key={`${line.productId}-${line.sizeId}`}>
                      <td>{productName(line)} · {sizeLabel(line)}</td>
                      <td>{line.units}</td>
                      <td>{money(line.unitCents, lang)}</td>
                      <td>{money(line.lineCents, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="ak-req__facts">
                <div><dt>{t.b2bMerchandise}</dt><dd>{money(offer.merchandiseCents, lang)}</dd></div>
                {offer.quantityDiscountCents ? <div><dt>{t.b2bQtyDiscount}</dt><dd>{money(offer.quantityDiscountCents, lang)}</dd></div> : null}
                {offer.commercialDiscountCents ? <div><dt>{t.b2bCommercialDiscount}</dt><dd>{money(offer.commercialDiscountCents, lang)}</dd></div> : null}
                <div><dt>{t.b2bOfferShip}</dt><dd>{money(offer.shippingCents, lang)}</dd></div>
                {offer.packagingCents ? <div><dt>{t.b2bPackagingCost}</dt><dd>{money(offer.packagingCents, lang)}</dd></div> : null}
                {offer.taxCents || offer.otherCents ? <div><dt>{t.b2bOtherCharges}</dt><dd>{money((offer.taxCents || 0) + (offer.otherCents || 0), lang)}</dd></div> : null}
                <div><dt>{t.b2bOfferTotal}</dt><dd>{money(offer.totalCents, lang)}</dd></div>
                <div><dt>{t.b2bOfferTerms}</dt><dd>{paymentTermLabel(offer.paymentTerms, t)}</dd></div>
                <div><dt>{t.b2bDeliveryFrom}</dt><dd>{formatDay(offer.deliveryFrom || offer.deliveryDate, lang)}</dd></div>
                <div><dt>{t.b2bDeliveryTo}</dt><dd>{formatDay(offer.deliveryTo || offer.deliveryDate, lang)}</dd></div>
                <div><dt>{t.b2bOfferValid}</dt><dd>{formatDay(offer.validUntil, lang)}</dd></div>
              </dl>
              {offer.productionTimeline ? <p>{t.b2bProduction}: {offer.productionTimeline}</p> : null}
              {offer.terms ? <p>{offer.terms}</p> : null}
              {order.status === 'offer_sent' ? (
                <div className="ak-req__stack">
                  {offer.validUntil && offer.validUntil < new Date().toISOString().slice(0, 10) ? <p className="ak-req__error">{t.b2bOfferExpired}</p> : null}
                  <div className="ak-req__actions ak-req__actions--row">
                    <button type="button" className="ak-req__btn" disabled={!offer.validUntil || offer.validUntil < new Date().toISOString().slice(0, 10)} onClick={() => act('accept')}>{t.b2bAcceptOffer}</button>
                    <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={() => setOfferAction('revise')}>{t.b2bRequestRevision}</button>
                    <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={() => setOfferAction('reject')}>{t.b2bRejectOffer}</button>
                  </div>
                  {offerAction ? (
                    <>
                      <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder={t.b2bRevisionPlaceholder} rows={3} />
                      <button type="button" className="ak-req__btn" onClick={() => act(offerAction)}>{offerAction === 'revise' ? t.b2bRequestRevision : t.b2bRejectOffer}</button>
                    </>
                  ) : null}
                </div>
              ) : null}
              {versions.length > 1 || (order.negotiation || []).length ? (
                <details className="ak-req__fold">
                  <summary>{t.b2bOfferHistory}</summary>
                  <ol>
                    {versions.map((item) => (
                      <li key={item.version}>
                        {t.b2bAgreementVersion} {item.version} · {offerStatusLabel(item.status, t)} · {money(item.totalCents, lang)} · {formatDay(item.sentAt || item.createdAt, lang)}
                        {item.revisionComment ? <span> · {item.revisionComment}</span> : null}
                      </li>
                    ))}
                  </ol>
                  {(order.negotiation || []).map((item) => (
                    <p key={item.at}>{formatDay(item.at, lang)} · {item.comments}</p>
                  ))}
                </details>
              ) : null}
            </section>
          ) : null}

          {stage === 'contract' && order.agreement ? (
            <section className="ak-req__card ak-req__stage">
              <AgreementPreview
                order={order}
                t={t}
                lang={lang}
                isRtl={isRtl}
                productName={productName}
                sizeName={sizeLabel}
                versions={versions}
                negotiation={order.negotiation || []}
              />
            </section>
          ) : null}

          {(stage === 'production' || stage === 'shipping' || stage === 'receipt' || stage === 'completed') ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{stage === 'shipping' || stage === 'receipt' || stage === 'completed' ? t.b2bAgreedOrder : t.b2bStagePrep}</h2>
              {order.agreement ? (
                <dl className="ak-req__facts">
                  <div><dt>{t.b2bAgreement}</dt><dd>{order.reference} · {t.b2bAgreementVersion} {order.agreement.version || 1}</dd></div>
                  <div><dt>{t.b2bOfferTotal}</dt><dd>{money(order.agreement.totalCents, lang)}</dd></div>
                  <div><dt>{t.b2bOfferTerms}</dt><dd>{paymentTermLabel(order.agreement.paymentTerms, t)}</dd></div>
                  <div><dt>{t.b2bOfferEta}</dt><dd>{formatDay(order.agreement.deliveryFrom || order.agreement.deliveryDate, lang)} – {formatDay(order.agreement.deliveryTo || order.agreement.deliveryDate, lang)}</dd></div>
                </dl>
              ) : null}
              {showProduction ? <p>{t.b2bStatusLabel}: {statusLabel(order.status, lang)}</p> : null}
              {stage === 'production' && order.agreement ? (
                <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={() => downloadAgreementPdf(order, order.agreement)}>{t.b2bDownloadPdf}</button>
              ) : null}
            </section>
          ) : null}

          {stage === 'shipping' || (stage === 'production' && showShipment) || ((stage === 'receipt' || stage === 'completed') && showShipment) ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{t.b2bShipmentTracking}</h2>
              <p>{t.b2bTrackingNo}: {order.shipment?.trackingNumber || '—'}</p>
              <p>{t.b2bStatusLabel}: {statusLabel(order.status, lang)}</p>
              {order.shipment?.pickupDate ? <p>{t.b2bPickupDate}: {order.shipment.pickupDate}</p> : null}
              {(order.shipment?.events || []).length ? (
                <ol className="ak-req__events">
                  {order.shipment.events.map((event, index) => (
                    <li key={`${event.at}-${index}`}>{formatDay(event.at, lang)} · {shipActionLabel(event.action, t)}{event.note ? ` · ${event.note}` : ''}</li>
                  ))}
                </ol>
              ) : null}
            </section>
          ) : null}

          {stage === 'receipt' && order.receipt?.status === 'issue_reported' ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{t.b2bReportIssue}</h2>
              <p>{order.receipt.issue}</p>
              <p className="ak-req__lead">{t.b2bIssueWaiting}</p>
            </section>
          ) : null}

          {stage === 'receipt' && order.receipt?.status !== 'issue_reported' ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{t.b2bConfirmReceipt}</h2>
              <p className="ak-req__lead">{t.b2bReceiptLead}</p>
              <div className="ak-req__actions ak-req__actions--row">
                <button type="button" className="ak-req__btn" onClick={async () => {
                  const result = await CommercialOrderService.confirmReceipt(order.id)
                  setMessage(result.ok ? t.b2bActionSaved : actionError(result))
                  if (result?.ok && result.order) setOrder(result.order)
                  else if (result?.ok) {
                    const fresh = await CommercialOrderService.getById(order.id)
                    if (fresh) setOrder(fresh)
                  }
                }}>{t.b2bConfirmReceipt}</button>
                <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={() => setIssueOpen(true)}>{t.b2bReportIssue}</button>
              </div>
              {issueOpen ? (
                <>
                  <textarea value={issue} onChange={(event) => setIssue(event.target.value)} placeholder={t.b2bIssuePlaceholder} rows={3} />
                  <button type="button" className="ak-req__btn ak-req__btn--ghost" onClick={async () => {
                    const result = await CommercialOrderService.confirmReceipt(order.id, { issue })
                    setMessage(result.ok ? t.b2bActionSaved : actionError(result))
                    if (result?.ok && result.order) setOrder(result.order)
                    else if (result?.ok) {
                      const fresh = await CommercialOrderService.getById(order.id)
                      if (fresh) setOrder(fresh)
                    }
                  }}>{t.b2bReportIssue}</button>
                </>
              ) : null}
            </section>
          ) : null}

          {stage === 'completed' ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{t.b2bReceiptConfirmed}</h2>
              <p>{formatDay(order.receipt?.confirmedAt, lang)}</p>
              <button type="button" className="ak-req__btn" onClick={reorder}>{t.b2bReorder}</button>
            </section>
          ) : null}

          {stage === 'closed' ? (
            <section className="ak-req__card ak-req__stage">
              <h2>{statusLabel(order.status, lang)}</h2>
              <p>{order.rejectionReason || t.b2bClosedLead}</p>
            </section>
          ) : null}
        </div>

        <aside className="ak-req__side">
          <section className="ak-req__card">
            <h2>{t.b2bRequestProgress}</h2>
            <ol className="ak-req__progress">
              {[
                { label: t.b2bStageReview, detail: stageIndex === 0 ? statusLabel(order.status, lang) : '' },
                { label: t.b2bStageOffer, detail: offer ? `v${offer.version} · ${money(offer.totalCents, lang)}` : t.b2bOffersEmpty },
                { label: t.b2bStageAgreement, detail: order.agreement ? `${order.reference} · ${t.b2bAgreementVersion} ${order.agreement.version || 1}` : t.b2bAgreementPending },
                { label: t.b2bStagePrep, detail: showProduction ? statusLabel(order.status, lang) : '' },
                { label: t.b2bStageShip, detail: showShipment ? (order.shipment?.trackingNumber || statusLabel(order.status, lang)) : '' },
              ].map((item, index) => (
                <li key={item.label} className={stageIndex === index && stage !== 'closed' ? 'is-current' : stageIndex > index ? 'is-done' : undefined}>
                  <span>{index === 0 ? <FileText size={16} strokeWidth={1.7} /> : index === 2 ? <Handshake size={16} strokeWidth={1.7} /> : <Package size={16} strokeWidth={1.7} />}</span>
                  <div>
                    <strong>{item.label}</strong>
                    {item.detail ? <p>{item.detail}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {stageIndex >= 2 ? (
          <section className="ak-req__pay">
            <Info size={16} strokeWidth={1.8} />
            <div>
              <strong>{t.b2bPayment}</strong>
              <p>{paymentText()} · {t.b2bSimulated}</p>
            </div>
          </section>
          ) : null}
        </aside>
      </div>

      {message && message !== 'forbidden' ? <p className="ak-req__hint">{message}</p> : null}

      <Link className="ak-req__back" to="/unternehmen/auftraege">
        <span aria-hidden="true">{isRtl ? '→' : '←'}</span>
        {t.b2bBackToRequests}
      </Link>
    </main>
  )
}

export default CommercialOrderDetailPage
