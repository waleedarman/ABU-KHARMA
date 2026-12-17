/**
 * Client helper for Abu Kharma AI → Vite /api/ai/chat (Groq).
 * mode: 'kitchen' (default) | 'admin'
 */

export async function getGroqReply({ messages, lang = 'de', mode = 'kitchen', context = '' } = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30000)

  try {
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, lang, mode, context }),
      signal: controller.signal,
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
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('AI response timed out after 30 seconds. Try a shorter message.')
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
  }
}
