import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Gamepad2, Gift, Percent, ShoppingBag, Store, TreePine } from 'lucide-react'
import { useAdminI18n } from './useAdminI18n'
import { AdminAuth, AdminService } from '../../services'
import { NoticeModal, PageSkeleton } from './AdminUi'

const SECTIONS = ['store', 'loyalty', 'game', 'seasonal', 'profile', 'security']

function tiersToText(tiers) {
  return (tiers || [])
    .map((tier) => `${tier.minScore}:${tier.percent}`)
    .join(', ')
}

function textToTiers(text) {
  const parsed = String(text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [minScore, percent] = part.split(':').map((v) => Number(v))
      return { minScore: minScore || 0, percent: percent || 0 }
    })
  return parsed.length
    ? parsed
    : [
        { minScore: 0, percent: 0 },
        { minScore: 30, percent: 5 },
        { minScore: 60, percent: 10 },
        { minScore: 90, percent: 15 },
      ]
}

function gameFormFromSettings(game = {}) {
  return {
    enabled: game.enabled !== false,
    maxDiscountPercent: game.maxDiscountPercent ?? 15,
    oneAttemptPerAccount: game.oneAttemptPerAccount !== false,
    firstPurchaseOnly: game.firstPurchaseOnly !== false,
    tiersText: tiersToText(game.discountTiers),
  }
}

function AdminSettingsPage() {
  const { t, tf, formatEuro } = useAdminI18n()
  const [params, setParams] = useSearchParams()
  const admin = AdminAuth.getAdmin()
  const [settings, setSettings] = useState(null)
  const [loyalty, setLoyalty] = useState({})
  const [game, setGame] = useState({})
  const [seasonal, setSeasonal] = useState('default')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const initial = SECTIONS.includes(params.get('section') || '') ? params.get('section') : 'store'
  const [section, setSection] = useState(initial)

  const navItems = useMemo(
    () => [
      { id: 'store', label: t.adminStore, hint: t.adminSettingsTabStoreHint },
      { id: 'loyalty', label: t.adminLoyaltySettings || t.adminLoyaltyTitle, hint: t.adminSettingsTabLoyaltyHint },
      { id: 'game', label: t.adminGameTitle, hint: t.adminSettingsTabGameHint },
      { id: 'seasonal', label: t.seasonalAdminTitle, hint: t.seasonalAdminHint },
      { id: 'profile', label: t.adminProfile, hint: t.adminSettingsTabProfileHint },
      { id: 'security', label: t.adminSecurity, hint: t.adminSettingsTabSecurityHint },
    ],
    [t],
  )

  const loyaltyValues = useMemo(
    () => ({
      discountAt: Number(loyalty.discountMilestone) || 5,
      discount: Number(loyalty.discountRewardPercent) || 10,
      bottleAt: Number(loyalty.freeBottleMilestone) || 8,
      size: loyalty.freeBottleSizeId || '250',
      min: Number(loyalty.minQualifyingValue) || 7.9,
    }),
    [loyalty],
  )

  useEffect(() => {
    const next = AdminService.getSettings()
    setSettings(next)
    setLoyalty({ ...(next.loyalty || {}) })
    setGame(gameFormFromSettings(next.game))
      setSeasonal(next.seasonal?.activeTheme || 'default')
    return AdminService.subscribe(() => {
      const fresh = AdminService.getSettings()
      setSettings(fresh)
      setLoyalty({ ...(fresh.loyalty || {}) })
      setGame(gameFormFromSettings(fresh.game))
      setSeasonal(fresh.seasonal?.activeTheme || 'default')
    })
  }, [])

  useEffect(() => {
    const fromUrl = params.get('section')
    if (SECTIONS.includes(fromUrl || '') && fromUrl !== section) setSection(fromUrl)
  }, [params])

  function selectSection(id) {
    setSection(id)
    setParams(id === 'store' ? {} : { section: id })
  }

  async function saveStore() {
    if (!settings || busy) return
    setBusy(true)
    try {
      const result = await AdminService.updateSettings({
        store: { ...settings.store },
        lowStockThreshold: Number(settings.lowStockThreshold) || 15,
      })
      if (result && result.ok === false) {
        setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
      } else {
        setNotice({ title: t.adminNoticeSuccess, text: t.adminSettingsSaved })
      }
    } catch {
      setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
    } finally {
      setBusy(false)
    }
  }

  async function saveLoyalty() {
    if (busy) return
    setBusy(true)
    try {
      const result = await AdminService.updateLoyaltyConfig({
        freeBottleMilestone: Number(loyalty.freeBottleMilestone) || 8,
        discountMilestone: Number(loyalty.discountMilestone) || 5,
        discountRewardPercent: Number(loyalty.discountRewardPercent) || 10,
        minQualifyingValue: Number(loyalty.minQualifyingValue) || 7.9,
        freeBottleSizeId: loyalty.freeBottleSizeId || '250',
      })
      if (result && result.ok === false) {
        setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
      } else {
        setNotice({ title: t.adminNoticeSuccess, text: t.adminLoyaltySaved })
      }
    } catch {
      setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
    } finally {
      setBusy(false)
    }
  }

  async function saveGame() {
    if (busy) return
    setBusy(true)
    try {
      const result = await AdminService.updateGameConfig({
        enabled: Boolean(game.enabled),
        maxDiscountPercent: Number(game.maxDiscountPercent) || 15,
        oneAttemptPerAccount: Boolean(game.oneAttemptPerAccount),
        firstPurchaseOnly: Boolean(game.firstPurchaseOnly),
        discountTiers: textToTiers(game.tiersText),
      })
      if (result && result.ok === false) {
        setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
      } else {
        setNotice({ title: t.adminNoticeSuccess, text: t.adminGameSaved || t.adminSettingsSaved })
      }
    } catch {
      setNotice({ title: t.adminNoticeError, text: t.adminError, error: true })
    } finally {
      setBusy(false)
    }
  }

  async function saveSeasonal() {
    if (busy) return
    setBusy(true)
    try {
      const result = await AdminService.updateSeasonalTheme(seasonal)
      if (result && result.ok === false) {
        const detail =
          result.reason === 'admin-auth'
            ? t.adminLoginTitle || 'Admin login required'
            : result.message || t.adminError
        setNotice({ title: t.adminNoticeError, text: detail, error: true })
      } else {
        setNotice({ title: t.adminNoticeSuccess, text: t.seasonalSaved })
        if (seasonal === 'christmas') {
          try {
            const { createGameAudio } = await import('../../game/sound')
            const audio = createGameAudio()
            audio.unlock()
            audio.playChristmasMode()
            window.setTimeout(() => audio.dispose(), 1200)
          } catch {
            // sound is optional
          }
        }
      }
    } catch (err) {
      setNotice({
        title: t.adminNoticeError,
        text: err?.message || t.adminError,
        error: true,
      })
    } finally {
      setBusy(false)
    }
  }

  if (!settings) {
    return <PageSkeleton variant="settings" />
  }

  return (
    <div className="ak-admin-settings-page">
      <NoticeModal
        open={Boolean(notice)}
        title={notice?.title}
        message={notice?.text}
        error={Boolean(notice?.error)}
        onClose={() => setNotice(null)}
      />

      <div className="ak-admin-settings">
        <nav className="ak-admin-settings__nav" aria-label={t.adminSettingsTitle}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={section === item.id ? 'is-active' : undefined}
              onClick={() => selectSection(item.id)}
            >
              <strong>{item.label}</strong>
              <span>{item.hint}</span>
            </button>
          ))}
        </nav>

        <section className="ak-admin-settings__main">
          {section === 'store' ? (
            <div className="ak-admin-settings-panel">
              <header className="ak-admin-settings-panel__head">
                <div>
                  <h2>{t.adminStore}</h2>
                  <p>{t.adminStoreSettingsLead || t.adminSettingsLead}</p>
                </div>
              </header>

              <div className="ak-admin-settings-group">
                <div className="ak-admin-settings-group__head">
                  <span className="ak-admin-settings-group__icon" aria-hidden="true">
                    <Store size={16} strokeWidth={1.9} />
                  </span>
                  <div>
                    <strong>{t.adminStoreBasics || t.adminStore}</strong>
                    <em>{t.adminStoreBasicsHint || t.adminSupportEmail}</em>
                  </div>
                </div>
                <div className="ak-admin-form ak-admin-settings-fields">
                  <div className="ak-admin-field">
                    <label htmlFor="settings-store-name">{t.adminFieldName}</label>
                    <input
                      id="settings-store-name"
                      value={settings.store?.name || ''}
                      onChange={(e) =>
                        setSettings({ ...settings, store: { ...settings.store, name: e.target.value } })
                      }
                    />
                  </div>
                  <div className="ak-admin-field">
                    <label htmlFor="settings-support">{t.adminSupportEmail}</label>
                    <input
                      id="settings-support"
                      value={settings.store?.supportEmail || ''}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          store: { ...settings.store, supportEmail: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="ak-admin-field">
                    <label htmlFor="settings-threshold">{t.adminLowStockThreshold}</label>
                    <input
                      id="settings-threshold"
                      type="number"
                      value={settings.lowStockThreshold}
                      onChange={(e) => setSettings({ ...settings, lowStockThreshold: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <footer className="ak-admin-settings-panel__foot">
                <p>{t.adminSettingsSavedHint || t.adminSettingsLead}</p>
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={saveStore} disabled={busy}>
                  {busy ? '…' : t.save}
                </button>
              </footer>
            </div>
          ) : null}

          {section === 'loyalty' ? (
            <div className="ak-admin-settings-panel">
              <header className="ak-admin-settings-panel__head">
                <div>
                  <h2>{t.adminLoyaltyRules || t.adminRules}</h2>
                  <p>{t.adminLoyaltySettingsLead || t.adminLoyaltyLead}</p>
                </div>
              </header>

              <div className="ak-admin-settings-journey" aria-label={t.adminRulesPreview}>
                <article className="ak-admin-settings-journey__step">
                  <span className="ak-admin-settings-journey__icon" aria-hidden="true">
                    <ShoppingBag size={15} strokeWidth={1.9} />
                  </span>
                  <div>
                    <span>{t.adminLoyaltyStepQualify}</span>
                    <strong>{formatEuro(loyaltyValues.min)}</strong>
                  </div>
                </article>
                <span className="ak-admin-settings-journey__line" aria-hidden="true" />
                <article className="ak-admin-settings-journey__step is-accent">
                  <span className="ak-admin-settings-journey__icon" aria-hidden="true">
                    <Percent size={15} strokeWidth={1.9} />
                  </span>
                  <div>
                    <span>{tf('adminLoyaltyStepDiscount', { n: loyaltyValues.discountAt })}</span>
                    <strong>{loyaltyValues.discount}%</strong>
                  </div>
                </article>
                <span className="ak-admin-settings-journey__line" aria-hidden="true" />
                <article className="ak-admin-settings-journey__step is-gold">
                  <span className="ak-admin-settings-journey__icon" aria-hidden="true">
                    <Gift size={15} strokeWidth={1.9} />
                  </span>
                  <div>
                    <span>{tf('adminLoyaltyStepBottle', { n: loyaltyValues.bottleAt })}</span>
                    <strong>{tf('adminSizeMl', { n: loyaltyValues.size })}</strong>
                  </div>
                </article>
              </div>

              <div className="ak-admin-settings-groups">
                <div className="ak-admin-settings-group">
                  <div className="ak-admin-settings-group__head">
                    <span className="ak-admin-settings-group__icon is-accent" aria-hidden="true">
                      <Percent size={16} strokeWidth={1.9} />
                    </span>
                    <div>
                      <strong>{t.adminLoyaltyGroupDiscount}</strong>
                      <em>{t.adminLoyaltyGroupDiscountHint}</em>
                    </div>
                  </div>
                  <div className="ak-admin-form ak-admin-settings-fields ak-admin-settings-fields--2">
                    <div className="ak-admin-field">
                      <label htmlFor="settings-loyalty-discount-at">{t.adminDiscountMilestone}</label>
                      <input
                        id="settings-loyalty-discount-at"
                        type="number"
                        min="1"
                        value={loyalty.discountMilestone ?? ''}
                        onChange={(e) => setLoyalty({ ...loyalty, discountMilestone: e.target.value })}
                      />
                    </div>
                    <div className="ak-admin-field">
                      <label htmlFor="settings-loyalty-discount-pct">{t.adminDiscountPercent}</label>
                      <div className="ak-admin-settings-suffix">
                        <input
                          id="settings-loyalty-discount-pct"
                          type="number"
                          min="1"
                          value={loyalty.discountRewardPercent ?? ''}
                          onChange={(e) => setLoyalty({ ...loyalty, discountRewardPercent: e.target.value })}
                        />
                        <span>%</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ak-admin-settings-group">
                  <div className="ak-admin-settings-group__head">
                    <span className="ak-admin-settings-group__icon is-gold" aria-hidden="true">
                      <Gift size={16} strokeWidth={1.9} />
                    </span>
                    <div>
                      <strong>{t.adminLoyaltyGroupBottle}</strong>
                      <em>{t.adminLoyaltyGroupBottleHint}</em>
                    </div>
                  </div>
                  <div className="ak-admin-form ak-admin-settings-fields ak-admin-settings-fields--2">
                    <div className="ak-admin-field">
                      <label htmlFor="settings-loyalty-bottle-at">{t.adminFreeBottleMilestone}</label>
                      <input
                        id="settings-loyalty-bottle-at"
                        type="number"
                        min="1"
                        value={loyalty.freeBottleMilestone ?? ''}
                        onChange={(e) => setLoyalty({ ...loyalty, freeBottleMilestone: e.target.value })}
                      />
                    </div>
                    <div className="ak-admin-field">
                      <label htmlFor="settings-loyalty-bottle-size">{t.adminFreeBottleSize}</label>
                      <select
                        id="settings-loyalty-bottle-size"
                        value={loyalty.freeBottleSizeId || '250'}
                        onChange={(e) => setLoyalty({ ...loyalty, freeBottleSizeId: e.target.value })}
                      >
                        <option value="100">{tf('adminSizeMl', { n: 100 })}</option>
                        <option value="250">{tf('adminSizeMl', { n: 250 })}</option>
                        <option value="500">{tf('adminSizeMl', { n: 500 })}</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="ak-admin-settings-group">
                  <div className="ak-admin-settings-group__head">
                    <span className="ak-admin-settings-group__icon" aria-hidden="true">
                      <ShoppingBag size={16} strokeWidth={1.9} />
                    </span>
                    <div>
                      <strong>{t.adminLoyaltyGroupQualify}</strong>
                      <em>{t.adminLoyaltyGroupQualifyHint}</em>
                    </div>
                  </div>
                  <div className="ak-admin-form ak-admin-settings-fields">
                    <div className="ak-admin-field ak-admin-settings-fields__narrow">
                      <label htmlFor="settings-loyalty-min">{t.adminMinOrder}</label>
                      <div className="ak-admin-settings-suffix">
                        <input
                          id="settings-loyalty-min"
                          type="number"
                          step="0.1"
                          min="0"
                          value={loyalty.minQualifyingValue ?? ''}
                          onChange={(e) => setLoyalty({ ...loyalty, minQualifyingValue: e.target.value })}
                        />
                        <span>€</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <footer className="ak-admin-settings-panel__foot">
                <p>{t.adminLoyaltySaveHint}</p>
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--primary"
                  onClick={saveLoyalty}
                  disabled={busy}
                >
                  {busy ? '…' : t.save}
                </button>
              </footer>
            </div>
          ) : null}

          {section === 'game' ? (
            <div className="ak-admin-settings-panel">
              <header className="ak-admin-settings-panel__head">
                <div>
                  <h2>{t.adminGameSettings}</h2>
                  <p>{t.adminGameSettingsLead || t.adminGameLead}</p>
                </div>
              </header>

              <div className="ak-admin-loyalty-rules__preview" aria-live="polite">
                <span>{t.adminGameRulesPreview || t.adminRulesPreview}</span>
                <strong>
                  {tf('adminGameRulesPreviewText', {
                    status: game.enabled ? t.adminActive : t.adminPaused,
                    max: Number(game.maxDiscountPercent) || 15,
                    attempts: game.oneAttemptPerAccount ? '1' : t.adminAll,
                    first: game.firstPurchaseOnly ? t.adminGameFirstYes : t.adminGameFirstNo,
                  })}
                </strong>
              </div>

              <div className="ak-admin-settings-group">
                <div className="ak-admin-settings-group__head">
                  <span className="ak-admin-settings-group__icon" aria-hidden="true">
                    <Gamepad2 size={16} strokeWidth={1.9} />
                  </span>
                  <div>
                    <strong>{t.adminGameControls || t.adminGameSettings}</strong>
                    <em>{t.adminGameControlsHint || t.adminGameEnabled}</em>
                  </div>
                </div>
                <div className="ak-admin-settings-checks">
                  <label className="ak-admin-check">
                    <input
                      type="checkbox"
                      checked={Boolean(game.enabled)}
                      onChange={(e) => setGame({ ...game, enabled: e.target.checked })}
                    />
                    {t.adminGameEnabled}
                  </label>
                  <label className="ak-admin-check">
                    <input
                      type="checkbox"
                      checked={Boolean(game.oneAttemptPerAccount)}
                      onChange={(e) => setGame({ ...game, oneAttemptPerAccount: e.target.checked })}
                    />
                    {t.adminOneAttempt}
                  </label>
                  <label className="ak-admin-check">
                    <input
                      type="checkbox"
                      checked={Boolean(game.firstPurchaseOnly)}
                      onChange={(e) => setGame({ ...game, firstPurchaseOnly: e.target.checked })}
                    />
                    {t.adminFirstPurchaseOnly}
                  </label>
                </div>
                <div className="ak-admin-form ak-admin-settings-fields ak-admin-settings-fields--2">
                  <div className="ak-admin-field">
                    <label htmlFor="settings-game-max">{t.adminMaxDiscount}</label>
                    <div className="ak-admin-settings-suffix">
                      <input
                        id="settings-game-max"
                        type="number"
                        min="0"
                        value={game.maxDiscountPercent ?? ''}
                        onChange={(e) => setGame({ ...game, maxDiscountPercent: e.target.value })}
                      />
                      <span>%</span>
                    </div>
                  </div>
                  <div className="ak-admin-field">
                    <label htmlFor="settings-game-tiers">{t.adminTiers}</label>
                    <input
                      id="settings-game-tiers"
                      value={game.tiersText || ''}
                      onChange={(e) => setGame({ ...game, tiersText: e.target.value })}
                    />
                  </div>
                </div>
                <p className="ak-admin-note" style={{ margin: 0 }}>
                  {t.adminTiersExample}
                </p>
              </div>

              <footer className="ak-admin-settings-panel__foot">
                <p>{t.adminGameSaveHint || t.adminSettingsLead}</p>
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={saveGame} disabled={busy}>
                  {busy ? '…' : t.save}
                </button>
              </footer>
            </div>
          ) : null}

          {section === 'seasonal' ? (
            <div className="ak-admin-settings-panel">
              <header className="ak-admin-settings-panel__head">
                <div>
                  <h2>{t.seasonalAdminTitle}</h2>
                  <p>{t.seasonalAdminHint}</p>
                </div>
              </header>
              <div className="ak-admin-settings-group">
                <div className="ak-admin-settings-group__head">
                  <span className="ak-admin-settings-group__icon is-gold" aria-hidden="true">
                    <TreePine size={16} strokeWidth={1.9} />
                  </span>
                  <div>
                    <strong>{t.seasonalChristmasMode}</strong>
                    <em>{seasonal === 'christmas' ? t.seasonalActive : t.seasonalInactive}</em>
                  </div>
                </div>
                <label className="ak-admin-check">
                  <input
                    type="checkbox"
                    checked={seasonal === 'christmas'}
                    onChange={(event) => setSeasonal(event.target.checked ? 'christmas' : 'default')}
                  />
                  {t.seasonalEnable}
                </label>
                <div className="ak-admin-loyalty-rules__preview ak-seasonal-admin-preview" aria-live="polite">
                  <span>{t.seasonalPreview}</span>
                  <strong>{seasonal === 'christmas' ? `${t.seasonalGreeting} · ${t.seasonalSlogan}` : t.seasonalOriginalPreview}</strong>
                  <i aria-hidden="true" />
                </div>
              </div>
              <footer className="ak-admin-settings-panel__foot">
                <p>{t.seasonalAdminHint}</p>
                <button type="button" className="ak-admin-btn ak-admin-btn--primary" onClick={saveSeasonal} disabled={busy}>
                  {busy ? '…' : t.save}
                </button>
              </footer>
            </div>
          ) : null}

          {section === 'profile' ? (
            <div className="ak-admin-settings-panel">
              <header className="ak-admin-settings-panel__head">
                <div>
                  <h2>{t.adminProfile}</h2>
                  <p>{t.adminProfileLead || t.adminSettingsLead}</p>
                </div>
              </header>
              <div className="ak-admin-settings-group">
                <dl className="ak-admin-settings-profile">
                  <div>
                    <dt>{t.adminFieldName}</dt>
                    <dd>{admin?.name || '—'}</dd>
                  </div>
                  <div>
                    <dt>{t.adminEmail}</dt>
                    <dd>{admin?.email || '—'}</dd>
                  </div>
                  <div>
                    <dt>{t.adminRole}</dt>
                    <dd>{admin?.role || '—'}</dd>
                  </div>
                </dl>
              </div>
            </div>
          ) : null}

          {section === 'security' ? (
            <div className="ak-admin-settings-panel">
              <header className="ak-admin-settings-panel__head">
                <div>
                  <h2>{t.adminSecurity}</h2>
                  <p>{t.adminSecurityLead || t.adminSettingsLead}</p>
                </div>
              </header>
              <div className="ak-admin-settings-group ak-admin-settings-group--notes">
                <p>{t.adminSecurityNote1}</p>
                <p>{t.adminSecurityNote2}</p>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

export default AdminSettingsPage
