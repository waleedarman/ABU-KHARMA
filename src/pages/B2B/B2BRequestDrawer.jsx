import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { CommercialOrderService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'

const images = {
  'qizha-paste': '/images/collection-redesign/qizha.webp',
  'black-seed-oil': '/images/collection-redesign/black-seed-oil.webp',
  'gift-set': '/images/collection-redesign/qizha-gift-set.webp',
}

function B2BRequestDrawer({ open, lines, onClose }) {
  const { t } = useLanguage()
  if (!open) return null

  function productOf(line) {
    return CommercialOrderService.getProduct(line.productId)
  }

  function sizeLabel(line) {
    if (line.sizeId === 'set') return t.b2bSizeSet
    const size = productOf(line)?.rule?.sizes?.find((item) => item.id === line.sizeId)
    return size?.label || line.sizeLabel || line.sizeId
  }

  return (
    <div className="ak-pdpb-drawer" role="presentation">
      <button type="button" className="ak-pdpb-drawer__backdrop" aria-label={t.b2bDrawerClose} onClick={onClose} />
      <aside className="ak-pdpb-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="ak-pdpb-drawer-title">
        <header className="ak-pdpb-drawer__head">
          <h2 id="ak-pdpb-drawer-title">{t.b2bDrawerTitle}</h2>
          <button type="button" className="ak-pdpb-drawer__close" onClick={onClose} aria-label={t.b2bDrawerClose}>
            <X size={16} strokeWidth={1.8} />
          </button>
        </header>
        {lines.length ? (
          <ul className="ak-pdpb-drawer__list">
            {lines.map((line) => {
              const product = productOf(line)
              const method = line.orderingMethod === 'cartons' ? t.b2bMethodCartons : t.b2bMethodUnits
              return (
                <li key={`${line.productId}-${line.sizeId}`}>
                  <img src={images[line.productId] || product?.catalog?.photo} alt="" />
                  <div>
                    <strong>{t[product?.nameKey] || line.productId}</strong>
                    <span><span dir="ltr">{sizeLabel(line)}</span> · {method} · {t.b2bQtyShort} {line.requestedQuantity}</span>
                    <span>
                      {line.units} {t.b2bFieldUnits} · {line.fullCartons} {t.b2bFullCartons} · {line.remainingUnits} {t.b2bRemainingShort}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="ak-pdpb-drawer__empty">{t.b2bCatalogEmpty}</p>
        )}
        <Link className="ak-pdpb-drawer__continue" to="/unternehmen/anfrage" onClick={onClose}>
          {t.b2bDrawerContinue}
        </Link>
      </aside>
    </div>
  )
}

export default B2BRequestDrawer
