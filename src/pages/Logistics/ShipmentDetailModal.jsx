import { useState } from 'react'
import { LogisticsService } from '../../services'
import { Modal, NoticeModal, Status } from '../Admin/AdminUi'
import {
  LOGISTICS_LANE,
  contactOf,
  destinationOf,
  laneTone,
  logisticsStatusLabel,
  pickupAddressOf,
} from './logisticsHelpers'

function ShipmentDetailModal({ open, row, lang, t, onClose, onChanged }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  if (!row && !notice) return null

  async function runAction(action) {
    if (!row) return
    setBusy(true)
    let result
    if (action === 'prepare') result = await LogisticsService.startPreparing(row.kind, row.order.id, note)
    else if (action === 'pickup') {
      result =
        row.kind === 'b2c'
          ? await LogisticsService.startDelivery(row.kind, row.order.id, note)
          : await LogisticsService.confirmPickup(row.kind, row.order.id, note)
    } else if (action === 'deliver') {
      result = await LogisticsService.confirmDelivery(row.kind, row.order.id, { note, proof: note })
    } else {
      result = await LogisticsService.reportIssue(row.kind, row.order.id, note || 'issue')
    }
    setBusy(false)
    if (!result.ok) {
      setNotice({ title: t.adminNoticeError, text: result.reason || t.logisticsActionFailed, error: true })
      return
    }
    setNote('')
    setNotice({ title: t.adminNoticeSuccess, text: t.logisticsActionOk })
    await onChanged?.()
    onClose?.()
  }

  const statusLabel = row ? logisticsStatusLabel(row.kind, row.order, lang) : ''
  const isB2c = row?.kind === 'b2c'

  return (
    <>
      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />
      <Modal
        open={open && Boolean(row)}
        title={row?.id || t.logisticsColShipment}
        subtitle={row ? statusLabel : ''}
        size="md"
        onClose={onClose}
        footer={
          row ? (
            <>
              <button type="button" className="ak-admin-btn ak-admin-btn--ghost" onClick={onClose}>
                {t.adminClose}
              </button>
              {row.lane !== LOGISTICS_LANE.DELIVERED ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--ghost" disabled={busy} onClick={() => runAction('issue')}>
                  {t.logisticsIssue}
                </button>
              ) : null}
              {isB2c && row.lane === LOGISTICS_LANE.NEW ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => runAction('prepare')}>
                  {t.logisticsStartPreparing || t.logisticsPickup}
                </button>
              ) : null}
              {isB2c && row.lane === LOGISTICS_LANE.PREPARING ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => runAction('pickup')}>
                  {t.logisticsStartDelivery || t.logisticsDeliver}
                </button>
              ) : null}
              {!isB2c && row.lane === LOGISTICS_LANE.WAITING ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => runAction('pickup')}>
                  {t.logisticsPickup}
                </button>
              ) : null}
              {row.lane === LOGISTICS_LANE.TRANSIT ? (
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" disabled={busy} onClick={() => runAction('deliver')}>
                  {t.logisticsDeliver}
                </button>
              ) : null}
            </>
          ) : null
        }
      >
        {row ? (
          <div className="ak-admin-order-detail">
            <div className="ak-admin-order-detail__stats">
              <div className="ak-admin-order-detail__stat">
                <span>{t.logisticsColStatus}</span>
                <Status tone={laneTone(row.lane)}>{statusLabel}</Status>
              </div>
              <div className="ak-admin-order-detail__stat">
                <span>{t.logisticsColKind}</span>
                <strong>{row.kind === 'b2c' ? 'B2C' : 'B2B'}</strong>
              </div>
            </div>

            <div className="ak-admin-order-detail__block">
              <h3>{t.logisticsProducts}</h3>
              <ul className="ak-admin-order-detail__list">
                {(row.order.items || []).map((item, index) => (
                  <li key={`${item.productId || index}-${item.sizeId || index}`}>
                    {(item.qty || item.units || 0)}× {item.name || item.productId} · {item.sizeLabel || item.sizeId}
                  </li>
                ))}
              </ul>
            </div>

            <div className="ak-admin-order-detail__block">
              <h3>{t.logisticsPickupAddr}</h3>
              <p>{pickupAddressOf(row.kind, row.order, t.logisticsWarehouseDe)}</p>
              <h3>{t.logisticsDeliverAddr}</h3>
              <p>{destinationOf(row.kind, row.order)}</p>
              <h3>{t.logisticsContact}</h3>
              <p>{contactOf(row.order)}</p>
            </div>

            {row.lane !== LOGISTICS_LANE.DELIVERED ? (
              <label className="ak-admin-field" style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                <span>{t.logisticsNote}</span>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
              </label>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  )
}

export default ShipmentDetailModal
