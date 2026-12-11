import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import {
  AIBusinessService,
  AuthService,
  COMMERCIAL_STATUS_LABELS,
  CommercialLeadService,
  CommercialOrderService,
  LEAD_STATUS_LABELS,
} from '../../services'
import { businessKeyFromSession, getDb } from '../../services/mockDb'
import { useLanguage } from '../../i18n/LanguageContext'
import './B2BTheme.css'

function BusinessAccountPage() {
  const { t, tf, isRtl } = useLanguage()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'overview'
  const user = AuthService.getCurrentUser()
  const [orders, setOrders] = useState([])
  const [samples, setSamples] = useState([])
  const [rfqs, setRfqs] = useState([])
  const [recs, setRecs] = useState([])
  const [invoices, setInvoices] = useState([])

  const tabs = useMemo(
    () => [
      { id: 'overview', label: t.b2bTabOverview },
      { id: 'profile', label: t.b2bTabProfile },
      { id: 'samples', label: t.b2bShellSamples },
      { id: 'rfqs', label: t.b2bShellRfqs },
      { id: 'orders', label: t.b2bShellOrders },
      { id: 'contracts', label: t.b2bTabContracts },
      { id: 'invoices', label: t.b2bTabInvoices },
      { id: 'tracking', label: t.b2bTabShipments },
      { id: 'ai', label: t.b2bTabAi },
      { id: 'settings', label: t.b2bTabSettings },
    ],
    [t],
  )

  useEffect(() => {
    if (!AuthService.isB2BLoggedIn()) return undefined
    async function load() {
      setOrders(await CommercialOrderService.listForBusiness())
      setSamples(await CommercialLeadService.listSamples())
      setRfqs(await CommercialLeadService.listQuotations())
      setRecs(await AIBusinessService.listSaved())
      const key = businessKeyFromSession()
      setInvoices(getDb().businessInvoices?.[key] || [])
    }
    load()
    const a = CommercialOrderService.subscribe(() => load())
    const b = CommercialLeadService.subscribe(() => load())
    return () => {
      a()
      b()
    }
  }, [])

  if (!AuthService.isB2BLoggedIn()) {
    return <Navigate to="/anmelden" replace state={{ next: '/unternehmen/konto', accountHint: 'b2b' }} />
  }

  function setTab(id) {
    setParams(id === 'overview' ? {} : { tab: id })
  }

  const pending = orders.filter((o) => o.status === 'eingegangen' || o.status === 'wird_geprueft')
  const activeShipments = orders.filter((o) => !['zugestellt', 'storniert', 'abgelehnt'].includes(o.status))

  return (
    <main className="ak-b2b" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-b2b__shell">
        <p className="ak-b2b__eyebrow">{t.b2bAccountTitle}</p>
        <h1 className="ak-b2b__title">{user?.companyName || t.b2bAccountFallback}</h1>
        <p className="ak-b2b__lead">{user?.email}</p>

        <div className="ak-b2b-portal">
          <nav className="ak-b2b-portal__nav" aria-label={t.b2bPortalNavAria}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'is-active' : ''}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <section>
            {tab === 'overview' ? (
              <>
                <h2>{t.b2bTabOverview}</h2>
                <p className="ak-b2b-note">
                  {tf('b2bOverviewStats', {
                    pending: String(pending.length),
                    samples: String(samples.length),
                    rfqs: String(rfqs.length),
                    shipments: String(activeShipments.length),
                  })}
                </p>
                <div className="ak-b2b__actions">
                  <Link to="/unternehmen/grosshandel" className="ak-b2b__btn ak-b2b__btn--primary">
                    {t.b2bCtaNewRequest}
                  </Link>
                  <Link to="/unternehmen/ki-berater" className="ak-b2b__btn ak-b2b__btn--ghost">
                    {t.b2bCtaAiAdvisor}
                  </Link>
                </div>
                {!orders.length && !samples.length && !rfqs.length ? (
                  <div className="ak-b2b-empty" style={{ marginTop: 24 }}>
                    {t.b2bEmptyPortal}
                  </div>
                ) : (
                  <table className="ak-b2b-table" style={{ marginTop: 24 }}>
                    <thead>
                      <tr>
                        <th>{t.b2bColReference}</th>
                        <th>{t.b2bColType}</th>
                        <th>{t.b2bColStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 5).map((order) => (
                        <tr key={order.id}>
                          <td>
                            <Link to={`/unternehmen/verfolgen/${order.id}`}>{order.id}</Link>
                          </td>
                          <td>{t.b2bTypeOrder}</td>
                          <td>{COMMERCIAL_STATUS_LABELS[order.status]}</td>
                        </tr>
                      ))}
                      {rfqs.slice(0, 3).map((item) => (
                        <tr key={item.id}>
                          <td>{item.id}</td>
                          <td>{t.b2bTypeQuote}</td>
                          <td>{LEAD_STATUS_LABELS[item.status]}</td>
                        </tr>
                      ))}
                      {samples.slice(0, 3).map((item) => (
                        <tr key={item.id}>
                          <td>{item.id}</td>
                          <td>{t.b2bTypeSample}</td>
                          <td>{LEAD_STATUS_LABELS[item.status]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : null}

            {tab === 'profile' ? (
              <>
                <h2>{t.b2bTabProfile}</h2>
                <p className="ak-b2b-note">
                  {user?.companyName}
                  <br />
                  {t.b2bContactLabel} {user?.contactName}
                  <br />
                  {user?.address}, {user?.postalCode} {user?.city}
                  <br />
                  {t.b2bVatLabel} {user?.vatId || '—'}
                </p>
              </>
            ) : null}

            {tab === 'samples' ? (
              <>
                <h2>{t.b2bShellSamples}</h2>
                {!samples.length ? (
                  <div className="ak-b2b-empty">
                    {t.b2bEmptySamples}{' '}
                    <Link to="/unternehmen/grosshandel?intent=sample">{t.b2bEmptySamplesCta}</Link>
                  </div>
                ) : (
                  <table className="ak-b2b-table">
                    <thead>
                      <tr>
                        <th>{t.b2bColId}</th>
                        <th>{t.b2bColVariety}</th>
                        <th>{t.b2bColStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {samples.map((item) => (
                        <tr key={item.id}>
                          <td>{item.id}</td>
                          <td>{item.variety}</td>
                          <td>
                            {LEAD_STATUS_LABELS[item.status]}
                            {item.status === 'eingegangen' ? (
                              <>
                                {' · '}
                                <button
                                  type="button"
                                  className="ak-b2b-linkish"
                                  onClick={() =>
                                    CommercialLeadService.adminSetSampleStatus(item.id, 'in_pruefung')
                                  }
                                >
                                  {t.b2bDemoReview}
                                </button>
                              </>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : null}

            {tab === 'rfqs' ? (
              <>
                <h2>{t.b2bShellRfqs}</h2>
                {!rfqs.length ? (
                  <div className="ak-b2b-empty">
                    {t.b2bEmptyRfqs}{' '}
                    <Link to="/unternehmen/grosshandel?intent=rfq">{t.b2bEmptyRfqsCta}</Link>
                  </div>
                ) : (
                  <table className="ak-b2b-table">
                    <thead>
                      <tr>
                        <th>{t.b2bColId}</th>
                        <th>{t.b2bColQty}</th>
                        <th>{t.b2bColValue}</th>
                        <th>{t.b2bColStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rfqs.map((item) => (
                        <tr key={item.id}>
                          <td>{item.id}</td>
                          <td>{item.liters} L</td>
                          <td>{item.estimatedTotalLabel || '—'}</td>
                          <td>
                            {LEAD_STATUS_LABELS[item.status]}
                            {item.status === 'eingegangen' ? (
                              <>
                                {' · '}
                                <button
                                  type="button"
                                  className="ak-b2b-linkish"
                                  onClick={() =>
                                    CommercialLeadService.adminSetQuotationStatus(item.id, 'in_pruefung')
                                  }
                                >
                                  {t.b2bDemoReview}
                                </button>
                              </>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : null}

            {tab === 'orders' ? (
              <>
                <h2>{t.b2bCommercialOrders}</h2>
                {!orders.length ? (
                  <div className="ak-b2b-empty">{t.b2bEmptyOrdersShort}</div>
                ) : (
                  <table className="ak-b2b-table">
                    <thead>
                      <tr>
                        <th>{t.b2bColReference}</th>
                        <th>{t.b2bColQty}</th>
                        <th>{t.b2bColValue}</th>
                        <th>{t.b2bColStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <Link to={`/unternehmen/verfolgen/${order.id}`}>{order.id}</Link>
                          </td>
                          <td>{order.liters} L</td>
                          <td>{order.totalLabel}</td>
                          <td>{COMMERCIAL_STATUS_LABELS[order.status]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : null}

            {tab === 'contracts' ? (
              <>
                <h2>{t.b2bTabContracts}</h2>
                <div className="ak-b2b-empty">{t.b2bEmptyContracts}</div>
              </>
            ) : null}

            {tab === 'invoices' ? (
              <>
                <h2>{t.b2bTabInvoices}</h2>
                {!invoices.length ? (
                  <div className="ak-b2b-empty">{t.b2bEmptyInvoices}</div>
                ) : (
                  <table className="ak-b2b-table">
                    <thead>
                      <tr>
                        <th>{t.b2bColId}</th>
                        <th>{t.b2bColOrder}</th>
                        <th>{t.b2bColAmount}</th>
                        <th>{t.b2bColStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td>{inv.id}</td>
                          <td>{inv.commercialOrderId}</td>
                          <td>{inv.totalLabel}</td>
                          <td>{inv.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : null}

            {tab === 'tracking' ? (
              <>
                <h2>{t.b2bTabShipments}</h2>
                {!activeShipments.length ? (
                  <div className="ak-b2b-empty">{t.b2bEmptyShipments}</div>
                ) : (
                  <table className="ak-b2b-table">
                    <thead>
                      <tr>
                        <th>{t.b2bColOrder}</th>
                        <th>{t.b2bColStatus}</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeShipments.map((order) => (
                        <tr key={order.id}>
                          <td>{order.id}</td>
                          <td>{COMMERCIAL_STATUS_LABELS[order.status]}</td>
                          <td>
                            <Link to={`/unternehmen/verfolgen/${order.id}`}>{t.b2bTrackLink}</Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : null}

            {tab === 'ai' ? (
              <>
                <h2>{t.b2bSavedAiTitle}</h2>
                {!recs.length ? (
                  <div className="ak-b2b-empty">
                    {t.b2bEmptyAi} <Link to="/unternehmen/ki-berater">{t.b2bOpenAdvisor}</Link>
                  </div>
                ) : (
                  <ul className="ak-b2b-note">
                    {recs.map((rec) => (
                      <li key={rec.id} style={{ marginBottom: 12 }}>
                        {rec.id} · {rec.suggestedVarietySlug} · {rec.suggestedLiters || '—'} L
                        <div className="ak-b2b__actions">
                          <Link
                            to={`/unternehmen/grosshandel?intent=rfq&slug=${rec.suggestedVarietySlug || 'gefiltert'}&liters=${rec.suggestedLiters || 100}&packaging=${rec.orderPrefill?.packagingId || 'container-20l'}`}
                            className="ak-b2b__btn ak-b2b__btn--ghost"
                          >
                            {t.b2bRequestQuote}
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : null}

            {tab === 'settings' ? (
              <>
                <h2>{t.b2bTabSettings}</h2>
                <p className="ak-b2b-note">{t.b2bSettingsNote}</p>
                <button
                  type="button"
                  className="ak-b2b__btn ak-b2b__btn--ghost"
                  onClick={() => {
                    AuthService.signOut()
                    navigate('/anmelden')
                  }}
                >
                  {t.b2bShellSignOut}
                </button>
              </>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  )
}

export default BusinessAccountPage