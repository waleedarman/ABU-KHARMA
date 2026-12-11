const STORAGE_KEY = 'abu-kharma-ai-chats-v1'

function safeParse(raw, fallback) {
  try {
    return JSON.parse(raw) ?? fallback
  } catch {
    return fallback
  }
}

export function loadChatState() {
  if (typeof window === 'undefined') {
    return { conversations: [], activeId: null }
  }
  const data = safeParse(localStorage.getItem(STORAGE_KEY), null)
  if (!data || !Array.isArray(data.conversations)) {
    return { conversations: [], activeId: null }
  }
  return {
    conversations: data.conversations,
    activeId: data.activeId ?? data.conversations[0]?.id ?? null,
  }
}

export function saveChatState(state) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        conversations: state.conversations,
        activeId: state.activeId,
      }),
    )
  } catch {
    // ignore quota / private mode
  }
}

export function createConversation(title = 'Abu Kharma AI') {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  }
}

export function titleFromMessage(text) {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return 'Neue Unterhaltung'
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean
}
