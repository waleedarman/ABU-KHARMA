/**
 * Client helper for Abu Kharma AI → Vite /api/ai/chat (Groq).
 * mode: 'kitchen' (default) | 'admin'
 */

export async function getGroqReply({ messages, lang = 'de', mode = 'kitchen', context = '' } = {}) {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, lang, mode, context }),
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = data?.error || `Request failed (${response.status})`
    throw new Error(message)
  }

  return {
    text: data.text,
    model: data.model,
    isDemo: false,
  }
}
