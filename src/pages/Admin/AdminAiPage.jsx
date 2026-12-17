import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Package,
  RotateCcw,
  Send,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { getGroqReply } from '../../ai/groqChat'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { useAdminPageLoad } from './useAdminPageLoad'
import { EmptyState, PageSkeleton, Tabs } from './AdminUi'

function formatInline(text, keyPrefix) {
  const chunks = String(text)
    .split(/(\*\*[^*]+\*\*|_[^_]+_)/g)
    .filter(Boolean)
  return chunks.map((chunk, i) => {
    const key = `${keyPrefix}-${i}`
    if (chunk.startsWith('**') && chunk.endsWith('**')) {
      return <strong key={key}>{chunk.slice(2, -2)}</strong>
    }
    if (chunk.startsWith('_') && chunk.endsWith('_')) {
      return <em key={key}>{chunk.slice(1, -1)}</em>
    }
    return <span key={key}>{chunk}</span>
  })
}

function formatMessage(text) {
  const lines = String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
  const blocks = []
  let list = null

  const flushList = () => {
    if (!list) return
    const Tag = list.type === 'ol' ? 'ol' : 'ul'
    blocks.push(
      <Tag key={`list-${blocks.length}`} className={`ak-admin-ai-md__list ak-admin-ai-md__list--${list.type}`}>
        {list.items.map((item, i) => (
          <li key={i}>{formatInline(item, `li-${blocks.length}-${i}`)}</li>
        ))}
      </Tag>,
    )
    list = null
  }

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushList()
      return
    }
    if (/^\|.*\|$/.test(trimmed) || /^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed)) {
      flushList()
      return
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      flushList()
      const level = heading[1].length
      const className =
        level === 1 ? 'ak-admin-ai-md__h1' : level === 2 ? 'ak-admin-ai-md__h2' : 'ak-admin-ai-md__h3'
      blocks.push(
        <p key={`h-${index}`} className={className}>
          {formatInline(heading[2], `h-${index}`)}
        </p>,
      )
      return
    }

    const bullet = trimmed.match(/^[-•*]\s+(.+)$/)
    if (bullet) {
      if (!list || list.type !== 'ul') {
        flushList()
        list = { type: 'ul', items: [] }
      }
      list.items.push(bullet[1])
      return
    }

    const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/)
    if (numbered) {
      if (!list || list.type !== 'ol') {
        flushList()
        list = { type: 'ol', items: [] }
      }
      list.items.push(numbered[1])
      return
    }

    flushList()
    blocks.push(
      <p key={`p-${index}`} className="ak-admin-ai-md__p">
        {formatInline(trimmed, `p-${index}`)}
      </p>,
    )
  })

  flushList()
  return blocks
}

function buildAdminContext(overview) {
  if (!overview) return ''
  const low = (overview.lowStock || [])
    .slice(0, 12)
    .map((row) => `${row.productId}/${row.sizeId}ml=${row.stock}`)
    .join('; ')
  return [
    `revenueTotalEUR: ${Number(overview.revenueTotal || 0).toFixed(2)}`,
    `revenueB2C: ${Number(overview.revenueB2C || 0).toFixed(2)}`,
    `revenueB2B: ${Number(overview.revenueB2B || 0).toFixed(2)}`,
    `ordersTotal: ${overview.ordersTotal || 0}`,
    `ordersB2C: ${overview.ordersB2C || 0}`,
    `ordersB2B: ${overview.ordersB2B || 0}`,
    `pendingB2B: ${overview.pendingB2B || 0}`,
    `customers: ${overview.customers || 0}`,
    `companies: ${overview.companies || 0}`,
    `inventoryUnits: ${overview.inventoryUnits || 0}`,
    `outstandingPayments: ${overview.outstandingPayments || 0}`,
    `bestVariant: ${overview.bestVariant || '—'}`,
    `bestSizeMl: ${overview.bestSize || '—'}`,
    `lowStockCount: ${(overview.lowStock || []).length}`,
    `lowStock: ${low || 'none'}`,
  ].join('\n')
}

function isWelcomeId(id) {
  return id === 'welcome' || String(id).startsWith('welcome-')
}

function AdminAiPage() {
  const { t, tf, formatEuro, lang } = useAdminI18n()
  const [overview, setOverview] = useState(null)
  const [tab, setTab] = useState('assistant')
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [messages, setMessages] = useState([])
  const threadRef = useRef(null)
  const inputRef = useRef(null)

  useAdminPageLoad(
    async () => {
      try {
        setOverview(await AdminService.getOverview())
      } catch (err) {
        console.warn('[AdminAi] overview failed', err)
        setOverview({
          revenueTotal: 0,
          revenueB2C: 0,
          revenueB2B: 0,
          ordersTotal: 0,
          pendingB2B: 0,
          lowStock: [],
          chart: [],
          recentOrders: [],
          activity: [],
        })
      }
    },
    [],
    {
      onFailsafe: () =>
        setOverview((prev) => prev || {
          revenueTotal: 0,
          revenueB2C: 0,
          revenueB2B: 0,
          ordersTotal: 0,
          pendingB2B: 0,
          lowStock: [],
          chart: [],
          recentOrders: [],
          activity: [],
        }),
    },
  )

  useEffect(() => {
    setMessages([{ id: 'welcome', role: 'assistant', text: t.adminAiWelcome }])
  }, [t.adminAiWelcome])

  useEffect(() => {
    const el = threadRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages, typing, tab])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.min(140, Math.max(46, el.scrollHeight))}px`
  }, [draft])

  const context = useMemo(() => buildAdminContext(overview), [overview])
  const hasChat = messages.some((m) => m.role === 'user')
  const lowStockCount = overview?.lowStock?.length || 0

  const suggestions = useMemo(
    () => [
      { id: 'stock', label: t.adminAiSuggestStock, icon: Package, prompt: t.adminAiSuggestStock },
      { id: 'b2b', label: t.adminAiSuggestB2b, icon: Store, prompt: t.adminAiSuggestB2b },
      { id: 'revenue', label: t.adminAiSuggestRevenue, icon: Wallet, prompt: t.adminAiSuggestRevenue },
      { id: 'loyalty', label: t.adminAiSuggestLoyalty, icon: Star, prompt: t.adminAiSuggestLoyalty },
    ],
    [t],
  )

  const insights = useMemo(() => {
    if (!overview) return []
    return [
      {
        id: 'trend',
        title: t.adminAiInsightTrend,
        text: tf('adminAiInsightTrendText', {
          b2c: formatEuro(overview.revenueB2C),
          b2b: formatEuro(overview.revenueB2B),
        }),
        icon: TrendingUp,
        accent: 'green',
        prompt: t.adminAiSuggestRevenue,
      },
      {
        id: 'demand',
        title: t.adminAiInsightDemand,
        text: tf('adminAiInsightDemandText', {
          variant: overview.bestVariant,
          size: overview.bestSize,
        }),
        icon: Sparkles,
        accent: 'gold',
        prompt: t.adminAiSuggestDemand,
      },
      {
        id: 'stock',
        title: t.adminAiInsightStock,
        text:
          lowStockCount > 0
            ? tf('adminAiInsightStockLow', { count: lowStockCount })
            : t.adminAiInsightStockOk,
        icon: lowStockCount ? AlertTriangle : Package,
        accent: lowStockCount ? 'warn' : 'green',
        prompt: t.adminAiSuggestStock,
      },
      {
        id: 'b2b',
        title: t.adminAiInsightB2b,
        text: tf('adminAiInsightB2bText', { count: overview.pendingB2B || 0 }),
        icon: Store,
        accent: overview.pendingB2B ? 'warn' : undefined,
        prompt: t.adminAiSuggestB2b,
      },
      {
        id: 'loyalty',
        title: t.adminAiInsightLoyalty,
        text: t.adminAiInsightLoyaltyText,
        icon: Star,
        accent: undefined,
        prompt: t.adminAiSuggestLoyalty,
      },
    ]
  }, [overview, lowStockCount, t, tf, formatEuro])

  function resetChat() {
    if (typing) return
    setMessages([{ id: `welcome-${Date.now()}`, role: 'assistant', text: t.adminAiWelcome }])
    setDraft('')
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  async function sendMessage(rawText) {
    const text = (rawText ?? draft).trim()
    if (!text || typing) return

    const userMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    }

    setMessages((prev) => [...prev, userMessage])
    setDraft('')
    setTyping(true)
    setTab('assistant')

    const historyForApi = [...messages, userMessage]
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .filter((m) => m.text?.trim() && !isWelcomeId(m.id))
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.text.trim(),
      }))

    const apiMessages =
      historyForApi.length > 0 ? historyForApi.slice(-12) : [{ role: 'user', content: text }]

    try {
      const reply = await getGroqReply({
        messages: apiMessages,
        lang: lang || 'ar',
        mode: 'admin',
        context,
      })
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.text,
        },
      ])
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: `${t.adminAiError}${error?.message ? `\n\n_${error.message}_` : ''}`,
          isError: true,
        },
      ])
    } finally {
      setTyping(false)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }

  function onSubmit(event) {
    event.preventDefault()
    sendMessage()
  }

  function onComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendMessage()
    }
  }

  if (!overview) {
    return <PageSkeleton variant="ai" />
  }

  return (
    <div className="ak-admin-ai" data-ak-admin-ai="1">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'assistant', label: t.adminAssistant },
          { id: 'insights', label: t.adminInsights, count: insights.length },
        ]}
      />

      {tab === 'assistant' ? (
        <section className="ak-admin-ai-stage" aria-label={t.adminAiTitle}>
          <header className="ak-admin-ai-stage__head">
            <div className="ak-admin-ai-stage__brand">
              <span className="ak-admin-ai-stage__mark" aria-hidden="true">
                <Sparkles size={16} strokeWidth={1.9} />
              </span>
              <div>
                <strong>{t.adminAiTitle}</strong>
                <p>{t.adminAiLead}</p>
              </div>
            </div>
            {hasChat ? (
              <div className="ak-admin-ai-stage__actions">
                <button
                  type="button"
                  className="ak-admin-btn ak-admin-btn--ghost ak-admin-ai-stage__reset"
                  onClick={resetChat}
                  disabled={typing}
                >
                  <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
                  {t.adminAiClear}
                </button>
              </div>
            ) : null}
          </header>

          <div ref={threadRef} className="ak-admin-ai-thread" aria-live="polite">
            {!hasChat ? (
              <div className="ak-admin-ai-empty">
                <div className="ak-admin-ai-empty__hero">
                  <span className="ak-admin-ai-empty__orb" aria-hidden="true">
                    <Sparkles size={22} strokeWidth={1.7} />
                  </span>
                  <h2>{t.adminAiEmptyTitle}</h2>
                  <p>{t.adminAiWelcome}</p>
                </div>
                <div className="ak-admin-ai-prompts">
                  {suggestions.map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="ak-admin-ai-prompt"
                        disabled={typing}
                        onClick={() => sendMessage(item.prompt)}
                      >
                        <span className="ak-admin-ai-prompt__icon" aria-hidden="true">
                          <Icon size={16} strokeWidth={1.9} />
                        </span>
                        <span>{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <>
                {messages
                  .filter((msg) => !(isWelcomeId(msg.id) && hasChat))
                  .map((msg) => (
                    <div
                      key={msg.id}
                      className={`ak-admin-ai-row ak-admin-ai-row--${msg.role}${msg.isError ? ' is-error' : ''}`}
                    >
                      <span className="ak-admin-ai-avatar" aria-hidden="true">
                        {msg.role === 'assistant' ? (
                          <Sparkles size={14} strokeWidth={1.9} />
                        ) : (
                          t.adminAiYouShort
                        )}
                      </span>
                      <div
                        className={`ak-admin-ai-msg${msg.role === 'user' ? ' ak-admin-ai-msg--user' : ' ak-admin-ai-msg--bot'}${msg.isError ? ' ak-admin-ai-msg--error' : ''}`}
                      >
                        {msg.role === 'assistant' ? (
                          <div className="ak-admin-ai-md">{formatMessage(msg.text)}</div>
                        ) : (
                          msg.text
                        )}
                      </div>
                    </div>
                  ))}
                {typing ? (
                  <div className="ak-admin-ai-row ak-admin-ai-row--assistant">
                    <span className="ak-admin-ai-avatar" aria-hidden="true">
                      <Sparkles size={14} strokeWidth={1.9} />
                    </span>
                    <div className="ak-admin-ai-msg ak-admin-ai-msg--bot ak-admin-ai-msg--typing">
                      <span className="ak-admin-ai-typing" aria-label={t.adminAiTyping}>
                        <i />
                        <i />
                        <i />
                      </span>
                      <em>{t.adminAiTyping}</em>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>

          <form className="ak-admin-ai-composer" onSubmit={onSubmit}>
            <label className="ak-admin-ai-composer__field">
              <span className="ak-admin-sr">{t.adminAskAria}</span>
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onComposerKeyDown}
                placeholder={t.adminAskPlaceholder}
                disabled={typing}
              />
            </label>
            <button
              type="submit"
              className="ak-admin-btn ak-admin-btn--primary ak-admin-ai-composer__send"
              disabled={typing || !draft.trim()}
              aria-label={t.adminAsk}
            >
              <Send size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t.adminAsk}</span>
            </button>
            <p className="ak-admin-ai-composer__hint">{t.adminAiComposerHint}</p>
          </form>
        </section>
      ) : (
        <section className="ak-admin-ai-insights-wrap">
          {insights.length ? (
            <div className="ak-admin-ai-insights">
              {insights.map((item) => {
                const Icon = item.icon
                return (
                  <article
                    key={item.id}
                    className={`ak-admin-insight${item.accent ? ` ak-admin-insight--${item.accent}` : ''}`}
                  >
                    <div className="ak-admin-insight__top">
                      <span className="ak-admin-insight__icon" aria-hidden="true">
                        <Icon size={16} strokeWidth={1.9} />
                      </span>
                      <strong>{item.title}</strong>
                    </div>
                    <p>{item.text}</p>
                    <button
                      type="button"
                      className="ak-admin-insight__ask"
                      disabled={typing}
                      onClick={() => sendMessage(item.prompt)}
                    >
                      {t.adminAiAskAbout}
                    </button>
                  </article>
                )
              })}
            </div>
          ) : (
            <EmptyState title={t.adminNoInsights} description={t.adminNoInsightsHint} />
          )}
          <p className="ak-admin-ai-disclaimer">{t.adminAiDisclaimer}</p>
        </section>
      )}
    </div>
  )
}

export default AdminAiPage
