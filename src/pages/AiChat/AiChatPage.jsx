import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import aiSymbol from '@ak-ai/ai-symbol.png'
import sidebarNablus from '@ak-ai/sidebar-nablus.png'
import topLeaves from '@ak-ai/top-right-leaves.png'
import stillLife from '@ak-ai/bottom-right-still-life.png'
import recipesArt from '@ak-ai/recipes-card-art.png'
import applicationArt from '@ak-ai/application-card-art.png'
import wellnessArt from '@ak-ai/wellness-card-art.png'
import iconRecipes from '@ak-ai/icon-recipes.png'
import iconApplication from '@ak-ai/icon-application.png'
import iconWellness from '@ak-ai/icon-wellness.png'
import { TOPICS, SUGGESTIONS } from '../../ai/demoResponses'
import { getGroqReply } from '../../ai/groqChat'
import {
  createConversation,
  loadChatState,
  saveChatState,
  titleFromMessage,
} from '../../ai/chatStorage'
import { useLanguage } from '../../i18n/LanguageContext'
import './AiChatPage.css'

const TOPIC_ART = {
  recipes: { art: recipesArt, icon: iconRecipes },
  application: { art: applicationArt, icon: iconApplication },
  wellness: { art: wellnessArt, icon: iconWellness },
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function IconBubble() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5v5A3.5 3.5 0 0 1 15.5 15H11l-4 3.2V15H8.5A3.5 3.5 0 0 1 5 11.5v-5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconClip() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15.2 7.2 8.4 14a2.7 2.7 0 1 0 3.8 3.8l7.3-7.3a4.4 4.4 0 0 0-6.2-6.2l-7.6 7.6a6 6 0 0 0 8.5 8.5l6.2-6.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconSend() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h12M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconSpark() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.5 13.8 9l5.7 1.2-4.4 3.7 1.3 5.6L12 16.8 7.6 19.5l1.3-5.6L4.5 10.2 10.2 9 12 3.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function formatInline(text, keyPrefix) {
  const chunks = String(text).split(/(\*\*[^*]+\*\*|_[^_]+_)/g).filter(Boolean)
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
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let list = null

  const flushList = () => {
    if (!list) return
    const Tag = list.type === 'ol' ? 'ol' : 'ul'
    blocks.push(
      <Tag key={`list-${blocks.length}`} className={`ak-ai-msg__list ak-ai-msg__list--${list.type}`}>
        {list.items.map((item, i) => (
          <li key={i}>{formatInline(item, `li-${blocks.length}-${i}`)}</li>
        ))}
      </Tag>,
    )
    list = null
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trimEnd()
    const trimmed = line.trim()

    if (!trimmed) {
      flushList()
      return
    }

    // Skip broken markdown table rows leftover from older replies
    if (/^\|.*\|$/.test(trimmed) || /^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed)) {
      flushList()
      return
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      flushList()
      const level = heading[1].length
      const className =
        level === 1 ? 'ak-ai-msg__h1' : level === 2 ? 'ak-ai-msg__h2' : 'ak-ai-msg__h3'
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
      <p key={`p-${index}`} className="ak-ai-msg__p">
        {formatInline(trimmed, `p-${index}`)}
      </p>,
    )
  })

  flushList()
  return blocks
}

function AiChatPage() {
  const { t, isRtl, lang } = useLanguage()
  const fileRef = useRef(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [typing, setTyping] = useState(false)
  const [state, setState] = useState(() => {
    const saved = loadChatState()
    if (saved.conversations.length) return saved
    const first = createConversation('Abu Kharma AI')
    return { conversations: [first], activeId: first.id }
  })

  const active = useMemo(
    () => state.conversations.find((c) => c.id === state.activeId) || state.conversations[0],
    [state],
  )
  const messages = active?.messages || []
  const hasMessages = messages.length > 0
  const recent = state.conversations.filter((c) => c.messages.length > 0).slice(0, 8)

  useEffect(() => {
    saveChatState(state)
  }, [state])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, typing, state.activeId])

  useEffect(() => {
    const prompt = searchParams.get('prompt')?.trim()
    if (!prompt) return
    setDraft(prompt)
    const next = new URLSearchParams(searchParams)
    next.delete('prompt')
    setSearchParams(next, { replace: true })
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [searchParams, setSearchParams])

  function updateActive(mutator) {
    setState((prev) => {
      const conversations = prev.conversations.map((chat) => {
        if (chat.id !== prev.activeId) return chat
        return mutator({ ...chat })
      })
      return { ...prev, conversations }
    })
  }

  function startNewChat() {
    const chat = createConversation('Abu Kharma AI')
    setState((prev) => ({
      conversations: [chat, ...prev.conversations.filter((c) => c.messages.length > 0)].slice(0, 20),
      activeId: chat.id,
    }))
    setDraft('')
    setAttachment(null)
    setTyping(false)
    setSidebarOpen(false)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  function selectChat(id) {
    setState((prev) => ({ ...prev, activeId: id }))
    setDraft('')
    setAttachment(null)
    setSidebarOpen(false)
  }

  async function sendMessage(rawText) {
    const text = (rawText ?? draft).trim()
    if ((!text && !attachment) || typing || !active) return

    const userMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      text,
      attachment: attachment
        ? { name: attachment.name, url: attachment.url, type: attachment.type }
        : null,
      createdAt: Date.now(),
    }

    updateActive((chat) => {
      const nextMessages = [...chat.messages, userMessage]
      return {
        ...chat,
        title: chat.messages.length === 0 ? titleFromMessage(text || 'Bildanhang') : chat.title,
        updatedAt: Date.now(),
        messages: nextMessages,
      }
    })

    setDraft('')
    setAttachment(null)
    setTyping(true)

    const historyForApi = [...messages, userMessage]
      .filter((m) => m.text?.trim())
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.text.trim(),
      }))

    if (userMessage.attachment && !text) {
      historyForApi.push({
        role: 'user',
        content:
          lang === 'ar'
            ? 'أرفقت صورة. ساعدني باختصار حول زيت الحبة السوداء أو قزحة أبو خرمة.'
            : lang === 'en'
              ? 'I attached an image. Please help briefly with Abu Kharma black seed oil or Qizha.'
              : 'Ich habe ein Bild angehängt. Hilf mir kurz mit Abu-Kharma-Schwarzkümmelöl oder Qizha.',
      })
    }

    try {
      const reply = await getGroqReply({ messages: historyForApi, lang })
      updateActive((chat) => ({
        ...chat,
        updatedAt: Date.now(),
        messages: [
          ...chat.messages,
          {
            id: `m-${Date.now()}-a`,
            role: 'assistant',
            text: reply.text,
            isDemo: false,
            createdAt: Date.now(),
          },
        ],
      }))
    } catch (error) {
      updateActive((chat) => ({
        ...chat,
        updatedAt: Date.now(),
        messages: [
          ...chat.messages,
          {
            id: `m-${Date.now()}-a`,
            role: 'assistant',
            text: `${t.aiErrorReply}${error?.message ? `\n\n_${error.message}_` : ''}`,
            isDemo: false,
            createdAt: Date.now(),
          },
        ],
      }))
    } finally {
      setTyping(false)
    }
  }

  function onSubmit(event) {
    event.preventDefault()
    sendMessage()
  }

  function onPickFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    const url = URL.createObjectURL(file)
    setAttachment({ name: file.name, url, type: file.type })
  }

  function clearAttachment() {
    if (attachment?.url) URL.revokeObjectURL(attachment.url)
    setAttachment(null)
  }

  function applyPrompt(prompt) {
    sendMessage(prompt)
  }

  return (
    <main className="ak-ai-page" dir={isRtl ? 'rtl' : 'ltr'}>
      <button
        type="button"
        className="ak-ai-page__menu-btn"
        aria-label={t.aiMenuOpen}
      >
        ☰
      </button>

      <aside className={`ak-ai-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <img src={sidebarNablus} alt="" className="ak-ai-sidebar__bg" aria-hidden="true" />
        <div className="ak-ai-sidebar__inner">
          <button type="button" className="ak-ai-sidebar__new" onClick={startNewChat}>
            <IconPlus />
            {t.aiNewChat}
          </button>

          <button
            type="button"
            className={`ak-ai-sidebar__active${active && !hasMessages ? ' is-selected' : ''}`}
            onClick={() => {
              if (active && !hasMessages) return
              startNewChat()
            }}
          >
            <IconBubble />
            <span>Abu Kharma AI</span>
            <span>{t.aiBrandName}</span>
          </button>

          <p className="ak-ai-sidebar__label">{t.aiRecentLabel}</p>
          <ul className="ak-ai-sidebar__history">
            {recent.length === 0 ? (
              <>
                <li>
                  <button type="button" onClick={() => applyPrompt('Rezepte mit Schwarzkümmelöl')}>
                    <IconBubble />
                    <span>Rezepte mit Schwarzkümmelöl</span>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => applyPrompt('Anwendung im Alltag')}>
                    <IconBubble />
                    <span>Anwendung im Alltag</span>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => applyPrompt('Vorteile für die Gesundheit')}>
                    <IconBubble />
                    <span>Vorteile für die Gesundheit</span>
                  </button>
                </li>
              </>
            ) : (
              recent.map((chat) => (
                <li key={chat.id}>
                  <button
                    type="button"
                    className={chat.id === state.activeId ? 'is-selected' : undefined}
                    onClick={() => selectChat(chat.id)}
                  >
                    <IconBubble />
                    <span>{chat.title}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </aside>

      {sidebarOpen ? (
        <button
          type="button"
          className="ak-ai-page__scrim"
          aria-label={t.aiMenuClose}
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <section className="ak-ai-main">
        <img src={topLeaves} alt="" className="ak-ai-main__leaves" aria-hidden="true" />
        <img src={stillLife} alt="" className="ak-ai-main__still" aria-hidden="true" />

        <div className="ak-ai-main__scroll">
          {!hasMessages ? (
            <div className="ak-ai-welcome">
              <div className="ak-ai-welcome__badge-row">
                <img src={aiSymbol} alt="" className="ak-ai-welcome__symbol" />
                <span className="ak-ai-demo-badge">{t.aiLiveBadge}</span>
              </div>
              <h1 className="ak-ai-welcome__title">{t.aiBrandName}</h1>
              <p className="ak-ai-welcome__subtitle">{t.aiWelcomeSubtitle}</p>

              <div className="ak-ai-cards">
                {TOPICS.map((topic) => {
                  const assets = TOPIC_ART[topic.id]
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      className="ak-ai-card"
                      onClick={() => applyPrompt(topic.prompt)}
                    >
                      <div className="ak-ai-card__copy">
                        <img src={assets.icon} alt="" className="ak-ai-card__icon" />
                        <h2>{topic.title}</h2>
                        <p>{topic.text}</p>
                      </div>
                      <img src={assets.art} alt="" className="ak-ai-card__art" />
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="ak-ai-thread" aria-live="polite">
              {messages.map((message) => (
                <article
                  key={message.id}
                  className={`ak-ai-msg ak-ai-msg--${message.role}`}
                >
                  {message.role === 'assistant' ? (
                    <img src={aiSymbol} alt="" className="ak-ai-msg__avatar" />
                  ) : null}
                  <div className="ak-ai-msg__bubble">
                    {message.attachment ? (
                      <div className="ak-ai-msg__attach">
                        <img src={message.attachment.url} alt={message.attachment.name} />
                      </div>
                    ) : null}
                    {message.text ? <div className="ak-ai-msg__text">{formatMessage(message.text)}</div> : null}
                    {message.isDemo ? <span className="ak-ai-msg__demo">{t.aiDemoReply}</span> : null}
                  </div>
                </article>
              ))}
              {typing ? (
                <article className="ak-ai-msg ak-ai-msg--assistant">
                  <img src={aiSymbol} alt="" className="ak-ai-msg__avatar" />
                  <div className="ak-ai-msg__bubble ak-ai-msg__bubble--typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </article>
              ) : null}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <div className="ak-ai-composer-wrap">
          {attachment ? (
            <div className="ak-ai-attach-preview">
              <img src={attachment.url} alt={attachment.name} />
              <div>
                <p>{attachment.name}</p>
                <span>{t.aiAttachPreviewNote}</span>
              </div>
              <button type="button" onClick={clearAttachment} aria-label={t.aiRemoveAttach}>
                ×
              </button>
            </div>
          ) : null}

          <form className="ak-ai-composer" onSubmit={onSubmit}>
            <button
              type="button"
              className="ak-ai-composer__attach"
              aria-label={t.aiAttachImage}
              onClick={() => fileRef.current?.click()}
            >
              <IconClip />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={onPickFile}
            />
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t.aiInputPlaceholder}
              aria-label={t.aiInputAria}
              disabled={typing}
            />
            <button
              type="submit"
              className="ak-ai-composer__send"
              aria-label={t.aiSend}
              disabled={typing || (!draft.trim() && !attachment)}
            >
              <IconSend />
            </button>
          </form>

          {!hasMessages ? (
            <div className="ak-ai-suggestions">
              {SUGGESTIONS.map((item) => (
                <button key={item.id} type="button" onClick={() => applyPrompt(item.prompt)}>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </main>
  )
}

export default AiChatPage
