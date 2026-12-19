import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Copy, Share2, X } from 'lucide-react'
import { ReferralService } from '../../services'
import { useLanguage } from '../../i18n/LanguageContext'
import './ReferFriendPanel.css'

const copyPack = {
  de: {
    title: 'Freund werben',
    lead: 'Link teilen. Punkte ausstehend nach Bestellung — einlösbar nach Lieferung.',
    points: 'Punkte',
    pending: 'ausstehend',
    code: 'Code',
    link: 'Link',
    copy: 'Kopieren',
    copied: 'Kopiert',
    whatsapp: 'WhatsApp',
    share: 'Teilen',
    shareTitle: 'Einladung teilen',
    close: 'Schließen',
    openShare: 'Teilen',
    rewards: 'Einlösen',
    couponReward: '{percent}% · {points} Pkt.',
    freeReward: 'Gratis · {points} Pkt.',
    redeemCoupon: '{percent}%',
    redeemFree: 'Gratis',
    referrals: 'Einladungen',
    statusAwaiting: 'Wartet auf Bestellung',
    statusPending: 'Wartend auf Lieferung',
    statusRewarded: 'OK',
    disabled: 'Empfehlungsprogramm deaktiviert.',
    b2cOnly: 'Nur für Privatkunden.',
    redeemOk: 'Prämie: {code}',
    redeemFail: 'Einlösen nicht möglich.',
  },
  en: {
    title: 'Refer a Friend',
    lead: 'Share your link. Pending points after their order — redeemable after delivery.',
    points: 'Points',
    pending: 'pending',
    code: 'Code',
    link: 'Link',
    copy: 'Copy',
    copied: 'Copied',
    whatsapp: 'WhatsApp',
    share: 'Share',
    shareTitle: 'Share invite',
    close: 'Close',
    openShare: 'Share',
    rewards: 'Redeem',
    couponReward: '{percent}% · {points} pts',
    freeReward: 'Free · {points} pts',
    redeemCoupon: '{percent}%',
    redeemFree: 'Free',
    referrals: 'Invites',
    statusAwaiting: 'Awaiting order',
    statusPending: 'Pending delivery',
    statusRewarded: 'Done',
    disabled: 'Referral programme is off.',
    b2cOnly: 'Retail accounts only.',
    redeemOk: 'Reward: {code}',
    redeemFail: 'Could not redeem.',
  },
  ar: {
    title: 'ادعُ صديقًا',
    lead: 'شارك رابطك. النقاط المعلّقة بعد طلب مؤهل — قابلة للاستبدال بعد التسليم.',
    points: 'النقاط',
    pending: 'معلّقة',
    code: 'الكود',
    link: 'الرابط',
    copy: 'نسخ',
    copied: 'تم',
    whatsapp: 'واتساب',
    share: 'مشاركة',
    shareTitle: 'مشاركة الدعوة',
    close: 'إغلاق',
    openShare: 'مشاركة',
    rewards: 'استبدال',
    couponReward: '{percent}% · {points} نقطة',
    freeReward: 'مجاني · {points} نقطة',
    redeemCoupon: '{percent}%',
    redeemFree: 'مجاني',
    referrals: 'دعواتك',
    statusAwaiting: 'بانتظار طلب',
    statusPending: 'بانتظار التسليم',
    statusRewarded: 'تم',
    disabled: 'برنامج الإحالة متوقف.',
    b2cOnly: 'لحسابات الأفراد فقط.',
    redeemOk: 'المكافأة: {code}',
    redeemFail: 'تعذر الاستبدال.',
  },
}

function fill(template, vars = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''))
}

function rewardTiers(settings) {
  if (!settings) return []
  return [
    { kind: 'coupon_10', percent: 10, points: settings.rewardCoupon10Points || settings.rewardCouponPoints || 300 },
    { kind: 'coupon_20', percent: 20, points: settings.rewardCoupon20Points || 600 },
    { kind: 'coupon_50', percent: 50, points: settings.rewardCoupon50Points || 1000 },
    { kind: 'free_product', percent: null, points: settings.rewardFreeProductPoints || 500 },
  ]
}

export default function ReferFriendPanel() {
  const { lang, isRtl } = useLanguage()
  const c = copyPack[lang] || copyPack.en
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [copied, setCopied] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  async function load() {
    setData(await ReferralService.getDashboard())
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const fromQuery = params.get('share') === '1'
    const fromFlag = ReferralService.consumeOpenShareAfterAuth()
    if (fromQuery || fromFlag) {
      setShareOpen(true)
      if (fromQuery) {
        const next = new URLSearchParams(params)
        next.delete('share')
        setParams(next, { replace: true })
      }
    }
  }, [params, setParams])

  const account = data?.account
  const settings = data?.settings
  const tiers = useMemo(() => rewardTiers(settings), [settings])
  const balance = account?.pointsBalance || 0
  const attributions = data?.attributions || []
  const coupons = data?.coupons || []

  async function copyLink() {
    if (!data?.inviteUrl) return
    try {
      await navigator.clipboard.writeText(data.inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  function shareWhatsApp() {
    if (!data?.inviteUrl) return
    window.open(`https://wa.me/?text=${encodeURIComponent(data.inviteUrl)}`, '_blank', 'noopener,noreferrer')
  }

  async function shareNative() {
    if (!data?.inviteUrl || !navigator.share) return copyLink()
    try {
      await navigator.share({ url: data.inviteUrl, title: 'Abu Kharma' })
    } catch {
      // ignore
    }
  }

  async function redeem(kind) {
    setBusy(true)
    setNotice('')
    const result = await ReferralService.redeem(kind)
    setBusy(false)
    if (!result?.ok) {
      setNotice(c.redeemFail)
      return
    }
    setNotice(fill(c.redeemOk, { code: result.code }))
    await load()
  }

  if (!data) return <section className="ak-refer" aria-busy="true" />

  if (!settings?.referralEnabled) {
    return (
      <section className="ak-refer" dir={isRtl ? 'rtl' : 'ltr'}>
        <p className="ak-refer__notice">{c.disabled}</p>
      </section>
    )
  }

  if (!account) {
    return (
      <section className="ak-refer" dir={isRtl ? 'rtl' : 'ltr'}>
        <p className="ak-refer__notice">{c.b2cOnly}</p>
      </section>
    )
  }

  return (
    <section className="ak-refer" dir={isRtl ? 'rtl' : 'ltr'}>
      <header className="ak-refer__head">
        <div>
          <h2>{c.title}</h2>
          <p>{c.lead}</p>
        </div>
        <div className="ak-refer__points" aria-label={c.points}>
          <strong>{balance}</strong>
          <span>
            {c.points}
            {data.pendingPoints ? ` · ${data.pendingPoints} ${c.pending}` : ''}
          </span>
        </div>
      </header>

      {notice ? (
        <p className="ak-refer__notice" role="status">
          <CheckCircle2 size={16} /> {notice}
        </p>
      ) : null}

      <div className="ak-refer__invite">
        <div className="ak-refer__code" dir="ltr">
          {account.code || '—'}
        </div>
        <button type="button" className="ak-refer__share-cta" onClick={() => setShareOpen(true)}>
          <Share2 size={16} /> {c.openShare}
        </button>
      </div>

      {shareOpen ? (
        <div className="ak-refer-modal" role="presentation" onClick={() => setShareOpen(false)}>
          <div
            className="ak-refer-modal__card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ak-refer-share-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="ak-refer-modal__close" aria-label={c.close} onClick={() => setShareOpen(false)}>
              <X size={18} />
            </button>
            <h3 id="ak-refer-share-title">{c.shareTitle}</h3>
            <div className="ak-refer-modal__code" dir="ltr">
              {account.code}
            </div>
            <input dir="ltr" readOnly value={data.inviteUrl || ''} aria-label={c.link} />
            <div className="ak-refer__actions">
              <button type="button" onClick={copyLink}>
                <Copy size={16} /> {copied ? c.copied : c.copy}
              </button>
              <button type="button" onClick={shareWhatsApp}>
                {c.whatsapp}
              </button>
              <button type="button" className="is-ghost" onClick={shareNative}>
                {c.share}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="ak-refer__rewards">
        <h3>{c.rewards}</h3>
        <div className="ak-refer__reward-row">
          {tiers.map((tier) => {
            const ready = balance >= tier.points
            return (
              <button
                key={tier.kind}
                type="button"
                disabled={busy || !ready}
                onClick={() => redeem(tier.kind)}
                title={
                  tier.percent
                    ? fill(c.couponReward, { points: tier.points, percent: tier.percent })
                    : fill(c.freeReward, { points: tier.points })
                }
              >
                {tier.percent
                  ? fill(c.redeemCoupon, { percent: tier.percent })
                  : c.redeemFree}
                <small>{tier.points}</small>
              </button>
            )
          })}
        </div>
      </div>

      {coupons.length ? (
        <ul className="ak-refer__coupons">
          {coupons.map((coupon) => (
            <li key={coupon.id}>
              <strong dir="ltr">{coupon.code}</strong>
              <span>{coupon.kind === 'percent' ? `${coupon.percent}%` : 'gift'}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {attributions.length ? (
        <div className="ak-refer__referrals">
          <h3>
            {c.referrals}
            <em>
              {account.successfulCount ?? 0}/{attributions.length}
            </em>
          </h3>
          <ul>
            {attributions.slice(0, 5).map((row) => (
              <li key={`${row.refereeUserId}-${row.createdAt}`}>
                <span dir="ltr">{row.code}</span>
                <em className={row.status === 'rewarded' ? 'is-ok' : 'is-wait'}>
                  {row.status === 'rewarded'
                    ? c.statusRewarded
                    : row.status === 'pending_delivery'
                      ? c.statusPending
                      : c.statusAwaiting}
                </em>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
