import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import filteredPhoto from '@ak-shop/filtered-product.webp'
import unfilteredPhoto from '@ak-shop/unfiltered-product.webp'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AuthService,
  CommercialOrderService,
  PACKAGING_OPTIONS,
  QUANTITY_PRESETS_L,
  QUANTITY_RULES,
} from '../../services'
import './B2BTheme.css'

function WholesaleConfigurePage() {
  const { slug } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useLanguage()
  const product = CommercialOrderService.getProduct(slug)

  const initialLiters = Number(searchParams.get('liters')) || 100
  const initialPack = searchParams.get('packaging') || 'container-20l'

  const [liters, setLiters] = useState(
    QUANTITY_PRESETS_L.includes(initialLiters) ? initialLiters : Math.max(QUANTITY_RULES.minLiters, initialLiters),
  )
  const [customLiters, setCustomLiters] = useState(String(initialLiters))
  const [packagingId, setPackagingId] = useState(
    PACKAGING_OPTIONS.some((item) => item.id === initialPack) ? initialPack : 'container-20l',
  )

  const quote = useMemo(
    () => CommercialOrderService.quote({ liters, packagingId }),
    [liters, packagingId],
  )

  if (!product) return <Navigate to="/unternehmen" replace />

  const photo = product.slug === 'ungefiltert' ? unfilteredPhoto : filteredPhoto

  function applyPreset(value) {
    setLiters(value)
    setCustomLiters(String(value))
  }

  function goOrder() {
    if (!quote.ok) return
    const intent = {
      next: '/unternehmen/kasse',
      commercialCheckout: {
        slug: product.slug,
        productId: product.id,
        liters,
        packagingId,
      },
    }
    if (!AuthService.isB2BLoggedIn()) {
      AuthService.setAccountType('b2b')
      AuthService.setPendingIntent(intent)
      navigate('/anmelden', { state: { next: '/unternehmen/kasse', intent, accountHint: 'b2b' } })
      return
    }
    navigate('/unternehmen/kasse', { state: intent.commercialCheckout })
  }

  let configError = ''
  if (!quote.quantityOk) configError = t.b2bErrQuantity
  else if (!quote.packagingOk) {
    configError =
      quote.packagingReason === 'packaging-multiple'
        ? t.b2bErrPackMultiple.replace('{n}', String(PACKAGING_OPTIONS.find((p) => p.id === packagingId)?.litersPerUnit || ''))
        : t.b2bErrPackaging
  }

  return (
    <main className="ak-b2b">
      <div className="ak-b2b__shell">
        <p className="ak-b2b__eyebrow">{t.b2bConfigEyebrow}</p>
        <h1 className="ak-b2b__title">{t.b2bConfigTitle}</h1>
        <p className="ak-b2b__lead">{t.b2bConfigLead}</p>

        <div className="ak-b2b-config">
          <div>
            <div className="ak-b2b-product__media" style={{ maxWidth: 420 }}>
              <img src={photo} alt="" />
            </div>
            <p className="ak-b2b-product__badge" style={{ marginTop: 16 }}>
              {t[product.badgeKey]}
            </p>
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: 28, margin: '8px 0 0' }}>{t[product.nameKey]}</h2>
            <div className="ak-b2b-panel" style={{ marginTop: 20 }}>
              <h2>{t.b2bNavProductInfo}</h2>
              {product.detailKeys.map((key) => (
                <p key={key} className="ak-b2b__lead" style={{ marginTop: 10 }}>
                  {t[key]}
                </p>
              ))}
            </div>
          </div>

          <aside>
            <div className="ak-b2b-field">
              <span>{t.b2bFieldVariety}</span>
              <div className="ak-b2b-chips">
                {['gefiltert', 'ungefiltert'].map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={product.slug === item ? 'is-active' : ''}
                    onClick={() => navigate(`/unternehmen/bestellen/${item}`)}
                  >
                    {item === 'gefiltert' ? t.b2bVarietyFiltered : t.b2bVarietyUnfiltered}
                  </button>
                ))}
              </div>
            </div>

            <div className="ak-b2b-field">
              <span>{t.b2bFieldQuantity}</span>
              <div className="ak-b2b-chips">
                {QUANTITY_PRESETS_L.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={liters === value ? 'is-active' : ''}
                    onClick={() => applyPreset(value)}
                  >
                    {value} L
                  </button>
                ))}
              </div>
            </div>

            <label className="ak-b2b-field">
              <span>{t.b2bFieldCustomQty}</span>
              <input
                type="number"
                min={QUANTITY_RULES.minLiters}
                max={QUANTITY_RULES.maxLiters}
                value={customLiters}
                onChange={(event) => {
                  setCustomLiters(event.target.value)
                  const next = Number(event.target.value)
                  if (Number.isFinite(next)) setLiters(next)
                }}
              />
            </label>

            <div className="ak-b2b-field">
              <span>{t.b2bFieldPackaging}</span>
              <div className="ak-b2b-chips" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                {PACKAGING_OPTIONS.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    className={packagingId === pack.id ? 'is-active' : ''}
                    onClick={() => setPackagingId(pack.id)}
                    style={{ textAlign: 'start', minHeight: 44, padding: '8px 12px' }}
                  >
                    {t[pack.labelKey]}
                  </button>
                ))}
              </div>
              <p className="ak-b2b-note">{t[PACKAGING_OPTIONS.find((p) => p.id === packagingId)?.noteKey]}</p>
            </div>

            <div className="ak-b2b-summary">
              <h2>{t.b2bSummaryTitle}</h2>
              <dl>
                <div>
                  <dt>{t.b2bSummaryUnit}</dt>
                  <dd>{quote.unitLabel}</dd>
                </div>
                <div>
                  <dt>{t.b2bSummaryMerch}</dt>
                  <dd>{quote.merchandiseLabel}</dd>
                </div>
                <div>
                  <dt>{t.b2bSummaryShip}</dt>
                  <dd>{quote.shippingLabel}</dd>
                </div>
                <div>
                  <dt>{t.b2bSummaryTotal}</dt>
                  <dd>{quote.totalLabel}</dd>
                </div>
              </dl>
              <p className="ak-b2b-note">{t.b2bSummaryEstimateNote}</p>
              {configError ? <p className="ak-b2b-error">{configError}</p> : null}
              <button
                type="button"
                className="ak-b2b__btn ak-b2b__btn--primary"
                style={{ width: '100%', marginTop: 16 }}
                disabled={!quote.ok}
                onClick={goOrder}
              >
                {t.b2bCtaOrder}
              </button>
              <Link to="/unternehmen" className="ak-b2b__btn ak-b2b__btn--ghost" style={{ width: '100%', marginTop: 10 }}>
                {t.b2bNavWholesale}
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}

export default WholesaleConfigurePage
