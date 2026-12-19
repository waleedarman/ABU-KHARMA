import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Award,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Gift,
  Globe2,
  LogOut,
  Mail,
  Package,
  Pencil,
  Phone,
  Save,
  Settings,
  ShoppingBag,
  Star,
  UserRound,
  Users,
  WalletCards,
  X,
} from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useAuthReady } from '../../auth/useAuthReady'
import { AuthService, GameService, LoyaltyService, OrderService, ReferralService, formatEuro } from '../../services'
import { isValidPhone } from '../../auth/validation'
import { updateCustomerProfile } from './customerProfileStore'
import ReferFriendPanel from './ReferFriendPanel'
import '../Shop/ShopTheme.css'
import '../Shop/CartAccount.css'
import './AccountPage.css'

const accountCopy = {
  de: {
    overview: 'Übersicht', orders: 'Bestellungen', rewards: 'Prämien & Treue', refer: 'Freund werben', settings: 'Einstellungen',
    orderRef: 'Bestellnummer', date: 'Datum', total: 'Gesamt', status: 'Status', actions: 'Aktionen', details: 'Details ansehen',
    noOrders: 'Sie haben noch keine Bestellungen aufgegeben.', browse: 'Produkte entdecken', recent: 'Letzte Bestellungen',
    allOrders: 'Alle Bestellungen', loyalty: 'Treueprogramm', progress: 'Treuefortschritt', stamps: 'Stempel', nextReward: 'Bis zur Gratisflasche',
    welcome: 'Willkommen zurück', accountOverview: 'Ihr Konto auf einen Blick.', orderCount: 'Bestellungen',
    welcomeHeading: 'Willkommen, {name}', personalInfo: 'Persönliche Angaben', edit: 'Bearbeiten', save: 'Speichern', cancel: 'Abbrechen',
    firstName: 'Vorname', lastName: 'Nachname', phone: 'Telefon', email: 'E-Mail-Adresse', accountType: 'Kontotyp', retail: 'Privatkunde',
    saved: 'Ihre Angaben wurden gespeichert.', saveError: 'Ihre Angaben konnten nicht gespeichert werden.', required: 'Bitte füllen Sie Vor- und Nachname aus.', invalidPhone: 'Bitte geben Sie eine gültige Telefonnummer ein.',
    preferredLanguage: 'Bevorzugte Sprache', password: 'Passwort', passwordInfo: 'Setzen Sie Ihr Passwort über den sicheren Reset-Ablauf zurück.', resetPassword: 'Passwort zurücksetzen',
    logout: 'Abmelden', discountReward: 'Treuerabatt', freeBottle: 'Gratisflasche', available: 'Verfügbar', locked: 'Noch nicht freigeschaltet',
    redeemed: 'Eingelöst', welcomeGame: 'Willkommensspiel', notPlayed: 'Noch nicht gespielt', play: 'Jetzt spielen',
    alreadyPlayed: 'Der Versuch für dieses Konto wurde bereits genutzt.', firstPurchaseOnly: 'Das Spiel ist vor dem ersten Einkauf verfügbar.',
    gameDisabled: 'Das Spiel ist derzeit nicht verfügbar.', availableDiscount: 'Rabatt verfügbar', digitalCard: 'Digitale Treuekarte', openCard: 'Karte öffnen',
    units: 'Punkte', preparing: 'In Vorbereitung', shipped: 'Abholbereit', delivering: 'In Zustellung', delivered: 'Zugestellt', cancelled: 'Storniert', returned: 'Retourniert',
    received: 'Neue Bestellung', confirmed: 'Bestätigt', unknownStatus: 'Status aktualisiert', cycle: 'Treuezyklus {cycle}', preorder: 'Vorbestellung (nächste Lieferung)',
  },
  en: {
    overview: 'Overview', orders: 'Orders', rewards: 'Rewards & Loyalty', refer: 'Refer a Friend', settings: 'Settings',
    orderRef: 'Order reference', date: 'Date', total: 'Total', status: 'Status', actions: 'Actions', details: 'View details',
    noOrders: 'You haven’t placed an order yet.', browse: 'Browse products', recent: 'Recent orders',
    allOrders: 'All orders', loyalty: 'Loyalty programme', progress: 'Loyalty progress', stamps: 'stamps', nextReward: 'Until a free bottle',
    welcome: 'Welcome back', accountOverview: 'Your account at a glance.', orderCount: 'Orders',
    welcomeHeading: 'Welcome, {name}', personalInfo: 'Personal information', edit: 'Edit details', save: 'Save changes', cancel: 'Cancel',
    firstName: 'First name', lastName: 'Last name', phone: 'Phone', email: 'Email address', accountType: 'Account type', retail: 'Retail customer',
    saved: 'Your details have been saved.', saveError: 'Your details could not be saved.', required: 'Enter your first and last name.', invalidPhone: 'Enter a valid phone number.',
    preferredLanguage: 'Preferred language', password: 'Password', passwordInfo: 'Reset your password through the existing recovery flow.', resetPassword: 'Reset password',
    logout: 'Sign out', discountReward: 'Loyalty discount', freeBottle: 'Free bottle', available: 'Available', locked: 'Not unlocked yet',
    redeemed: 'Redeemed', welcomeGame: 'Welcome game', notPlayed: 'Not played yet', play: 'Play now',
    alreadyPlayed: 'The attempt for this account has already been used.', firstPurchaseOnly: 'The game is available before your first purchase.',
    gameDisabled: 'The game is currently unavailable.', availableDiscount: 'Discount available', digitalCard: 'Digital loyalty card', openCard: 'Open card',
    units: 'stamps', preparing: 'Preparing', shipped: 'Ready for pickup', delivering: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned',
    received: 'New order', confirmed: 'Confirmed', unknownStatus: 'Status updated', cycle: 'Loyalty cycle {cycle}', preorder: 'Pre-order (next shipment)',
  },
  ar: {
    overview: 'نظرة عامة', orders: 'الطلبات', rewards: 'المكافآت والولاء', refer: 'ادعُ صديقًا', settings: 'الإعدادات',
    orderRef: 'رقم الطلب', date: 'التاريخ', total: 'الإجمالي', status: 'الحالة', actions: 'الإجراءات', details: 'عرض التفاصيل',
    noOrders: 'لم تقم بأي طلب بعد.', browse: 'تصفح المنتجات', recent: 'أحدث الطلبات',
    allOrders: 'كل الطلبات', loyalty: 'برنامج الولاء', progress: 'تقدم الولاء', stamps: 'طوابع', nextReward: 'حتى الزجاجة المجانية',
    welcome: 'مرحبًا بعودتك', accountOverview: 'ملخص حسابك.', orderCount: 'الطلبات',
    welcomeHeading: 'مرحبًا، {name}', personalInfo: 'المعلومات الشخصية', edit: 'تعديل البيانات', save: 'حفظ التغييرات', cancel: 'إلغاء',
    firstName: 'الاسم الأول', lastName: 'اسم العائلة', phone: 'الهاتف', email: 'البريد الإلكتروني', accountType: 'نوع الحساب', retail: 'عميل فردي',
    saved: 'تم حفظ بياناتك.', saveError: 'تعذر حفظ بياناتك.', required: 'أدخل الاسم الأول واسم العائلة.', invalidPhone: 'أدخل رقم هاتف صالحًا.',
    preferredLanguage: 'اللغة المفضلة', password: 'كلمة المرور', passwordInfo: 'أعد تعيين كلمة المرور عبر مسار الاستعادة الحالي.', resetPassword: 'إعادة تعيين كلمة المرور',
    logout: 'تسجيل الخروج', discountReward: 'خصم الولاء', freeBottle: 'زجاجة مجانية', available: 'متاح', locked: 'غير متاح بعد',
    redeemed: 'تم الاستبدال', welcomeGame: 'لعبة الترحيب', notPlayed: 'لم تُلعب بعد', play: 'العب الآن',
    alreadyPlayed: 'تم استخدام المحاولة المخصصة لهذا الحساب.', firstPurchaseOnly: 'اللعبة متاحة قبل أول عملية شراء.',
    gameDisabled: 'اللعبة غير متاحة حاليًا.', availableDiscount: 'خصم متاح', digitalCard: 'بطاقة الولاء الرقمية', openCard: 'فتح البطاقة',
    units: 'طوابع', preparing: 'قيد التجهيز', shipped: 'جاهز للاستلام', delivering: 'قيد التوصيل', delivered: 'تم التسليم', cancelled: 'ملغى', returned: 'مُعاد',
    received: 'طلب جديد', confirmed: 'مؤكد', unknownStatus: 'تم تحديث الحالة', cycle: 'دورة الولاء {cycle}', preorder: 'حجز مسبق (الشحنة القادمة)',
  },
}

const ORDER_STATUS_TEXT = {
  eingegangen: 'received', bestaetigt: 'confirmed', vorbereitung: 'preparing', versendet: 'shipped',
  zustellung: 'delivering', zugestellt: 'delivered', storniert: 'cancelled', retoure: 'returned',
}

const tabIcons = { overview: UserRound, orders: Package, rewards: Award, refer: Users, settings: Settings }

function AccountPage() {
  const { t, tf, isRtl, lang, setLang, formatDate } = useLanguage()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab') || 'overview'
  const tab = ['overview', 'orders', 'rewards', 'refer', 'settings'].includes(tabParam) ? tabParam : 'overview'
  const { ready, isB2C } = useAuthReady()
  const loggedIn = isB2C
  const user = AuthService.getCurrentUser()
  const copy = accountCopy[lang] || accountCopy.en

  const [orders, setOrders] = useState([])
  const [loyalty, setLoyalty] = useState(() => LoyaltyService.getState())
  const [game, setGame] = useState(null)
  const [gameEligibility, setGameEligibility] = useState({ ok: false, reason: 'loading' })
  const [editing, setEditing] = useState(false)
  const [profileForm, setProfileForm] = useState(() => ({ firstName: user?.firstName || '', lastName: user?.lastName || '', phone: user?.phone || '' }))
  const [profileError, setProfileError] = useState('')
  const [notice, setNotice] = useState('')

  const loyaltyCfg = LoyaltyService.getConfig()
  const tabs = [
    { id: 'overview', label: copy.overview }, { id: 'orders', label: copy.orders },
    { id: 'rewards', label: copy.rewards }, { id: 'refer', label: copy.refer },
    { id: 'settings', label: copy.settings },
  ]

  useEffect(() => {
    if (!ready || !loggedIn) return undefined
    let active = true
    let requestId = 0
    async function load() {
      const current = ++requestId
      const [nextOrders, nextGame, eligibility, nextLoyalty] = await Promise.all([
        OrderService.listForCustomer(),
        GameService.getState(),
        GameService.isEligibleToPlay(),
        LoyaltyService.getStateAsync(),
      ])
      if (!active || current !== requestId) return
      // Never wipe a visible list with a late empty race result.
      setOrders((prev) => (Array.isArray(nextOrders) ? nextOrders : prev))
      setGame(nextGame)
      setGameEligibility(eligibility)
      setLoyalty(nextLoyalty)
      ReferralService.ensureAccount().then(() => ReferralService.applyPendingCode()).catch(() => {})
    }
    load()
    const unsubscribe = OrderService.subscribe(load)
    return () => { active = false; unsubscribe?.() }
  }, [ready, loggedIn])

  if (!ready) return <main className="ak-account" aria-busy="true" />
  if (!loggedIn) {
    const wantsRefer = tabParam === 'refer' || params.get('share') === '1'
    if (wantsRefer) ReferralService.markOpenShareAfterAuth()
    return (
      <Navigate
        to="/anmelden"
        replace
        state={{
          accountHint: 'b2c',
          next: wantsRefer ? ReferralService.inviteLoginNext() : '/konto',
          openReferShare: wantsRefer,
        }}
      />
    )
  }

  function setTab(next) {
    setNotice('')
    setProfileError('')
    setEditing(false)
    setParams(next === 'overview' ? {} : { tab: next })
  }

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || t.accountRetailFallback
  const stamps = LoyaltyService.getVisibleStampCount(loyalty)
  const freeBottleReady = LoyaltyService.isFreeBottleReady(loyalty)
  const remainingStamps = Math.max(0, loyaltyCfg.freeBottleMilestone - stamps)
  const discountUnlocked = Boolean(loyalty.rewards?.discountUnlocked)
  const discountRewardStatus = discountUnlocked
    ? loyalty.rewards?.discountRedeemed ? t.accountRewardRedeemed : t.accountRewardAvailable
    : tf('accountRewardFromStamps', { n: loyaltyCfg.discountMilestone })

  function orderStatus(status, order) {
    if (order?.rewards?.preorder || order?.rewards?.fulfillment === 'preorder') {
      return copy.preorder || copy.received
    }
    const key = ORDER_STATUS_TEXT[status]
    return key ? copy[key] : status || copy.unknownStatus
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!profileForm.firstName.trim() || !profileForm.lastName.trim()) { setProfileError(copy.required); return }
    if (profileForm.phone.trim() && !isValidPhone(profileForm.phone)) { setProfileError(copy.invalidPhone); return }
    const result = await updateCustomerProfile(profileForm)
    if (!result.ok) { setProfileError(copy.saveError); return }
    setNotice(copy.saved)
    setProfileError('')
    setEditing(false)
  }

  function renderOrderTable(list) {
    return list.length ? <div className="ak-account-page__table-wrap"><table className="ak-account-page__table"><thead><tr>
      <th><Package size={16} />{copy.orderRef}</th><th><CalendarDays size={16} />{copy.date}</th><th>{copy.total}</th><th>{copy.status}</th><th>{copy.actions}</th>
    </tr></thead><tbody>{list.map((order) => <tr key={order.id}>
      <td className="ak-account-page__order-ref">{order.reference || order.id}</td>
      <td>{formatDate(order.createdAt, { day: '2-digit', month: 'short', year: 'numeric' })}</td>
      <td className="ak-account-page__amount">{order.totalLabel || formatEuro(order.totalValue)}</td>
      <td><span className={`ak-account-page__status ak-account-page__status--${order.status === 'zugestellt' ? 'done' : order.status === 'storniert' || order.status === 'retoure' ? 'cancelled' : order.status === 'versendet' || order.status === 'zustellung' || order.status === 'vorbereitung' ? 'shipped' : 'waiting'}`}>{orderStatus(order.status, order)}</span></td>
      <td><Link className="ak-account-page__details" to={`/bestellung/verfolgen/${order.id}`}>{copy.details}<ChevronRight size={15} /></Link></td>
    </tr>)}</tbody></table></div> : <div className="ak-account-page__empty"><span><ShoppingBag size={25} /></span><h3>{copy.noOrders}</h3><Link className="ak-account-page__button ak-account-page__button--outline" to="/shop">{copy.browse}</Link></div>
  }

  function renderLoyaltyProgress(compact = false) {
    const percent = loyaltyCfg.freeBottleMilestone ? Math.min(100, (stamps / loyaltyCfg.freeBottleMilestone) * 100) : 0
    return <div className={`ak-account-page__progress${compact ? ' ak-account-page__progress--compact' : ''}`}>
      <div className="ak-account-page__progress-meta"><span>{copy.progress}</span><strong>{stamps} / {loyaltyCfg.freeBottleMilestone} {copy.units}</strong></div>
      <div className="ak-account-page__progress-track" role="progressbar" aria-valuenow={stamps} aria-valuemin="0" aria-valuemax={loyaltyCfg.freeBottleMilestone}><span style={{ width: `${percent}%` }} /></div>
      <p>{freeBottleReady ? copy.available : `${remainingStamps} ${copy.nextReward.toLocaleLowerCase()}`}</p>
    </div>
  }

  const gameMessage = game?.completed
    ? game.appliedToOrderId ? t.accountWelcomeRedeemed : tf('accountWelcomeAvailable', { percent: game.discountPercent })
    : gameEligibility.ok ? t.accountWelcomeNotPlayed : gameEligibility.reason === 'already-played' ? copy.alreadyPlayed : gameEligibility.reason === 'already-purchased' ? copy.firstPurchaseOnly : copy.gameDisabled

  return (
    <main className="ak-account ak-account-page" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-account__wrap ak-account-page__wrap">
        <header className="ak-account-page__header">
          <div className="ak-account-page__welcome-mark" aria-hidden="true">{displayName.trim().slice(0, 1).toLocaleUpperCase()}</div>
          <div className="ak-account-page__welcome-copy"><p>{copy.welcome}</p><h1>{tf('accountWelcome', { name: displayName })}</h1><span><Mail size={15} />{user?.email}</span></div>
        </header>

        <nav className="ak-account__tabs ak-account-page__tabs" aria-label={t.accountTabsAria} role="tablist">
          {tabs.map(({ id, label }) => { const Icon = tabIcons[id]; return <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}><Icon size={17} />{label}</button> })}
        </nav>

        {notice ? <p className="ak-account-page__notice" role="status"><CheckCircle2 size={17} />{notice}</p> : null}

        {tab === 'overview' ? <section className="ak-account-page__overview" role="tabpanel">
          <div className="ak-account-page__section-heading"><div><p>{copy.overview}</p><h2>{copy.accountOverview}</h2></div><span className="ak-account-page__overview-count"><Package size={16} />{orders.length} {copy.orderCount}</span></div>
          <div className="ak-account-page__overview-grid">
            <section className="ak-account-page__panel ak-account-page__recent">
              <div className="ak-account-page__panel-heading"><h3><Package size={19} />{copy.recent}</h3><button type="button" onClick={() => setTab('orders')}>{copy.allOrders}<ChevronRight size={15} /></button></div>
              {orders.length ? <ul className="ak-account-page__recent-list">{orders.slice(0, 3).map((order) => <li key={order.id}><span className="ak-account-page__small-icon"><Package size={17} /></span><div><strong>{order.reference || order.id}</strong><span>{formatDate(order.createdAt, { day: '2-digit', month: 'short', year: 'numeric' })}</span></div><span className={`ak-account-page__status ak-account-page__status--${order.status === 'zugestellt' ? 'done' : order.status === 'storniert' || order.status === 'retoure' ? 'cancelled' : 'waiting'}`}>{orderStatus(order.status)}</span><b>{order.totalLabel || formatEuro(order.totalValue)}</b></li>)}</ul> : <div className="ak-account-page__empty ak-account-page__empty--small"><span><ShoppingBag size={21} /></span><p>{copy.noOrders}</p><Link to="/shop">{copy.browse}</Link></div>}
            </section>

            <section className="ak-account-page__panel ak-account-page__loyalty-preview">
              <div className="ak-account-page__panel-heading"><h3><Award size={19} />{copy.loyalty}</h3><Link to="/treueprogramm">{copy.openCard}<ChevronRight size={15} /></Link></div>
              <div className="ak-account-page__stamp-summary"><strong>{stamps}<small> / {loyaltyCfg.freeBottleMilestone}</small></strong><span>{copy.stamps}</span></div>
              {renderLoyaltyProgress(true)}
              <Link className="ak-account-page__button ak-account-page__button--outline" to="/konto?tab=rewards">{copy.rewards}<ChevronRight size={16} /></Link>
            </section>
          </div>
        </section> : null}

        {tab === 'orders' ? <section className="ak-account-page__panel ak-account-page__orders-panel" role="tabpanel">
          <div className="ak-account-page__section-heading"><div><p>{copy.orders}</p><h2>{copy.allOrders}</h2></div><span className="ak-account-page__count">{orders.length}</span></div>
          {renderOrderTable(orders)}
        </section> : null}

        {tab === 'rewards' ? <section className="ak-account-page__rewards" role="tabpanel">
          <div className="ak-account-page__section-heading"><div><p>{copy.rewards}</p><h2>{t.accountRewardsTitle}</h2></div><Link className="ak-account-page__button ak-account-page__button--outline" to="/treueprogramm"><WalletCards size={17} />{copy.digitalCard}</Link></div>
          <div className="ak-account-page__reward-summary">
            <section className="ak-account-page__panel ak-account-page__stamp-card"><div className="ak-account-page__reward-title"><span className="ak-account-page__reward-icon"><Award size={21} /></span><div><h3>{t.accountPersonalLoyalty}</h3><p>{tf('accountLoyaltyCycle', { cycle: loyalty.cycle || 1 })}</p></div></div><div className="ak-account-page__stamp-summary"><strong>{stamps}<small> / {loyaltyCfg.freeBottleMilestone}</small></strong><span>{copy.stamps}</span></div>{renderLoyaltyProgress()}<div className="ak-account-page__stamp-dots" aria-label={`${stamps} / ${loyaltyCfg.freeBottleMilestone} ${copy.stamps}`}>{Array.from({ length: loyaltyCfg.freeBottleMilestone }, (_, index) => <span key={index} className={index < stamps ? 'is-filled' : ''}>{index < stamps ? <CheckCircle2 size={18} /> : <Star size={17} />}</span>)}</div></section>
            <div className="ak-account-page__reward-list">
              <article className="ak-account-page__panel ak-account-page__reward-item"><span className="ak-account-page__reward-icon ak-account-page__reward-icon--gold"><WalletCards size={20} /></span><div><h3>{tf('accountLoyaltyDiscountLine', { percent: loyaltyCfg.discountRewardPercent })}</h3><p>{discountRewardStatus}</p></div>{discountUnlocked && !loyalty.rewards?.discountRedeemed ? <CheckCircle2 size={19} className="ak-account-page__reward-check" /> : null}</article>
              <article className="ak-account-page__panel ak-account-page__reward-item"><span className="ak-account-page__reward-icon ak-account-page__reward-icon--green"><Gift size={20} /></span><div><h3>{t.accountFreeBottleLine}</h3><p>{freeBottleReady ? t.accountFreeBottleAvailable : `${remainingStamps} ${copy.nextReward.toLocaleLowerCase()}`}</p></div>{freeBottleReady ? <CheckCircle2 size={19} className="ak-account-page__reward-check" /> : null}</article>
              <article className="ak-account-page__panel ak-account-page__reward-item"><span className="ak-account-page__reward-icon"><Star size={20} /></span><div><h3>{copy.welcomeGame}</h3><p>{gameMessage}</p></div>{game?.completed ? <CheckCircle2 size={19} className="ak-account-page__reward-check" /> : null}</article>
            </div>
          </div>
          <div className="ak-account-page__reward-actions"><Link className="ak-account-page__button" to="/treueprogramm"><WalletCards size={17} />{t.accountViewDigitalCard}</Link>{gameEligibility.ok && !game?.completed ? <Link className="ak-account-page__button ak-account-page__button--outline" to="/willkommensspiel"><Star size={17} />{t.accountPlayNow}</Link> : null}</div>
        </section> : null}

        {tab === 'refer' ? (
          <section className="ak-account-page__panel" role="tabpanel">
            <ReferFriendPanel />
          </section>
        ) : null}

        {tab === 'settings' ? <section className="ak-account-page__settings" role="tabpanel">
          <div className="ak-account-page__section-heading"><div><p>{copy.settings}</p><h2>{t.accountSettingsTitle}</h2></div>{!editing ? <button className="ak-account-page__button ak-account-page__button--outline" type="button" onClick={() => { setProfileForm({ firstName: user?.firstName || '', lastName: user?.lastName || '', phone: user?.phone || '' }); setProfileError(''); setEditing(true); setNotice('') }}><Pencil size={16} />{copy.edit}</button> : null}</div>
          <section className="ak-account-page__panel ak-account-page__settings-panel">
            {editing ? <form className="ak-account-page__form" onSubmit={saveProfile}>
              <label><span>{copy.firstName}</span><input autoComplete="given-name" required value={profileForm.firstName} onChange={(event) => setProfileForm((current) => ({ ...current, firstName: event.target.value }))} /></label>
              <label><span>{copy.lastName}</span><input autoComplete="family-name" required value={profileForm.lastName} onChange={(event) => setProfileForm((current) => ({ ...current, lastName: event.target.value }))} /></label>
              <label><span>{copy.phone}</span><input type="tel" dir="ltr" autoComplete="tel" value={profileForm.phone} onChange={(event) => setProfileForm((current) => ({ ...current, phone: event.target.value }))} /></label>
              <label><span>{copy.email}</span><input type="email" dir="ltr" value={user?.email || ''} readOnly /></label>
              {profileError ? <p className="ak-account-page__error" role="alert">{profileError}</p> : null}
              <div className="ak-account-page__form-actions"><button className="ak-account-page__button" type="submit"><Save size={16} />{copy.save}</button><button className="ak-account-page__button ak-account-page__button--outline" type="button" onClick={() => { setEditing(false); setProfileError('') }}><X size={16} />{copy.cancel}</button></div>
            </form> : <div className="ak-account-page__settings-grid">
              <div><UserRound size={19} /><span>{copy.firstName}</span><strong>{user?.firstName || '—'}</strong></div>
              <div><UserRound size={19} /><span>{copy.lastName}</span><strong>{user?.lastName || '—'}</strong></div>
              <div><Phone size={19} /><span>{copy.phone}</span><strong dir="ltr">{user?.phone || '—'}</strong></div>
              <div><Mail size={19} /><span>{copy.email}</span><strong dir="ltr">{user?.email || '—'}</strong></div>
              <div><ShoppingBag size={19} /><span>{copy.accountType}</span><strong>{copy.retail}</strong></div>
            </div>}
          </section>
          <section className="ak-account-page__panel ak-account-page__settings-extra">
            <div className="ak-account-page__setting-row"><span className="ak-account-page__setting-icon"><Globe2 size={19} /></span><div><h3>{copy.preferredLanguage}</h3><p>{lang.toUpperCase()}</p></div><div className="ak-account-page__language-options">{[['de','DE'],['en','EN'],['ar','عربي']].map(([code,label]) => <button type="button" key={code} aria-pressed={lang === code} className={lang === code ? 'is-active' : ''} onClick={() => setLang(code)}>{label}</button>)}</div></div>
            <div className="ak-account-page__setting-row"><span className="ak-account-page__setting-icon"><Clock3 size={19} /></span><div><h3>{copy.password}</h3><p>{copy.passwordInfo}</p></div><Link className="ak-account-page__text-link" to="/passwort-vergessen">{copy.resetPassword}<ChevronRight size={15} /></Link></div>
          </section>
          <div className="ak-account-page__logout"><button type="button" className="ak-account-page__button ak-account-page__button--outline" onClick={() => { AuthService.signOut(); navigate('/anmelden') }}><LogOut size={16} />{t.accountSignOut}</button></div>
        </section> : null}
      </div>
    </main>
  )
}

export default AccountPage
