import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  AddressService,
  AuthService,
  GameService,
  LoyaltyService,
  ORDER_STATUS_LABELS,
  OrderService,
  formatEuro,
} from '../../services'
import '../Shop/ShopTheme.css'
import '../Shop/CartAccount.css'

function AccountPage() {
  const { t, tf, isRtl, formatDate } = useLanguage()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'overview'
  const loggedIn = AuthService.isB2CLoggedIn()
  const user = AuthService.getCurrentUser()

  const [orders, setOrders] = useState([])
  const [loyalty, setLoyalty] = useState(() => LoyaltyService.getState())
  const [game, setGame] = useState(null)
  const [addresses, setAddresses] = useState([])
  const [recipes, setRecipes] = useState([])

  const loyaltyCfg = useMemo(() => LoyaltyService.getConfig(), [loyalty])

  const tabs = useMemo(
    () => [
      { id: 'overview', label: t.accountTabOverview },
      { id: 'orders', label: t.accountTabOrders },
      { id: 'rewards', label: t.accountTabRewardsLoyalty || t.accountTabRewards },
      { id: 'recipes', label: t.accountTabRecipes },
      { id: 'addresses', label: t.accountTabAddresses },
      { id: 'settings', label: t.accountTabSettings },
    ],
    [t],
  )

  useEffect(() => {
    if (!loggedIn) return undefined
    async function load() {
      setOrders(await OrderService.listForCustomer())
      setLoyalty(LoyaltyService.getState())
      setGame(await GameService.getState())
      setAddresses(await AddressService.list())
      try {
        const raw = JSON.parse(localStorage.getItem('abu-kharma-saved-recipes') || '[]')
        setRecipes(Array.isArray(raw) ? raw : [])
      } catch {
        setRecipes([])
      }
    }
    load()
    return OrderService.subscribe(() => load())
  }, [loggedIn])

  if (!loggedIn) {
    return <Navigate to="/anmelden" replace state={{ next: '/konto' }} />
  }

  function setTab(id) {
    setParams(id === 'overview' ? {} : { tab: id })
  }

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || t.accountRetailFallback
  const stamps = LoyaltyService.getVisibleStampCount(loyalty)
  const freeReady = LoyaltyService.isFreeBottleReady(loyalty)

  let discountRewardStatus = tf('accountRewardFromStamps', { n: loyaltyCfg.discountMilestone })
  if (loyalty.rewards?.discountUnlocked) {
    discountRewardStatus = loyalty.rewards?.discountRedeemed
      ? t.accountRewardRedeemed
      : t.accountRewardAvailable
  }

  return (
    <main className="ak-account" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-account__wrap">
        <header className="ak-account__head">
          <p className="ak-account__eyebrow">{t.accountTitle}</p>
          <h1 className="ak-account__title">{tf('accountWelcome', { name: displayName })}</h1>
          <p className="ak-account__lead">{user?.email}</p>
        </header>

        <nav className="ak-account__tabs" aria-label={t.accountTabsAria}>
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

        {tab === 'overview' ? (
          <div className="ak-account__grid">
            <section className="ak-account__card">
              <h2>{t.accountRecentOrders}</h2>
              {!orders.length ? (
                <p className="ak-account__order-date">{t.accountNoOrdersYet}</p>
              ) : (
                <ul className="ak-account__orders">
                  {orders.slice(0, 3).map((order) => (
                    <li key={order.id} className="ak-account__order">
                      <div className="ak-account__order-top">
                        <div>
                          <p className="ak-account__order-id">{order.id.slice(-8).toUpperCase()}</p>
                          <p className="ak-account__order-date">
                            {formatDate(order.createdAt, {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}{' '}
                            · {ORDER_STATUS_LABELS[order.status]}
                          </p>
                        </div>
                        <p className="ak-account__order-total">
                          {order.totalLabel || formatEuro(order.totalValue)}
                        </p>
                      </div>
                      <Link to={`/bestellung/verfolgen/${order.id}`}>{t.accountTrack}</Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/konto?tab=orders" className="ak-bag__btn ak-bag__btn--ghost">
                {t.accountMyOrders}
              </Link>
            </section>
            <aside className="ak-account__side">
              <section className="ak-account__card">
                <h2>{t.accountLoyaltyCard}</h2>
                <p className="ak-account__stamp-count">
                  <strong>
                    {stamps} / {loyaltyCfg.freeBottleMilestone}
                  </strong>{' '}
                  {t.accountStamps}
                </p>
                <Link to="/treueprogramm" className="ak-bag__btn ak-bag__btn--ghost">
                  {t.accountOpenCard}
                </Link>
              </section>
            </aside>
          </div>
        ) : null}

        {tab === 'orders' ? (
          <section className="ak-account__card">
            <h2>{t.accountMyOrders}</h2>
            <ul className="ak-account__orders">
              {orders.map((order) => (
                <li key={order.id} className="ak-account__order">
                  <div className="ak-account__order-top">
                    <div>
                      <p className="ak-account__order-id">{order.id}</p>
                      <p className="ak-account__order-date">
                        {formatDate(order.createdAt, {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        · {ORDER_STATUS_LABELS[order.status]}
                        {order.loyaltyStampIssued ? ` · ${t.accountStampGranted}` : ''}
                      </p>
                    </div>
                    <p className="ak-account__order-total">
                      {order.totalLabel || formatEuro(order.totalValue)}
                    </p>
                  </div>
                  <ul className="ak-account__order-items">
                    {(order.items || []).map((item, index) => (
                      <li key={`${order.id}-${index}`}>
                        {item.qty}× {item.name} · {item.sizeLabel}
                      </li>
                    ))}
                  </ul>
                  <nav className="ak-account__links">
                    <Link to={`/bestellung/verfolgen/${order.id}`}>{t.accountOrderDetailsTracking}</Link>
                  </nav>
                </li>
              ))}
            </ul>
            {!orders.length ? <p className="ak-account__order-date">{t.accountNoOrders}</p> : null}
          </section>
        ) : null}

        {tab === 'rewards' ? (
          <section className="ak-account__card">
            <h2>{t.accountRewardsTitle}</h2>
            <p className="ak-account__stamp-count">
              <strong>
                {stamps} / {loyaltyCfg.freeBottleMilestone}
              </strong>{' '}
              {tf('accountLoyaltyCycle', { cycle: loyalty.cycle || 1 })}
            </p>
            <ul className="ak-account__order-items">
              <li>
                {tf('accountLoyaltyDiscountLine', { percent: loyaltyCfg.discountRewardPercent })}:{' '}
                {discountRewardStatus}
              </li>
              <li>
                {t.accountFreeBottleLine}:{' '}
                {freeReady ? t.accountFreeBottleAvailable : t.accountFreeBottleLocked}
              </li>
              <li>
                {t.accountWelcomeDiscountLine}:{' '}
                {game?.completed
                  ? game.appliedToOrderId
                    ? t.accountWelcomeRedeemed
                    : tf('accountWelcomeAvailable', { percent: game.discountPercent })
                  : t.accountWelcomeNotPlayed}
              </li>
            </ul>
            <div className="ak-account__links">
              <Link to="/treueprogramm" className="ak-bag__btn ak-bag__btn--primary">
                {t.accountViewDigitalCard}
              </Link>
              {!game?.completed ? (
                <Link to="/willkommensspiel" className="ak-bag__btn ak-bag__btn--ghost">
                  {t.accountPlayNow}
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}

        {tab === 'recipes' ? (
          <section className="ak-account__card">
            <h2>{t.accountRecipesTitle}</h2>
            {!recipes.length ? (
              <p className="ak-account__order-date">{t.accountRecipesEmpty}</p>
            ) : (
              <ul className="ak-account__order-items">
                {recipes.map((recipe) => (
                  <li key={recipe.id || recipe.title}>{recipe.title || recipe.name}</li>
                ))}
              </ul>
            )}
            <Link to="/ki-assistent" className="ak-bag__btn ak-bag__btn--ghost">
              {t.accountRecipesToAi}
            </Link>
          </section>
        ) : null}

        {tab === 'addresses' ? (
          <section className="ak-account__card">
            <h2>{t.accountAddressesTitle}</h2>
            {!addresses.length ? (
              <p className="ak-account__order-date">{t.accountAddressesEmpty}</p>
            ) : (
              <ul className="ak-account__orders">
                {addresses.map((item) => (
                  <li key={item.id} className="ak-account__order">
                    <p className="ak-account__order-id">
                      {item.firstName} {item.lastName}
                    </p>
                    <p className="ak-account__order-date">
                      {item.street} {item.houseNumber}
                      {item.apartment ? `, ${item.apartment}` : ''}, {item.postalCode} {item.city}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {tab === 'settings' ? (
          <section className="ak-account__card">
            <h2>{t.accountSettingsTitle}</h2>
            <p className="ak-account__order-date">{tf('accountSettingsEmail', { email: user?.email })}</p>
            <p className="ak-account__order-date">{t.accountSettingsTypeRetail}</p>
            <button
              type="button"
              className="ak-bag__btn ak-bag__btn--ghost"
              onClick={() => {
                AuthService.signOut()
                navigate('/anmelden')
              }}
            >
              {t.accountSignOut}
            </button>
          </section>
        ) : null}
      </div>
    </main>
  )
}

export default AccountPage
