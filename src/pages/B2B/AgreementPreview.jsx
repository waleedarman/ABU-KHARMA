import { siteImages } from '@ak-site/site-assets.js'
import { formatDay, money } from './b2bFormat'
import { downloadAgreementPdf } from './agreementPdf'
import './AgreementPreview.css'

const logo = siteImages['/images/brand/logo-horizontal.png']

export function paymentTermLabel(value, t) {
  return {
    'prepaid-demo': t.b2bPayPrepaid,
    'net15-demo': t.b2bPayNet15,
    'net30-demo': t.b2bPayNet30,
    'net60-demo': t.b2bPayNet60,
    'cod-demo': t.b2bPayCod,
  }[value] || t.b2bPaymentTermsUnknown || '—'
}

export function offerStatusLabel(status, t) {
  return {
    draft: t.b2bOfferStatusDraft,
    sent: t.b2bOfferStatusSent,
    superseded: t.b2bOfferStatusSuperseded,
    accepted: t.b2bOfferStatusAccepted,
    rejected: t.b2bOfferStatusRejected,
  }[status] || t.b2bOfferStatusOther
}

export function agreementStatusLabel(status, t) {
  return {
    awaiting_approval: t.b2bAgreementAwaiting,
    approved: t.b2bAgreementApproved,
    accepted: t.b2bAgreementAccepted,
  }[status] || t.b2bAgreementAwaiting
}

export function agreementDeliveryIssue(agreement) {
  const from = agreement?.deliveryFrom || agreement?.deliveryDate || ''
  const to = agreement?.deliveryTo || agreement?.deliveryDate || ''
  if (!from || !to) return 'offer-fields'
  if (from > to) return 'delivery-range'
  const today = new Date()
  const pad = (part) => String(part).padStart(2, '0')
  const iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  if (from < iso || to < iso) return 'delivery-past'
  return ''
}

function stamp(value, lang) {
  if (!value) return ''
  return new Date(value).toLocaleString(lang === 'ar' ? 'ar' : lang === 'en' ? 'en-GB' : 'de-DE')
}

function addressLine(address) {
  if (!address) return ''
  return [address.street, address.houseNumber, address.postalCode, address.city]
    .filter(Boolean)
    .join(' ')
}

function Approval({ label, approval, lang, t }) {
  const confirmed = Boolean(approval?.at)
  return (
    <div className={`ak-agreement__approval${confirmed ? ' is-confirmed' : ''}`}>
      <p>{label}</p>
      <strong>{confirmed ? t.b2bApprovalConfirmed : t.b2bApprovalPending}</strong>
      <span>{confirmed ? `${t.b2bApprovedOn} ${stamp(approval.at, lang)}` : t.b2bApprovalWaiting}</span>
    </div>
  )
}

function AgreementPreview({
  order,
  t,
  lang,
  isRtl = false,
  onApprove,
  approveLabel,
  onDownload,
  productName,
  sizeName,
  versions = [],
  negotiation = [],
}) {
  const agreement = order?.agreement
  if (!agreement) return <p className="ak-ops__empty">{t.b2bNoAgreement}</p>

  const address = order.deliveryAddress || order.shippingAddress || {}
  const deliveryIssue = agreementDeliveryIssue(agreement)
  const nameOf = (line) => (productName ? productName(line) : line.productId)
  const sizeOf = (line) => (sizeName ? sizeName(line) : (line.sizeId === 'set' ? t.b2bSizeSet : line.sizeLabel || line.sizeId))
  const history = versions.length ? versions : (order.offers || []).filter((item) => item.status !== 'draft')
  const deliveryMessage = {
    'delivery-past': t.b2bDeliveryPast,
    'delivery-range': t.b2bDeliveryRangeInvalid,
    'offer-fields': t.b2bDeliveryMissing,
  }[deliveryIssue]
  const canApprove = Boolean(onApprove) && !deliveryIssue

  return (
    <article className="ak-agreement" dir={isRtl ? 'rtl' : 'ltr'}>
      <header className="ak-agreement__head">
        <div className="ak-agreement__brand">
          {logo ? <img src={logo} alt="ABU KHARMA" /> : <strong>ABU KHARMA</strong>}
          <p>{t.b2bSellerPlace}</p>
        </div>
        <div className="ak-agreement__ref">
          <h2>{t.b2bAgreementPreview}</h2>
          <p>{t.b2bAgreementRef} {order.reference}</p>
          <p>{t.b2bAgreementVersion} {agreement.version || 1} · {t.b2bOfferVersions} {agreement.offerVersion || '—'}</p>
          <p>{agreementStatusLabel(agreement.status, t)}</p>
        </div>
      </header>

      <section className="ak-agreement__parties" aria-label={t.b2bParties}>
        <div>
          <h3>{t.b2bSeller}</h3>
          <p>ABU KHARMA</p>
          <p>{t.b2bSellerPlace}</p>
          <p>{t.b2bSellerRole}</p>
        </div>
        <div>
          <h3>{t.b2bBuyer}</h3>
          <p>{order.companyName || '—'}</p>
          <p>{order.contactName || '—'}</p>
          <p>{order.businessEmail || order.email || '—'}</p>
          {order.phone ? <p dir="ltr">{order.phone}</p> : null}
          {order.vatId ? <p>{t.b2bVatLabel} {order.vatId}</p> : null}
          <p>{addressLine(address) || '—'}</p>
        </div>
      </section>

      <section>
        <h3>{t.b2bAgreedItems}</h3>
        <div className="ak-agreement__table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t.b2bColProduct}</th>
                <th>{t.b2bFieldUnits}</th>
                <th>{t.b2bColUnit}</th>
                <th>{t.b2bDiscount}</th>
                <th>{t.b2bLineTotal}</th>
              </tr>
            </thead>
            <tbody>
              {(agreement.lines || []).map((line) => (
                <tr key={`${line.productId}-${line.sizeId}`}>
                  <td>
                    <strong>{nameOf(line)}</strong>
                    <span>{sizeOf(line)}</span>
                  </td>
                  <td>{line.units}</td>
                  <td dir="ltr">{money(line.unitCents, lang)}</td>
                  <td>{line.quantityDiscountPercent ? `${line.quantityDiscountPercent}%` : t.b2bNoDiscount}</td>
                  <td dir="ltr">{money(line.lineCents ?? (line.units * (line.discountedUnitCents ?? line.unitCents)), lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="ak-agreement__totals">
          <div><dt>{t.b2bMerchandise}</dt><dd dir="ltr">{money(agreement.merchandiseCents, lang)}</dd></div>
          {agreement.quantityDiscountCents ? <div><dt>{t.b2bQtyDiscount}</dt><dd dir="ltr">− {money(agreement.quantityDiscountCents, lang)}</dd></div> : null}
          {agreement.commercialDiscountCents ? <div><dt>{t.b2bCommercialDiscount}</dt><dd dir="ltr">− {money(agreement.commercialDiscountCents, lang)}</dd></div> : null}
          {agreement.packagingCents ? <div><dt>{t.b2bPackagingCost}</dt><dd dir="ltr">{money(agreement.packagingCents, lang)}</dd></div> : null}
          <div><dt>{t.b2bOfferShip}</dt><dd dir="ltr">{money(agreement.shippingCents, lang)}</dd></div>
          {agreement.taxCents || agreement.otherCents ? <div><dt>{t.b2bOtherCharges}</dt><dd dir="ltr">{money((agreement.taxCents || 0) + (agreement.otherCents || 0), lang)}</dd></div> : null}
          <div className="is-total"><dt>{t.b2bOfferTotal}</dt><dd dir="ltr">{money(agreement.totalCents, lang)}</dd></div>
        </dl>
      </section>

      <section className="ak-agreement__terms">
        <div>
          <h3>{t.b2bDeliveryTerms}</h3>
          <dl>
            <div><dt>{t.b2bDeliveryFrom}</dt><dd>{formatDay(agreement.deliveryFrom || agreement.deliveryDate, lang)}</dd></div>
            <div><dt>{t.b2bDeliveryTo}</dt><dd>{formatDay(agreement.deliveryTo || agreement.deliveryDate, lang)}</dd></div>
            <div><dt>{t.b2bOfferValid}</dt><dd>{formatDay(agreement.validUntil, lang)}</dd></div>
            <div><dt>{t.b2bDeliveryConditions}</dt><dd>{agreement.terms || '—'}</dd></div>
          </dl>
        </div>
        <div>
          <h3>{t.b2bOfferTerms}</h3>
          <dl>
            <div><dt>{t.b2bOfferTerms}</dt><dd>{paymentTermLabel(agreement.paymentTerms, t)}</dd></div>
            <div><dt>{t.b2bAcceptedTerms}</dt><dd>{t.b2bAcceptedTermsNote}</dd></div>
          </dl>
        </div>
      </section>

      {deliveryMessage ? <p className="ak-agreement__warn">{deliveryMessage}</p> : null}

      <section>
        <h3>{t.b2bApprovals}</h3>
        <div className="ak-agreement__approvals">
          <Approval label={t.b2bAdminApproval} approval={agreement.approvals?.admin} lang={lang} t={t} />
          <Approval label={t.b2bBusinessApproval} approval={agreement.approvals?.business} lang={lang} t={t} />
        </div>
        <p className="ak-agreement__note">{t.b2bDemoSignature}</p>
      </section>

      <div className="ak-agreement__actions">
        {onApprove ? (
          <button type="button" className="ak-agreement__btn" onClick={onApprove} disabled={!canApprove}>
            {approveLabel || t.b2bConfirmAgreement}
          </button>
        ) : null}
        <button
          type="button"
          className="ak-agreement__btn ak-agreement__btn--ghost"
          onClick={() => (onDownload ? onDownload() : downloadAgreementPdf(order, agreement))}
        >
          {t.b2bDownloadPdf}
        </button>
      </div>

      {history.length || negotiation.length ? (
        <details className="ak-agreement__history">
          <summary>{t.b2bOfferHistory}</summary>
          <ol>
            {history.map((item) => (
              <li key={item.version}>
                {t.b2bAgreementVersion} {item.version} · {offerStatusLabel(item.status, t)} · <span dir="ltr">{money(item.totalCents, lang)}</span> · {formatDay(item.sentAt || item.createdAt, lang)}
                {item.revisionComment ? <span> · {item.revisionComment}</span> : null}
              </li>
            ))}
          </ol>
          {negotiation.map((item) => (
            <p key={item.at}>{formatDay(item.at, lang)} · {item.comments}</p>
          ))}
        </details>
      ) : null}
    </article>
  )
}

export default AgreementPreview
